// Package worker menjalankan pipeline asesmen jarak jauh di luar HTTP handler.
//
// Kenapa bukan di handler: analisis satu video memakan ~90 detik (MediaPipe +
// LSTM 30 fps). Menjalankannya di handler akan menahan koneksi dan memicu
// timeout middleware 30 detik. Jadi: handler hanya menulis job PENDING.
package worker

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"time"

	raaapp "lsp/internal/features/asesmenjarakjauh/app"
	raadomain "lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/storage"
)

// JobProcessor memproses antrean job asesmen jarak jauh.
type JobProcessor struct {
	service *raaapp.Service
	storage storage.ObjectStorage
	logger  *slog.Logger
	http    *http.Client
}

func NewJobProcessor(service *raaapp.Service, objStorage storage.ObjectStorage, logger *slog.Logger) *JobProcessor {
	return &JobProcessor{
		service: service,
		storage: objStorage,
		logger:  logger,
		http:    &http.Client{Timeout: 10 * time.Minute},
	}
}

// RunOnce memproses sampai antrean kosong. Mengembalikan jumlah job yang selesai.
func (p *JobProcessor) RunOnce(ctx context.Context) (int, error) {
	processed := 0
	for {
		select {
		case <-ctx.Done():
			return processed, ctx.Err()
		default:
		}

		job, err := p.service.ClaimPendingJob(ctx)
		if err != nil {
			return processed, fmt.Errorf("claim pending job: %w", err)
		}
		if job == nil {
			return processed, nil // antrean kosong
		}

		if err := p.process(ctx, *job); err != nil {
			// Job ditandai FAILED di sini untuk kegagalan sebelum analyzer
			// (unduh R2, storage tidak siap); ProcessClaimedJob menangani
			// kegagalan analyzer sendiri. Satu video rusak tidak boleh
			// memblokir antrean.
			_ = p.service.FailJob(ctx, job.ID, err)
			p.logger.ErrorContext(ctx, "process remote assessment job",
				"job_id", job.ID, "error", err)
		}
		processed++
	}
}

func (p *JobProcessor) process(ctx context.Context, job raadomain.Job) error {
	if p.storage == nil {
		return fmt.Errorf("object storage is not configured")
	}

	videoBytes, err := p.download(ctx, job.ObjectKey)
	if err != nil {
		return fmt.Errorf("download video: %w", err)
	}

	var batasBytes []byte
	if job.BatasObjectKey != nil && *job.BatasObjectKey != "" {
		batasBytes, err = p.download(ctx, *job.BatasObjectKey)
		if err != nil {
			return fmt.Errorf("download batas csv: %w", err)
		}
	}

	return p.service.ProcessClaimedJob(ctx, job, videoBytes, batasBytes)
}

// download mengambil objek R2 lewat presigned GET. Memakai port storage agar
// kredensial R2 tidak bocor ke paket lain.
func (p *JobProcessor) download(ctx context.Context, objectKey string) ([]byte, error) {
	url, err := p.storage.PresignedGetURL(ctx, objectKey, 15*time.Minute)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	res, err := p.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("storage status %d", res.StatusCode)
	}
	return io.ReadAll(io.LimitReader(res.Body, 512<<20))
}
