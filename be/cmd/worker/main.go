package main

import (
	"context"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"lsp/internal/bootstrap"
	alumadaadapter "lsp/internal/features/asesmenjarakjauh/adapters/alumada"
	raapg "lsp/internal/features/asesmenjarakjauh/adapters/postgres"
	raaworker "lsp/internal/features/asesmenjarakjauh/adapters/worker"
	raaapp "lsp/internal/features/asesmenjarakjauh/app"
	"lsp/internal/platform/cache"
	"lsp/internal/platform/config"
	"lsp/internal/platform/database"
	"lsp/internal/platform/events"
	"lsp/internal/platform/mailer"
	"lsp/internal/platform/worker"
)

func main() {
	flagOnce := flag.Bool("once", false, "jalankan satu siklus lalu keluar (cocok untuk cron & uji)")
	flagInterval := flag.Duration("interval", 30*time.Second, "jeda antar siklus bila tidak --once")
	flagJobs := flag.Bool("jobs", true, "proses antrean job asesmen jarak jauh")
	flagOutbox := flag.Bool("outbox", true, "proses antrean outbox email/SSE")
	flag.Parse()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	cfg, err := config.Load()
	if err != nil {
		slog.Error("load config", "error", err)
		os.Exit(1)
	}
	pool, err := database.NewPostgresPool(ctx, cfg.PostgresDSN)
	if err != nil {
		slog.Error("connect postgres", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	rds, err := cache.NewRedisClient(cfg.RedisAddr, cfg.RedisPass, cfg.RedisDB)
	if err != nil {
		slog.Error("init redis", "error", err)
		os.Exit(1)
	}
	defer rds.Close()

	objStorage, err := bootstrap.NewObjectStorage(ctx, cfg)
	if err != nil {
		slog.Error("init storage", "error", err)
		os.Exit(1)
	}
	if objStorage == nil {
		slog.Warn("object storage tidak dikonfigurasi: job asesmen jarak jauh akan gagal saat unduh video")
	}

	logger := slog.Default()
	tx := database.NewTxManager(pool)

	var mailerClient mailer.Mailer = mailer.NewLogMailer(logger)
	if cfg.MailerDriver == "mailgun" {
		mailerClient = mailer.NewMailgunMailer(cfg.MailgunDomain, cfg.MailgunAPIKey, cfg.MailgunSender)
	}
	bus := events.NewRedisBus(rds.Client)
	outbox := worker.NewOutboxProcessor(tx, database.NewOutboxRepository(pool), mailerClient, bus, logger)

	// Pipeline job asesmen jarak jauh. Analyzer adalah adapter outbound ke
	// server Alumada; bila ALUMADA_BASE_URL kosong, job akan ditandai FAILED
	// dengan pesan jelas alih-alih menggantung.
	raaRepo := raapg.NewRepository(pool)
	analyzer := alumadaadapter.NewClient(cfg.AlumadaBaseURL, cfg.AlumadaToken)
	raaService := raaapp.NewService(raaRepo, analyzer, tx)
	jobProc := raaworker.NewJobProcessor(raaService, objStorage, logger)

	if objStorage == nil && *flagJobs {
		logger.Warn("R2 tidak dikonfigurasi: job asesmen jarak jauh akan gagal saat unduh video")
	}

	logger.Info("worker starting",
		"once", *flagOnce, "interval", flagInterval.String(),
		"jobs", *flagJobs, "outbox", *flagOutbox)

	runCycle := func() (int, error) {
		total := 0
		if *flagJobs {
			n, err := jobProc.RunOnce(ctx)
			total += n
			if err != nil {
				return total, fmt.Errorf("assessment jobs: %w", err)
			}
		}
		if *flagOutbox {
			if err := outbox.ProcessOnce(ctx); err != nil {
				return total, fmt.Errorf("outbox: %w", err)
			}
		}
		return total, nil
	}

	for {
		n, err := runCycle()
		if err != nil {
			// Satu siklus gagal tidak mematikan worker: log lalu lanjut.
			logger.ErrorContext(ctx, "worker cycle", "error", err, "processed", n)
		} else if n > 0 {
			logger.InfoContext(ctx, "worker cycle done", "processed", n)
		}
		if *flagOnce {
			if err != nil {
				os.Exit(1)
			}
			return
		}
		select {
		case <-ctx.Done():
			logger.Info("worker stopping")
			return
		case <-time.After(*flagInterval):
		}
	}
}
