package app

import (
	"context"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/cache"
	"lsp/internal/platform/id"
)

// --- Master MUK (Materi Uji Kompetensi) ---

// allMUKs mengambil seluruh master MUK lewat cache.
func (s *Service) allMUKs(ctx context.Context) ([]domain.MUK, error) {
	result, err := cache.Aside(ctx, s.cache, cacheKeyMUKs, masterCacheTTL, func(ctx context.Context) (domain.MUKListResult, error) {
		return s.repo.ListMUKs(ctx, domain.MUKListParams{ActiveOnly: false})
	})
	if err != nil {
		return nil, err
	}
	return result.Items, nil
}

func (s *Service) ListMUKs(ctx context.Context, params domain.MUKListParams) (domain.MUKListResult, error) {
	all, err := s.allMUKs(ctx)
	if err != nil {
		return domain.MUKListResult{}, err
	}
	filtered := make([]domain.MUK, 0, len(all))
	for _, m := range all {
		if params.ActiveOnly && !m.IsActive {
			continue
		}
		filtered = append(filtered, m)
	}
	return domain.MUKListResult{
		Items: paginate(filtered, params.Limit, params.Offset),
		Total: len(filtered),
	}, nil
}

func (s *Service) GetMUK(ctx context.Context, id string) (domain.MUK, error) {
	return s.repo.FindMUKByID(ctx, id)
}

func (s *Service) CreateMUK(ctx context.Context, cmd MUKCommand) (domain.MUK, error) {
	result, err := s.repo.CreateMUK(ctx, domain.MUK{
		ID:       id.New(),
		Code:     cmd.Code,
		IsActive: cmd.IsActive,
	})
	if err != nil {
		return domain.MUK{}, err
	}
	s.cache.Del(ctx, cacheKeyMUKs)
	return result, nil
}

func (s *Service) PatchMUK(ctx context.Context, id string, cmd MUKPatchCommand) (domain.MUK, error) {
	result, err := s.repo.PatchMUK(ctx, domain.MUKPatch{
		ID:       id,
		Code:     cmd.Code,
		IsActive: cmd.IsActive,
	})
	if err != nil {
		return domain.MUK{}, err
	}
	s.cache.Del(ctx, cacheKeyMUKs)
	return result, nil
}

func (s *Service) DeleteMUK(ctx context.Context, id string) error {
	if err := s.repo.DeleteMUK(ctx, id); err != nil {
		return err
	}
	// Penghapusan MUK mengosongkan muk_id pada metode yang memakainya (FK
	// ON DELETE SET NULL), jadi cache metode ikut disegarkan.
	s.cache.Del(ctx, cacheKeyMUKs, cacheKeyMethods)
	return nil
}

// --- Command types ---

type MUKCommand struct {
	Code     string
	IsActive bool
}

type MUKPatchCommand struct {
	Code     *string
	IsActive *bool
}
