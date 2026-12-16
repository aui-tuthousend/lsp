package app

import (
	"context"
	"errors"
	"strings"
	"time"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/id"
)

// --- FR.AK.01: Pra-Asesmen & Persetujuan Asesmen ---

// ListPreAssessments mendaftar pra-asesmen (FR.AK.01) sesuai filter peran.
func (s *Service) ListPreAssessments(ctx context.Context, params domain.PreAssessmentListParams) (domain.PreAssessmentListResult, error) {
	return s.repo.ListPreAssessments(ctx, params)
}

// PreAssessmentDetail membaca header pra-asesmen (FR.AK.01) + jejak validasi.
func (s *Service) PreAssessmentDetail(ctx context.Context, applicationID string) (domain.PreAssessmentDetail, error) {
	return s.repo.FindPreAssessmentDetail(ctx, applicationID)
}

// ValidatePreAssessment menetapkan keputusan validator atas pra-asesmen. Hanya
// boleh saat status ACCEPTED (kedua pihak sudah menandatangani); hasilnya
// VALIDATED (valid) atau REJECTED (tidak valid) beserta catatan opsional.
func (s *Service) ValidatePreAssessment(ctx context.Context, applicationID, validatorID string, valid bool, note string) (domain.PreAssessmentDetail, error) {
	detail, err := s.repo.FindPreAssessmentDetail(ctx, applicationID)
	if err != nil {
		return domain.PreAssessmentDetail{}, err
	}
	if detail.Status != domain.StatusAccepted {
		return domain.PreAssessmentDetail{}, domain.ErrNotAccepted
	}

	var notePtr *string
	if trimmed := strings.TrimSpace(note); trimmed != "" {
		notePtr = &trimmed
	}

	now := time.Now().UTC()
	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.ValidatePreAssessment(txCtx, applicationID, validatorID, valid, notePtr, now); err != nil {
			return err
		}
		if valid {
			return nil
		}
		// Ditolak: kembalikan AK.07/AK.01/MAPA ke draf agar asesor dapat menyesuaikan
		// lalu menandatangani ulang (MAPA di-generate ulang dari kedua step itu).
		return s.repo.ResetStepsForRevision(txCtx, applicationID, now)
	})
	if err != nil {
		return domain.PreAssessmentDetail{}, err
	}

	if app, err := s.repo.FindApplicationContext(ctx, applicationID); err == nil {
		s.publishPreAssessmentValidated(ctx, app, applicationID, valid)
	}
	return s.repo.FindPreAssessmentDetail(ctx, applicationID)
}

// SignatureStatus mengembalikan status sebuah token QR pra-asesmen (untuk
// halaman verifikasi hasil scan). Hanya pemilik peran yang berhak melihatnya.
func (s *Service) SignatureStatus(ctx context.Context, userID, token string) (domain.SignatureStatusInfo, error) {
	signature, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(token))
	if err != nil {
		return domain.SignatureStatusInfo{}, err
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, signature.ApplicationID)
	if err != nil {
		return domain.SignatureStatusInfo{}, err
	}
	if userID != "" && !signatureOwnedBy(signature.Role, appCtx, userID) {
		return domain.SignatureStatusInfo{}, domain.ErrNotFound
	}
	return domain.SignatureStatusInfo{
		Entity:        signature.Entity,
		Status:        signature.Status,
		ApplicationID: signature.ApplicationID,
		Role:          signature.Role,
	}, nil
}

// AgreementDetail mengambil agregat persetujuan asesmen (tanpa efek samping).
// Token QR yang sudah terbit (pending & masih berlaku) disertakan agar bisa
// ditampilkan sebagai QR; token asesor terbit saat SubmitAgreement, token asesi
// terbit setelah asesor menandatangani. Token mentah hanya diekspos ke peran
// penandatangannya.
func (s *Service) AgreementDetail(ctx context.Context, applicationID, userID string) (domain.AgreementDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.AgreementDetail{}, err
	}

	var form *domain.AssessmentAgreement
	existing, err := s.repo.FindAgreementByApplicationID(ctx, applicationID)
	switch {
	case err == nil:
		form = &existing
	case errors.Is(err, domain.ErrNotFound):
		// Draf belum dibuat.
	default:
		return domain.AgreementDetail{}, err
	}

	signatures, err := s.stepSignatureStatus(ctx, applicationID, domain.SignatureEntityAgreement)
	if err != nil {
		return domain.AgreementDetail{}, err
	}
	signatures = maskSignatureTokens(signatures, appCtx, userID)

	methods, err := s.activeMethods(ctx)
	if err != nil {
		return domain.AgreementDetail{}, err
	}

	locked := form != nil && (form.Status != domain.StatusDraft || form.SubmittedAt != nil)
	return domain.AgreementDetail{
		Application:      applicationInfo(appCtx),
		Form:             form,
		AvailableMethods: methods,
		Locked:           locked,
		Signatures:       signatures,
	}, nil
}

// SubmitAgreement memvalidasi kelengkapan FR.AK.01, menandainya diajukan (form
// terkunci), lalu menerbitkan token QR asesor. Token QR asesi baru diterbitkan
// setelah asesor menandatangani (lihat VerifyAgreementSignature).
func (s *Service) SubmitAgreement(ctx context.Context, applicationID, userID string) (domain.AgreementDetail, error) {
	form, err := s.repo.FindAgreementByApplicationID(ctx, applicationID)
	if err != nil {
		return domain.AgreementDetail{}, err
	}
	if form.Status != domain.StatusDraft || form.SubmittedAt != nil {
		return domain.AgreementDetail{}, domain.ErrNotDraft
	}
	if err := s.assertAgreementComplete(ctx, applicationID, form); err != nil {
		return domain.AgreementDetail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.MarkAgreementSubmitted(txCtx, applicationID, time.Now().UTC()); err != nil {
			return err
		}
		_, err := s.issueStepToken(txCtx, applicationID, domain.SignatureEntityAgreement, domain.SignatureRoleAsesor)
		return err
	})
	if err != nil {
		return domain.AgreementDetail{}, err
	}
	return s.AgreementDetail(ctx, applicationID, userID)
}

// assertAgreementComplete memvalidasi kelengkapan FR.AK.01 sebelum diajukan:
// bukti (metode) wajib dipilih, hari/tanggal & waktu pelaksanaan wajib diisi, dan
// tanggal pelaksanaan tidak boleh sebelum/sama dengan tanggal pengajuan permohonan.
func (s *Service) assertAgreementComplete(ctx context.Context, applicationID string, form domain.AssessmentAgreement) error {
	if len(form.MethodIDs) == 0 || form.ImplementationDate == nil ||
		form.ImplementationTime == nil || strings.TrimSpace(*form.ImplementationTime) == "" {
		return domain.ErrAgreementIncomplete
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return err
	}
	if appCtx.SubmittedAt != nil && !afterDate(*form.ImplementationDate, *appCtx.SubmittedAt) {
		return domain.ErrScheduleInvalid
	}
	return nil
}

// afterDate melaporkan apakah tanggal (tanpa jam) a jatuh setelah b.
func afterDate(a, b time.Time) bool {
	day := func(t time.Time) time.Time {
		t = t.UTC()
		return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
	}
	return day(a).After(day(b))
}

// SaveAgreementDraft menyimpan draf persetujuan asesmen (asesor).
func (s *Service) SaveAgreementDraft(ctx context.Context, cmd SaveAgreementCommand) (domain.AgreementDetail, error) {
	existing, err := s.repo.FindAgreementByApplicationID(ctx, cmd.ApplicationID)
	switch {
	case err == nil:
		if existing.Status != domain.StatusDraft || existing.SubmittedAt != nil {
			return domain.AgreementDetail{}, domain.ErrNotDraft
		}
	case errors.Is(err, domain.ErrNotFound):
	default:
		return domain.AgreementDetail{}, err
	}

	if _, err := s.repo.UpsertAgreement(ctx, domain.AssessmentAgreement{
		ID:                 id.New(),
		ApplicationID:      cmd.ApplicationID,
		Code:               newAgreementCode(),
		MethodIDs:          cmd.MethodIDs,
		ImplementationDate: cmd.ImplementationDate,
		ImplementationTime: cmd.ImplementationTime,
		ZoomLink:           cmd.ZoomLink,
		ZoomDate:           cmd.ZoomDate,
		ZoomTime:           cmd.ZoomTime,
		Statements:         cmd.Statements,
	}); err != nil {
		return domain.AgreementDetail{}, err
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, cmd.ApplicationID)
	if err != nil {
		return domain.AgreementDetail{}, err
	}
	s.publishFormSaved(ctx, appCtx, cmd.ApplicationID, domain.SignatureEntityAgreement, cmd.PreparedBy)
	return s.AgreementDetail(ctx, cmd.ApplicationID, cmd.PreparedBy)
}

// VerifyAgreementSignature menandai satu QR (asesi/asesor) terpakai. Urutan
// wajib asesor dulu; bila keduanya sudah menandatangani, FR.AK.01 menjadi
// ACCEPTED dan kelengkapan pra-asesmen disinkronkan.
func (s *Service) VerifyAgreementSignature(ctx context.Context, userID, token string, ip, userAgent *string) (domain.AgreementDetail, error) {
	signature, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(token))
	if err != nil {
		return domain.AgreementDetail{}, err
	}
	if signature.Entity != domain.SignatureEntityAgreement {
		return domain.AgreementDetail{}, domain.ErrInvalidToken
	}
	if signature.Status != domain.SignatureStatusPending {
		if signature.Status == domain.SignatureStatusUsed {
			return domain.AgreementDetail{}, domain.ErrTokenUsed
		}
		return domain.AgreementDetail{}, domain.ErrInvalidToken
	}
	now := time.Now().UTC()
	if now.After(signature.ExpiresAt) {
		return domain.AgreementDetail{}, domain.ErrInvalidToken
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, signature.ApplicationID)
	if err != nil {
		return domain.AgreementDetail{}, err
	}
	if userID != "" && !signatureOwnedBy(signature.Role, appCtx, userID) {
		return domain.AgreementDetail{}, domain.ErrInvalidToken
	}
	if err := s.assertSignerOrder(ctx, signature); err != nil {
		return domain.AgreementDetail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkSignatureUsed(txCtx, signature.ID, now, ip, userAgent); err != nil {
			return err
		}
		// Asesor menandatangani lebih dulu → munculkan QR asesi.
		if signature.Role == domain.SignatureRoleAsesor {
			_, err := s.issueStepToken(txCtx, signature.ApplicationID, domain.SignatureEntityAgreement, domain.SignatureRoleAsesi)
			return err
		}
		used, err := s.repo.CountUsedSignatures(txCtx, signature.ApplicationID, domain.SignatureEntityAgreement)
		if err != nil {
			return err
		}
		if used >= 2 {
			if err := s.repo.MarkAgreementAccepted(txCtx, signature.ApplicationID, userID); err != nil {
				return err
			}
		}
		return s.approvePreAssessmentIfComplete(txCtx, appCtx, signature.ApplicationID)
	})
	if err != nil {
		return domain.AgreementDetail{}, err
	}
	s.publishStepSigned(ctx, appCtx, signature.ApplicationID, domain.SignatureEntityAgreement)
	return s.AgreementDetail(ctx, signature.ApplicationID, userID)
}

// --- Command types ---

type SaveAgreementCommand struct {
	ApplicationID      string
	PreparedBy         string
	MethodIDs          []string
	ImplementationDate *time.Time
	ImplementationTime *string
	ZoomLink           *string
	ZoomDate           *time.Time
	ZoomTime           *string
	Statements         []bool
}
