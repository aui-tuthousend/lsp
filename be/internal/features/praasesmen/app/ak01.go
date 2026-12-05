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
	if err := s.repo.ValidatePreAssessment(ctx, applicationID, validatorID, valid, notePtr, time.Now().UTC()); err != nil {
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
	if !signatureOwnedBy(signature.Role, appCtx, userID) {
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
// Token QR berpasangan yang sudah terbit (pending & masih berlaku) disertakan
// agar bisa ditampilkan sebagai QR; penerbitan token dilakukan lewat aksi
// eksplisit EnsureAgreementSignatures.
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

	locked := form != nil && form.Status != domain.StatusDraft
	return domain.AgreementDetail{
		Application: applicationInfo(appCtx),
		Form:        form,
		Locked:      locked,
		Signatures:  signatures,
	}, nil
}

// EnsureAgreementSignatures menerbitkan (secara idempoten) token QR berpasangan
// (asesi + asesor) untuk FR.AK.01, lalu mengembalikan detailnya. Dipanggil saat
// asesor membuka step; token yang masih aktif tidak diterbitkan ulang.
func (s *Service) EnsureAgreementSignatures(ctx context.Context, applicationID, userID string) (domain.AgreementDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.AgreementDetail{}, err
	}
	if appCtx.AsesorID == nil || *appCtx.AsesorID != userID {
		return domain.AgreementDetail{}, domain.ErrNotEligible
	}
	if _, err := s.ensureStepSignatures(ctx, applicationID, domain.SignatureEntityAgreement); err != nil {
		return domain.AgreementDetail{}, err
	}
	return s.AgreementDetail(ctx, applicationID, userID)
}

// SaveAgreementDraft menyimpan draf persetujuan asesmen (asesor).
func (s *Service) SaveAgreementDraft(ctx context.Context, cmd SaveAgreementCommand) (domain.AgreementDetail, error) {
	existing, err := s.repo.FindAgreementByApplicationID(ctx, cmd.ApplicationID)
	switch {
	case err == nil:
		if existing.Status != domain.StatusDraft {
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
		EvidenceOptions:    cmd.EvidenceOptions,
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
	if !signatureOwnedBy(signature.Role, appCtx, userID) {
		return domain.AgreementDetail{}, domain.ErrInvalidToken
	}
	if err := s.assertSignerOrder(ctx, signature); err != nil {
		return domain.AgreementDetail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkSignatureUsed(txCtx, signature.ID, now, ip, userAgent); err != nil {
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
	EvidenceOptions    []domain.EvidenceMethod
	ImplementationDate *time.Time
	ImplementationTime *string
	ZoomLink           *string
	ZoomDate           *time.Time
	ZoomTime           *string
	Statements         []bool
}
