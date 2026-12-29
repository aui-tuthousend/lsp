package http

import (
	"context"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/apl02/app"
	"lsp/internal/features/apl02/domain"
	"lsp/internal/platform/auth"
	httpplatform "lsp/internal/platform/http"
)

type Handler struct {
	service *app.Service
}

func NewHandler(service *app.Service) *Handler {
	return &Handler{service: service}
}

// Create membuat (atau mengembalikan) asesmen mandiri untuk sebuah permohonan.
func (h *Handler) Create(ctx context.Context, input *CreateInput) (*AssessmentOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	detail, err := h.service.CreateOrGet(ctx, claims.UserID, input.Body.ApplicationID)
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentOutput{Body: h.toAssessmentDetailDTO(detail)}, nil
}

// ListMine menampilkan daftar asesmen mandiri milik asesi yang login.
func (h *Handler) ListMine(ctx context.Context, input *ListMineInput) (*httpplatform.PagedResponse[AssessmentDTO], error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	limit := input.SafeLimit()
	result, err := h.service.List(ctx, domain.ListParams{UserID: claims.UserID, Status: input.Status, Limit: limit, Offset: input.Offset()})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]AssessmentDTO, 0, len(result.Items))
	for _, item := range result.Items {
		items = append(items, toAssessmentDTO(item))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

// ListAll menampilkan seluruh asesmen mandiri (antrian verifikasi staff),
// dengan filter status permohonan (application_status) dan/atau status asesmen.
// Hanya asesmen yang sudah diajukan (bukan DRAFT) yang ditampilkan.
func (h *Handler) ListAll(ctx context.Context, input *ListAllInput) (*httpplatform.PagedResponse[AssessmentDTO], error) {
	limit := input.SafeLimit()
	var assigned *bool
	switch input.Assigned {
	case "true":
		value := true
		assigned = &value
	case "false":
		value := false
		assigned = &value
	}
	result, err := h.service.List(ctx, domain.ListParams{
		Status:            input.Status,
		ApplicationStatus: input.ApplicationStatus,
		ExcludeDraft:      true,
		Assigned:          assigned,
		Limit:             limit,
		Offset:            input.Offset(),
	})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]AssessmentDTO, 0, len(result.Items))
	for _, item := range result.Items {
		items = append(items, toAssessmentDTO(item))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

// ListAssigned menampilkan penugasan asesor milik asesor yang login, difilter
// status penugasan (default PENDING = menunggu tindakan; ACCEPTED = sudah
// diterima, dipakai laman "Penugasan Saya"). Bersifat self-scoped (id dari token).
func (h *Handler) ListAssigned(ctx context.Context, input *ListAssignedInput) (*httpplatform.PagedResponse[AssessmentDTO], error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	limit := input.SafeLimit()
	var isRecommended *bool
	switch input.IsRecommended {
	case "true":
		value := true
		isRecommended = &value
	case "false":
		value := false
		isRecommended = &value
	}
	result, err := h.service.List(ctx, domain.ListParams{
		AsesorID:         claims.UserID,
		AssignmentStatus: input.Status,
		Status:           input.AssessmentStatus,
		IsRecommended:    isRecommended,
		ExcludeDraft:     true,
		Limit:            limit,
		Offset:           input.Offset(),
	})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]AssessmentDTO, 0, len(result.Items))
	for _, item := range result.Items {
		items = append(items, toAssessmentDTO(item))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

func (h *Handler) Get(ctx context.Context, input *GetInput) (*AssessmentOutput, error) {
	detail, err := h.service.Detail(ctx, input.ID)
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentOutput{Body: h.toAssessmentDetailDTO(detail)}, nil
}

// GetByApplication mengambil asesmen mandiri milik sebuah permohonan APL-01
// (404 bila APL-02 belum dibuat).
func (h *Handler) GetByApplication(ctx context.Context, input *GetByApplicationInput) (*AssessmentOutput, error) {
	detail, err := h.service.DetailByApplication(ctx, input.ApplicationID)
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentOutput{Body: h.toAssessmentDetailDTO(detail)}, nil
}

// PutElements menyimpan jawaban mandiri asesi per elemen kompetensi.
func (h *Handler) PutElements(ctx context.Context, input *PutElementsInput) (*AssessmentOutput, error) {
	items := make([]app.ElementAnswerItem, 0, len(input.Body.Items))
	for _, item := range input.Body.Items {
		items = append(items, app.ElementAnswerItem{
			CompetencyUnitElementID: item.CompetencyUnitElementID,
			IsCompetent:             item.IsCompetent,
		})
	}
	detail, err := h.service.PutAnswers(ctx, app.PutAnswersCommand{
		AssessmentID: input.ID,
		Items:        items,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentOutput{Body: h.toAssessmentDetailDTO(detail)}, nil
}

func (h *Handler) Submit(ctx context.Context, input *SubmitInput) (*AssessmentSubmitOutput, error) {
	result, err := h.service.Submit(ctx, input.ID, httpplatform.DerefString(input.Body.VerifyToken))
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentSubmitOutput{Body: AssessmentSubmitDTO{
		Assessment:  h.toAssessmentDetailDTO(result.Assessment),
		VerifyToken: result.VerifyToken,
	}}, nil
}

func (h *Handler) Verify(ctx context.Context, input *VerifyInput) (*AssessmentOutput, error) {
	// Rute publik (bearer token QR): userID kosong bila diakses tanpa sesi.
	claims, _ := auth.ClaimsFromContext(ctx)
	detail, err := h.service.Verify(ctx, claims.UserID, input.Body.Token, httpplatform.ClientIP(input.ForwardedFor), httpplatform.HeaderValue(input.UserAgent))
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentOutput{Body: h.toAssessmentDetailDTO(detail)}, nil
}

func (h *Handler) VerifyStatus(ctx context.Context, input *VerifyStatusInput) (*AssessmentVerifyStatusOutput, error) {
	// Rute publik (bearer token QR): userID kosong bila diakses tanpa sesi.
	claims, _ := auth.ClaimsFromContext(ctx)
	signature, assessment, err := h.service.VerifyStatus(ctx, claims.UserID, input.Token)
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentVerifyStatusOutput{Body: AssessmentVerifyStatusDTO{
		Status:     signature.Status,
		Code:       assessment.Code,
		ExpiresAt:  signature.ExpiresAt,
		VerifiedAt: signature.UsedAt,
	}}, nil
}

func (h *Handler) Review(ctx context.Context, input *ReviewInput) (*AssessmentReviewOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	decision := input.Body.IsRecommended
	result, err := h.service.Review(ctx, app.ReviewCommand{
		AssessmentID:  input.ID,
		IsRecommended: decision,
		Note:          input.Body.Note,
		ReviewedBy:    claims.UserID,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentReviewOutput{Body: AssessmentReviewDTO{
		Assessment:  h.toAssessmentDetailDTO(result.Assessment),
		VerifyToken: result.VerifyToken,
	}}, nil
}

// SaveAsesorElementVerdicts menyimpan penilaian asesor per elemen kompetensi.
func (h *Handler) SaveAsesorElementVerdicts(ctx context.Context, input *SaveAsesorElementsInput) (*AssessmentOutput, error) {
	verdicts := make([]domain.AsesorElementVerdict, 0, len(input.Body.Items))
	for _, item := range input.Body.Items {
		verdicts = append(verdicts, domain.AsesorElementVerdict{
			CompetencyUnitElementID: item.CompetencyUnitElementID,
			IsVerified:              item.IsVerified,
		})
	}
	detail, err := h.service.SaveAsesorElementVerdicts(ctx, app.SaveAsesorElementVerdictsCommand{
		AssessmentID: input.ID,
		Verdicts:     verdicts,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentOutput{Body: h.toAssessmentDetailDTO(detail)}, nil
}

// SaveCriteriaScores menyimpan skor asesor per KUK (Kriteria Unjuk Kerja) secara batch.
func (h *Handler) SaveCriteriaScores(ctx context.Context, input *SaveCriteriaScoresInput) (*AssessmentOutput, error) {
	scores := make([]domain.CriteriaScore, 0, len(input.Body.Items))
	for _, item := range input.Body.Items {
		scores = append(scores, domain.CriteriaScore{
			CompetencyUnitCriteriaID: item.CompetencyUnitCriteriaID,
			Score:                    item.Score,
		})
	}
	detail, err := h.service.SaveCriteriaScores(ctx, app.SaveCriteriaScoresCommand{
		AssessmentID: input.ID,
		Scores:       scores,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentOutput{Body: h.toAssessmentDetailDTO(detail)}, nil
}

// UpdateZoom menjadwalkan zoom pra-asesmen (link, tanggal, jam) oleh Admin LSP.
func (h *Handler) UpdateZoom(ctx context.Context, input *UpdateZoomInput) (*AssessmentOutput, error) {
	var zoomDate *time.Time
	if input.Body.ZoomDate != nil && *input.Body.ZoomDate != "" {
		parsed, err := time.Parse(time.DateOnly, *input.Body.ZoomDate)
		if err != nil {
			return nil, huma.Error400BadRequest("zoom_date must be a valid date (YYYY-MM-DD)")
		}
		zoomDate = &parsed
	}
	detail, err := h.service.UpdateZoom(ctx, input.ID, input.Body.ZoomLink, zoomDate, input.Body.ZoomTime)
	if err != nil {
		return nil, mapError(err)
	}
	return &AssessmentOutput{Body: h.toAssessmentDetailDTO(detail)}, nil
}
