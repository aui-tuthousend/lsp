package app

import (
	"context"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/id"
)

// --- Master instrumen asesmen (IA.01..IA.11) ---

func (s *Service) ListInstruments(ctx context.Context, params domain.InstrumentListParams) (domain.InstrumentListResult, error) {
	return s.repo.ListInstruments(ctx, params)
}

func (s *Service) GetInstrument(ctx context.Context, id string) (domain.AssessmentInstrument, error) {
	return s.repo.FindInstrumentByID(ctx, id)
}

func (s *Service) CreateInstrument(ctx context.Context, cmd InstrumentCommand) (domain.AssessmentInstrument, error) {
	return s.repo.CreateInstrument(ctx, domain.AssessmentInstrument{
		ID:        id.New(),
		Code:      cmd.Code,
		Name:      cmd.Name,
		SortOrder: cmd.SortOrder,
		IsActive:  cmd.IsActive,
	})
}

func (s *Service) PatchInstrument(ctx context.Context, id string, cmd InstrumentPatchCommand) (domain.AssessmentInstrument, error) {
	return s.repo.PatchInstrument(ctx, domain.InstrumentPatch{
		ID:        id,
		Code:      cmd.Code,
		Name:      cmd.Name,
		SortOrder: cmd.SortOrder,
		IsActive:  cmd.IsActive,
	})
}

func (s *Service) DeleteInstrument(ctx context.Context, id string) error {
	return s.repo.DeleteInstrument(ctx, id)
}

// --- Master potensi asesi ---

func (s *Service) ListPotentials(ctx context.Context, params domain.PotentialListParams) (domain.PotentialListResult, error) {
	return s.repo.ListPotentials(ctx, params)
}

func (s *Service) GetPotential(ctx context.Context, id string) (domain.AsesiPotential, error) {
	return s.repo.FindPotentialByID(ctx, id)
}

func (s *Service) CreatePotential(ctx context.Context, cmd PotentialCommand) (domain.AsesiPotential, error) {
	return s.repo.CreatePotential(ctx, domain.AsesiPotential{
		ID:            id.New(),
		Code:          cmd.Code,
		Label:         cmd.Label,
		SortOrder:     cmd.SortOrder,
		IsActive:      cmd.IsActive,
		InstrumentIDs: cmd.InstrumentIDs,
	})
}

func (s *Service) PatchPotential(ctx context.Context, id string, cmd PotentialPatchCommand) (domain.AsesiPotential, error) {
	return s.repo.PatchPotential(ctx, domain.PotentialPatch{
		ID:            id,
		Code:          cmd.Code,
		Label:         cmd.Label,
		SortOrder:     cmd.SortOrder,
		IsActive:      cmd.IsActive,
		InstrumentIDs: cmd.InstrumentIDs,
	})
}

func (s *Service) DeletePotential(ctx context.Context, id string) error {
	return s.repo.DeletePotential(ctx, id)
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
	available, err := s.repo.ListPotentials(ctx, domain.PotentialListParams{ActiveOnly: true})
	if err != nil {
		return domain.ApplicationPotentialDetail{}, err
	}
	return domain.ApplicationPotentialDetail{
		Application:          applicationInfo(appCtx),
		SelectedPotentialIDs: selected,
		AvailablePotentials:  available.Items,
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
