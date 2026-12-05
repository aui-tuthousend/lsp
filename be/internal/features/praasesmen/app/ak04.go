package app

import (
	"context"
	"errors"
	"strings"
	"time"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/id"
)

// --- FR.AK.04: Banding Asesmen ---

// AppealDetail mengambil agregat banding sebuah permohonan: konteks permohonan
// + form (bila asesi sudah menyimpan draf).
func (s *Service) AppealDetail(ctx context.Context, applicationID string) (domain.AppealDetail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.AppealDetail{}, err
	}
	var form *domain.AssessmentAppeal
	existing, err := s.repo.FindAppealByApplicationID(ctx, applicationID)
	switch {
	case err == nil:
		form = &existing
	case errors.Is(err, domain.ErrNotFound):
		// Draf belum dibuat.
	default:
		return domain.AppealDetail{}, err
	}
	return domain.AppealDetail{Application: applicationInfo(appCtx), Form: form}, nil
}

// SaveAppealDraft menyimpan draf banding (asesi). Terkunci bila sudah diajukan.
func (s *Service) SaveAppealDraft(ctx context.Context, cmd SaveAppealCommand) (domain.AppealDetail, error) {
	existing, err := s.repo.FindAppealByApplicationID(ctx, cmd.ApplicationID)
	switch {
	case err == nil:
		if existing.SubmittedAt != nil {
			return domain.AppealDetail{}, domain.ErrLocked
		}
	case errors.Is(err, domain.ErrNotFound):
		// belum ada draf; boleh dibuat.
	default:
		return domain.AppealDetail{}, err
	}

	if _, err := s.repo.UpsertAppeal(ctx, domain.AssessmentAppeal{
		ID:                  id.New(),
		ApplicationID:       cmd.ApplicationID,
		Code:                newAppealCode(),
		ProcessExplained:    cmd.ProcessExplained,
		DiscussedWithAsesor: cmd.DiscussedWithAsesor,
		InvolvesThirdParty:  cmd.InvolvesThirdParty,
		AppealReason:        cmd.AppealReason,
	}); err != nil {
		return domain.AppealDetail{}, err
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, cmd.ApplicationID)
	if err != nil {
		return domain.AppealDetail{}, err
	}
	// Banding selalu disimpan oleh asesi (pemilik permohonan), jadi penyimpan = app.UserID.
	s.publishFormSaved(ctx, appCtx, cmd.ApplicationID, "banding_asesmen", appCtx.UserID)
	return s.AppealDetail(ctx, cmd.ApplicationID)
}

// SubmitAppeal mengajukan banding (asesi). Wajib ada alasan banding.
func (s *Service) SubmitAppeal(ctx context.Context, applicationID string) (domain.AppealDetail, error) {
	appeal, err := s.repo.FindAppealByApplicationID(ctx, applicationID)
	if err != nil {
		return domain.AppealDetail{}, err
	}
	if appeal.SubmittedAt != nil {
		return domain.AppealDetail{}, domain.ErrLocked
	}
	if appeal.AppealReason == nil || strings.TrimSpace(*appeal.AppealReason) == "" {
		return domain.AppealDetail{}, domain.ErrIncomplete
	}
	if err := s.repo.MarkAppealSubmitted(ctx, applicationID, time.Now().UTC()); err != nil {
		return domain.AppealDetail{}, err
	}
	return s.AppealDetail(ctx, applicationID)
}

// DecideAppeal mencatat keputusan admin (ACCEPTED/REJECTED) atas banding yang
// sudah diajukan. Tolak wajib disertai catatan.
func (s *Service) DecideAppeal(ctx context.Context, cmd DecideAppealCommand) (domain.AppealDetail, error) {
	appeal, err := s.repo.FindAppealByApplicationID(ctx, cmd.ApplicationID)
	if err != nil {
		return domain.AppealDetail{}, err
	}
	if appeal.SubmittedAt == nil {
		return domain.AppealDetail{}, domain.ErrNotSubmitted
	}
	if appeal.IsAccepted != nil {
		return domain.AppealDetail{}, domain.ErrConflict
	}
	if !cmd.IsAccepted && (cmd.AdminNote == nil || strings.TrimSpace(*cmd.AdminNote) == "") {
		return domain.AppealDetail{}, domain.ErrNoteRequired
	}
	if err := s.repo.MarkAppealDecided(ctx, cmd.ApplicationID, cmd.IsAccepted, cmd.AdminNote, cmd.ProcessedBy, time.Now().UTC()); err != nil {
		return domain.AppealDetail{}, err
	}
	return s.AppealDetail(ctx, cmd.ApplicationID)
}

// ListAppeals mendaftar banding sesuai filter (asesi mine / asesor assigned / staff).
func (s *Service) ListAppeals(ctx context.Context, params domain.AppealListParams) (domain.AppealListResult, error) {
	return s.repo.ListAppeals(ctx, params)
}

// --- Command types ---

type SaveAppealCommand struct {
	ApplicationID       string
	ProcessExplained    *bool
	DiscussedWithAsesor *bool
	InvolvesThirdParty  *bool
	AppealReason        *string
}

type DecideAppealCommand struct {
	ApplicationID string
	IsAccepted    bool
	AdminNote     *string
	ProcessedBy   string
}
