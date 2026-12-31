package app

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"lsp/internal/features/apl02/domain"
	"lsp/internal/platform/database"
	"lsp/internal/platform/events"
	"lsp/internal/platform/id"
)

// signatureTTL adalah masa berlaku token QR verifikasi asesmen mandiri.
const signatureTTL = 24 * time.Hour

// eventAssessmentSubmitted dipublikasikan ke topic user asesi setelah asesmen
// mandiri diverifikasi via QR (form_signatures -> dipakai).
const eventAssessmentSubmitted = "apl02.submitted"

// eventAssessmentApproved dipublikasikan ke topic user asesi & asesor setelah
// asesor menandatangani QR persetujuan APL-02.
const eventAssessmentApproved = "apl02.approved"

// eventZoomScheduled dipublikasikan ke topic user asesi & asesor setelah Admin
// LSP menjadwalkan zoom pra-asesmen (setelah APL-02 disetujui).
const eventZoomScheduled = "apl02.zoom_scheduled"

type Service struct {
	repo domain.Repository
	// pre adalah port ke modul pra-asesmen (FR.AK.01) untuk membuat/membaca draft
	// pra-asesmen terkait (di-wire di bootstrap).
	pre domain.PreAssessmentPort
	tx  *database.TxManager
	bus events.Bus
}

func NewService(repo domain.Repository, pre domain.PreAssessmentPort, tx *database.TxManager, bus events.Bus) *Service {
	return &Service{repo: repo, pre: pre, tx: tx, bus: bus}
}

// CreateOrGet mengambil asesmen mandiri milik sebuah permohonan; bila belum ada,
// membuat header baru beserta kerangka jawaban seluruh elemen kompetensi skema.
// Hanya boleh diakses pemilik permohonan dan setelah permohonan SUBMITTED/APPROVED.
func (s *Service) CreateOrGet(ctx context.Context, userID, applicationID string) (domain.AssessmentDetail, error) {
	app, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	if app.UserID != userID {
		return domain.AssessmentDetail{}, domain.ErrNotFound
	}
	if app.Status != "SUBMITTED" && app.Status != "APPROVED" {
		return domain.AssessmentDetail{}, domain.ErrNotEligible
	}

	existing, err := s.repo.FindAssessmentByApplicationID(ctx, applicationID)
	if err == nil {
		return s.Detail(ctx, existing.ID)
	}
	if !errors.Is(err, domain.ErrNotFound) {
		return domain.AssessmentDetail{}, err
	}

	elements, err := s.repo.ListSchemaElements(ctx, app.SchemaID)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}

	assessment := domain.Assessment{
		ID:            id.New(),
		ApplicationID: applicationID,
		Code:          newCode(),
		Status:        domain.StatusDraft,
	}
	answers := make([]domain.ElementAnswer, 0, len(elements))
	for _, element := range elements {
		answers = append(answers, domain.ElementAnswer{
			ID:                      id.New(),
			AssessmentID:            assessment.ID,
			CompetencyUnitElementID: element.ElementID,
			CompetencyUnitID:        element.UnitID,
		})
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.CreateAssessment(txCtx, assessment); err != nil {
			return err
		}
		if len(answers) == 0 {
			return nil
		}
		return s.repo.CreateElementAnswers(txCtx, answers)
	})
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	return s.Detail(ctx, assessment.ID)
}

// DevSeedSubmittedAssessment membuat asesmen mandiri (APL-02) untuk sebuah
// permohonan, mengisi seluruh elemen sebagai kompeten, lalu submit + verifikasi
// QR otomatis sehingga statusnya SUBMITTED. Dipakai generator dev agar
// permohonan tampil di antrian plotting asesor manager sertifikasi (antrian
// bersumber dari APL-02, bukan langsung dari APL-01).
func (s *Service) DevSeedSubmittedAssessment(ctx context.Context, applicationID, asesiID string) error {
	detail, err := s.CreateOrGet(ctx, asesiID, applicationID)
	if err != nil {
		return err
	}
	// Sudah pernah diajukan (bukan draft): tidak ada yang perlu dilakukan.
	if detail.Assessment.Status != domain.StatusDraft {
		return nil
	}

	competent := true
	items := make([]ElementAnswerItem, 0, len(detail.Elements))
	for _, element := range detail.Elements {
		items = append(items, ElementAnswerItem{
			CompetencyUnitElementID: element.CompetencyUnitElementID,
			IsCompetent:             &competent,
		})
	}
	if _, err := s.PutAnswers(ctx, PutAnswersCommand{AssessmentID: detail.Assessment.ID, Items: items}); err != nil {
		return err
	}

	submitted, err := s.Submit(ctx, detail.Assessment.ID, "")
	if err != nil {
		return err
	}
	// Verifikasi QR otomatis (anonim) -> status SUBMITTED.
	if _, err := s.Verify(ctx, "", submitted.VerifyToken, nil, nil); err != nil {
		return err
	}
	return nil
}

// DevApproveAssessment mensimulasikan penilaian & persetujuan asesor atas APL-02
// (dev): menandai seluruh elemen kompetensi sesuai (verified), memberi skor
// maksimum (5) pada setiap KUK, mengambil keputusan Setuju (membuat header
// pra-asesmen + menerbitkan QR asesor), lalu menandatangani QR otomatis sehingga
// status APL-02 menjadi APPROVED. Dipakai generator dev agar asesor terpilih
// langsung berada di tahap pra-asesmen.
func (s *Service) DevApproveAssessment(ctx context.Context, applicationID, asesorID string) error {
	assessment, err := s.repo.FindAssessmentByApplicationID(ctx, applicationID)
	if err != nil {
		return err
	}
	if assessment.Status == domain.StatusApproved {
		return nil
	}

	elements, err := s.repo.ListElementAnswers(ctx, assessment.ID)
	if err != nil {
		return err
	}
	verified := true
	verdicts := make([]domain.AsesorElementVerdict, 0, len(elements))
	criteriaScores := make([]domain.CriteriaScore, 0)
	for _, element := range elements {
		verdicts = append(verdicts, domain.AsesorElementVerdict{
			CompetencyUnitElementID: element.CompetencyUnitElementID,
			IsVerified:              &verified,
		})
		// Semua KUK diberi skor maksimum (5) agar penilaian per KUK lengkap.
		for _, criterion := range element.Criteria {
			score := 5
			criteriaScores = append(criteriaScores, domain.CriteriaScore{
				CompetencyUnitCriteriaID: criterion.ID,
				Score:                    &score,
			})
		}
	}
	if len(verdicts) > 0 {
		if err := s.repo.SaveAsesorElementVerdicts(ctx, assessment.ID, verdicts); err != nil {
			return err
		}
	}
	if len(criteriaScores) > 0 {
		if err := s.repo.SaveCriteriaScores(ctx, assessment.ID, criteriaScores); err != nil {
			return err
		}
	}

	// Keputusan Setuju (membuat header pra-asesmen + QR persetujuan asesor).
	recommended := true
	reviewed, err := s.Review(ctx, ReviewCommand{
		AssessmentID:  assessment.ID,
		IsRecommended: &recommended,
		ReviewedBy:    asesorID,
	})
	if err != nil {
		return err
	}
	if reviewed.VerifyToken == "" {
		return nil
	}
	// Tanda tangan QR persetujuan asesor (anonim) -> status APPROVED.
	if _, err := s.Verify(ctx, "", reviewed.VerifyToken, nil, nil); err != nil {
		return err
	}
	return nil
}

// Detail mengambil satu asesmen mandiri beserta info permohonan & jawaban elemennya.
func (s *Service) Detail(ctx context.Context, id string) (domain.AssessmentDetail, error) {
	assessment, err := s.repo.FindAssessmentByID(ctx, id)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	elements, err := s.repo.ListElementAnswers(ctx, id)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, assessment.ApplicationID)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	// Terkunci bila sudah bukan draft, atau QR sudah terbit (belum discan).
	pendingSignature, err := s.repo.HasPendingSignature(ctx, assessment.ApplicationID)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	// Pra-asesmen (bila asesor sudah menyetujui); absennya bukan error.
	var preAssessment *domain.PreAssessment
	if pa, err := s.pre.FindPreAssessmentByApplicationID(ctx, assessment.ApplicationID); err == nil {
		preAssessment = &pa
	} else if !errors.Is(err, domain.ErrNotFound) {
		return domain.AssessmentDetail{}, err
	}
	// Token QR pending per peran (asesi/asesor) agar QR bisa ditampilkan ulang.
	signatures, err := s.repo.ListSignaturesByEntity(ctx, assessment.ApplicationID, domain.SignatureEntity)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	// Backfill token QR asesi/asesor yang sudah ditandatangani tetapi belum
	// menyimpan token_plain (tanda tangan lama), agar QR pada dokumen export
	// tetap bisa dirender. Idempoten & tidak fatal.
	for i := range signatures {
		sig := &signatures[i]
		if sig.Status != domain.SignatureStatusUsed || sig.TokenPlain != nil {
			continue
		}
		if sig.Role != domain.SignatureRoleAsesi && sig.Role != domain.SignatureRoleAsesor {
			continue
		}
		if raw, hash, err := newToken(); err == nil {
			if err := s.repo.BackfillSignatureToken(ctx, sig.ID, hash, raw); err == nil {
				token := raw
				sig.TokenPlain = &token
			}
		}
	}
	asesiToken, asesorToken := activeSignatureTokens(signatures)
	return domain.AssessmentDetail{
		Assessment: assessment,
		Application: domain.ApplicationInfo{
			SchemaID:      appCtx.SchemaID,
			SchemaName:    appCtx.SchemaName,
			SchemaCode:    appCtx.SchemaCode,
			Purpose:       appCtx.Purpose,
			DataCreatedAt: appCtx.DataCreatedAt,
		},
		Elements:          elements,
		Locked:            assessment.Status != domain.StatusDraft || pendingSignature,
		PreAssessment:     preAssessment,
		AsesiVerifyToken:  asesiToken,
		AsesorVerifyToken: asesorToken,
	}, nil
}

// List mengambil daftar asesmen mandiri sesuai filter. UserID kosong berarti
// semua asesi (staff); ExcludeDraft dipakai antrian verifikasi agar hanya
// asesmen yang sudah diajukan yang tampil.
func (s *Service) List(ctx context.Context, params domain.ListParams) (domain.ListResult, error) {
	return s.repo.ListAssessments(ctx, params)
}

// ApplicationContext mengembalikan konteks permohonan APL-01 pemilik sebuah
// asesmen mandiri (dipakai middleware otorisasi).
func (s *Service) ApplicationContext(ctx context.Context, assessmentID string) (domain.ApplicationContext, error) {
	assessment, err := s.repo.FindAssessmentByID(ctx, assessmentID)
	if err != nil {
		return domain.ApplicationContext{}, err
	}
	return s.repo.FindApplicationContext(ctx, assessment.ApplicationID)
}

// ApplicationContextByApplication mengembalikan konteks permohonan APL-01 dari
// id permohonan (dipakai otorisasi endpoint yang di-key oleh application_id).
func (s *Service) ApplicationContextByApplication(ctx context.Context, applicationID string) (domain.ApplicationContext, error) {
	return s.repo.FindApplicationContext(ctx, applicationID)
}

// DetailByApplication mengambil asesmen mandiri milik sebuah permohonan APL-01.
// Mengembalikan domain.ErrNotFound bila APL-02 belum dibuat.
func (s *Service) DetailByApplication(ctx context.Context, applicationID string) (domain.AssessmentDetail, error) {
	assessment, err := s.repo.FindAssessmentByApplicationID(ctx, applicationID)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	return s.Detail(ctx, assessment.ID)
}

// PutAnswers menyimpan jawaban asesi per elemen (set-semantik).
func (s *Service) PutAnswers(ctx context.Context, cmd PutAnswersCommand) (domain.AssessmentDetail, error) {
	if err := s.ensureDraft(ctx, cmd.AssessmentID); err != nil {
		return domain.AssessmentDetail{}, err
	}
	answers := make([]domain.ElementAnswer, 0, len(cmd.Items))
	for _, item := range cmd.Items {
		answers = append(answers, domain.ElementAnswer{
			CompetencyUnitElementID: item.CompetencyUnitElementID,
			IsCompetent:             item.IsCompetent,
		})
	}
	err := s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		return s.repo.ReplaceElementAnswers(txCtx, cmd.AssessmentID, answers)
	})
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	return s.Detail(ctx, cmd.AssessmentID)
}

// Submit memvalidasi kelengkapan dan menerbitkan token QR verifikasi APL-02.
// Status asesmen tetap DRAFT sampai asesi memverifikasi via QR (lihat Verify).
// Idempoten bila `existingToken` masih aktif untuk permohonan ini.
func (s *Service) Submit(ctx context.Context, assessmentID, existingToken string) (SubmitResult, error) {
	assessment, err := s.repo.FindAssessmentByID(ctx, assessmentID)
	if err != nil {
		return SubmitResult{}, err
	}
	if assessment.Status != domain.StatusDraft {
		return SubmitResult{}, domain.ErrNotDraft
	}
	if err := s.validateComplete(ctx, assessmentID); err != nil {
		return SubmitResult{}, err
	}

	now := time.Now().UTC()

	if existingToken != "" {
		if sig, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(existingToken)); err == nil &&
			sig.ApplicationID == assessment.ApplicationID &&
			sig.Entity == domain.SignatureEntity &&
			sig.Status == domain.SignatureStatusPending &&
			now.Before(sig.ExpiresAt) {
			detail, err := s.Detail(ctx, assessmentID)
			if err != nil {
				return SubmitResult{}, err
			}
			return SubmitResult{Assessment: detail, VerifyToken: existingToken}, nil
		}
	}

	rawToken, tokenHash, err := newToken()
	if err != nil {
		return SubmitResult{}, err
	}
	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.RevokeActiveSignatures(txCtx, assessment.ApplicationID, domain.SignatureEntity, domain.SignatureRoleAsesi, now); err != nil {
			return err
		}
		return s.repo.CreateSignature(txCtx, domain.Signature{
			ID:            id.New(),
			ApplicationID: assessment.ApplicationID,
			Entity:        domain.SignatureEntity,
			Role:          domain.SignatureRoleAsesi,
			TokenHash:     tokenHash,
			TokenPlain:    &rawToken,
			Status:        domain.SignatureStatusPending,
			ExpiresAt:     now.Add(signatureTTL),
		})
	})
	if err != nil {
		return SubmitResult{}, err
	}

	detail, err := s.Detail(ctx, assessmentID)
	if err != nil {
		return SubmitResult{}, err
	}
	return SubmitResult{Assessment: detail, VerifyToken: rawToken}, nil
}

// Verify mengonfirmasi hasil scan QR (menandai token terpakai & asesmen SUBMITTED).
func (s *Service) Verify(ctx context.Context, userID, token string, ip, userAgent *string) (domain.AssessmentDetail, error) {
	signature, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(token))
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	if signature.Entity != domain.SignatureEntity {
		return domain.AssessmentDetail{}, domain.ErrInvalidToken
	}
	if signature.Status != domain.SignatureStatusPending {
		if signature.Status == domain.SignatureStatusUsed {
			return domain.AssessmentDetail{}, domain.ErrTokenUsed
		}
		return domain.AssessmentDetail{}, domain.ErrInvalidToken
	}
	now := time.Now().UTC()
	if now.After(signature.ExpiresAt) {
		return domain.AssessmentDetail{}, domain.ErrInvalidToken
	}

	app, err := s.repo.FindApplicationContext(ctx, signature.ApplicationID)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	// userID kosong = verifikasi publik via bearer token QR (tanpa sesi).
	if userID != "" && !signatureOwnedBy(signature.Role, app, userID) {
		return domain.AssessmentDetail{}, domain.ErrInvalidToken
	}
	assessment, err := s.repo.FindAssessmentByApplicationID(ctx, signature.ApplicationID)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}

	// Tanda tangan asesi men-submit asesmen (DRAFT->SUBMITTED); tanda tangan
	// asesor menandai persetujuan (REVIEWED->APPROVED).
	asesi := signature.Role == domain.SignatureRoleAsesi
	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkSignatureUsed(txCtx, signature.ID, now, ip, userAgent); err != nil {
			return err
		}
		if asesi {
			_, err := s.repo.MarkSubmitted(txCtx, assessment.ID, now)
			return err
		}
		_, err := s.repo.MarkApproved(txCtx, assessment.ID)
		return err
	})
	if err != nil {
		return domain.AssessmentDetail{}, err
	}

	if asesi {
		s.publishSubmitted(ctx, app.UserID, assessment)
	} else {
		s.publishApproved(ctx, app, assessment)
	}
	return s.Detail(ctx, assessment.ID)
}

// VerifyStatus mengembalikan status token verifikasi tanpa memakainya.
func (s *Service) VerifyStatus(ctx context.Context, userID, token string) (domain.Signature, domain.Assessment, error) {
	signature, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(token))
	if err != nil {
		return domain.Signature{}, domain.Assessment{}, err
	}
	if signature.Entity != domain.SignatureEntity {
		return domain.Signature{}, domain.Assessment{}, domain.ErrNotFound
	}
	app, err := s.repo.FindApplicationContext(ctx, signature.ApplicationID)
	if err != nil {
		return domain.Signature{}, domain.Assessment{}, err
	}
	if userID != "" && !signatureOwnedBy(signature.Role, app, userID) {
		return domain.Signature{}, domain.Assessment{}, domain.ErrNotFound
	}
	assessment, err := s.repo.FindAssessmentByApplicationID(ctx, signature.ApplicationID)
	if err != nil {
		return domain.Signature{}, domain.Assessment{}, err
	}
	return signature, assessment, nil
}

// Review menerapkan keputusan asesor atas asesmen mandiri: Setuju
// (RECOMMENDED -> sekaligus membuat draft pra-asesmen FR.AK.01 + terbitkan token
// QR persetujuan asesor) atau Tolak (NOT_RECOMMENDED, wajib catatan). Jadwal
// zoom tidak lagi diisi di sini (dijadwalkan Admin LSP setelah APL-02 disetujui).
// Status asesmen menjadi REVIEWED.
func (s *Service) Review(ctx context.Context, cmd ReviewCommand) (ReviewResult, error) {
	assessment, err := s.repo.FindAssessmentByID(ctx, cmd.AssessmentID)
	if err != nil {
		return ReviewResult{}, err
	}
	if assessment.Status != domain.StatusSubmitted {
		return ReviewResult{}, domain.ErrNotSubmitted
	}

	recommended := cmd.IsRecommended != nil && *cmd.IsRecommended
	if !recommended && (cmd.Note == nil || strings.TrimSpace(*cmd.Note) == "") {
		return ReviewResult{}, domain.ErrNoteRequired
	}

	now := time.Now().UTC()
	var rawToken, tokenHash string
	if recommended {
		rawToken, tokenHash, err = newToken()
		if err != nil {
			return ReviewResult{}, err
		}
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkReviewed(txCtx, domain.Review{
			AssessmentID:  cmd.AssessmentID,
			IsRecommended: cmd.IsRecommended,
			Note:          cmd.Note,
			ReviewedBy:    cmd.ReviewedBy,
			ReviewedAt:    now,
		}); err != nil {
			return err
		}
		if !recommended {
			return nil
		}
		if err := s.pre.UpsertPreAssessment(txCtx, domain.PreAssessment{
			ID:            id.New(),
			ApplicationID: assessment.ApplicationID,
			Code:          newPreAssessmentCode(),
		}); err != nil {
			return err
		}
		// Terbitkan QR persetujuan asesor (tanda tangan APL-02 oleh asesor).
		if err := s.repo.RevokeActiveSignatures(txCtx, assessment.ApplicationID, domain.SignatureEntity, domain.SignatureRoleAsesor, now); err != nil {
			return err
		}
		return s.repo.CreateSignature(txCtx, domain.Signature{
			ID:            id.New(),
			ApplicationID: assessment.ApplicationID,
			Entity:        domain.SignatureEntity,
			Role:          domain.SignatureRoleAsesor,
			TokenHash:     tokenHash,
			TokenPlain:    &rawToken,
			Status:        domain.SignatureStatusPending,
			ExpiresAt:     now.Add(signatureTTL),
		})
	})
	if err != nil {
		return ReviewResult{}, err
	}

	detail, err := s.Detail(ctx, cmd.AssessmentID)
	if err != nil {
		return ReviewResult{}, err
	}
	return ReviewResult{Assessment: detail, VerifyToken: rawToken}, nil
}

// UpdateZoom menjadwalkan zoom pra-asesmen (link, tanggal, jam) oleh Admin LSP
// setelah APL-02 disetujui asesor. Bila tanggal diisi, jadwal asesmen asesi ikut
// diselaraskan.
func (s *Service) UpdateZoom(ctx context.Context, assessmentID, zoomLink string, zoomDate *time.Time, zoomTime *string) (domain.AssessmentDetail, error) {
	assessment, err := s.repo.FindAssessmentByID(ctx, assessmentID)
	if err != nil {
		return domain.AssessmentDetail{}, err
	}
	if assessment.Status != domain.StatusApproved {
		return domain.AssessmentDetail{}, domain.ErrNotApproved
	}
	if err := s.pre.UpdatePreAssessmentZoom(ctx, assessment.ApplicationID, zoomLink, zoomDate, zoomTime); err != nil {
		return domain.AssessmentDetail{}, err
	}
	if zoomDate != nil {
		if err := s.repo.UpdateScheduleDate(ctx, assessment.ApplicationID, *zoomDate); err != nil {
			return domain.AssessmentDetail{}, err
		}
	}
	if app, err := s.repo.FindApplicationContext(ctx, assessment.ApplicationID); err == nil {
		s.publishZoomScheduled(ctx, app, assessment, zoomLink)
	}
	return s.Detail(ctx, assessmentID)
}

// SaveAsesorElementVerdicts menyimpan penilaian asesor per elemen kompetensi
// (kesesuaian jawaban mandiri asesi dengan bukti yang relevan).
func (s *Service) SaveAsesorElementVerdicts(ctx context.Context, cmd SaveAsesorElementVerdictsCommand) (domain.AssessmentDetail, error) {
	if _, err := s.repo.FindAssessmentByID(ctx, cmd.AssessmentID); err != nil {
		return domain.AssessmentDetail{}, err
	}
	if len(cmd.Verdicts) > 0 {
		if err := s.repo.SaveAsesorElementVerdicts(ctx, cmd.AssessmentID, cmd.Verdicts); err != nil {
			return domain.AssessmentDetail{}, err
		}
	}
	return s.Detail(ctx, cmd.AssessmentID)
}

// SaveCriteriaScores menyimpan skor asesor per KUK (Kriteria Unjuk Kerja) secara
// batch. Skor harus 1..5 atau kosong (untuk menghapus penilaian).
func (s *Service) SaveCriteriaScores(ctx context.Context, cmd SaveCriteriaScoresCommand) (domain.AssessmentDetail, error) {
	if _, err := s.repo.FindAssessmentByID(ctx, cmd.AssessmentID); err != nil {
		return domain.AssessmentDetail{}, err
	}
	for _, item := range cmd.Scores {
		if item.Score != nil && (*item.Score < 1 || *item.Score > 5) {
			return domain.AssessmentDetail{}, domain.ErrInvalidScore
		}
	}
	if len(cmd.Scores) > 0 {
		if err := s.repo.SaveCriteriaScores(ctx, cmd.AssessmentID, cmd.Scores); err != nil {
			return domain.AssessmentDetail{}, err
		}
	}
	return s.Detail(ctx, cmd.AssessmentID)
}

func (s *Service) publishSubmitted(ctx context.Context, userID string, assessment domain.Assessment) {
	if s.bus == nil {
		return
	}
	payload, err := json.Marshal(map[string]any{
		"assessment_id":  assessment.ID,
		"application_id": assessment.ApplicationID,
		"code":           assessment.Code,
		"status":         string(domain.StatusSubmitted),
	})
	if err != nil {
		return
	}
	_ = s.bus.Publish(ctx, events.Event{
		Topic: events.UserTopic(userID),
		Type:  eventAssessmentSubmitted,
		Data:  payload,
	})
}

// publishApproved memberi tahu asesi (pemilik) & asesor bahwa APL-02 sudah
// disetujui/ditandatangani asesor.
func (s *Service) publishApproved(ctx context.Context, app domain.ApplicationContext, assessment domain.Assessment) {
	if s.bus == nil {
		return
	}
	payload, err := json.Marshal(map[string]any{
		"assessment_id":  assessment.ID,
		"application_id": assessment.ApplicationID,
		"code":           assessment.Code,
		"status":         string(domain.StatusApproved),
	})
	if err != nil {
		return
	}
	topics := []string{events.UserTopic(app.UserID)}
	if app.AsesorID != nil {
		topics = append(topics, events.UserTopic(*app.AsesorID))
	}
	for _, topic := range topics {
		_ = s.bus.Publish(ctx, events.Event{Topic: topic, Type: eventAssessmentApproved, Data: payload})
	}
}

// publishZoomScheduled memberi tahu asesi (pemilik) & asesor bahwa Admin LSP
// sudah menjadwalkan zoom pra-asesmen.
func (s *Service) publishZoomScheduled(ctx context.Context, app domain.ApplicationContext, assessment domain.Assessment, zoomLink string) {
	if s.bus == nil {
		return
	}
	payload, err := json.Marshal(map[string]any{
		"assessment_id":  assessment.ID,
		"application_id": assessment.ApplicationID,
		"code":           assessment.Code,
		"status":         string(assessment.Status),
		"zoom_link":      zoomLink,
	})
	if err != nil {
		return
	}
	topics := []string{events.UserTopic(app.UserID)}
	if app.AsesorID != nil {
		topics = append(topics, events.UserTopic(*app.AsesorID))
	}
	for _, topic := range topics {
		_ = s.bus.Publish(ctx, events.Event{Topic: topic, Type: eventZoomScheduled, Data: payload})
	}
}

func (s *Service) ensureDraft(ctx context.Context, assessmentID string) error {
	assessment, err := s.repo.FindAssessmentByID(ctx, assessmentID)
	if err != nil {
		return err
	}
	if assessment.Status != domain.StatusDraft {
		return domain.ErrNotDraft
	}
	// Terkunci begitu QR terbit (meski belum discan): jawaban tidak boleh berubah.
	pending, err := s.repo.HasPendingSignature(ctx, assessment.ApplicationID)
	if err != nil {
		return err
	}
	if pending {
		return domain.ErrLocked
	}
	return nil
}

func (s *Service) validateComplete(ctx context.Context, assessmentID string) error {
	unanswered, err := s.repo.CountUnansweredElements(ctx, assessmentID)
	if err != nil {
		return err
	}
	if unanswered > 0 {
		return domain.ErrIncomplete
	}
	return nil
}

// --- Command types ---

type ElementAnswerItem struct {
	CompetencyUnitElementID string
	IsCompetent             *bool
}

type PutAnswersCommand struct {
	AssessmentID string
	Items        []ElementAnswerItem
}

type ReviewCommand struct {
	AssessmentID  string
	IsRecommended *bool
	Note          *string
	ReviewedBy    string
}

// ReviewResult adalah hasil keputusan asesor: detail asesmen + token QR
// persetujuan asesor (kosong bila Tolak).
type ReviewResult struct {
	Assessment  domain.AssessmentDetail
	VerifyToken string
}

type SaveAsesorElementVerdictsCommand struct {
	AssessmentID string
	Verdicts     []domain.AsesorElementVerdict
}

type SaveCriteriaScoresCommand struct {
	AssessmentID string
	Scores       []domain.CriteriaScore
}

type SubmitResult struct {
	Assessment  domain.AssessmentDetail
	VerifyToken string
}

// --- Helpers ---

func newCode() string {
	return fmt.Sprintf("APL02-%s-%s", time.Now().Format("20060102"), strings.ToUpper(id.New()[:6]))
}

// newPreAssessmentCode menghasilkan kode form pra-asesmen (FR.AK.01).
func newPreAssessmentCode() string {
	return fmt.Sprintf("PRA-%s-%s", time.Now().Format("20060102"), strings.ToUpper(id.New()[:6]))
}

// signatureOwnedBy memastikan user berhak atas token sesuai perannya: asesi
// pemilik permohonan, atau asesor yang di-plotting.
func signatureOwnedBy(role string, app domain.ApplicationContext, userID string) bool {
	switch role {
	case domain.SignatureRoleAsesi:
		return app.UserID == userID
	case domain.SignatureRoleAsesor:
		return app.AsesorID != nil && *app.AsesorID == userID
	default:
		return false
	}
}

// activeSignatureTokens mengembalikan token mentah QR (token_plain) per peran
// (asesi/asesor): token pending bila ada, atau token yang sudah dipakai (dipakai)
// agar QR pada dokumen export tetap bisa dirender setelah ditandatangani.
// ListSignaturesByEntity urut created_at, sehingga entri terakhir per peran
// adalah yang terbaru (token pending selalu lebih baru dari token dipakai); nil
// bila peran belum punya token.
func activeSignatureTokens(signatures []domain.Signature) (asesi, asesor *string) {
	for i := range signatures {
		sig := signatures[i]
		if sig.TokenPlain == nil {
			continue
		}
		if sig.Status != domain.SignatureStatusPending && sig.Status != domain.SignatureStatusUsed {
			continue
		}
		switch sig.Role {
		case domain.SignatureRoleAsesi:
			asesi = sig.TokenPlain
		case domain.SignatureRoleAsesor:
			asesor = sig.TokenPlain
		}
	}
	return asesi, asesor
}

func newToken() (raw string, hash string, err error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", "", err
	}
	raw = base64.RawURLEncoding.EncodeToString(buf)
	return raw, hashToken(raw), nil
}

func hashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}
