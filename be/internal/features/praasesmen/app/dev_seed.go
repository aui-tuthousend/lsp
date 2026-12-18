package app

import (
	"context"
	"errors"
	"time"

	"lsp/internal/features/praasesmen/domain"
)

// SeedDevDrafts membuat draf pra-asesmen awal (potensi asesi, FR.AK.07, FR.AK.01,
// FR.MAPA.01) atas nama asesor untuk keperluan development. Hanya membuat draf —
// tidak mengajukan/menandatangani. Potensi asesi dipilih dari master aktif
// pertama bila permohonan belum punya potensi.
func (s *Service) SeedDevDrafts(ctx context.Context, applicationID, asesorID string) error {
	if err := s.seedDevPotential(ctx, applicationID); err != nil {
		return err
	}

	// Draf FR.AK.07 (ceklist penyesuaian wajar).
	hasLimitation := false
	if _, err := s.SaveDraft(ctx, SaveDraftCommand{
		ApplicationID: applicationID,
		PreparedBy:    asesorID,
		HasLimitation: &hasLimitation,
	}); err != nil {
		return err
	}

	// Draf FR.AK.01 (persetujuan asesmen).
	implementationDate := time.Now().UTC().AddDate(0, 0, 1)
	implementationTime := "09:00"
	if _, err := s.SaveAgreementDraft(ctx, SaveAgreementCommand{
		ApplicationID:      applicationID,
		PreparedBy:         asesorID,
		ImplementationDate: &implementationDate,
		ImplementationTime: &implementationTime,
	}); err != nil {
		return err
	}

	// Draf FR.MAPA.01 (rencana asesmen). Pembacaan ulang detail MAPA bergating
	// pada FR.AK.01 yang sudah ditandatangani kedua pihak; karena di sini hanya
	// membuat draf (belum ttd), error ErrStepLocked dari pembacaan ulang
	// ditoleransi — draf sudah tersimpan sebelum error tsb dikembalikan.
	if _, err := s.SavePlanDraft(ctx, SavePlanCommand{
		ApplicationID: applicationID,
		PreparedBy:    asesorID,
	}); err != nil && !errors.Is(err, domain.ErrStepLocked) {
		return err
	}
	return nil
}

// seedDevPotential memilih potensi asesi aktif pertama bila permohonan belum
// punya potensi terpilih.
func (s *Service) seedDevPotential(ctx context.Context, applicationID string) error {
	existing, err := s.repo.ListApplicationPotentialIDs(ctx, applicationID)
	if err != nil {
		return err
	}
	if len(existing) > 0 {
		return nil
	}
	result, err := s.ListPotentials(ctx, domain.PotentialListParams{ActiveOnly: true, Limit: 1})
	if err != nil {
		return err
	}
	if len(result.Items) == 0 {
		return nil
	}
	_, err = s.SaveApplicationPotentials(ctx, applicationID, []string{result.Items[0].ID})
	return err
}
