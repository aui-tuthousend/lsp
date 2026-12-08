package app

import (
	"context"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/cache"
	"lsp/internal/platform/id"
)

// --- Master instrumen asesmen (IA.01..IA.11) ---

// allInstruments mengambil seluruh master instrumen asesmen lewat cache.
func (s *Service) allInstruments(ctx context.Context) ([]domain.AssessmentInstrument, error) {
	result, err := cache.Aside(ctx, s.cache, cacheKeyInstruments, masterCacheTTL, func(ctx context.Context) (domain.InstrumentListResult, error) {
		return s.repo.ListInstruments(ctx, domain.InstrumentListParams{ActiveOnly: false})
	})
	if err != nil {
		return nil, err
	}
	return result.Items, nil
}

func (s *Service) ListInstruments(ctx context.Context, params domain.InstrumentListParams) (domain.InstrumentListResult, error) {
	all, err := s.allInstruments(ctx)
	if err != nil {
		return domain.InstrumentListResult{}, err
	}
	filtered := make([]domain.AssessmentInstrument, 0, len(all))
	for _, m := range all {
		if params.ActiveOnly && !m.IsActive {
			continue
		}
		filtered = append(filtered, m)
	}
	return domain.InstrumentListResult{
		Items: paginate(filtered, params.Limit, params.Offset),
		Total: len(filtered),
	}, nil
}

func (s *Service) GetInstrument(ctx context.Context, id string) (domain.AssessmentInstrument, error) {
	return s.repo.FindInstrumentByID(ctx, id)
}

func (s *Service) CreateInstrument(ctx context.Context, cmd InstrumentCommand) (domain.AssessmentInstrument, error) {
	result, err := s.repo.CreateInstrument(ctx, domain.AssessmentInstrument{
		ID:        id.New(),
		Code:      cmd.Code,
		Name:      cmd.Name,
		SortOrder: cmd.SortOrder,
		IsActive:  cmd.IsActive,
	})
	if err != nil {
		return domain.AssessmentInstrument{}, err
	}
	s.cache.Del(ctx, cacheKeyInstruments)
	return result, nil
}

func (s *Service) PatchInstrument(ctx context.Context, id string, cmd InstrumentPatchCommand) (domain.AssessmentInstrument, error) {
	result, err := s.repo.PatchInstrument(ctx, domain.InstrumentPatch{
		ID:        id,
		Code:      cmd.Code,
		Name:      cmd.Name,
		SortOrder: cmd.SortOrder,
		IsActive:  cmd.IsActive,
	})
	if err != nil {
		return domain.AssessmentInstrument{}, err
	}
	s.cache.Del(ctx, cacheKeyInstruments)
	return result, nil
}

func (s *Service) DeleteInstrument(ctx context.Context, id string) error {
	if err := s.repo.DeleteInstrument(ctx, id); err != nil {
		return err
	}
	s.cache.Del(ctx, cacheKeyInstruments)
	return nil
}

// --- Master potensi asesi ---

// allPotentials mengambil seluruh master potensi asesi lewat cache.
func (s *Service) allPotentials(ctx context.Context) ([]domain.AsesiPotential, error) {
	result, err := cache.Aside(ctx, s.cache, cacheKeyPotentials, masterCacheTTL, func(ctx context.Context) (domain.PotentialListResult, error) {
		return s.repo.ListPotentials(ctx, domain.PotentialListParams{ActiveOnly: false})
	})
	if err != nil {
		return nil, err
	}
	return result.Items, nil
}

func (s *Service) ListPotentials(ctx context.Context, params domain.PotentialListParams) (domain.PotentialListResult, error) {
	all, err := s.allPotentials(ctx)
	if err != nil {
		return domain.PotentialListResult{}, err
	}
	filtered := make([]domain.AsesiPotential, 0, len(all))
	for _, m := range all {
		if params.ActiveOnly && !m.IsActive {
			continue
		}
		filtered = append(filtered, m)
	}
	return domain.PotentialListResult{
		Items: paginate(filtered, params.Limit, params.Offset),
		Total: len(filtered),
	}, nil
}

func (s *Service) GetPotential(ctx context.Context, id string) (domain.AsesiPotential, error) {
	return s.repo.FindPotentialByID(ctx, id)
}

func (s *Service) CreatePotential(ctx context.Context, cmd PotentialCommand) (domain.AsesiPotential, error) {
	result, err := s.repo.CreatePotential(ctx, domain.AsesiPotential{
		ID:            id.New(),
		Code:          cmd.Code,
		Label:         cmd.Label,
		SortOrder:     cmd.SortOrder,
		IsActive:      cmd.IsActive,
		InstrumentIDs: cmd.InstrumentIDs,
	})
	if err != nil {
		return domain.AsesiPotential{}, err
	}
	s.cache.Del(ctx, cacheKeyPotentials)
	return result, nil
}

func (s *Service) PatchPotential(ctx context.Context, id string, cmd PotentialPatchCommand) (domain.AsesiPotential, error) {
	result, err := s.repo.PatchPotential(ctx, domain.PotentialPatch{
		ID:            id,
		Code:          cmd.Code,
		Label:         cmd.Label,
		SortOrder:     cmd.SortOrder,
		IsActive:      cmd.IsActive,
		InstrumentIDs: cmd.InstrumentIDs,
	})
	if err != nil {
		return domain.AsesiPotential{}, err
	}
	s.cache.Del(ctx, cacheKeyPotentials)
	return result, nil
}

func (s *Service) DeletePotential(ctx context.Context, id string) error {
	if err := s.repo.DeletePotential(ctx, id); err != nil {
		return err
	}
	s.cache.Del(ctx, cacheKeyPotentials)
	return nil
}

// --- Potensi asesi pada permohonan (dipilih asesor) ---

// ApplicationPotentials mengambil potensi asesi terpilih untuk sebuah permohonan
// + master potensi aktif (untuk dipilih).
func (s *Service) ApplicationPotentials(ctx context.Context, applicationID string) (domain.ApplicationPotentialDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.ApplicationPotentialDetail{}, err
	}
	selected, err := s.repo.ListApplicationPotentialIDs(ctx, applicationID)
	if err != nil {
		return domain.ApplicationPotentialDetail{}, err
	}
	all, err := s.allPotentials(ctx)
	if err != nil {
		return domain.ApplicationPotentialDetail{}, err
	}
	available := make([]domain.AsesiPotential, 0, len(all))
	for _, p := range all {
		if p.IsActive {
			available = append(available, p)
		}
	}
	return domain.ApplicationPotentialDetail{
		Application:          applicationInfo(appCtx),
		SelectedPotentialIDs: selected,
		AvailablePotentials:  available,
	}, nil
}

// SaveApplicationPotentials menggantikan pilihan potensi asesi pada permohonan (asesor).
func (s *Service) SaveApplicationPotentials(ctx context.Context, applicationID string, potentialIDs []string) (domain.ApplicationPotentialDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.ApplicationPotentialDetail{}, err
	}
	if err := s.repo.ReplaceApplicationPotentials(ctx, applicationID, potentialIDs); err != nil {
		return domain.ApplicationPotentialDetail{}, err
	}
	// Pilihan potensi disimpan oleh asesor; beri tahu pihak lawan (asesi).
	saver := ""
	if appCtx.AsesorID != nil {
		saver = *appCtx.AsesorID
	}
	s.publishFormSaved(ctx, appCtx, applicationID, "potensi_asesi", saver)
	return s.ApplicationPotentials(ctx, applicationID)
}

// --- Command types ---

type InstrumentCommand struct {
	Code      string
	Name      string
	SortOrder int
	IsActive  bool
}

type InstrumentPatchCommand struct {
	Code      *string
	Name      *string
	SortOrder *int
	IsActive  *bool
}

type PotentialCommand struct {
	Code          string
	Label         string
	SortOrder     int
	IsActive      bool
	InstrumentIDs []string
}

type PotentialPatchCommand struct {
	Code          *string
	Label         *string
	SortOrder     *int
	IsActive      *bool
	InstrumentIDs *[]string
}
