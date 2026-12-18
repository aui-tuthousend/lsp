package app

import (
	"context"

	"lsp/internal/features/apl01/domain"
)

// DevListAsesi mengembalikan user ber-role asesi untuk dropdown generator dev.
func (s *Service) DevListAsesi(ctx context.Context) ([]domain.DevUserOption, error) {
	return s.repo.ListAsesiUsers(ctx)
}

// DevListAsesorByTuk mengembalikan user asesor yang terafiliasi sebuah TUK untuk
// dropdown generator dev.
func (s *Service) DevListAsesorByTuk(ctx context.Context, tukID string) ([]domain.DevUserOption, error) {
	return s.repo.ListAsesorUsersByTuk(ctx, tukID)
}
