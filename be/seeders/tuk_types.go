package seeders

import (
	"context"
	"log/slog"

	"github.com/jackc/pgx/v5/pgxpool"

	idgen "lsp/internal/platform/id"
)

// SeedTukTypes memastikan master jenis TUK tersedia. Idempoten.
func SeedTukTypes(ctx context.Context, pool *pgxpool.Pool) (int, error) {
	created := 0
	for _, s := range tukTypeSeeds {
		isNew, err := ensureTukType(ctx, pool, s)
		if err != nil {
			return created, err
		}
		if isNew {
			created++
			slog.Info("jenis TUK dibuat", "code", s.Code)
		} else {
			slog.Info("jenis TUK sudah ada, dilewati", "code", s.Code)
		}
	}
	return created, nil
}

// ensureTukType membuat tuk_types bila code belum ada.
func ensureTukType(ctx context.Context, pool *pgxpool.Pool, s tukTypeSeed) (bool, error) {
	tag, err := pool.Exec(ctx,
		`INSERT INTO tuk_types (id, code, label) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
		idgen.New(), s.Code, s.Label)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}
