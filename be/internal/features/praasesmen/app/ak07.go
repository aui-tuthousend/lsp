package app

import (
	"context"
	"errors"
	"time"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/cache"
	"lsp/internal/platform/id"
)

// --- FR.AK.07: Ceklis Penyesuaian yang Wajar dan Beralasan ---

// Detail mengambil agregat FR.AK.07 sebuah permohonan: konteks permohonan,
// header (bila sudah ada), dan seluruh baris master Bagian A beserta jawabannya.
// Token QR berpasangan yang sudah terbit (pending & masih berlaku) disertakan
// agar bisa ditampilkan ulang; token asesor terbit saat Submit, token asesi
// terbit setelah asesor menandatangani (lihat Submit/Verify). Token mentah
// hanya diekspos ke peran penandatangannya.
func (s *Service) Detail(ctx context.Context, applicationID, userID string) (domain.AK07Detail, error) {
	appCtx, err := s.repo.FindApplicationContext(ctx, applicationID)
	if err != nil {
		return domain.AK07Detail{}, err
	}
	all, err := s.allMasters(ctx)
	if err != nil {
		return domain.AK07Detail{}, err
	}
	masters := make([]domain.ReasonableAdjustment, 0, len(all))
	for _, m := range all {
		if m.IsActive {
			masters = append(masters, m)
		}
	}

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

	locked := form != nil && (form.Status != domain.StatusDraft || form.SubmittedAt != nil)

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
		if existing.Status != domain.StatusDraft || existing.SubmittedAt != nil {
			return domain.AK07Detail{}, domain.ErrNotDraft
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

// Submit memvalidasi kelengkapan FR.AK.07, menandainya diajukan (form terkunci),
// lalu menerbitkan token QR asesor. Token QR asesi baru diterbitkan setelah
// asesor menandatangani (lihat Verify).
func (s *Service) Submit(ctx context.Context, applicationID, userID string) (domain.AK07Detail, error) {
	form, err := s.repo.FindApplicationByApplicationID(ctx, applicationID)
	if err != nil {
		return domain.AK07Detail{}, err
	}
	if form.Status != domain.StatusDraft || form.SubmittedAt != nil {
		return domain.AK07Detail{}, domain.ErrNotDraft
	}
	if form.HasLimitation == nil {
		return domain.AK07Detail{}, domain.ErrIncomplete
	}
	potentials, err := s.repo.ListApplicationPotentialIDs(ctx, applicationID)
	if err != nil {
		return domain.AK07Detail{}, err
	}
	if len(potentials) == 0 {
		return domain.AK07Detail{}, domain.ErrPotentialRequired
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.MarkSubmitted(txCtx, applicationID, time.Now().UTC()); err != nil {
			return err
		}
		_, err := s.issueStepToken(txCtx, applicationID, domain.SignatureEntityAK07, domain.SignatureRoleAsesor)
		return err
	})
	if err != nil {
		return domain.AK07Detail{}, err
	}
	return s.Detail(ctx, applicationID, userID)
}

// Verify menandai satu QR (asesor/asesi) FR.AK.07 terpakai. Urutan wajib asesor
// dulu; bila keduanya sudah menandatangani, FR.AK.07 menjadi ACCEPTED.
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
	if userID != "" && !signatureOwnedBy(signature.Role, appCtx, userID) {
		return domain.AK07Detail{}, domain.ErrInvalidToken
	}
	if err := s.assertSignerOrder(ctx, signature); err != nil {
		return domain.AK07Detail{}, err
	}

	err = s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := s.repo.MarkSignatureUsed(txCtx, signature.ID, now, ip, userAgent); err != nil {
			return err
		}
		// Asesor menandatangani lebih dulu → munculkan QR asesi (bila asesi belum
		// ttd). Bila asesi sudah ttd (mis. revisi pasca-penolakan validator),
		// langkah ini langsung dilengkapi tanpa ttd asesi ulang.
		used, err := s.repo.CountUsedSignatures(txCtx, signature.ApplicationID, domain.SignatureEntityAK07)
		if err != nil {
			return err
		}
		if used < 2 {
			if signature.Role == domain.SignatureRoleAsesor {
				_, err := s.issueStepToken(txCtx, signature.ApplicationID, domain.SignatureEntityAK07, domain.SignatureRoleAsesi)
				return err
			}
			return nil
		}
		// Kedua pihak sudah ttd → AK.07 ACCEPTED.
		if err := s.repo.MarkAccepted(txCtx, signature.ApplicationID, userID); err != nil {
			return err
		}
		return s.approvePreAssessmentIfComplete(txCtx, appCtx, signature.ApplicationID)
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

// allMasters mengambil seluruh master Bagian A (aktif maupun tidak) lewat cache;
// penyaringan active_only dilakukan pemanggil agar satu key melayani semua varian.
func (s *Service) allMasters(ctx context.Context) ([]domain.ReasonableAdjustment, error) {
	result, err := cache.Aside(ctx, s.cache, cacheKeyRAMasters, masterCacheTTL, func(ctx context.Context) (domain.MasterListResult, error) {
		return s.repo.ListMasters(ctx, domain.MasterListParams{ActiveOnly: false})
	})
	if err != nil {
		return nil, err
	}
	return result.Items, nil
}

func (s *Service) ListMasters(ctx context.Context, params domain.MasterListParams) (domain.MasterListResult, error) {
	all, err := s.allMasters(ctx)
	if err != nil {
		return domain.MasterListResult{}, err
	}
	filtered := make([]domain.ReasonableAdjustment, 0, len(all))
	for _, m := range all {
		if params.ActiveOnly && !m.IsActive {
			continue
		}
		filtered = append(filtered, m)
	}
	return domain.MasterListResult{
		Items: paginate(filtered, params.Limit, params.Offset),
		Total: len(filtered),
	}, nil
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
	result, err := s.repo.CreateMaster(ctx, master)
	if err != nil {
		return domain.ReasonableAdjustment{}, err
	}
	s.cache.Del(ctx, cacheKeyRAMasters)
	return result, nil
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
	result, err := s.repo.PatchMaster(ctx, patch)
	if err != nil {
		return domain.ReasonableAdjustment{}, err
	}
	s.cache.Del(ctx, cacheKeyRAMasters)
	return result, nil
}

func (s *Service) DeleteMaster(ctx context.Context, id string) error {
	if err := s.repo.DeleteMaster(ctx, id); err != nil {
		return err
	}
	s.cache.Del(ctx, cacheKeyRAMasters)
	return nil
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

// MasterOptionCommand adalah satu opsi master Bagian A pada perintah tulis.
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
