package app

import (
	"context"
	"errors"
	"time"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/id"
)

// --- FR.MAPA.01: Merencanakan Aktivitas dan Proses Asesmen ---

// PlanDetail mengambil agregat rencana asesmen: konteks permohonan, header (bila
// ada), baris unit, dan daftar unit skema untuk dipilih.
func (s *Service) PlanDetail(ctx context.Context, applicationID, userID string) (domain.PlanDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.PlanDetail{}, err
	}

	// Gating: asesor hanya bisa membuka step ini (MAPA) setelah step sebelumnya
	// (FR.AK.01 persetujuan) selesai ditandatangani kedua pihak.
	isAsesor := appCtx.AsesorID != nil && *appCtx.AsesorID == userID
	if isAsesor {
		agreementDone, err := s.stepFullySigned(ctx, applicationID, domain.SignatureEntityAgreement)
		if err != nil {
			return domain.PlanDetail{}, err
		}
		if !agreementDone {
			return domain.PlanDetail{}, domain.ErrStepLocked
		}
	}

	schemaUnits, err := s.repo.ListSchemaUnits(ctx, appCtx.SchemaID)
	if err != nil {
		return domain.PlanDetail{}, err
	}

	allInstruments, err := s.allInstruments(ctx)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	instruments := make([]domain.AssessmentInstrument, 0, len(allInstruments))
	for _, m := range allInstruments {
		if m.IsActive {
			instruments = append(instruments, m)
		}
	}

	methods, err := s.activeMethods(ctx)
	if err != nil {
		return domain.PlanDetail{}, err
	}

	var form *domain.AssessmentPlan
	units := make([]domain.AssessmentPlanUnit, 0)
	existing, err := s.repo.FindPlanByApplicationID(ctx, applicationID)
	switch {
	case err == nil:
		form = &existing
		units, err = s.repo.ListPlanUnits(ctx, existing.ID)
		if err != nil {
			return domain.PlanDetail{}, err
		}
	case errors.Is(err, domain.ErrNotFound):
		// Draf belum dibuat: bikin baris default dari rumus potensi (FR.AK.07)
		// ∪ bukti (FR.AK.01) ∩ metode terdaftar tiap unit untuk kombinasi
		// (potensi asesi terpilih, jenis TUK permohonan).
		potentialID, tukTypeID, err := s.applicationScope(ctx, applicationID, appCtx)
		if err != nil {
			return domain.PlanDetail{}, err
		}
		units, err = s.generatePlanUnits(ctx, applicationID, appCtx.SchemaID, potentialID, tukTypeID, schemaUnits)
		if err != nil {
			return domain.PlanDetail{}, err
		}
	default:
		return domain.PlanDetail{}, err
	}

	// QR yang sudah terbit disertakan (tanpa efek samping); token asesor terbit
	// saat SubmitPlan, token asesi terbit setelah asesor menandatangani.
	signatures, err := s.stepSignatureStatus(ctx, applicationID, domain.SignatureEntityPlan)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	signatures = maskSignatureTokens(signatures, appCtx, userID)

	locked := form != nil && (form.Status != domain.StatusDraft || form.SubmittedAt != nil)
	return domain.PlanDetail{
		Application:          applicationInfo(appCtx),
		Form:                 form,
		Units:                units,
		SchemaUnits:          schemaUnits,
		AvailableInstruments: instruments,
		AvailableMethods:     methods,
		Locked:               locked,
		Signatures:           signatures,
	}, nil
}

// SavePlanDraft menyimpan draf rencana asesmen (asesor): header + baris unit.
// Metode per unit dikunci dari pemetaan admin; hanya instrumen & bukti yang
// diambil dari input asesor.
func (s *Service) SavePlanDraft(ctx context.Context, cmd SavePlanCommand) (domain.PlanDetail, error) {
	existing, err := s.repo.FindPlanByApplicationID(ctx, cmd.ApplicationID)
	switch {
	case err == nil:
		if existing.Status != domain.StatusDraft || existing.SubmittedAt != nil {
			return domain.PlanDetail{}, domain.ErrNotDraft
		}
	case errors.Is(err, domain.ErrNotFound):
	default:
		return domain.PlanDetail{}, err
	}

	appCtx, err := s.repo.FindApplicationContext(ctx, cmd.ApplicationID)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	units, err := s.buildPlanUnits(ctx, appCtx, cmd.ApplicationID, cmd.Units)
	if err != nil {
		return domain.PlanDetail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		plan, err := s.repo.UpsertPlan(txCtx, domain.AssessmentPlan{
			ID:            id.New(),
			ApplicationID: cmd.ApplicationID,
			Code:          newPlanCode(),
			PreparedBy:    cmd.PreparedBy,
			Note:          cmd.Note,
		})
		if err != nil {
			return err
		}
		for i := range units {
			units[i].ID = id.New()
			units[i].SortOrder = i
		}
		return s.repo.ReplacePlanUnits(txCtx, plan.ID, units)
	})
	if err != nil {
		return domain.PlanDetail{}, err
	}
	s.publishFormSaved(ctx, appCtx, cmd.ApplicationID, domain.SignatureEntityPlan, cmd.PreparedBy)
	return s.PlanDetail(ctx, cmd.ApplicationID, cmd.PreparedBy)
}

// buildPlanUnits menyusun baris FR.MAPA.01 dari pemetaan admin (unit + metode
// terkunci), mengambil instrumen & bukti dari input asesor (dicocokkan per
// unit+metode). Baris asesor yang tidak ada di pemetaan diabaikan.
func (s *Service) buildPlanUnits(ctx context.Context, appCtx domain.ApplicationContext, applicationID string, input []PlanUnitCommand) ([]domain.AssessmentPlanUnit, error) {
	potentialID, tukTypeID, err := s.applicationScope(ctx, applicationID, appCtx)
	if err != nil {
		return nil, err
	}
	mappings, err := s.repo.ListUnitMethods(ctx, appCtx.SchemaID, potentialID, tukTypeID)
	if err != nil {
		return nil, err
	}
	_, firstInstrument, err := s.planMethodMaps(ctx)
	if err != nil {
		return nil, err
	}

	type unitMethod struct{ unitID, methodID string }
	byKey := make(map[unitMethod]PlanUnitCommand, len(input))
	for _, u := range input {
		byKey[unitMethod{u.CompetencyUnitID, u.AssessmentMethodID}] = u
	}

	units := make([]domain.AssessmentPlanUnit, 0, len(mappings))
	for _, m := range mappings {
		instrumentID := firstInstrument[m.AssessmentMethodID]
		var evidence *string
		if c, ok := byKey[unitMethod{m.CompetencyUnitID, m.AssessmentMethodID}]; ok {
			if c.InstrumentID != nil {
				instrumentID = c.InstrumentID
			}
			evidence = c.Evidence
		}
		units = append(units, domain.AssessmentPlanUnit{
			CompetencyUnitID:   m.CompetencyUnitID,
			AssessmentMethodID: m.AssessmentMethodID,
			InstrumentID:       instrumentID,
			Evidence:           evidence,
		})
	}
	return units, nil
}

// SubmitPlan memvalidasi kelengkapan rencana asesmen, menandainya diajukan (form
// terkunci), lalu menerbitkan token QR asesor. Token QR asesi baru diterbitkan
// setelah asesor menandatangani (lihat VerifyPlanSignature).
func (s *Service) SubmitPlan(ctx context.Context, applicationID, userID string) (domain.PlanDetail, error) {
	plan, err := s.repo.FindPlanByApplicationID(ctx, applicationID)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	if plan.Status != domain.StatusDraft || plan.SubmittedAt != nil {
		return domain.PlanDetail{}, domain.ErrNotDraft
	}
	units, err := s.repo.ListPlanUnits(ctx, plan.ID)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	if len(units) == 0 {
		return domain.PlanDetail{}, domain.ErrIncomplete
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.MarkPlanSubmitted(txCtx, applicationID, time.Now().UTC()); err != nil {
			return err
		}
		_, err := s.issueStepToken(txCtx, applicationID, domain.SignatureEntityPlan, domain.SignatureRoleAsesor)
		return err
	})
	if err != nil {
		return domain.PlanDetail{}, err
	}
	return s.PlanDetail(ctx, applicationID, userID)
}

// VerifyPlanSignature menandai satu QR (asesi/asesor) terpakai; bila keduanya
// sudah menandatangani, FR.MAPA.01 menjadi ACCEPTED.
func (s *Service) VerifyPlanSignature(ctx context.Context, userID, token string, ip, userAgent *string) (domain.PlanDetail, error) {
	signature, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(token))
	if err != nil {
		return domain.PlanDetail{}, err
	}
	if signature.Entity != domain.SignatureEntityPlan {
		return domain.PlanDetail{}, domain.ErrInvalidToken
	}
	if signature.Status != domain.SignatureStatusPending {
		if signature.Status == domain.SignatureStatusUsed {
			return domain.PlanDetail{}, domain.ErrTokenUsed
		}
		return domain.PlanDetail{}, domain.ErrInvalidToken
	}
	now := time.Now().UTC()
	if now.After(signature.ExpiresAt) {
		return domain.PlanDetail{}, domain.ErrInvalidToken
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, signature.ApplicationID)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	if userID != "" && !signatureOwnedBy(signature.Role, appCtx, userID) {
		return domain.PlanDetail{}, domain.ErrInvalidToken
	}
	if err := s.assertSignerOrder(ctx, signature); err != nil {
		return domain.PlanDetail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkSignatureUsed(txCtx, signature.ID, now, ip, userAgent); err != nil {
			return err
		}
		used, err := s.repo.CountUsedSignatures(txCtx, signature.ApplicationID, domain.SignatureEntityPlan)
		if err != nil {
			return err
		}
		if used < 2 {
			// Belum lengkap. Bila penandatangan asesor (urutan pertama) dan asesi
			// belum ttd, terbitkan QR asesi. Bila asesi sudah ttd (revisi
			// pasca-penolakan), lanjut melengkapi tanpa ttd asesi ulang.
			if signature.Role == domain.SignatureRoleAsesor {
				_, err := s.issueStepToken(txCtx, signature.ApplicationID, domain.SignatureEntityPlan, domain.SignatureRoleAsesi)
				return err
			}
			return nil
		}
		if err := s.repo.MarkPlanAccepted(txCtx, signature.ApplicationID, userID); err != nil {
			return err
		}
		return s.approvePreAssessmentIfComplete(txCtx, appCtx, signature.ApplicationID)
	})
	if err != nil {
		return domain.PlanDetail{}, err
	}
	s.publishStepSigned(ctx, appCtx, signature.ApplicationID, domain.SignatureEntityPlan)
	return s.PlanDetail(ctx, signature.ApplicationID, userID)
}

// ListPlans mendaftar rencana asesmen sesuai filter.
func (s *Service) ListPlans(ctx context.Context, params domain.PlanListParams) (domain.PlanListResult, error) {
	return s.repo.ListPlans(ctx, params)
}

// --- Command types ---

type PlanUnitCommand struct {
	CompetencyUnitID   string
	AssessmentMethodID string
	InstrumentID       *string
	Evidence           *string
}

type SavePlanCommand struct {
	ApplicationID string
	PreparedBy    string
	Note          *string
	Units         []PlanUnitCommand
}
