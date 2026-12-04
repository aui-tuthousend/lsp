package seeders

import (
	"context"
	"log/slog"

	"github.com/jackc/pgx/v5/pgxpool"
)

// SeedDocumentTypes memastikan master jenis dokumen tersedia. Idempoten.
func SeedDocumentTypes(ctx context.Context, pool *pgxpool.Pool) (int, error) {
	created := 0
	for _, s := range documentTypeSeeds {
		isNew, err := ensureDocumentType(ctx, pool, s)
		if err != nil {
			return created, err
		}
		if isNew {
			created++
			slog.Info("document type dibuat", "code", s.Code)
		} else {
			slog.Info("document type sudah ada, dilewati", "code", s.Code)
		}
	}
	return created, nil
}
