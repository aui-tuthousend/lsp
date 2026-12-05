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

	instruments, err := s.repo.ListInstruments(ctx, domain.InstrumentListParams{ActiveOnly: true})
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
		// Draf belum dibuat.
	default:
		return domain.PlanDetail{}, err
	}

	// QR berpasangan yang sudah terbit disertakan (tanpa efek samping);
	// penerbitan token dilakukan lewat EnsurePlanSignatures saat asesor membuka.
	signatures, err := s.stepSignatureStatus(ctx, applicationID, domain.SignatureEntityPlan)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	signatures = maskSignatureTokens(signatures, appCtx, userID)

	locked := form != nil && form.Status != domain.StatusDraft
	return domain.PlanDetail{
		Application:          applicationInfo(appCtx),
		Form:                 form,
		Units:                units,
		SchemaUnits:          schemaUnits,
		AvailableInstruments: instruments.Items,
		Locked:               locked,
		Signatures:           signatures,
	}, nil
}

// EnsurePlanSignatures menerbitkan (secara idempoten) token QR berpasangan
// (asesi + asesor) untuk FR.MAPA.01, lalu mengembalikan detailnya. Hanya asesor
// yang di-plotting yang boleh memicunya, dan hanya setelah FR.AK.01 selesai
// ditandatangani kedua pihak (gating step).
func (s *Service) EnsurePlanSignatures(ctx context.Context, applicationID, userID string) (domain.PlanDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	if appCtx.AsesorID == nil || *appCtx.AsesorID != userID {
		return domain.PlanDetail{}, domain.ErrNotEligible
	}
	agreementDone, err := s.stepFullySigned(ctx, applicationID, domain.SignatureEntityAgreement)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	if !agreementDone {
		return domain.PlanDetail{}, domain.ErrStepLocked
	}
	if _, err := s.ensureStepSignatures(ctx, applicationID, domain.SignatureEntityPlan); err != nil {
		return domain.PlanDetail{}, err
	}
	return s.PlanDetail(ctx, applicationID, userID)
}

// SavePlanDraft menyimpan draf rencana asesmen (asesor): header + baris unit.
func (s *Service) SavePlanDraft(ctx context.Context, cmd SavePlanCommand) (domain.PlanDetail, error) {
	existing, err := s.repo.FindPlanByApplicationID(ctx, cmd.ApplicationID)
	switch {
	case err == nil:
		if existing.Status != domain.StatusDraft {
			return domain.PlanDetail{}, domain.ErrNotDraft
		}
	case errors.Is(err, domain.ErrNotFound):
	default:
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
		units := make([]domain.AssessmentPlanUnit, 0, len(cmd.Units))
		for i, u := range cmd.Units {
			units = append(units, domain.AssessmentPlanUnit{
				ID:               id.New(),
				CompetencyUnitID: u.CompetencyUnitID,
				EvidenceMethod:   u.EvidenceMethod,
				InstrumentID:     u.InstrumentID,
				Evidence:         u.Evidence,
				SortOrder:        i,
			})
		}
		return s.repo.ReplacePlanUnits(txCtx, plan.ID, units)
	})
	if err != nil {
		return domain.PlanDetail{}, err
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, cmd.ApplicationID)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	s.publishFormSaved(ctx, appCtx, cmd.ApplicationID, domain.SignatureEntityPlan, cmd.PreparedBy)
	return s.PlanDetail(ctx, cmd.ApplicationID, cmd.PreparedBy)
}

// SubmitPlan memvalidasi kelengkapan rencana asesmen dan menandainya diajukan.
// Token QR TIDAK lagi diterbitkan di sini — QR berpasangan dibuat saat asesor
// membuka step (lihat PlanDetail).
func (s *Service) SubmitPlan(ctx context.Context, applicationID string) (domain.PlanDetail, domain.SignaturePair, error) {
	plan, err := s.repo.FindPlanByApplicationID(ctx, applicationID)
	if err != nil {
		return domain.PlanDetail{}, domain.SignaturePair{}, err
	}
	if plan.Status != domain.StatusDraft {
		return domain.PlanDetail{}, domain.SignaturePair{}, domain.ErrNotDraft
	}
	units, err := s.repo.ListPlanUnits(ctx, plan.ID)
	if err != nil {
		return domain.PlanDetail{}, domain.SignaturePair{}, err
	}
	if len(units) == 0 {
		return domain.PlanDetail{}, domain.SignaturePair{}, domain.ErrIncomplete
	}

	if err := s.repo.MarkPlanSubmitted(ctx, applicationID, time.Now().UTC()); err != nil {
		return domain.PlanDetail{}, domain.SignaturePair{}, err
	}

	detail, err := s.PlanDetail(ctx, applicationID, "")
	if err != nil {
		return domain.PlanDetail{}, domain.SignaturePair{}, err
	}
	return detail, domain.SignaturePair{}, nil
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
	if !signatureOwnedBy(signature.Role, appCtx, userID) {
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
		if used >= 2 {
			if err := s.repo.MarkPlanAccepted(txCtx, signature.ApplicationID, userID); err != nil {
				return err
			}
		}
		return s.approvePreAssessmentIfComplete(txCtx, appCtx, signature.ApplicationID)
	})
	if err != nil {
		return domain.PlanDetail{}, err
	}
	s.publishStepSigned(ctx, appCtx, signature.ApplicationID, domain.SignatureEntityPlan)
	return s.PlanDetail(ctx, signature.ApplicationID, "")
}

// ListPlans mendaftar rencana asesmen sesuai filter.
func (s *Service) ListPlans(ctx context.Context, params domain.PlanListParams) (domain.PlanListResult, error) {
	return s.repo.ListPlans(ctx, params)
}

// --- Command types ---

type PlanUnitCommand struct {
	CompetencyUnitID string
	EvidenceMethod   domain.EvidenceMethod
	InstrumentID     *string
	Evidence         *string
}

type SavePlanCommand struct {
	ApplicationID string
	PreparedBy    string
	Note          *string
	Units         []PlanUnitCommand
}
