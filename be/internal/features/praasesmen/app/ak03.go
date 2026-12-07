package app

import (
	"context"
	"errors"
	"time"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/id"
)

// --- FR.AK.03: Umpan Balik dari Asesi ---

// FeedbackDetail mengambil agregat umpan balik asesi: konteks permohonan, header
// (bila ada), seluruh komponen baku beserta jawabannya, dan status QR asesi.
// Token mentah hanya disertakan ke pihak penandatangan (asesi pemilik).
func (s *Service) FeedbackDetail(ctx context.Context, applicationID, userID string) (domain.AsesiFeedbackDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.AsesiFeedbackDetail{}, err
	}
	components, err := s.repo.ListFeedbackComponents(ctx, domain.FeedbackComponentListParams{ActiveOnly: true})
	if err != nil {
		return domain.AsesiFeedbackDetail{}, err
	}

	var form *domain.AsesiFeedbackApplication
	answersByComponent := map[string]domain.AsesiFeedbackAnswer{}
	existing, err := s.repo.FindFeedbackApplicationByApplicationID(ctx, applicationID)
	switch {
	case err == nil:
		form = &existing
		answers, err := s.repo.ListFeedbackAnswers(ctx, existing.ID)
		if err != nil {
			return domain.AsesiFeedbackDetail{}, err
		}
		for _, a := range answers {
			answersByComponent[a.ComponentID] = a
		}
	case errors.Is(err, domain.ErrNotFound):
	default:
		return domain.AsesiFeedbackDetail{}, err
	}

	rows := make([]domain.AsesiFeedbackRow, 0, len(components.Items))
	for _, c := range components.Items {
		row := domain.AsesiFeedbackRow{Component: c}
		if a, ok := answersByComponent[c.ID]; ok {
			answer := a
			row.Answer = &answer
		}
		rows = append(rows, row)
	}

	locked := false
	if form != nil {
		pending, err := s.repo.HasPendingSignature(ctx, applicationID, domain.SignatureEntityFeedback)
		if err != nil {
			return domain.AsesiFeedbackDetail{}, err
		}
		locked = form.SubmittedAt != nil || pending
	}

	signatures, err := s.stepSignatureStatus(ctx, applicationID, domain.SignatureEntityFeedback)
	if err != nil {
		return domain.AsesiFeedbackDetail{}, err
	}
	signatures = maskSignatureTokens(signatures, appCtx, userID)

	return domain.AsesiFeedbackDetail{
		Application: applicationInfo(appCtx),
		Form:        form,
		Rows:        rows,
		Locked:      locked,
		Signatures:  signatures,
	}, nil
}

// SaveFeedbackDraft menyimpan draf umpan balik (asesi).
func (s *Service) SaveFeedbackDraft(ctx context.Context, cmd SaveFeedbackCommand) (domain.AsesiFeedbackDetail, error) {
	existing, err := s.repo.FindFeedbackApplicationByApplicationID(ctx, cmd.ApplicationID)
	switch {
	case err == nil:
		if existing.SubmittedAt != nil {
			return domain.AsesiFeedbackDetail{}, domain.ErrLocked
		}
		pending, err := s.repo.HasPendingSignature(ctx, cmd.ApplicationID, domain.SignatureEntityFeedback)
		if err != nil {
			return domain.AsesiFeedbackDetail{}, err
		}
		if pending {
			return domain.AsesiFeedbackDetail{}, domain.ErrLocked
		}
	case errors.Is(err, domain.ErrNotFound):
	default:
		return domain.AsesiFeedbackDetail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		form, err := s.repo.UpsertFeedbackApplication(txCtx, domain.AsesiFeedbackApplication{
			ID:            id.New(),
			ApplicationID: cmd.ApplicationID,
			OtherNotes:    cmd.OtherNotes,
		})
		if err != nil {
			return err
		}
		answers := make([]domain.AsesiFeedbackAnswer, 0, len(cmd.Rows))
		for _, row := range cmd.Rows {
			answers = append(answers, domain.AsesiFeedbackAnswer{
				ID:          id.New(),
				ComponentID: row.ComponentID,
				Result:      row.Result,
				Note:        row.Note,
			})
		}
		return s.repo.ReplaceFeedbackAnswers(txCtx, form.ID, answers)
	})
	if err != nil {
		return domain.AsesiFeedbackDetail{}, err
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, cmd.ApplicationID)
	if err != nil {
		return domain.AsesiFeedbackDetail{}, err
	}
	// Umpan balik diisi asesi; beri tahu pihak lawan (asesor) via SSE.
	s.publishFormSaved(ctx, appCtx, cmd.ApplicationID, domain.SignatureEntityFeedback, cmd.UserID)
	return s.FeedbackDetail(ctx, cmd.ApplicationID, cmd.UserID)
}

// SubmitFeedback memvalidasi kelengkapan & menerbitkan token QR asesi. Status
// final ditandai saat asesi memverifikasi via QR (lihat VerifyFeedback). Token
// mentah disimpan (TokenPlain) agar QR bisa ditampilkan ulang dari FeedbackDetail.
func (s *Service) SubmitFeedback(ctx context.Context, applicationID, userID, existingToken string) (FeedbackSubmitResult, error) {
	form, err := s.repo.FindFeedbackApplicationByApplicationID(ctx, applicationID)
	if err != nil {
		return FeedbackSubmitResult{}, err
	}
	if form.SubmittedAt != nil {
		return FeedbackSubmitResult{}, domain.ErrLocked
	}
	answers, err := s.repo.ListFeedbackAnswers(ctx, form.ID)
	if err != nil {
		return FeedbackSubmitResult{}, err
	}
	if len(answers) == 0 {
		return FeedbackSubmitResult{}, domain.ErrIncomplete
	}

	now := time.Now().UTC()
	if existingToken != "" {
		if sig, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(existingToken)); err == nil &&
			sig.ApplicationID == applicationID &&
			sig.Entity == domain.SignatureEntityFeedback &&
			sig.Status == domain.SignatureStatusPending &&
			now.Before(sig.ExpiresAt) {
			detail, err := s.FeedbackDetail(ctx, applicationID, userID)
			if err != nil {
				return FeedbackSubmitResult{}, err
			}
			return FeedbackSubmitResult{Form: detail, VerifyToken: existingToken}, nil
		}
	}

	rawToken, tokenHash, err := newToken()
	if err != nil {
		return FeedbackSubmitResult{}, err
	}
	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.RevokeActiveSignatures(txCtx, applicationID, domain.SignatureEntityFeedback, domain.SignatureRoleAsesi, now); err != nil {
			return err
		}
		token := rawToken
		return s.repo.CreateSignature(txCtx, domain.Signature{
			ID:            id.New(),
			ApplicationID: applicationID,
			Entity:        domain.SignatureEntityFeedback,
			Role:          domain.SignatureRoleAsesi,
			TokenHash:     tokenHash,
			TokenPlain:    &token,
			Status:        domain.SignatureStatusPending,
			ExpiresAt:     now.Add(signatureTTL),
		})
	})
	if err != nil {
		return FeedbackSubmitResult{}, err
	}

	detail, err := s.FeedbackDetail(ctx, applicationID, userID)
	if err != nil {
		return FeedbackSubmitResult{}, err
	}
	return FeedbackSubmitResult{Form: detail, VerifyToken: rawToken}, nil
}

// VerifyFeedback mengonfirmasi scan QR asesi: menandai token terpakai & final.
func (s *Service) VerifyFeedback(ctx context.Context, userID, token string, ip, userAgent *string) (domain.AsesiFeedbackDetail, error) {
	signature, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(token))
	if err != nil {
		return domain.AsesiFeedbackDetail{}, err
	}
	if signature.Entity != domain.SignatureEntityFeedback {
		return domain.AsesiFeedbackDetail{}, domain.ErrInvalidToken
	}
	if signature.Status != domain.SignatureStatusPending {
		if signature.Status == domain.SignatureStatusUsed {
			return domain.AsesiFeedbackDetail{}, domain.ErrTokenUsed
		}
		return domain.AsesiFeedbackDetail{}, domain.ErrInvalidToken
	}
	now := time.Now().UTC()
	if now.After(signature.ExpiresAt) {
		return domain.AsesiFeedbackDetail{}, domain.ErrInvalidToken
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, signature.ApplicationID)
	if err != nil {
		return domain.AsesiFeedbackDetail{}, err
	}
	if !signatureOwnedBy(signature.Role, appCtx, userID) {
		return domain.AsesiFeedbackDetail{}, domain.ErrInvalidToken
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkSignatureUsed(txCtx, signature.ID, now, ip, userAgent); err != nil {
			return err
		}
		return s.repo.MarkFeedbackSubmitted(txCtx, signature.ApplicationID, now)
	})
	if err != nil {
		return domain.AsesiFeedbackDetail{}, err
	}
	s.publishStepSigned(ctx, appCtx, signature.ApplicationID, domain.SignatureEntityFeedback)
	return s.FeedbackDetail(ctx, signature.ApplicationID, userID)
}

// ListFeedback mendaftar umpan balik asesi sesuai filter.
func (s *Service) ListFeedback(ctx context.Context, params domain.AsesiFeedbackListParams) (domain.AsesiFeedbackListResult, error) {
	return s.repo.ListFeedbackApplications(ctx, params)
}

// --- Master komponen umpan balik (admin) ---

func (s *Service) ListFeedbackComponents(ctx context.Context, params domain.FeedbackComponentListParams) (domain.FeedbackComponentListResult, error) {
	return s.repo.ListFeedbackComponents(ctx, params)
}

func (s *Service) GetFeedbackComponent(ctx context.Context, id string) (domain.FeedbackComponent, error) {
	return s.repo.FindFeedbackComponentByID(ctx, id)
}

func (s *Service) CreateFeedbackComponent(ctx context.Context, cmd FeedbackComponentCommand) (domain.FeedbackComponent, error) {
	return s.repo.CreateFeedbackComponent(ctx, domain.FeedbackComponent{
		ID:        id.New(),
		Code:      cmd.Code,
		Component: cmd.Component,
		SortOrder: cmd.SortOrder,
		IsActive:  cmd.IsActive,
	})
}

func (s *Service) PatchFeedbackComponent(ctx context.Context, id string, cmd FeedbackComponentPatchCommand) (domain.FeedbackComponent, error) {
	return s.repo.PatchFeedbackComponent(ctx, domain.FeedbackComponentPatch{
		ID:        id,
		Code:      cmd.Code,
		Component: cmd.Component,
		SortOrder: cmd.SortOrder,
		IsActive:  cmd.IsActive,
	})
}

func (s *Service) DeleteFeedbackComponent(ctx context.Context, id string) error {
	return s.repo.DeleteFeedbackComponent(ctx, id)
}

// --- Command & result types ---

type SaveFeedbackRow struct {
	ComponentID string
	Result      *bool
	Note        *string
}

type SaveFeedbackCommand struct {
	ApplicationID string
	UserID        string
	OtherNotes    *string
	Rows          []SaveFeedbackRow
}

// FeedbackSubmitResult adalah hasil pengajuan umpan balik: detail + token QR
// mentah (hanya muncul sekali).
type FeedbackSubmitResult struct {
	Form        domain.AsesiFeedbackDetail
	VerifyToken string
}

type FeedbackComponentCommand struct {
	Code      string
	Component string
	SortOrder int
	IsActive  bool
}

type FeedbackComponentPatchCommand struct {
	Code      *string
	Component *string
	SortOrder *int
	IsActive  *bool
}
