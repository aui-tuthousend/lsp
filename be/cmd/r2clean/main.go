package main

import (
	"context"
	"log/slog"
	"os"

	appconfig "lsp/internal/platform/config"
	"lsp/internal/platform/storage"
)

// Runner utilitas: menghapus SELURUH objek di bucket R2.
//
//	Lokal : set -a; . be/.env; set +a; go -C be run ./cmd/r2clean/main.go --yes
//	Make  : make r2-clean CONFIRM=yes
//
// Membutuhkan env: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET.
// Flag --yes wajib agar tidak terhapus tanpa sengaja.
func main() {
	if len(os.Args) < 2 || os.Args[1] != "--yes" {
		slog.Error("operasi ini menghapus SEMUA objek di bucket R2; jalankan dengan flag --yes untuk konfirmasi")
		os.Exit(1)
	}

	ctx := context.Background()
	cfg := appconfig.Config{
		R2AccountID:       os.Getenv("R2_ACCOUNT_ID"),
		R2AccessKeyID:     os.Getenv("R2_ACCESS_KEY_ID"),
		R2SecretAccessKey: os.Getenv("R2_SECRET_ACCESS_KEY"),
		R2Bucket:          os.Getenv("R2_BUCKET"),
		R2Region:          region(),
	}

	store, err := storage.NewS3Storage(ctx, cfg)
	if err != nil {
		slog.Error("init R2 storage", "error", err)
		os.Exit(1)
	}

	deleted, err := store.DeleteAll(ctx)
	if err != nil {
		slog.Error("hapus objek R2", "error", err)
		os.Exit(1)
	}

	slog.Info("selesai: semua objek R2 dihapus", "bucket", cfg.R2Bucket, "jumlah", deleted)
}

func region() string {
	if r := os.Getenv("R2_REGION"); r != "" {
		return r
	}
	return "auto"
}
