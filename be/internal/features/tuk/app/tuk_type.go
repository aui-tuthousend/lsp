package app

import (
	"context"

	"lsp/internal/features/tuk/domain"
	"lsp/internal/platform/id"
)

type CreateTukTypeCommand struct {
	Code     string
	Label    string
	IsActive *bool
}

type PatchTukTypeCommand struct {
	ID       string
	Code     *string
	Label    *string
	IsActive *bool
}

func (s *Service) CreateTukType(ctx context.Context, cmd CreateTukTypeCommand) (domain.TukType, error) {
	isActive := true
	if cmd.IsActive != nil {
		isActive = *cmd.IsActive
	}
	tukType := domain.TukType{
		ID:       id.New(),
		Code:     cmd.Code,
		Label:    cmd.Label,
		IsActive: isActive,
	}
	if err := s.repo.CreateTukType(ctx, tukType); err != nil {
		return domain.TukType{}, err
	}
	return s.repo.FindTukTypeByID(ctx, tukType.ID)
}

func (s *Service) PatchTukType(ctx context.Context, cmd PatchTukTypeCommand) (domain.TukType, error) {
	return s.repo.PatchTukType(ctx, domain.TukTypePatch{
		ID:       cmd.ID,
		Code:     cmd.Code,
		Label:    cmd.Label,
		IsActive: cmd.IsActive,
	})
}

func (s *Service) GetTukType(ctx context.Context, id string) (domain.TukType, error) {
	return s.repo.FindTukTypeByID(ctx, id)
}

func (s *Service) ListTukTypes(ctx context.Context, activeOnly bool, limit, offset int) (domain.TukTypeListResult, error) {
	return s.repo.ListTukTypes(ctx, domain.TukTypeListParams{ActiveOnly: activeOnly, Limit: limit, Offset: offset})
}

func (s *Service) DeleteTukType(ctx context.Context, id string) error {
	return s.repo.DeleteTukType(ctx, id)
}
