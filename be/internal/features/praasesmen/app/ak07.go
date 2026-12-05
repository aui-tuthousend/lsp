package app

import (
	"context"
	"errors"
	"time"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/id"
)

// --- FR.AK.07: Ceklis Penyesuaian yang Wajar dan Beralasan ---

// Detail mengambil agregat FR.AK.07 sebuah permohonan: konteks permohonan,
// header (bila sudah ada), dan seluruh baris master Bagian A beserta jawabannya.
// Token QR asesi yang sudah terbit (pending & masih berlaku) disertakan agar
// bisa ditampilkan ulang tanpa menerbitkan token baru (lihat Submit); token
// mentah di-mask untuk pemanggil yang bukan penandatangan.
func (s *Service) Detail(ctx context.Context, applicationID, userID string) (domain.AK07Detail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.AK07Detail{}, err
	}
	masterResult, err := s.repo.ListMasters(ctx, domain.MasterListParams{ActiveOnly: true})
	if err != nil {
		return domain.AK07Detail{}, err
	}
	masters := masterResult.Items

	var form *domain.ReasonableAdjustmentApplication
	answersByMaster := map[string]domain.ReasonableAdjustmentAnswer{}
	existing, err := s.repo.FindApplicationByApplicationID(ctx, applicationID)
	switch {
	case err == nil:
		form = &existing
		answers, err := s.repo.ListAnswers(ctx, existing.ID)
		if err != nil {
			return domain.AK07Detail{}, err
		}
		for _, a := range answers {
			answersByMaster[a.ReasonableAdjustmentID] = a
		}
	case errors.Is(err, domain.ErrNotFound):
		// Draf belum dibuat; tetap kembalikan kerangka baris master.
	default:
		return domain.AK07Detail{}, err
	}

	rows := make([]domain.AK07Row, 0, len(masters))
	for _, m := range masters {
		row := domain.AK07Row{ReasonableAdjustment: m}
		if a, ok := answersByMaster[m.ID]; ok {
			answer := a
			row.Answer = &answer
		}
		rows = append(rows, row)
	}

	locked := false
	if form != nil {
		pending, err := s.repo.HasPendingSignature(ctx, applicationID, domain.SignatureEntityAK07)
		if err != nil {
			return domain.AK07Detail{}, err
		}
		locked = form.Status != domain.StatusDraft || pending
	}

	signatures, err := s.stepSignatureStatus(ctx, applicationID, domain.SignatureEntityAK07)
	if err != nil {
		return domain.AK07Detail{}, err
	}
	signatures = maskSignatureTokens(signatures, appCtx, userID)

	return domain.AK07Detail{
		Application: applicationInfo(appCtx),
		Form:        form,
		Rows:        rows,
		Locked:      locked,
		Signatures:  signatures,
	}, nil
}

// SaveDraft menyimpan draf FR.AK.07 (asesor): header + jawaban per baris Bagian A.
func (s *Service) SaveDraft(ctx context.Context, cmd SaveDraftCommand) (domain.AK07Detail, error) {
	existing, err := s.repo.FindApplicationByApplicationID(ctx, cmd.ApplicationID)
	switch {
	case err == nil:
		if existing.Status != domain.StatusDraft {
			return domain.AK07Detail{}, domain.ErrNotDraft
		}
		pending, err := s.repo.HasPendingSignature(ctx, cmd.ApplicationID, domain.SignatureEntityAK07)
		if err != nil {
			return domain.AK07Detail{}, err
		}
		if pending {
			return domain.AK07Detail{}, domain.ErrLocked
		}
	case errors.Is(err, domain.ErrNotFound):
		// belum ada draf; boleh dibuat.
	default:
		return domain.AK07Detail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		form, err := s.repo.UpsertApplication(txCtx, domain.ReasonableAdjustmentApplication{
			ID:                           id.New(),
			ApplicationID:                cmd.ApplicationID,
			Code:                         newCode(),
			HasLimitation:                cmd.HasLimitation,
			Note:                         cmd.Note,
			Answers:                      cmd.Answers,
			IndustryStandardReference:    cmd.IndustryStandardReference,
			SOPReference:                 cmd.SOPReference,
			TechnicalRegulationReference: cmd.TechnicalRegulationReference,
		})
		if err != nil {
			return err
		}
		answers := make([]domain.ReasonableAdjustmentAnswer, 0, len(cmd.Rows))
		for _, row := range cmd.Rows {
			answers = append(answers, domain.ReasonableAdjustmentAnswer{
				ID:                     id.New(),
				ReasonableAdjustmentID: row.ReasonableAdjustmentID,
				IsRequired:             row.IsRequired,
				Description:            row.Description,
				OptionIDs:              row.OptionIDs,
			})
		}
		return s.repo.ReplaceAnswers(txCtx, form.ID, answers)
	})
	if err != nil {
		return domain.AK07Detail{}, err
	}
	appCtx, err := s.repo.FindApplicationContext(ctx, cmd.ApplicationID)
	if err != nil {
		return domain.AK07Detail{}, err
	}
	s.publishFormSaved(ctx, appCtx, cmd.ApplicationID, domain.SignatureEntityAK07, cmd.PreparedBy)
	return s.Detail(ctx, cmd.ApplicationID, cmd.PreparedBy)
}

// Submit memvalidasi kelengkapan dan menerbitkan token QR persetujuan asesi.
// Status tetap DRAFT sampai asesi memverifikasi via QR (lihat Verify).
func (s *Service) Submit(ctx context.Context, applicationID, userID, existingToken string) (SubmitResult, error) {
	form, err := s.repo.FindApplicationByApplicationID(ctx, applicationID)
	if err != nil {
		return SubmitResult{}, err
	}
	if form.Status != domain.StatusDraft {
		return SubmitResult{}, domain.ErrNotDraft
	}
	if form.HasLimitation == nil {
		return SubmitResult{}, domain.ErrIncomplete
	}

	now := time.Now().UTC()

	if existingToken != "" {
		if sig, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(existingToken)); err == nil &&
			sig.ApplicationID == applicationID &&
			sig.Entity == domain.SignatureEntityAK07 &&
			sig.Status == domain.SignatureStatusPending &&
			now.Before(sig.ExpiresAt) {
			detail, err := s.Detail(ctx, applicationID, userID)
			if err != nil {
				return SubmitResult{}, err
			}
			return SubmitResult{Form: detail, VerifyToken: existingToken}, nil
		}
	}

	rawToken, tokenHash, err := newToken()
	if err != nil {
		return SubmitResult{}, err
	}
	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.MarkSubmitted(txCtx, applicationID, now); err != nil {
			return err
		}
		if err := s.repo.RevokeActiveSignatures(txCtx, applicationID, domain.SignatureEntityAK07, domain.SignatureRoleAsesi, now); err != nil {
			return err
		}
		token := rawToken
		return s.repo.CreateSignature(txCtx, domain.Signature{
			ID:            id.New(),
			ApplicationID: applicationID,
			Entity:        domain.SignatureEntityAK07,
			Role:          domain.SignatureRoleAsesi,
			TokenHash:     tokenHash,
			TokenPlain:    &token,
			Status:        domain.SignatureStatusPending,
			ExpiresAt:     now.Add(signatureTTL),
		})
	})
	if err != nil {
		return SubmitResult{}, err
	}

	detail, err := s.Detail(ctx, applicationID, userID)
	if err != nil {
		return SubmitResult{}, err
	}
	return SubmitResult{Form: detail, VerifyToken: rawToken}, nil
}

// Verify mengonfirmasi hasil scan QR asesi: menandai token terpakai & FR.AK.07
// ACCEPTED.
func (s *Service) Verify(ctx context.Context, userID, token string, ip, userAgent *string) (domain.AK07Detail, error) {
	signature, err := s.repo.FindSignatureByTokenHash(ctx, hashToken(token))
	if err != nil {
		return domain.AK07Detail{}, err
	}
	if signature.Entity != domain.SignatureEntityAK07 {
		return domain.AK07Detail{}, domain.ErrInvalidToken
	}
	if signature.Status != domain.SignatureStatusPending {
		if signature.Status == domain.SignatureStatusUsed {
			return domain.AK07Detail{}, domain.ErrTokenUsed
		}
		return domain.AK07Detail{}, domain.ErrInvalidToken
	}
	now := time.Now().UTC()
	if now.After(signature.ExpiresAt) {
		return domain.AK07Detail{}, domain.ErrInvalidToken
	}

	appCtx, err := s.repo.FindApplicationContext(ctx, signature.ApplicationID)
	if err != nil {
		return domain.AK07Detail{}, err
	}
	if !signatureOwnedBy(signature.Role, appCtx, userID) {
		return domain.AK07Detail{}, domain.ErrInvalidToken
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkSignatureUsed(txCtx, signature.ID, now, ip, userAgent); err != nil {
			return err
		}
		return s.repo.MarkAccepted(txCtx, signature.ApplicationID, userID)
	})
	if err != nil {
		return domain.AK07Detail{}, err
	}

	s.publishStepSigned(ctx, appCtx, signature.ApplicationID, domain.SignatureEntityAK07)
	return s.Detail(ctx, signature.ApplicationID, userID)
}

// List mendaftar FR.AK.07 sesuai filter (asesi mine / asesor assigned / staff).
func (s *Service) List(ctx context.Context, params domain.AK07ListParams) (domain.AK07ListResult, error) {
	return s.repo.ListApplications(ctx, params)
}

// ApplicationContext mengembalikan konteks permohonan (dipakai middleware otorisasi).
func (s *Service) ApplicationContext(ctx context.Context, applicationID string) (domain.ApplicationContext, error) {
	return s.repo.FindApplicationContext(ctx, applicationID)
}

// --- Master Bagian A (dikelola Admin) ---

func (s *Service) ListMasters(ctx context.Context, params domain.MasterListParams) (domain.MasterListResult, error) {
	return s.repo.ListMasters(ctx, params)
}

func (s *Service) GetMaster(ctx context.Context, id string) (domain.ReasonableAdjustment, error) {
	return s.repo.FindMasterByID(ctx, id)
}

func (s *Service) CreateMaster(ctx context.Context, cmd MasterCommand) (domain.ReasonableAdjustment, error) {
	master := domain.ReasonableAdjustment{
		ID:             id.New(),
		Code:           cmd.Code,
		Characteristic: cmd.Characteristic,
		SortOrder:      cmd.SortOrder,
		IsActive:       cmd.IsActive,
		Options:        buildOptions(cmd.Options),
	}
	return s.repo.CreateMaster(ctx, master)
}

// PatchMaster mengubah sebagian baris master; options (bila dikirim) menggantikan
// seluruh opsi master.
func (s *Service) PatchMaster(ctx context.Context, id string, cmd MasterPatchCommand) (domain.ReasonableAdjustment, error) {
	patch := domain.MasterPatch{
		ID:             id,
		Code:           cmd.Code,
		Characteristic: cmd.Characteristic,
		SortOrder:      cmd.SortOrder,
		IsActive:       cmd.IsActive,
	}
	if cmd.Options != nil {
		options := buildOptions(*cmd.Options)
		patch.Options = &options
	}
	return s.repo.PatchMaster(ctx, patch)
}

func (s *Service) DeleteMaster(ctx context.Context, id string) error {
	return s.repo.DeleteMaster(ctx, id)
}

// buildOptions menghasilkan ID baru untuk opsi yang belum punya ID (baru).
func buildOptions(items []MasterOptionCommand) []domain.ReasonableAdjustmentOption {
	options := make([]domain.ReasonableAdjustmentOption, 0, len(items))
	for _, item := range items {
		optionID := item.ID
		if optionID == "" {
			optionID = id.New()
		}
		options = append(options, domain.ReasonableAdjustmentOption{
			ID:        optionID,
			Option:    item.Option,
			SortOrder: item.SortOrder,
			IsActive:  item.IsActive,
		})
	}
	return options
}

// --- Command & result types ---

type SaveDraftRow struct {
	ReasonableAdjustmentID string
	IsRequired             *bool
	Description            *string
	OptionIDs              []string
}

type SaveDraftCommand struct {
	ApplicationID                string
	PreparedBy                   string
	HasLimitation                *bool
	Note                         *string
	Answers                      []bool
	IndustryStandardReference    *string
	SOPReference                 *string
	TechnicalRegulationReference *string
	Rows                         []SaveDraftRow
}

// SubmitResult adalah hasil pengajuan FR.AK.07: detail + token QR mentah (hanya
// muncul sekali).
type SubmitResult struct {
	Form        domain.AK07Detail
	VerifyToken string
}

type MasterOptionCommand struct {
	ID        string
	Option    string
	SortOrder int
	IsActive  bool
}

type MasterCommand struct {
	Code           string
	Characteristic string
	SortOrder      int
	IsActive       bool
	Options        []MasterOptionCommand
}

// MasterPatchCommand adalah perubahan parsial master (PATCH): hanya field yang
// tidak nil yang diubah; Options, bila tidak nil, menggantikan seluruh opsi.
type MasterPatchCommand struct {
	Code           *string
	Characteristic *string
	SortOrder      *int
	IsActive       *bool
	Options        *[]MasterOptionCommand
}
