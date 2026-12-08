package app

import (
	"context"

	"lsp/internal/features/praasesmen/domain"
)

// --- FR.MAPA.02: Peta Instrumen Asesmen (instance hub) ---

// ApplicationInstrumentDetail mengambil agregat MAPA.02: konteks permohonan,
// baris peta, master instrumen aktif, dan unit skema (untuk dipilih).
func (s *Service) ApplicationInstrumentDetail(ctx context.Context, applicationID string) (domain.ApplicationInstrumentDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.ApplicationInstrumentDetail{}, err
	}
	entries, err := s.repo.ListApplicationInstruments(ctx, applicationID)
	if err != nil {
		return domain.ApplicationInstrumentDetail{}, err
	}
	allInstruments, err := s.allInstruments(ctx)
	if err != nil {
		return domain.ApplicationInstrumentDetail{}, err
	}
	instruments := make([]domain.AssessmentInstrument, 0, len(allInstruments))
	for _, m := range allInstruments {
		if m.IsActive {
			instruments = append(instruments, m)
		}
	}
	units, err := s.repo.ListSchemaUnits(ctx, appCtx.SchemaID)
	if err != nil {
		return domain.ApplicationInstrumentDetail{}, err
	}
	return domain.ApplicationInstrumentDetail{
		Application:          applicationInfo(appCtx),
		Entries:              entries,
		AvailableInstruments: instruments,
		Units:                units,
	}, nil
}

// SaveApplicationInstruments menggantikan seluruh baris peta instrumen (asesor).
func (s *Service) SaveApplicationInstruments(ctx context.Context, applicationID string, entries []domain.ApplicationInstrumentEntry) (domain.ApplicationInstrumentDetail, error) {
	if err := s.repo.ReplaceApplicationInstruments(ctx, applicationID, entries); err != nil {
		return domain.ApplicationInstrumentDetail{}, err
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.ApplicationInstrumentDetail{}, err
	}
	// Peta instrumen disimpan oleh asesor; beri tahu pihak lawan (asesi).
	saver := ""
	if appCtx.AsesorID != nil {
		saver = *appCtx.AsesorID
	}
	s.publishFormSaved(ctx, appCtx, applicationID, "peta_instrumen", saver)
	return s.ApplicationInstrumentDetail(ctx, applicationID)
}
