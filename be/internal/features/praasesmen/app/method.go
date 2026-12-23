package app

import (
	"context"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/cache"
	"lsp/internal/platform/id"
)

// --- Master metode asesmen (FR.MAPA.01) ---

// allMethods mengambil seluruh master metode asesmen lewat cache.
func (s *Service) allMethods(ctx context.Context) ([]domain.AssessmentMethod, error) {
	result, err := cache.Aside(ctx, s.cache, cacheKeyMethods, masterCacheTTL, func(ctx context.Context) (domain.MethodListResult, error) {
		return s.repo.ListMethods(ctx, domain.MethodListParams{ActiveOnly: false})
	})
	if err != nil {
		return nil, err
	}
	return result.Items, nil
}

// activeMethods mengambil master metode asesmen yang aktif (untuk dipilih di
// form pra-asesmen: FR.AK.01, FR.AK.02, FR.MAPA.01).
func (s *Service) activeMethods(ctx context.Context) ([]domain.AssessmentMethod, error) {
	all, err := s.allMethods(ctx)
	if err != nil {
		return nil, err
	}
	active := make([]domain.AssessmentMethod, 0, len(all))
	for _, m := range all {
		if m.IsActive {
			active = append(active, m)
		}
	}
	return active, nil
}

func (s *Service) ListMethods(ctx context.Context, params domain.MethodListParams) (domain.MethodListResult, error) {
	all, err := s.allMethods(ctx)
	if err != nil {
		return domain.MethodListResult{}, err
	}
	filtered := make([]domain.AssessmentMethod, 0, len(all))
	for _, m := range all {
		if params.ActiveOnly && !m.IsActive {
			continue
		}
		if params.MukID != "" && (m.MukID == nil || *m.MukID != params.MukID) {
			continue
		}
		filtered = append(filtered, m)
	}
	return domain.MethodListResult{
		Items: paginate(filtered, params.Limit, params.Offset),
		Total: len(filtered),
	}, nil
}

func (s *Service) GetMethod(ctx context.Context, id string) (domain.AssessmentMethod, error) {
	return s.repo.FindMethodByID(ctx, id)
}

func (s *Service) CreateMethod(ctx context.Context, cmd MethodCommand) (domain.AssessmentMethod, error) {
	result, err := s.repo.CreateMethod(ctx, domain.AssessmentMethod{
		ID:            id.New(),
		Code:          cmd.Code,
		Name:          cmd.Name,
		SortOrder:     cmd.SortOrder,
		IsActive:      cmd.IsActive,
		MukID:         cmd.MukID,
		InstrumentIDs: cmd.InstrumentIDs,
	})
	if err != nil {
		return domain.AssessmentMethod{}, err
	}
	s.cache.Del(ctx, cacheKeyMethods)
	return result, nil
}

func (s *Service) PatchMethod(ctx context.Context, id string, cmd MethodPatchCommand) (domain.AssessmentMethod, error) {
	result, err := s.repo.PatchMethod(ctx, domain.MethodPatch{
		ID:            id,
		Code:          cmd.Code,
		Name:          cmd.Name,
		SortOrder:     cmd.SortOrder,
		IsActive:      cmd.IsActive,
		MukID:         cmd.MukID,
		InstrumentIDs: cmd.InstrumentIDs,
	})
	if err != nil {
		return domain.AssessmentMethod{}, err
	}
	s.cache.Del(ctx, cacheKeyMethods)
	return result, nil
}

func (s *Service) DeleteMethod(ctx context.Context, id string) error {
	if err := s.repo.DeleteMethod(ctx, id); err != nil {
		return err
	}
	s.cache.Del(ctx, cacheKeyMethods)
	return nil
}

// --- Command types ---

type MethodCommand struct {
	Code          string
	Name          string
	SortOrder     int
	IsActive      bool
	MukID         *string
	InstrumentIDs []string
}

type MethodPatchCommand struct {
	Code          *string
	Name          *string
	SortOrder     *int
	IsActive      *bool
	MukID         *string
	InstrumentIDs *[]string
}
