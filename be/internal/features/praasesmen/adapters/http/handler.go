package http

import (
	"context"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/praasesmen/app"
	"lsp/internal/features/praasesmen/domain"
	usersdomain "lsp/internal/features/users/domain"
	"lsp/internal/platform/auth"
	httpplatform "lsp/internal/platform/http"
)

type Handler struct {
	service *app.Service
}

func NewHandler(service *app.Service) *Handler {
	return &Handler{service: service}
}

// --- FR.AK.01 (Pra-Asesmen & Persetujuan Asesmen) ---

func (h *Handler) ListPreAssessments(ctx context.Context, input *ListPreAssessmentsInput) (*httpplatform.PagedResponse[PreAssessmentListItemDTO], error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	limit := input.SafeLimit()
	params := domain.PreAssessmentListParams{Status: input.Status, Limit: limit, Offset: input.Offset()}
	switch claims.Role {
	case string(usersdomain.RoleAsesi):
		params.UserID = claims.UserID
	case string(usersdomain.RoleAsesor):
		params.AsesorID = claims.UserID
	}
	result, err := h.service.ListPreAssessments(ctx, params)
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]PreAssessmentListItemDTO, 0, len(result.Items))
	for _, item := range result.Items {
		items = append(items, toPreAssessmentListItemDTO(item))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

// GetPreAssessmentDetail mengambil header pra-asesmen (FR.AK.01) + jejak validasi.
func (h *Handler) GetPreAssessmentDetail(ctx context.Context, input *GetPreAssessmentDetailInput) (*PreAssessmentDetailOutput, error) {
	detail, err := h.service.PreAssessmentDetail(ctx, input.ApplicationID)
	if err != nil {
		return nil, mapError(err)
	}
	return &PreAssessmentDetailOutput{Body: toPreAssessmentDetailDTO(detail)}, nil
}

// ValidatePreAssessment menetapkan keputusan validasi (validator).
func (h *Handler) ValidatePreAssessment(ctx context.Context, input *ValidatePreAssessmentInput) (*PreAssessmentDetailOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.ValidatePreAssessment(ctx, input.ApplicationID, claims.UserID,
		input.Body.Valid, input.Body.Note)
	if err != nil {
		return nil, mapError(err)
	}
	return &PreAssessmentDetailOutput{Body: toPreAssessmentDetailDTO(detail)}, nil
}

// GetAgreement mengambil persetujuan asesmen (FR.AK.01). Murni baca; token QR
// yang sudah terbit (pending) disertakan bila ada.
func (h *Handler) GetAgreement(ctx context.Context, input *GetAgreementInput) (*AgreementOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.AgreementDetail(ctx, input.ApplicationID, claims.UserID)
	if err != nil {
		return nil, mapError(err)
	}
	return &AgreementOutput{Body: toAgreementDetailDTO(detail)}, nil
}

// SubmitAgreement memvalidasi & mengajukan FR.AK.01 (asesor) dan menerbitkan QR asesor.
func (h *Handler) SubmitAgreement(ctx context.Context, input *SubmitAgreementInput) (*AgreementOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.SubmitAgreement(ctx, input.ApplicationID, claims.UserID)
	if err != nil {
		return nil, mapError(err)
	}
	return &AgreementOutput{Body: toAgreementDetailDTO(detail)}, nil
}

func (h *Handler) SaveAgreement(ctx context.Context, input *SaveAgreementInput) (*AgreementOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.SaveAgreementDraft(ctx, app.SaveAgreementCommand{
		ApplicationID:      input.ApplicationID,
		PreparedBy:         claims.UserID,
		ImplementationDate: parseDate(input.Body.ImplementationDate),
		ImplementationTime: input.Body.ImplementationTime,
		Statements:         input.Body.Statements,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &AgreementOutput{Body: toAgreementDetailDTO(detail)}, nil
}

func (h *Handler) VerifyAgreement(ctx context.Context, input *VerifyAgreementInput) (*AgreementOutput, error) {
	// Rute publik (bearer token QR): userID kosong bila diakses tanpa sesi.
	claims, _ := auth.ClaimsFromContext(ctx)
	detail, err := h.service.VerifyAgreementSignature(ctx, claims.UserID, input.Body.Token,
		httpplatform.ClientIP(input.ForwardedFor), httpplatform.HeaderValue(input.UserAgent))
	if err != nil {
		return nil, mapError(err)
	}
	return &AgreementOutput{Body: toAgreementDetailDTO(detail)}, nil
}

// SignatureStatus mengembalikan status token QR pra-asesmen (halaman verifikasi).
func (h *Handler) SignatureStatus(ctx context.Context, input *SignatureStatusInput) (*SignatureStatusOutput, error) {
	// Rute publik (bearer token QR): userID kosong bila diakses tanpa sesi.
	claims, _ := auth.ClaimsFromContext(ctx)
	info, err := h.service.SignatureStatus(ctx, claims.UserID, input.Token)
	if err != nil {
		return nil, mapError(err)
	}
	return &SignatureStatusOutput{Body: SignatureStatusDTO{
		Entity:        info.Entity,
		Status:        info.Status,
		ApplicationID: info.ApplicationID,
		Role:          info.Role,
	}}, nil
}

// ExportSignatures mengembalikan status ttd QR (kedua peran, tanpa masking) tiap
// step pra-asesmen sebuah permohonan, untuk keperluan export dokumen.
func (h *Handler) ExportSignatures(ctx context.Context, input *ExportSignaturesInput) (*ExportSignaturesOutput, error) {
	statuses, err := h.service.ExportSignatures(ctx, input.ApplicationID)
	if err != nil {
		return nil, mapError(err)
	}
	body := make(map[string]ExportSignatureDTO, len(statuses))
	for entity, status := range statuses {
		body[entity] = toExportSignatureDTO(status)
	}
	return &ExportSignaturesOutput{Body: body}, nil
}

// --- FR.AK.07 ---

// GetAK07 mengambil ceklis penyesuaian wajar (FR.AK.07). Murni baca; token QR
// berpasangan yang sudah terbit (pending) disertakan bila ada.
func (h *Handler) GetAK07(ctx context.Context, input *GetAK07Input) (*AK07Output, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.Detail(ctx, input.ApplicationID, claims.UserID)
	if err != nil {
		return nil, mapError(err)
	}
	return &AK07Output{Body: toAK07DetailDTO(detail)}, nil
}

// SaveAK07 menyimpan draf FR.AK.07 (asesor): header + jawaban per baris Bagian A.
func (h *Handler) SaveAK07(ctx context.Context, input *SaveAK07Input) (*AK07Output, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	rows := make([]app.SaveDraftRow, 0, len(input.Body.Rows))
	for _, row := range input.Body.Rows {
		rows = append(rows, app.SaveDraftRow{
			ReasonableAdjustmentID: row.ReasonableAdjustmentID,
			IsRequired:             row.IsRequired,
			Description:            row.Description,
			OptionIDs:              row.OptionIDs,
		})
	}
	detail, err := h.service.SaveDraft(ctx, app.SaveDraftCommand{
		ApplicationID:                input.ApplicationID,
		PreparedBy:                   claims.UserID,
		HasLimitation:                input.Body.HasLimitation,
		Note:                         input.Body.Note,
		Answers:                      input.Body.Answers,
		IndustryStandardReference:    input.Body.IndustryStandardReference,
		SOPReference:                 input.Body.SOPReference,
		TechnicalRegulationReference: input.Body.TechnicalRegulationReference,
		Rows:                         rows,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &AK07Output{Body: toAK07DetailDTO(detail)}, nil
}

func (h *Handler) SubmitAK07(ctx context.Context, input *SubmitAK07Input) (*AK07Output, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.Submit(ctx, input.ApplicationID, claims.UserID)
	if err != nil {
		return nil, mapError(err)
	}
	return &AK07Output{Body: toAK07DetailDTO(detail)}, nil
}

func (h *Handler) VerifyAK07(ctx context.Context, input *VerifyAK07Input) (*AK07Output, error) {
	// Rute publik (bearer token QR): userID kosong bila diakses tanpa sesi.
	claims, _ := auth.ClaimsFromContext(ctx)
	detail, err := h.service.Verify(ctx, claims.UserID, input.Body.Token,
		httpplatform.ClientIP(input.ForwardedFor), httpplatform.HeaderValue(input.UserAgent))
	if err != nil {
		return nil, mapError(err)
	}
	return &AK07Output{Body: toAK07DetailDTO(detail)}, nil
}

func (h *Handler) ListAK07(ctx context.Context, input *ListAK07Input) (*httpplatform.PagedResponse[AK07ListItemDTO], error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	limit := input.SafeLimit()
	params := domain.AK07ListParams{Status: input.Status, Limit: limit, Offset: input.Offset()}
	switch claims.Role {
	case string(usersdomain.RoleAsesi):
		params.UserID = claims.UserID
	case string(usersdomain.RoleAsesor):
		params.AsesorID = claims.UserID
	}
	result, err := h.service.List(ctx, params)
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]AK07ListItemDTO, 0, len(result.Items))
	for _, item := range result.Items {
		items = append(items, toAK07ListItemDTO(item))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

// --- Master Bagian A (Admin) ---

func (h *Handler) ListMasters(ctx context.Context, input *ListMastersInput) (*httpplatform.PagedResponse[MasterDTO], error) {
	limit := input.SafeLimit()
	result, err := h.service.ListMasters(ctx, domain.MasterListParams{
		ActiveOnly: input.ActiveOnly,
		Limit:      limit,
		Offset:     input.Offset(),
	})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]MasterDTO, 0, len(result.Items))
	for _, m := range result.Items {
		items = append(items, toMasterDTO(m))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

func (h *Handler) GetMaster(ctx context.Context, input *GetMasterInput) (*MasterOutput, error) {
	master, err := h.service.GetMaster(ctx, input.ID)
	if err != nil {
		return nil, mapError(err)
	}
	return &MasterOutput{Body: toMasterDTO(master)}, nil
}

func (h *Handler) CreateMaster(ctx context.Context, input *CreateMasterInput) (*MasterOutput, error) {
	master, err := h.service.CreateMaster(ctx, toMasterCommand(input.Body))
	if err != nil {
		return nil, mapError(err)
	}
	return &MasterOutput{Body: toMasterDTO(master)}, nil
}

func (h *Handler) UpdateMaster(ctx context.Context, input *UpdateMasterInput) (*MasterOutput, error) {
	master, err := h.service.PatchMaster(ctx, input.ID, toMasterPatchCommand(input.Body))
	if err != nil {
		return nil, mapError(err)
	}
	return &MasterOutput{Body: toMasterDTO(master)}, nil
}

func (h *Handler) DeleteMaster(ctx context.Context, input *DeleteMasterInput) (*DeleteOutput, error) {
	if err := h.service.DeleteMaster(ctx, input.ID); err != nil {
		return nil, mapError(err)
	}
	return &DeleteOutput{}, nil
}

// --- FR.AK.04 (Banding Asesmen) ---

func (h *Handler) GetAppeal(ctx context.Context, input *GetAppealInput) (*AppealOutput, error) {
	detail, err := h.service.AppealDetail(ctx, input.ApplicationID)
	if err != nil {
		return nil, mapError(err)
	}
	return &AppealOutput{Body: toAppealDetailDTO(detail)}, nil
}

func (h *Handler) ListAppeals(ctx context.Context, input *ListAppealsInput) (*httpplatform.PagedResponse[AppealListItemDTO], error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	limit := input.SafeLimit()
	params := domain.AppealListParams{Status: input.Status, Limit: limit, Offset: input.Offset()}
	switch claims.Role {
	case string(usersdomain.RoleAsesi):
		params.UserID = claims.UserID
	case string(usersdomain.RoleAsesor):
		params.AsesorID = claims.UserID
	}
	result, err := h.service.ListAppeals(ctx, params)
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]AppealListItemDTO, 0, len(result.Items))
	for _, item := range result.Items {
		items = append(items, toAppealListItemDTO(item))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

func (h *Handler) SaveAppeal(ctx context.Context, input *SaveAppealInput) (*AppealOutput, error) {
	detail, err := h.service.SaveAppealDraft(ctx, app.SaveAppealCommand{
		ApplicationID:       input.ApplicationID,
		ProcessExplained:    input.Body.ProcessExplained,
		DiscussedWithAsesor: input.Body.DiscussedWithAsesor,
		InvolvesThirdParty:  input.Body.InvolvesThirdParty,
		AppealReason:        input.Body.AppealReason,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &AppealOutput{Body: toAppealDetailDTO(detail)}, nil
}

func (h *Handler) SubmitAppeal(ctx context.Context, input *SubmitAppealInput) (*AppealOutput, error) {
	detail, err := h.service.SubmitAppeal(ctx, input.ApplicationID)
	if err != nil {
		return nil, mapError(err)
	}
	return &AppealOutput{Body: toAppealDetailDTO(detail)}, nil
}

func (h *Handler) DecideAppeal(ctx context.Context, input *DecideAppealInput) (*AppealOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.DecideAppeal(ctx, app.DecideAppealCommand{
		ApplicationID: input.ApplicationID,
		IsAccepted:    input.Body.IsAccepted,
		AdminNote:     input.Body.AdminNote,
		ProcessedBy:   claims.UserID,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &AppealOutput{Body: toAppealDetailDTO(detail)}, nil
}

// --- FR.MAPA.01 (Rencana Asesmen) ---

func (h *Handler) GetPlan(ctx context.Context, input *GetPlanInput) (*PlanOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.PlanDetail(ctx, input.ApplicationID, claims.UserID)
	if err != nil {
		return nil, mapError(err)
	}
	return &PlanOutput{Body: toPlanDetailDTO(detail)}, nil
}

func (h *Handler) ListPlans(ctx context.Context, input *ListPlansInput) (*httpplatform.PagedResponse[PlanListItemDTO], error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	limit := input.SafeLimit()
	params := domain.PlanListParams{Status: input.Status, Limit: limit, Offset: input.Offset()}
	switch claims.Role {
	case string(usersdomain.RoleAsesi):
		params.UserID = claims.UserID
	case string(usersdomain.RoleAsesor):
		params.AsesorID = claims.UserID
	}
	result, err := h.service.ListPlans(ctx, params)
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]PlanListItemDTO, 0, len(result.Items))
	for _, item := range result.Items {
		items = append(items, toPlanListItemDTO(item))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

func (h *Handler) SavePlan(ctx context.Context, input *SavePlanInput) (*PlanOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.SavePlanDraft(ctx, app.SavePlanCommand{
		ApplicationID: input.ApplicationID,
		PreparedBy:    claims.UserID,
		Note:          input.Body.Note,
		Units:         toPlanUnitCommands(input.Body.Units),
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &PlanOutput{Body: toPlanDetailDTO(detail)}, nil
}

func (h *Handler) SubmitPlan(ctx context.Context, input *SubmitPlanInput) (*PlanOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.SubmitPlan(ctx, input.ApplicationID, claims.UserID)
	if err != nil {
		return nil, mapError(err)
	}
	return &PlanOutput{Body: toPlanDetailDTO(detail)}, nil
}

func (h *Handler) VerifyPlan(ctx context.Context, input *VerifyPlanInput) (*PlanOutput, error) {
	// Rute publik (bearer token QR): userID kosong bila diakses tanpa sesi.
	claims, _ := auth.ClaimsFromContext(ctx)
	detail, err := h.service.VerifyPlanSignature(ctx, claims.UserID, input.Body.Token,
		httpplatform.ClientIP(input.ForwardedFor), httpplatform.HeaderValue(input.UserAgent))
	if err != nil {
		return nil, mapError(err)
	}
	return &PlanOutput{Body: toPlanDetailDTO(detail)}, nil
}

// --- FR.MAPA.02 (Peta Instrumen Asesmen) ---

func (h *Handler) GetApplicationInstruments(ctx context.Context, input *GetApplicationInstrumentsInput) (*ApplicationInstrumentsOutput, error) {
	detail, err := h.service.ApplicationInstrumentDetail(ctx, input.ApplicationID)
	if err != nil {
		return nil, mapError(err)
	}
	return &ApplicationInstrumentsOutput{Body: toApplicationInstrumentDetailDTO(detail)}, nil
}

func (h *Handler) SaveApplicationInstruments(ctx context.Context, input *SaveApplicationInstrumentsInput) (*ApplicationInstrumentsOutput, error) {
	entries := make([]domain.ApplicationInstrumentEntry, 0, len(input.Body.Entries))
	for _, e := range input.Body.Entries {
		entries = append(entries, domain.ApplicationInstrumentEntry{
			InstrumentID:             e.InstrumentID,
			CompetencyUnitID:         e.CompetencyUnitID,
			CompetencyUnitCriteriaID: e.CompetencyUnitCriteriaID,
		})
	}
	detail, err := h.service.SaveApplicationInstruments(ctx, input.ApplicationID, entries)
	if err != nil {
		return nil, mapError(err)
	}
	return &ApplicationInstrumentsOutput{Body: toApplicationInstrumentDetailDTO(detail)}, nil
}

// --- Master instrumen asesmen & potensi asesi ---

func (h *Handler) ListInstruments(ctx context.Context, input *ListInstrumentsInput) (*httpplatform.PagedResponse[InstrumentDTO], error) {
	limit := input.SafeLimit()
	result, err := h.service.ListInstruments(ctx, domain.InstrumentListParams{
		ActiveOnly: input.ActiveOnly, Limit: limit, Offset: input.Offset(),
	})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]InstrumentDTO, 0, len(result.Items))
	for _, m := range result.Items {
		items = append(items, toInstrumentDTO(m))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

func (h *Handler) GetInstrument(ctx context.Context, input *GetInstrumentInput) (*InstrumentOutput, error) {
	m, err := h.service.GetInstrument(ctx, input.ID)
	if err != nil {
		return nil, mapError(err)
	}
	return &InstrumentOutput{Body: toInstrumentDTO(m)}, nil
}

func (h *Handler) CreateInstrument(ctx context.Context, input *CreateInstrumentInput) (*InstrumentOutput, error) {
	m, err := h.service.CreateInstrument(ctx, app.InstrumentCommand{
		Code:      input.Body.Code,
		Name:      input.Body.Name,
		SortOrder: input.Body.SortOrder,
		IsActive:  input.Body.IsActive == nil || *input.Body.IsActive,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &InstrumentOutput{Body: toInstrumentDTO(m)}, nil
}

func (h *Handler) UpdateInstrument(ctx context.Context, input *UpdateInstrumentInput) (*InstrumentOutput, error) {
	m, err := h.service.PatchInstrument(ctx, input.ID, app.InstrumentPatchCommand{
		Code:      input.Body.Code,
		Name:      input.Body.Name,
		SortOrder: input.Body.SortOrder,
		IsActive:  input.Body.IsActive,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &InstrumentOutput{Body: toInstrumentDTO(m)}, nil
}

func (h *Handler) DeleteInstrument(ctx context.Context, input *DeleteInstrumentInput) (*DeleteOutput, error) {
	if err := h.service.DeleteInstrument(ctx, input.ID); err != nil {
		return nil, mapError(err)
	}
	return &DeleteOutput{}, nil
}

// --- Master metode asesmen (FR.MAPA.01) ---

func (h *Handler) ListMethods(ctx context.Context, input *ListMethodsInput) (*httpplatform.PagedResponse[MethodDTO], error) {
	limit := input.SafeLimit()
	result, err := h.service.ListMethods(ctx, domain.MethodListParams{
		ActiveOnly: input.ActiveOnly, MukID: input.MukID, Limit: limit, Offset: input.Offset(),
	})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]MethodDTO, 0, len(result.Items))
	for _, m := range result.Items {
		items = append(items, toMethodDTO(m))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

func (h *Handler) GetMethod(ctx context.Context, input *GetMethodInput) (*MethodOutput, error) {
	m, err := h.service.GetMethod(ctx, input.ID)
	if err != nil {
		return nil, mapError(err)
	}
	return &MethodOutput{Body: toMethodDTO(m)}, nil
}

func (h *Handler) CreateMethod(ctx context.Context, input *CreateMethodInput) (*MethodOutput, error) {
	m, err := h.service.CreateMethod(ctx, app.MethodCommand{
		Code:          input.Body.Code,
		Name:          input.Body.Name,
		SortOrder:     input.Body.SortOrder,
		IsActive:      input.Body.IsActive == nil || *input.Body.IsActive,
		MukID:         input.Body.MukID,
		InstrumentIDs: input.Body.InstrumentIDs,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &MethodOutput{Body: toMethodDTO(m)}, nil
}

func (h *Handler) UpdateMethod(ctx context.Context, input *UpdateMethodInput) (*MethodOutput, error) {
	m, err := h.service.PatchMethod(ctx, input.ID, app.MethodPatchCommand{
		Code:          input.Body.Code,
		Name:          input.Body.Name,
		SortOrder:     input.Body.SortOrder,
		IsActive:      input.Body.IsActive,
		MukID:         input.Body.MukID,
		InstrumentIDs: input.Body.InstrumentIDs,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &MethodOutput{Body: toMethodDTO(m)}, nil
}

func (h *Handler) DeleteMethod(ctx context.Context, input *DeleteMethodInput) (*DeleteOutput, error) {
	if err := h.service.DeleteMethod(ctx, input.ID); err != nil {
		return nil, mapError(err)
	}
	return &DeleteOutput{}, nil
}

// --- Master MUK (Materi Uji Kompetensi) ---

func (h *Handler) ListMUKs(ctx context.Context, input *ListMUKsInput) (*httpplatform.PagedResponse[MUKDTO], error) {
	limit := input.SafeLimit()
	result, err := h.service.ListMUKs(ctx, domain.MUKListParams{
		ActiveOnly: input.ActiveOnly, Limit: limit, Offset: input.Offset(),
	})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]MUKDTO, 0, len(result.Items))
	for _, m := range result.Items {
		items = append(items, toMUKDTO(m))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

func (h *Handler) GetMUK(ctx context.Context, input *GetMUKInput) (*MUKOutput, error) {
	m, err := h.service.GetMUK(ctx, input.ID)
	if err != nil {
		return nil, mapError(err)
	}
	return &MUKOutput{Body: toMUKDTO(m)}, nil
}

// ActiveMUK mengembalikan kode MUK yang sedang aktif (maksimal satu) untuk
// footer dokumen export pra-asesmen. Code kosong bila belum ada MUK aktif.
func (h *Handler) ActiveMUK(ctx context.Context, input *ActiveMUKInput) (*ActiveMUKOutput, error) {
	result, err := h.service.ListMUKs(ctx, domain.MUKListParams{ActiveOnly: true, Limit: 1})
	if err != nil {
		return nil, mapError(err)
	}
	code := ""
	if len(result.Items) > 0 {
		code = result.Items[0].Code
	}
	return &ActiveMUKOutput{Body: ActiveMUKDTO{Code: code}}, nil
}

func (h *Handler) CreateMUK(ctx context.Context, input *CreateMUKInput) (*MUKOutput, error) {
	// Default nonaktif: hanya satu MUK boleh aktif, diaktifkan lewat toggle.
	m, err := h.service.CreateMUK(ctx, app.MUKCommand{
		Code:     input.Body.Code,
		IsActive: input.Body.IsActive != nil && *input.Body.IsActive,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &MUKOutput{Body: toMUKDTO(m)}, nil
}

func (h *Handler) UpdateMUK(ctx context.Context, input *UpdateMUKInput) (*MUKOutput, error) {
	m, err := h.service.PatchMUK(ctx, input.ID, app.MUKPatchCommand{
		Code:     input.Body.Code,
		IsActive: input.Body.IsActive,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &MUKOutput{Body: toMUKDTO(m)}, nil
}

func (h *Handler) DeleteMUK(ctx context.Context, input *DeleteMUKInput) (*DeleteOutput, error) {
	if err := h.service.DeleteMUK(ctx, input.ID); err != nil {
		return nil, mapError(err)
	}
	return &DeleteOutput{}, nil
}

// --- Pemetaan unit kompetensi -> metode asesmen (Admin LSP) ---

func (h *Handler) GetUnitMethods(ctx context.Context, input *GetUnitMethodsInput) (*UnitMethodsOutput, error) {
	detail, err := h.service.UnitMethodDetail(ctx, input.SchemaID, input.PotentialID, input.TukTypeID)
	if err != nil {
		return nil, mapError(err)
	}
	return &UnitMethodsOutput{Body: toUnitMethodDetailDTO(detail)}, nil
}

func (h *Handler) SaveUnitMethods(ctx context.Context, input *SaveUnitMethodsInput) (*UnitMethodsOutput, error) {
	units := make([]app.UnitMethodItemCommand, 0, len(input.Body.Units))
	for _, u := range input.Body.Units {
		units = append(units, app.UnitMethodItemCommand{
			CompetencyUnitID: u.CompetencyUnitID,
			MethodIDs:        u.MethodIDs,
		})
	}
	detail, err := h.service.SaveUnitMethods(ctx, input.SchemaID, input.PotentialID, input.TukTypeID, app.SaveUnitMethodsCommand{Units: units})
	if err != nil {
		return nil, mapError(err)
	}
	return &UnitMethodsOutput{Body: toUnitMethodDetailDTO(detail)}, nil
}

func (h *Handler) ListPotentials(ctx context.Context, input *ListPotentialsInput) (*httpplatform.PagedResponse[PotentialDTO], error) {
	limit := input.SafeLimit()
	result, err := h.service.ListPotentials(ctx, domain.PotentialListParams{
		ActiveOnly: input.ActiveOnly, Limit: limit, Offset: input.Offset(),
	})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]PotentialDTO, 0, len(result.Items))
	for _, m := range result.Items {
		items = append(items, toPotentialDTO(m))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

func (h *Handler) GetPotential(ctx context.Context, input *GetPotentialInput) (*PotentialOutput, error) {
	m, err := h.service.GetPotential(ctx, input.ID)
	if err != nil {
		return nil, mapError(err)
	}
	return &PotentialOutput{Body: toPotentialDTO(m)}, nil
}

func (h *Handler) CreatePotential(ctx context.Context, input *CreatePotentialInput) (*PotentialOutput, error) {
	m, err := h.service.CreatePotential(ctx, app.PotentialCommand{
		Code:      input.Body.Code,
		Label:     input.Body.Label,
		SortOrder: input.Body.SortOrder,
		IsActive:  input.Body.IsActive == nil || *input.Body.IsActive,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &PotentialOutput{Body: toPotentialDTO(m)}, nil
}

func (h *Handler) UpdatePotential(ctx context.Context, input *UpdatePotentialInput) (*PotentialOutput, error) {
	m, err := h.service.PatchPotential(ctx, input.ID, app.PotentialPatchCommand{
		Code:      input.Body.Code,
		Label:     input.Body.Label,
		SortOrder: input.Body.SortOrder,
		IsActive:  input.Body.IsActive,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &PotentialOutput{Body: toPotentialDTO(m)}, nil
}

func (h *Handler) DeletePotential(ctx context.Context, input *DeletePotentialInput) (*DeleteOutput, error) {
	if err := h.service.DeletePotential(ctx, input.ID); err != nil {
		return nil, mapError(err)
	}
	return &DeleteOutput{}, nil
}

func (h *Handler) GetApplicationPotentials(ctx context.Context, input *GetApplicationPotentialsInput) (*ApplicationPotentialsOutput, error) {
	detail, err := h.service.ApplicationPotentials(ctx, input.ApplicationID)
	if err != nil {
		return nil, mapError(err)
	}
	return &ApplicationPotentialsOutput{Body: toApplicationPotentialsDTO(detail)}, nil
}

func (h *Handler) SaveApplicationPotentials(ctx context.Context, input *SaveApplicationPotentialsInput) (*ApplicationPotentialsOutput, error) {
	detail, err := h.service.SaveApplicationPotentials(ctx, input.ApplicationID, input.Body.PotentialIDs)
	if err != nil {
		return nil, mapError(err)
	}
	return &ApplicationPotentialsOutput{Body: toApplicationPotentialsDTO(detail)}, nil
}

// --- FR.AK.03 (Umpan Balik Asesi) ---

func (h *Handler) GetFeedback(ctx context.Context, input *GetFeedbackInput) (*FeedbackOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.FeedbackDetail(ctx, input.ApplicationID, claims.UserID)
	if err != nil {
		return nil, mapError(err)
	}
	return &FeedbackOutput{Body: toFeedbackDetailDTO(detail)}, nil
}

func (h *Handler) SaveFeedback(ctx context.Context, input *SaveFeedbackInput) (*FeedbackOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	rows := make([]app.SaveFeedbackRow, 0, len(input.Body.Rows))
	for _, row := range input.Body.Rows {
		rows = append(rows, app.SaveFeedbackRow{
			ComponentID: row.ComponentID,
			Result:      row.Result,
			Note:        row.Note,
		})
	}
	detail, err := h.service.SaveFeedbackDraft(ctx, app.SaveFeedbackCommand{
		ApplicationID: input.ApplicationID,
		UserID:        claims.UserID,
		OtherNotes:    input.Body.OtherNotes,
		Rows:          rows,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &FeedbackOutput{Body: toFeedbackDetailDTO(detail)}, nil
}

func (h *Handler) SubmitFeedback(ctx context.Context, input *SubmitFeedbackInput) (*FeedbackSubmitOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	var verifyToken string
	if input.Body != nil {
		verifyToken = httpplatform.DerefString(input.Body.VerifyToken)
	}
	result, err := h.service.SubmitFeedback(ctx, input.ApplicationID, claims.UserID, verifyToken)
	if err != nil {
		return nil, mapError(err)
	}
	return &FeedbackSubmitOutput{Body: FeedbackSubmitDTO{
		Form:        toFeedbackDetailDTO(result.Form),
		VerifyToken: result.VerifyToken,
	}}, nil
}

func (h *Handler) VerifyFeedback(ctx context.Context, input *VerifyFeedbackInput) (*FeedbackOutput, error) {
	// Rute publik (bearer token QR): userID kosong bila diakses tanpa sesi.
	claims, _ := auth.ClaimsFromContext(ctx)
	detail, err := h.service.VerifyFeedback(ctx, claims.UserID, input.Body.Token,
		httpplatform.ClientIP(input.ForwardedFor), httpplatform.HeaderValue(input.UserAgent))
	if err != nil {
		return nil, mapError(err)
	}
	return &FeedbackOutput{Body: toFeedbackDetailDTO(detail)}, nil
}

func (h *Handler) ListFeedback(ctx context.Context, input *ListFeedbackInput) (*httpplatform.PagedResponse[FeedbackListItemDTO], error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	limit := input.SafeLimit()
	params := domain.AsesiFeedbackListParams{Status: input.Status, Limit: limit, Offset: input.Offset()}
	switch claims.Role {
	case string(usersdomain.RoleAsesi):
		params.UserID = claims.UserID
	case string(usersdomain.RoleAsesor):
		params.AsesorID = claims.UserID
	}
	result, err := h.service.ListFeedback(ctx, params)
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]FeedbackListItemDTO, 0, len(result.Items))
	for _, item := range result.Items {
		items = append(items, toFeedbackListItemDTO(item))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

// --- Master komponen umpan balik (admin) ---

func (h *Handler) ListFeedbackComponents(ctx context.Context, input *ListFeedbackComponentsInput) (*httpplatform.PagedResponse[FeedbackComponentDTO], error) {
	limit := input.SafeLimit()
	result, err := h.service.ListFeedbackComponents(ctx, domain.FeedbackComponentListParams{
		ActiveOnly: input.ActiveOnly, Limit: limit, Offset: input.Offset(),
	})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]FeedbackComponentDTO, 0, len(result.Items))
	for _, m := range result.Items {
		items = append(items, toFeedbackComponentDTO(m))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

func (h *Handler) GetFeedbackComponent(ctx context.Context, input *GetFeedbackComponentInput) (*FeedbackComponentOutput, error) {
	m, err := h.service.GetFeedbackComponent(ctx, input.ID)
	if err != nil {
		return nil, mapError(err)
	}
	return &FeedbackComponentOutput{Body: toFeedbackComponentDTO(m)}, nil
}

func (h *Handler) CreateFeedbackComponent(ctx context.Context, input *CreateFeedbackComponentInput) (*FeedbackComponentOutput, error) {
	m, err := h.service.CreateFeedbackComponent(ctx, app.FeedbackComponentCommand{
		Code:      input.Body.Code,
		Component: input.Body.Component,
		SortOrder: input.Body.SortOrder,
		IsActive:  input.Body.IsActive == nil || *input.Body.IsActive,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &FeedbackComponentOutput{Body: toFeedbackComponentDTO(m)}, nil
}

func (h *Handler) UpdateFeedbackComponent(ctx context.Context, input *UpdateFeedbackComponentInput) (*FeedbackComponentOutput, error) {
	m, err := h.service.PatchFeedbackComponent(ctx, input.ID, app.FeedbackComponentPatchCommand{
		Code:      input.Body.Code,
		Component: input.Body.Component,
		SortOrder: input.Body.SortOrder,
		IsActive:  input.Body.IsActive,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &FeedbackComponentOutput{Body: toFeedbackComponentDTO(m)}, nil
}

func (h *Handler) DeleteFeedbackComponent(ctx context.Context, input *DeleteFeedbackComponentInput) (*DeleteOutput, error) {
	if err := h.service.DeleteFeedbackComponent(ctx, input.ID); err != nil {
		return nil, mapError(err)
	}
	return &DeleteOutput{}, nil
}

// --- FR.AK.02 (Rekaman Asesmen) ---

func (h *Handler) GetRecord(ctx context.Context, input *GetRecordInput) (*RecordOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.RecordDetail(ctx, input.ApplicationID, claims.UserID)
	if err != nil {
		return nil, mapError(err)
	}
	return &RecordOutput{Body: toRecordDetailDTO(detail)}, nil
}

func (h *Handler) SaveRecord(ctx context.Context, input *SaveRecordInput) (*RecordOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	units := make([]app.RecordUnitCommand, 0, len(input.Body.Units))
	for _, u := range input.Body.Units {
		units = append(units, app.RecordUnitCommand{CompetencyUnitID: u.CompetencyUnitID, Methods: u.Methods})
	}
	detail, err := h.service.SaveRecordDraft(ctx, app.SaveRecordCommand{
		ApplicationID: input.ApplicationID,
		UserID:        claims.UserID,
		IsRecommended: input.Body.IsRecommended,
		FollowUp:      input.Body.FollowUp,
		Comment:       input.Body.Comment,
		Units:         units,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &RecordOutput{Body: toRecordDetailDTO(detail)}, nil
}

// SubmitRecord memvalidasi & mengajukan FR.AK.02 (asesor) dan menerbitkan QR asesor.
func (h *Handler) SubmitRecord(ctx context.Context, input *SubmitRecordInput) (*RecordOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.SubmitRecord(ctx, input.ApplicationID, claims.UserID)
	if err != nil {
		return nil, mapError(err)
	}
	return &RecordOutput{Body: toRecordDetailDTO(detail)}, nil
}

func (h *Handler) VerifyRecord(ctx context.Context, input *VerifyRecordInput) (*RecordOutput, error) {
	// Rute publik (bearer token QR): userID kosong bila diakses tanpa sesi.
	claims, _ := auth.ClaimsFromContext(ctx)
	detail, err := h.service.VerifyRecord(ctx, claims.UserID, input.Body.Token,
		httpplatform.ClientIP(input.ForwardedFor), httpplatform.HeaderValue(input.UserAgent))
	if err != nil {
		return nil, mapError(err)
	}
	return &RecordOutput{Body: toRecordDetailDTO(detail)}, nil
}

func (h *Handler) ListRecords(ctx context.Context, input *ListRecordsInput) (*httpplatform.PagedResponse[RecordListItemDTO], error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	limit := input.SafeLimit()
	params := domain.AssessmentRecordListParams{Status: input.Status, Limit: limit, Offset: input.Offset()}
	switch claims.Role {
	case string(usersdomain.RoleAsesi):
		params.UserID = claims.UserID
	case string(usersdomain.RoleAsesor):
		params.AsesorID = claims.UserID
	}
	result, err := h.service.ListRecords(ctx, params)
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]RecordListItemDTO, 0, len(result.Items))
	for _, item := range result.Items {
		items = append(items, toRecordListItemDTO(item))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

// --- Konversi ---

func toAK07DetailDTO(d domain.AK07Detail) AK07DetailDTO {
	rows := make([]AK07RowDTO, 0, len(d.Rows))
	for _, row := range d.Rows {
		options := make([]AK07OptionDTO, 0, len(row.ReasonableAdjustment.Options))
		for _, o := range row.ReasonableAdjustment.Options {
			options = append(options, AK07OptionDTO{ID: o.ID, Option: o.Option})
		}
		dto := AK07RowDTO{
			ReasonableAdjustmentID: row.ReasonableAdjustment.ID,
			Code:                   row.ReasonableAdjustment.Code,
			Characteristic:         row.ReasonableAdjustment.Characteristic,
			Options:                options,
			SelectedOptionIDs:      []string{},
		}
		if row.Answer != nil {
			dto.IsRequired = row.Answer.IsRequired
			dto.Description = row.Answer.Description
			dto.HasAnswer = true
			if row.Answer.OptionIDs != nil {
				dto.SelectedOptionIDs = row.Answer.OptionIDs
			}
		}
		rows = append(rows, dto)
	}

	var form *AK07FormDTO
	if d.Form != nil {
		form = &AK07FormDTO{
			ID:                           d.Form.ID,
			Code:                         d.Form.Code,
			HasLimitation:                d.Form.HasLimitation,
			Note:                         d.Form.Note,
			Answers:                      d.Form.Answers,
			IndustryStandardReference:    d.Form.IndustryStandardReference,
			SOPReference:                 d.Form.SOPReference,
			TechnicalRegulationReference: d.Form.TechnicalRegulationReference,
			Status:                       string(d.Form.Status),
			SubmittedAt:                  d.Form.SubmittedAt,
			ProcessedAt:                  d.Form.ProcessedAt,
			CreatedAt:                    d.Form.CreatedAt,
			UpdatedAt:                    d.Form.UpdatedAt,
		}
		if form.Answers == nil {
			form.Answers = []bool{}
		}
	}

	return AK07DetailDTO{
		Application: ApplicationInfoDTO{
			CertificationSchemaID: d.Application.SchemaID,
			SchemaName:            d.Application.SchemaName,
			SchemaCode:            d.Application.SchemaCode,
			AsesiName:             d.Application.AsesiName,
			DataCreatedAt:         d.Application.DataCreatedAt,
			SubmittedAt:           formatDate(d.Application.SubmittedAt),
		},
		Form:       form,
		Rows:       rows,
		Locked:     d.Locked,
		Signatures: toStepSignaturesDTO(d.Signatures),
	}
}

func toAK07ListItemDTO(item domain.AK07ListItem) AK07ListItemDTO {
	return AK07ListItemDTO{
		ApplicationID: item.ApplicationID,
		Code:          item.Code,
		Status:        string(item.Status),
		AsesiName:     item.AsesiName,
		SchemaName:    item.SchemaName,
		SchemaCode:    item.SchemaCode,
		CreatedAt:     item.CreatedAt,
		UpdatedAt:     item.UpdatedAt,
	}
}

func toPreAssessmentListItemDTO(item domain.PreAssessmentListItem) PreAssessmentListItemDTO {
	return PreAssessmentListItemDTO{
		ApplicationID: item.ApplicationID,
		Code:          item.Code,
		Status:        string(item.Status),
		AsesiName:     item.AsesiName,
		SchemaName:    item.SchemaName,
		SchemaCode:    item.SchemaCode,
		AsesorName:    item.AsesorName,
		CreatedAt:     item.CreatedAt,
		UpdatedAt:     item.UpdatedAt,
	}
}

func toPreAssessmentDetailDTO(d domain.PreAssessmentDetail) PreAssessmentDetailDTO {
	return PreAssessmentDetailDTO{
		ApplicationID:  d.ApplicationID,
		Code:           d.Code,
		Status:         string(d.Status),
		ValidatedBy:    d.ValidatedBy,
		ValidatedAt:    d.ValidatedAt,
		ValidationNote: d.ValidationNote,
		UpdatedAt:      d.UpdatedAt,
	}
}

func toStepSignaturesDTO(s domain.StepSignatureStatus) StepSignaturesDTO {
	return StepSignaturesDTO{
		AsesiScanned:  s.AsesiScanned,
		AsesorScanned: s.AsesorScanned,
		AsesiToken:    s.AsesiToken,
		AsesorToken:   s.AsesorToken,
	}
}

func toExportSignatureDTO(s domain.StepSignatureStatus) ExportSignatureDTO {
	return ExportSignatureDTO{
		AsesiScanned:  s.AsesiScanned,
		AsesorScanned: s.AsesorScanned,
		AsesiToken:    s.AsesiToken,
		AsesorToken:   s.AsesorToken,
	}
}

func toAgreementDetailDTO(d domain.AgreementDetail) AgreementDetailDTO {
	derivedMethods := make([]AgreementMethodDTO, 0, len(d.DerivedMethods))
	for _, m := range d.DerivedMethods {
		derivedMethods = append(derivedMethods, AgreementMethodDTO{ID: m.ID, Code: m.Code, Name: m.Name})
	}
	var form *AgreementDTO
	if d.Form != nil {
		methodIDs := d.Form.MethodIDs
		if methodIDs == nil {
			methodIDs = []string{}
		}
		statements := d.Form.Statements
		if statements == nil {
			statements = []bool{}
		}
		form = &AgreementDTO{
			ID:                 d.Form.ID,
			Code:               d.Form.Code,
			MethodIDs:          methodIDs,
			ImplementationDate: formatDate(d.Form.ImplementationDate),
			ImplementationTime: d.Form.ImplementationTime,
			Statements:         statements,
			Status:             string(d.Form.Status),
			SubmittedAt:        d.Form.SubmittedAt,
			ProcessedAt:        d.Form.ProcessedAt,
			CreatedAt:          d.Form.CreatedAt,
			UpdatedAt:          d.Form.UpdatedAt,
		}
	}
	return AgreementDetailDTO{
		Application: ApplicationInfoDTO{
			CertificationSchemaID: d.Application.SchemaID,
			SchemaName:            d.Application.SchemaName,
			SchemaCode:            d.Application.SchemaCode,
			AsesiName:             d.Application.AsesiName,
			DataCreatedAt:         d.Application.DataCreatedAt,
			SubmittedAt:           formatDate(d.Application.SubmittedAt),
		},
		Form:             form,
		DerivedMethods:   derivedMethods,
		AvailableMethods: toMethodDTOs(d.AvailableMethods),
		Locked:           d.Locked,
		Signatures:       toStepSignaturesDTO(d.Signatures),
		Zoom: &AgreementZoomDTO{
			Link: d.Zoom.Link,
			Date: formatDate(d.Zoom.Date),
			Time: d.Zoom.Time,
		},
	}
}

// formatDate mengubah time.Time menjadi "YYYY-MM-DD"; nil -> nil.
func formatDate(t *time.Time) *string {
	if t == nil {
		return nil
	}
	value := t.Format("2006-01-02")
	return &value
}

// parseDate mengubah "YYYY-MM-DD" menjadi time.Time; kosong/tak valid -> nil.
func parseDate(value *string) *time.Time {
	if value == nil || *value == "" {
		return nil
	}
	t, err := time.Parse("2006-01-02", *value)
	if err != nil {
		return nil
	}
	return &t
}

func toMasterDTO(m domain.ReasonableAdjustment) MasterDTO {
	options := make([]MasterOptionDTO, 0, len(m.Options))
	for _, o := range m.Options {
		options = append(options, MasterOptionDTO{
			ID:        o.ID,
			Option:    o.Option,
			SortOrder: o.SortOrder,
			IsActive:  o.IsActive,
		})
	}
	return MasterDTO{
		ID:             m.ID,
		Code:           m.Code,
		Characteristic: m.Characteristic,
		SortOrder:      m.SortOrder,
		IsActive:       m.IsActive,
		Options:        options,
	}
}

func toMasterCommand(body MasterBody) app.MasterCommand {
	options := make([]app.MasterOptionCommand, 0, len(body.Options))
	for _, o := range body.Options {
		options = append(options, app.MasterOptionCommand{
			ID:        o.ID,
			Option:    o.Option,
			SortOrder: o.SortOrder,
			IsActive:  o.IsActive == nil || *o.IsActive,
		})
	}
	return app.MasterCommand{
		Code:           body.Code,
		Characteristic: body.Characteristic,
		SortOrder:      body.SortOrder,
		IsActive:       body.IsActive == nil || *body.IsActive,
		Options:        options,
	}
}

func toMasterPatchCommand(body MasterPatchBody) app.MasterPatchCommand {
	cmd := app.MasterPatchCommand{
		Code:           body.Code,
		Characteristic: body.Characteristic,
		SortOrder:      body.SortOrder,
		IsActive:       body.IsActive,
	}
	if body.Options != nil {
		options := make([]app.MasterOptionCommand, 0, len(*body.Options))
		for _, o := range *body.Options {
			options = append(options, app.MasterOptionCommand{
				ID:        o.ID,
				Option:    o.Option,
				SortOrder: o.SortOrder,
				IsActive:  o.IsActive == nil || *o.IsActive,
			})
		}
		cmd.Options = &options
	}
	return cmd
}

func toAppealDetailDTO(d domain.AppealDetail) AppealDetailDTO {
	var form *AppealDTO
	if d.Form != nil {
		form = &AppealDTO{
			ID:                  d.Form.ID,
			Code:                d.Form.Code,
			ProcessExplained:    d.Form.ProcessExplained,
			DiscussedWithAsesor: d.Form.DiscussedWithAsesor,
			InvolvesThirdParty:  d.Form.InvolvesThirdParty,
			AppealReason:        d.Form.AppealReason,
			Status:              string(d.Form.Status()),
			SubmittedAt:         d.Form.SubmittedAt,
			IsAccepted:          d.Form.IsAccepted,
			AdminNote:           d.Form.AdminNote,
			ProcessedAt:         d.Form.ProcessedAt,
			CreatedAt:           d.Form.CreatedAt,
			UpdatedAt:           d.Form.UpdatedAt,
		}
	}
	return AppealDetailDTO{
		Application: ApplicationInfoDTO{
			CertificationSchemaID: d.Application.SchemaID,
			SchemaName:            d.Application.SchemaName,
			SchemaCode:            d.Application.SchemaCode,
			AsesiName:             d.Application.AsesiName,
			DataCreatedAt:         d.Application.DataCreatedAt,
			SubmittedAt:           formatDate(d.Application.SubmittedAt),
		},
		Form:   form,
		Locked: form != nil && form.Status != string(domain.AppealStatusDraft),
	}
}

func toAppealListItemDTO(item domain.AppealListItem) AppealListItemDTO {
	dto := AppealListItemDTO{
		ApplicationID: item.ApplicationID,
		Code:          item.Code,
		Status:        string(item.Status),
		AsesiName:     item.AsesiName,
		SchemaName:    item.SchemaName,
		SchemaCode:    item.SchemaCode,
		SubmittedAt:   item.SubmittedAt,
		IsAccepted:    item.IsAccepted,
		CreatedAt:     item.CreatedAt,
		UpdatedAt:     item.UpdatedAt,
	}
	return dto
}

func toPlanUnitCommands(items []PlanUnitBody) []app.PlanUnitCommand {
	units := make([]app.PlanUnitCommand, 0, len(items))
	for _, u := range items {
		units = append(units, app.PlanUnitCommand{
			CompetencyUnitID:   u.CompetencyUnitID,
			AssessmentMethodID: u.AssessmentMethodID,
			InstrumentID:       u.InstrumentID,
			Evidence:           u.Evidence,
		})
	}
	return units
}

func toPlanDetailDTO(d domain.PlanDetail) PlanDetailDTO {
	var form *PlanDTO
	if d.Form != nil {
		form = &PlanDTO{
			ID:          d.Form.ID,
			Code:        d.Form.Code,
			PreparedBy:  d.Form.PreparedBy,
			Note:        d.Form.Note,
			Status:      string(d.Form.Status),
			SubmittedAt: d.Form.SubmittedAt,
			ProcessedAt: d.Form.ProcessedAt,
			CreatedAt:   d.Form.CreatedAt,
			UpdatedAt:   d.Form.UpdatedAt,
		}
	}
	units := make([]PlanUnitDTO, 0, len(d.Units))
	for _, u := range d.Units {
		units = append(units, PlanUnitDTO{
			ID:                 u.ID,
			CompetencyUnitID:   u.CompetencyUnitID,
			UnitCode:           u.UnitCode,
			UnitTitle:          u.UnitTitle,
			AssessmentMethodID: u.AssessmentMethodID,
			MethodCode:         u.MethodCode,
			MethodName:         u.MethodName,
			InstrumentID:       u.InstrumentID,
			Evidence:           u.Evidence,
			SortOrder:          u.SortOrder,
		})
	}
	schemaUnits := make([]PlanSchemaUnitDTO, 0, len(d.SchemaUnits))
	for _, u := range d.SchemaUnits {
		schemaUnits = append(schemaUnits, PlanSchemaUnitDTO{ID: u.ID, Code: u.Code, Title: u.Title})
	}
	instruments := make([]InstrumentDTO, 0, len(d.AvailableInstruments))
	for _, m := range d.AvailableInstruments {
		instruments = append(instruments, toInstrumentDTO(m))
	}
	methods := make([]MethodDTO, 0, len(d.AvailableMethods))
	for _, m := range d.AvailableMethods {
		methods = append(methods, toMethodDTO(m))
	}
	return PlanDetailDTO{
		Application: ApplicationInfoDTO{
			CertificationSchemaID: d.Application.SchemaID,
			SchemaName:            d.Application.SchemaName,
			SchemaCode:            d.Application.SchemaCode,
			AsesiName:             d.Application.AsesiName,
			DataCreatedAt:         d.Application.DataCreatedAt,
			SubmittedAt:           formatDate(d.Application.SubmittedAt),
		},
		Form:                 form,
		Units:                units,
		SchemaUnits:          schemaUnits,
		AvailableInstruments: instruments,
		AvailableMethods:     methods,
		Locked:               d.Locked,
		Signatures:           toStepSignaturesDTO(d.Signatures),
	}
}

func toPlanListItemDTO(item domain.PlanListItem) PlanListItemDTO {
	return PlanListItemDTO{
		ApplicationID: item.ApplicationID,
		Code:          item.Code,
		Status:        string(item.Status),
		AsesiName:     item.AsesiName,
		SchemaName:    item.SchemaName,
		SchemaCode:    item.SchemaCode,
		UnitCount:     item.UnitCount,
		CreatedAt:     item.CreatedAt,
		UpdatedAt:     item.UpdatedAt,
	}
}

func toApplicationInstrumentDetailDTO(d domain.ApplicationInstrumentDetail) ApplicationInstrumentDetailDTO {
	entries := make([]ApplicationInstrumentDTO, 0, len(d.Entries))
	for _, e := range d.Entries {
		entries = append(entries, ApplicationInstrumentDTO{
			ID:                       e.ID,
			InstrumentID:             e.InstrumentID,
			InstrumentCode:           e.InstrumentCode,
			InstrumentName:           e.InstrumentName,
			CompetencyUnitID:         e.CompetencyUnitID,
			UnitCode:                 e.UnitCode,
			UnitTitle:                e.UnitTitle,
			CompetencyUnitCriteriaID: e.CompetencyUnitCriteriaID,
			CriteriaContent:          e.CriteriaContent,
			SortOrder:                e.SortOrder,
		})
	}
	instruments := make([]InstrumentDTO, 0, len(d.AvailableInstruments))
	for _, m := range d.AvailableInstruments {
		instruments = append(instruments, toInstrumentDTO(m))
	}
	units := make([]PlanSchemaUnitDTO, 0, len(d.Units))
	for _, u := range d.Units {
		units = append(units, PlanSchemaUnitDTO{ID: u.ID, Code: u.Code, Title: u.Title})
	}
	return ApplicationInstrumentDetailDTO{
		Application: ApplicationInfoDTO{
			CertificationSchemaID: d.Application.SchemaID,
			SchemaName:            d.Application.SchemaName,
			SchemaCode:            d.Application.SchemaCode,
			AsesiName:             d.Application.AsesiName,
			DataCreatedAt:         d.Application.DataCreatedAt,
			SubmittedAt:           formatDate(d.Application.SubmittedAt),
		},
		Entries:              entries,
		AvailableInstruments: instruments,
		Units:                units,
	}
}

func toInstrumentDTO(m domain.AssessmentInstrument) InstrumentDTO {
	return InstrumentDTO{
		ID:        m.ID,
		Code:      m.Code,
		Name:      m.Name,
		SortOrder: m.SortOrder,
		IsActive:  m.IsActive,
		CreatedAt: m.CreatedAt,
		UpdatedAt: m.UpdatedAt,
	}
}

func toMethodDTO(m domain.AssessmentMethod) MethodDTO {
	ids := m.InstrumentIDs
	if ids == nil {
		ids = []string{}
	}
	return MethodDTO{
		ID:            m.ID,
		Code:          m.Code,
		Name:          m.Name,
		SortOrder:     m.SortOrder,
		IsActive:      m.IsActive,
		MukID:         m.MukID,
		InstrumentIDs: ids,
		CreatedAt:     m.CreatedAt,
		UpdatedAt:     m.UpdatedAt,
	}
}

func toMethodDTOs(methods []domain.AssessmentMethod) []MethodDTO {
	items := make([]MethodDTO, 0, len(methods))
	for _, m := range methods {
		items = append(items, toMethodDTO(m))
	}
	return items
}

func toMUKDTO(m domain.MUK) MUKDTO {
	return MUKDTO{
		ID:        m.ID,
		Code:      m.Code,
		IsActive:  m.IsActive,
		CreatedAt: m.CreatedAt,
		UpdatedAt: m.UpdatedAt,
	}
}

func toUnitMethodDetailDTO(d domain.UnitMethodDetail) UnitMethodDetailDTO {
	units := make([]UnitMethodItemDTO, 0, len(d.Units))
	for _, u := range d.Units {
		methodIDs := u.MethodIDs
		if methodIDs == nil {
			methodIDs = []string{}
		}
		units = append(units, UnitMethodItemDTO{
			CompetencyUnitID: u.CompetencyUnitID,
			Code:             u.Code,
			Title:            u.Title,
			MethodIDs:        methodIDs,
		})
	}
	return UnitMethodDetailDTO{
		SchemaID:         d.SchemaID,
		PotentialID:      d.PotentialID,
		TukTypeID:        d.TukTypeID,
		Units:            units,
		AvailableMethods: toMethodDTOs(d.AvailableMethods),
	}
}

func toPotentialDTO(m domain.AsesiPotential) PotentialDTO {
	return PotentialDTO{
		ID:        m.ID,
		Code:      m.Code,
		Label:     m.Label,
		SortOrder: m.SortOrder,
		IsActive:  m.IsActive,
		CreatedAt: m.CreatedAt,
		UpdatedAt: m.UpdatedAt,
	}
}

func toFeedbackComponentDTO(m domain.FeedbackComponent) FeedbackComponentDTO {
	return FeedbackComponentDTO{
		ID:        m.ID,
		Code:      m.Code,
		Component: m.Component,
		SortOrder: m.SortOrder,
		IsActive:  m.IsActive,
		CreatedAt: m.CreatedAt,
		UpdatedAt: m.UpdatedAt,
	}
}

func toFeedbackDetailDTO(d domain.AsesiFeedbackDetail) FeedbackDetailDTO {
	var form *FeedbackDTO
	if d.Form != nil {
		status := "DRAFT"
		if d.Form.SubmittedAt != nil {
			status = "SUBMITTED"
		}
		form = &FeedbackDTO{
			ID:          d.Form.ID,
			OtherNotes:  d.Form.OtherNotes,
			Status:      status,
			SubmittedAt: d.Form.SubmittedAt,
			CreatedAt:   d.Form.CreatedAt,
			UpdatedAt:   d.Form.UpdatedAt,
		}
	}
	rows := make([]FeedbackRowDTO, 0, len(d.Rows))
	for _, r := range d.Rows {
		row := FeedbackRowDTO{Component: toFeedbackComponentDTO(r.Component)}
		if r.Answer != nil {
			row.Answer = &FeedbackAnswerDTO{
				ID:          r.Answer.ID,
				ComponentID: r.Answer.ComponentID,
				Result:      r.Answer.Result,
				Note:        r.Answer.Note,
			}
		}
		rows = append(rows, row)
	}
	return FeedbackDetailDTO{
		Application: ApplicationInfoDTO{
			CertificationSchemaID: d.Application.SchemaID,
			SchemaName:            d.Application.SchemaName,
			SchemaCode:            d.Application.SchemaCode,
			AsesiName:             d.Application.AsesiName,
			DataCreatedAt:         d.Application.DataCreatedAt,
			SubmittedAt:           formatDate(d.Application.SubmittedAt),
		},
		Form:       form,
		Rows:       rows,
		Locked:     d.Locked,
		Signatures: toStepSignaturesDTO(d.Signatures),
	}
}

func toFeedbackListItemDTO(item domain.AsesiFeedbackListItem) FeedbackListItemDTO {
	return FeedbackListItemDTO{
		ApplicationID: item.ApplicationID,
		Status:        item.Status,
		AsesiName:     item.AsesiName,
		SchemaName:    item.SchemaName,
		SchemaCode:    item.SchemaCode,
		SubmittedAt:   item.SubmittedAt,
		CreatedAt:     item.CreatedAt,
		UpdatedAt:     item.UpdatedAt,
	}
}

func toApplicationPotentialsDTO(d domain.ApplicationPotentialDetail) ApplicationPotentialsDTO {
	available := make([]PotentialDTO, 0, len(d.AvailablePotentials))
	for _, m := range d.AvailablePotentials {
		available = append(available, toPotentialDTO(m))
	}
	selected := d.SelectedPotentialIDs
	if selected == nil {
		selected = []string{}
	}
	return ApplicationPotentialsDTO{
		Application: ApplicationInfoDTO{
			CertificationSchemaID: d.Application.SchemaID,
			SchemaName:            d.Application.SchemaName,
			SchemaCode:            d.Application.SchemaCode,
			AsesiName:             d.Application.AsesiName,
			DataCreatedAt:         d.Application.DataCreatedAt,
			SubmittedAt:           formatDate(d.Application.SubmittedAt),
		},
		SelectedPotentialIDs: selected,
		AvailablePotentials:  available,
	}
}

func toRecordDetailDTO(d domain.AssessmentRecordDetail) RecordDetailDTO {
	var form *RecordDTO
	if d.Form != nil {
		form = &RecordDTO{
			ID:            d.Form.ID,
			IsRecommended: d.Form.IsRecommended,
			FollowUp:      d.Form.FollowUp,
			Comment:       d.Form.Comment,
			Status:        string(d.Form.Status),
			SubmittedAt:   d.Form.SubmittedAt,
			ProcessedAt:   d.Form.ProcessedAt,
			CreatedAt:     d.Form.CreatedAt,
			UpdatedAt:     d.Form.UpdatedAt,
		}
	}
	units := make([]RecordUnitDTO, 0, len(d.Units))
	for _, u := range d.Units {
		methods := u.Methods
		if methods == nil {
			methods = []string{}
		}
		units = append(units, RecordUnitDTO{
			CompetencyUnitID: u.CompetencyUnitID,
			UnitCode:         u.UnitCode,
			UnitTitle:        u.UnitTitle,
			Methods:          methods,
		})
	}
	return RecordDetailDTO{
		Application: ApplicationInfoDTO{
			CertificationSchemaID: d.Application.SchemaID,
			SchemaName:            d.Application.SchemaName,
			SchemaCode:            d.Application.SchemaCode,
			AsesiName:             d.Application.AsesiName,
			DataCreatedAt:         d.Application.DataCreatedAt,
			SubmittedAt:           formatDate(d.Application.SubmittedAt),
		},
		Form:             form,
		Units:            units,
		AvailableMethods: toMethodDTOs(d.AvailableMethods),
		Locked:           d.Locked,
		Signatures:       toStepSignaturesDTO(d.Signatures),
	}
}

func toRecordListItemDTO(item domain.AssessmentRecordListItem) RecordListItemDTO {
	return RecordListItemDTO{
		ApplicationID: item.ApplicationID,
		IsRecommended: item.IsRecommended,
		Status:        string(item.Status),
		AsesiName:     item.AsesiName,
		SchemaName:    item.SchemaName,
		SchemaCode:    item.SchemaCode,
		SubmittedAt:   item.SubmittedAt,
		CreatedAt:     item.CreatedAt,
		UpdatedAt:     item.UpdatedAt,
	}
}
