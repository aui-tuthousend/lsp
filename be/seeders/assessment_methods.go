package seeders

import (
	"context"
	"log/slog"

	"github.com/jackc/pgx/v5/pgxpool"

	idgen "lsp/internal/platform/id"
)

// SeedAssessmentMethods memastikan master metode asesmen tersedia. Idempoten.
func SeedAssessmentMethods(ctx context.Context, pool *pgxpool.Pool) (int, error) {
	created := 0
	for _, s := range assessmentMethodSeeds {
		isNew, err := ensureAssessmentMethod(ctx, pool, s)
		if err != nil {
			return created, err
		}
		if isNew {
			created++
			slog.Info("assessment method dibuat", "code", s.Code)
		} else {
			slog.Info("assessment method sudah ada, dilewati", "code", s.Code)
		}
	}
	return created, nil
}

// ensureAssessmentMethod membuat assessment_methods bila code belum ada.
func ensureAssessmentMethod(ctx context.Context, pool *pgxpool.Pool, s assessmentMethodSeed) (bool, error) {
	tag, err := pool.Exec(ctx,
		`INSERT INTO assessment_methods (id, code, name) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
		idgen.New(), s.Code, s.Name)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}
