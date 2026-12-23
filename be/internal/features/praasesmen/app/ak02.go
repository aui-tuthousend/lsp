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
// (bila ada), seluruh unit kompetensi skema beserta metode bukti terpilih, dan
// status QR berpasangan. Token mentah hanya disertakan ke pihak penandatangan.
func (s *Service) RecordDetail(ctx context.Context, applicationID, userID string) (domain.AssessmentRecordDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	schemaUnits, err := s.repo.ListSchemaUnits(ctx, appCtx.SchemaID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}

	var form *domain.AssessmentRecord
	methodsByUnit := map[string][]string{}
	existing, err := s.repo.FindRecordByApplicationID(ctx, applicationID)
	switch {
	case err == nil:
		form = &existing
		evidences, err := s.repo.ListRecordEvidences(ctx, existing.ID)
		if err != nil {
			return domain.AssessmentRecordDetail{}, err
		}
		for _, e := range evidences {
			methodsByUnit[e.CompetencyUnitID] = append(methodsByUnit[e.CompetencyUnitID], e.AssessmentMethodID)
		}
	case errors.Is(err, domain.ErrNotFound):
	default:
		return domain.AssessmentRecordDetail{}, err
	}

	units := make([]domain.AssessmentRecordUnit, 0, len(schemaUnits))
	for _, u := range schemaUnits {
		methods := methodsByUnit[u.ID]
		if methods == nil {
			methods = []string{}
		}
		units = append(units, domain.AssessmentRecordUnit{
			CompetencyUnitID: u.ID,
			UnitCode:         u.Code,
			UnitTitle:        u.Title,
			Methods:          methods,
		})
	}

	methods, err := s.activeMethods(ctx)
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}

	locked := form != nil && (form.Status != domain.StatusDraft || form.SubmittedAt != nil)

	// QR yang sudah terbit disertakan (tanpa efek samping); token asesor terbit
	// saat SubmitRecord, token asesi terbit setelah asesor menandatangani.
	signatures, err := s.stepSignatureStatus(ctx, applicationID, domain.SignatureEntityRecord)
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	signatures = maskSignatureTokens(signatures, appCtx, userID)

	return domain.AssessmentRecordDetail{
		Application:      applicationInfo(appCtx),
		Form:             form,
		Units:            units,
		AvailableMethods: methods,
		Locked:           locked,
		Signatures:       signatures,
	}, nil
}

// ensurePreAssessmentValidated memastikan pra-asesmen sudah divalidasi validator
// (status VALIDATED) sebelum rekaman asesmen (FR.AK.02) boleh diisi/diajukan.
// Urutan: pra-asesmen (AK.07/AK.01/MAPA ttd) → validasi validator → pelaksanaan.
func (s *Service) ensurePreAssessmentValidated(ctx context.Context, applicationID string) error {
	detail, err := s.repo.FindPreAssessmentDetail(ctx, applicationID)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return domain.ErrPreAssessmentNotValidated
		}
		return err
	}
	if detail.Status != domain.StatusValidated {
		return domain.ErrPreAssessmentNotValidated
	}
	return nil
}

// SaveRecordDraft menyimpan draf rekaman asesmen (asesor): header + bukti per unit.
func (s *Service) SaveRecordDraft(ctx context.Context, cmd SaveRecordCommand) (domain.AssessmentRecordDetail, error) {
	if err := s.ensurePreAssessmentValidated(ctx, cmd.ApplicationID); err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	existing, err := s.repo.FindRecordByApplicationID(ctx, cmd.ApplicationID)
	switch {
	case err == nil:
		if existing.Status != domain.StatusDraft || existing.SubmittedAt != nil {
			return domain.AssessmentRecordDetail{}, domain.ErrNotDraft
		}
	case errors.Is(err, domain.ErrNotFound):
	default:
		return domain.AssessmentRecordDetail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		record, err := s.repo.UpsertRecord(txCtx, domain.AssessmentRecord{
			ID:            id.New(),
			ApplicationID: cmd.ApplicationID,
			IsRecommended: cmd.IsRecommended,
			FollowUp:      cmd.FollowUp,
			Comment:       cmd.Comment,
		})
		if err != nil {
			return err
		}
		evidences := make([]domain.AssessmentRecordEvidence, 0)
		for _, u := range cmd.Units {
			for _, method := range u.Methods {
				evidences = append(evidences, domain.AssessmentRecordEvidence{
					ID:                 id.New(),
					CompetencyUnitID:   u.CompetencyUnitID,
					AssessmentMethodID: method,
				})
			}
		}
		return s.repo.ReplaceRecordEvidences(txCtx, record.ID, evidences)
	})
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, cmd.ApplicationID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	// Rekaman disimpan asesor; beri tahu pihak lawan (asesi) via SSE.
	s.publishFormSaved(ctx, appCtx, cmd.ApplicationID, domain.SignatureEntityRecord, cmd.UserID)
	return s.RecordDetail(ctx, cmd.ApplicationID, cmd.UserID)
}

// SubmitRecord memvalidasi kelengkapan rekaman asesmen, menandainya diajukan
// (form terkunci), lalu menerbitkan token QR asesor. Token QR asesi baru
// diterbitkan setelah asesor menandatangani (lihat VerifyRecord).
func (s *Service) SubmitRecord(ctx context.Context, applicationID, userID string) (domain.AssessmentRecordDetail, error) {
	if err := s.ensurePreAssessmentValidated(ctx, applicationID); err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	record, err := s.repo.FindRecordByApplicationID(ctx, applicationID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	if record.Status != domain.StatusDraft || record.SubmittedAt != nil {
		return domain.AssessmentRecordDetail{}, domain.ErrNotDraft
	}
	if record.IsRecommended == nil {
		return domain.AssessmentRecordDetail{}, domain.ErrIncomplete
	}
	evidences, err := s.repo.ListRecordEvidences(ctx, record.ID)
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	if len(evidences) == 0 {
		return domain.AssessmentRecordDetail{}, domain.ErrIncomplete
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.MarkRecordSubmitted(txCtx, applicationID, time.Now().UTC()); err != nil {
			return err
		}
		_, err := s.issueStepToken(txCtx, applicationID, domain.SignatureEntityRecord, domain.SignatureRoleAsesor)
		return err
	})
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	return s.RecordDetail(ctx, applicationID, userID)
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
	if userID != "" && !signatureOwnedBy(signature.Role, appCtx, userID) {
		return domain.AssessmentRecordDetail{}, domain.ErrInvalidToken
	}
	if err := s.assertSignerOrder(ctx, signature); err != nil {
		return domain.AssessmentRecordDetail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkSignatureUsed(txCtx, signature.ID, now, ip, userAgent); err != nil {
			return err
		}
		// Asesor menandatangani lebih dulu → munculkan QR asesi.
		if signature.Role == domain.SignatureRoleAsesor {
			_, err := s.issueStepToken(txCtx, signature.ApplicationID, domain.SignatureEntityRecord, domain.SignatureRoleAsesi)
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
		if record.IsRecommended != nil && !*record.IsRecommended {
			return s.repo.EnsureAppeal(txCtx, id.New(), signature.ApplicationID, newAppealCode())
		}
		return nil
	})
	if err != nil {
		return domain.AssessmentRecordDetail{}, err
	}
	s.publishStepSigned(ctx, appCtx, signature.ApplicationID, domain.SignatureEntityRecord)
	return s.RecordDetail(ctx, signature.ApplicationID, userID)
}

// ListRecords mendaftar rekaman asesmen sesuai filter.
func (s *Service) ListRecords(ctx context.Context, params domain.AssessmentRecordListParams) (domain.AssessmentRecordListResult, error) {
	return s.repo.ListRecords(ctx, params)
}

// --- Command types ---

type RecordUnitCommand struct {
	CompetencyUnitID string
	Methods          []string
}

type SaveRecordCommand struct {
	ApplicationID string
	UserID        string
	IsRecommended *bool
	FollowUp      *string
	Comment       *string
	Units         []RecordUnitCommand
}
