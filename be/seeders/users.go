package seeders

import (
	"context"
	"errors"
	"log/slog"

	"github.com/jackc/pgx/v5/pgxpool"

	usersdomain "lsp/internal/features/users/domain"
)

// SeedUsers memastikan user contoh untuk setiap role tersedia. Untuk role asesi
// dibuat juga asesi_profiles (field wajib), dan untuk asesor dibuat
// asesor_profiles (field wajib). Idempoten.
func SeedUsers(ctx context.Context, pool *pgxpool.Pool, roleIDs map[usersdomain.Role]string) (users int, asesiProfiles int, asesorProfiles int, err error) {
	for _, s := range userSeeds {
		roleID, ok := roleIDs[s.Role]
		if !ok {
			return users, asesiProfiles, asesorProfiles, errors.New("role id tidak ditemukan untuk " + string(s.Role))
		}

		userID, isNew, uErr := ensureUser(ctx, pool, roleID, s)
		if uErr != nil {
			return users, asesiProfiles, asesorProfiles, uErr
		}
		if isNew {
			users++
			slog.Info("user dibuat", "email", s.Email, "role", s.Role, "id", userID)
		} else {
			slog.Info("user sudah ada, dilewati", "email", s.Email, "role", s.Role)
		}

		switch s.Role {
		case usersdomain.RoleAsesi:
			if s.AsesiProfile == nil {
				continue
			}
			created, pErr := ensureAsesiProfile(ctx, pool, userID, *s.AsesiProfile)
			if pErr != nil {
				return users, asesiProfiles, asesorProfiles, pErr
			}
			if created {
				asesiProfiles++
				slog.Info("profil asesi dibuat", "user_id", userID)
			}
		case usersdomain.RoleAsesor:
			created, pErr := ensureAsesorProfile(ctx, pool, userID)
			if pErr != nil {
				return users, asesiProfiles, asesorProfiles, pErr
			}
			if created {
				asesorProfiles++
				slog.Info("profil asesor dibuat", "user_id", userID)
			}
		}
	}
	return users, asesiProfiles, asesorProfiles, nil
}
