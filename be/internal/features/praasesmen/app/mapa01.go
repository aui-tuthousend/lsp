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
func (s *Service) PlanDetail(ctx context.Context, applicationID string) (domain.PlanDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.PlanDetail{}, err
	}
	schemaUnits, err := s.repo.ListSchemaUnits(ctx, appCtx.SchemaID)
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

	locked := form != nil && form.Status != domain.StatusDraft
	return domain.PlanDetail{
		Application: applicationInfo(appCtx),
		Form:        form,
		Units:       units,
		SchemaUnits: schemaUnits,
		Locked:      locked,
	}, nil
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
	return s.PlanDetail(ctx, cmd.ApplicationID)
}

// SubmitPlan memvalidasi kelengkapan dan menerbitkan token QR berpasangan
// (asesi + asesor). Status tetap DRAFT sampai keduanya menandatangani.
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

	now := time.Now().UTC()
	asesiRaw, asesiHash, err := newToken()
	if err != nil {
		return domain.PlanDetail{}, domain.SignaturePair{}, err
	}
	asesorRaw, asesorHash, err := newToken()
	if err != nil {
		return domain.PlanDetail{}, domain.SignaturePair{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.MarkPlanSubmitted(txCtx, applicationID, now); err != nil {
			return err
		}
		for _, role := range []string{domain.SignatureRoleAsesi, domain.SignatureRoleAsesor} {
			if err := s.repo.RevokeActiveSignatures(txCtx, applicationID, domain.SignatureEntityPlan, role, now); err != nil {
				return err
			}
		}
		expires := now.Add(signatureTTL)
		for _, sig := range []domain.Signature{
			{ID: id.New(), ApplicationID: applicationID, Entity: domain.SignatureEntityPlan,
				Role: domain.SignatureRoleAsesi, TokenHash: asesiHash,
				Status: domain.SignatureStatusPending, ExpiresAt: expires},
			{ID: id.New(), ApplicationID: applicationID, Entity: domain.SignatureEntityPlan,
				Role: domain.SignatureRoleAsesor, TokenHash: asesorHash,
				Status: domain.SignatureStatusPending, ExpiresAt: expires},
		} {
			if err := s.repo.CreateSignature(txCtx, sig); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return domain.PlanDetail{}, domain.SignaturePair{}, err
	}

	detail, err := s.PlanDetail(ctx, applicationID)
	if err != nil {
		return domain.PlanDetail{}, domain.SignaturePair{}, err
	}
	return detail, domain.SignaturePair{AsesiToken: asesiRaw, AsesorToken: asesorRaw}, nil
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

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkSignatureUsed(txCtx, signature.ID, now, ip, userAgent); err != nil {
			return err
		}
		used, err := s.repo.CountUsedSignatures(txCtx, signature.ApplicationID, domain.SignatureEntityPlan)
		if err != nil {
			return err
		}
		if used >= 2 {
			return s.repo.MarkPlanAccepted(txCtx, signature.ApplicationID, userID)
		}
		return nil
	})
	if err != nil {
		return domain.PlanDetail{}, err
	}
	return s.PlanDetail(ctx, signature.ApplicationID)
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
