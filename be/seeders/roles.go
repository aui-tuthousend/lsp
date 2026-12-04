package seeders

import (
	"context"
	"log/slog"

	"github.com/jackc/pgx/v5/pgxpool"

	usersdomain "lsp/internal/features/users/domain"
)

// SeedRoles memastikan seluruh master role tersedia dan mengembalikan map
// code -> id role untuk dipakai seeder lain. Idempoten.
func SeedRoles(ctx context.Context, pool *pgxpool.Pool) (map[usersdomain.Role]string, int, error) {
	ids := make(map[usersdomain.Role]string, len(roleSeeds))
	created := 0
	for _, s := range roleSeeds {
		id, isNew, err := ensureRole(ctx, pool, s)
		if err != nil {
			return nil, created, err
		}
		ids[s.Code] = id
		if isNew {
			created++
			slog.Info("role dibuat", "code", s.Code, "id", id)
		} else {
			slog.Info("role sudah ada, dilewati", "code", s.Code)
		}
	}
	return ids, created, nil
}
