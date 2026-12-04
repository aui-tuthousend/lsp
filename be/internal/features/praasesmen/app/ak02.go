package app

import (
	"context"
	"errors"
	"time"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/id"
)

// --- FR.AK.02: Rekaman Asesmen Kompetensi ---

// RecordDetail mengambil agregat rekaman asesmen: konteks permohonan, header
// (bila ada), dan seluruh unit kompetensi skema beserta metode bukti terpilih.
func (s *Service) RecordDetail(ctx context.Context, applicationID string) (domain.AssessmentRecordDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	schemaUnits, err := s.repo.ListSchemaUnits(ctx, appCtx.SchemaID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}

	var form *domain.AssessmentRecord
	methodsByUnit := map[string][]domain.EvidenceMethod{}
	existing, err := s.repo.FindRecordByApplicationID(ctx, applicationID)
	switch {
	case err == nil:
		form = &existing
		evidences, err := s.repo.ListRecordEvidences(ctx, existing.ID)
		if err != nil {
			return domain.AssessmentRecordDetail{}, err
		}
		for _, e := range evidences {
			methodsByUnit[e.CompetencyUnitID] = append(methodsByUnit[e.CompetencyUnitID], e.EvidenceMethod)
		}
	case errors.Is(err, domain.ErrNotFound):
	default:
		return domain.AssessmentRecordDetail{}, err
	}

	units := make([]domain.AssessmentRecordUnit, 0, len(schemaUnits))
	for _, u := range schemaUnits {
		methods := methodsByUnit[u.ID]
		if methods == nil {
			methods = []domain.EvidenceMethod{}
		}
		units = append(units, domain.AssessmentRecordUnit{
			CompetencyUnitID: u.ID,
			UnitCode:         u.Code,
			UnitTitle:        u.Title,
			Methods:          methods,
		})
	}

	locked := form != nil && form.Status != domain.StatusDraft
	return domain.AssessmentRecordDetail{
		Application: applicationInfo(appCtx),
		Form:        form,
		Units:       units,
		Locked:      locked,
	}, nil
}

// SaveRecordDraft menyimpan draf rekaman asesmen (asesor): header + bukti per unit.
func (s *Service) SaveRecordDraft(ctx context.Context, cmd SaveRecordCommand) (domain.AssessmentRecordDetail, error) {
	existing, err := s.repo.FindRecordByApplicationID(ctx, cmd.ApplicationID)
	switch {
	case err == nil:
		if existing.Status != domain.StatusDraft {
			return domain.AssessmentRecordDetail{}, domain.ErrNotDraft
		}
	case errors.Is(err, domain.ErrNotFound):
	default:
		return domain.AssessmentRecordDetail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		record, err := s.repo.UpsertRecord(txCtx, domain.AssessmentRecord{
			ID:             id.New(),
			ApplicationID:  cmd.ApplicationID,
			Recommendation: cmd.Recommendation,
			FollowUp:       cmd.FollowUp,
			Comment:        cmd.Comment,
		})
		if err != nil {
			return err
		}
		evidences := make([]domain.AssessmentRecordEvidence, 0)
		for _, u := range cmd.Units {
			for _, method := range u.Methods {
				evidences = append(evidences, domain.AssessmentRecordEvidence{
					ID:               id.New(),
					CompetencyUnitID: u.CompetencyUnitID,
					EvidenceMethod:   method,
				})
			}
		}
		return s.repo.ReplaceRecordEvidences(txCtx, record.ID, evidences)
	})
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	return s.RecordDetail(ctx, cmd.ApplicationID)
}

// SubmitRecord memvalidasi kelengkapan & menerbitkan token QR berpasangan
// (asesor lalu asesi). Status tetap DRAFT sampai keduanya menandatangani.
func (s *Service) SubmitRecord(ctx context.Context, applicationID string) (domain.AssessmentRecordDetail, domain.SignaturePair, error) {
	record, err := s.repo.FindRecordByApplicationID(ctx, applicationID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, domain.SignaturePair{}, err
	}
	if record.Status != domain.StatusDraft {
		return domain.AssessmentRecordDetail{}, domain.SignaturePair{}, domain.ErrNotDraft
	}
	if record.Recommendation == nil {
		return domain.AssessmentRecordDetail{}, domain.SignaturePair{}, domain.ErrIncomplete
	}
	evidences, err := s.repo.ListRecordEvidences(ctx, record.ID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, domain.SignaturePair{}, err
	}
	if len(evidences) == 0 {
		return domain.AssessmentRecordDetail{}, domain.SignaturePair{}, domain.ErrIncomplete
	}

	now := time.Now().UTC()
	asesiRaw, asesiHash, err := newToken()
	if err != nil {
		return domain.AssessmentRecordDetail{}, domain.SignaturePair{}, err
	}
	asesorRaw, asesorHash, err := newToken()
	if err != nil {
		return domain.AssessmentRecordDetail{}, domain.SignaturePair{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.MarkRecordSubmitted(txCtx, applicationID, now); err != nil {
			return err
		}
		for _, role := range []string{domain.SignatureRoleAsesi, domain.SignatureRoleAsesor} {
			if err := s.repo.RevokeActiveSignatures(txCtx, applicationID, domain.SignatureEntityRecord, role, now); err != nil {
				return err
			}
		}
		expires := now.Add(signatureTTL)
		for _, sig := range []domain.Signature{
			{ID: id.New(), ApplicationID: applicationID, Entity: domain.SignatureEntityRecord,
				Role: domain.SignatureRoleAsesi, TokenHash: asesiHash,
				Status: domain.SignatureStatusPending, ExpiresAt: expires},
			{ID: id.New(), ApplicationID: applicationID, Entity: domain.SignatureEntityRecord,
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
		return domain.AssessmentRecordDetail{}, domain.SignaturePair{}, err
	}

	detail, err := s.RecordDetail(ctx, applicationID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, domain.SignaturePair{}, err
	}
	return detail, domain.SignaturePair{AsesiToken: asesiRaw, AsesorToken: asesorRaw}, nil
}

// VerifyRecord menandai satu QR (asesor/asesi) terpakai. Saat kedua pihak sudah
// menandatangani, rekaman ACCEPTED & memicu umpan balik asesi (+ banding bila
// rekomendasi NOT_RECOMMENDED).
func (s *Service) VerifyRecord(ctx context.Context, userID, token string, ip, userAgent *string) (domain.AssessmentRecordDetail, error) {
	signature, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(token))
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	if signature.Entity != domain.SignatureEntityRecord {
		return domain.AssessmentRecordDetail{}, domain.ErrInvalidToken
	}
	if signature.Status != domain.SignatureStatusPending {
		if signature.Status == domain.SignatureStatusUsed {
			return domain.AssessmentRecordDetail{}, domain.ErrTokenUsed
		}
		return domain.AssessmentRecordDetail{}, domain.ErrInvalidToken
	}
	now := time.Now().UTC()
	if now.After(signature.ExpiresAt) {
		return domain.AssessmentRecordDetail{}, domain.ErrInvalidToken
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, signature.ApplicationID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	if !signatureOwnedBy(signature.Role, appCtx, userID) {
		return domain.AssessmentRecordDetail{}, domain.ErrInvalidToken
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkSignatureUsed(txCtx, signature.ID, now, ip, userAgent); err != nil {
			return err
		}
		used, err := s.repo.CountUsedSignatures(txCtx, signature.ApplicationID, domain.SignatureEntityRecord)
		if err != nil {
			return err
		}
		if used < 2 {
			return nil
		}
		if err := s.repo.MarkRecordAccepted(txCtx, signature.ApplicationID, userID); err != nil {
			return err
		}
		record, err := s.repo.FindRecordByApplicationID(txCtx, signature.ApplicationID)
		if err != nil {
			return err
		}
		if err := s.repo.EnsureFeedbackApplication(txCtx, id.New(), signature.ApplicationID); err != nil {
			return err
		}
		if record.Recommendation != nil && *record.Recommendation == domain.AsesorDecisionNotRecommended {
			return s.repo.EnsureAppeal(txCtx, id.New(), signature.ApplicationID, newAppealCode())
		}
		return nil
	})
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	return s.RecordDetail(ctx, signature.ApplicationID)
}

// ListRecords mendaftar rekaman asesmen sesuai filter.
func (s *Service) ListRecords(ctx context.Context, params domain.AssessmentRecordListParams) (domain.AssessmentRecordListResult, error) {
	return s.repo.ListRecords(ctx, params)
}

// --- Command types ---

type RecordUnitCommand struct {
	CompetencyUnitID string
	Methods          []domain.EvidenceMethod
}

type SaveRecordCommand struct {
	ApplicationID  string
	Recommendation *domain.AsesorDecision
	FollowUp       *string
	Comment        *string
	Units          []RecordUnitCommand
}
