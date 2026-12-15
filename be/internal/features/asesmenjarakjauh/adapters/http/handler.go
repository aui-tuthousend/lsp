package http

import (
	"context"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/asesmenjarakjauh/app"
	"lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/auth"
	httpplatform "lsp/internal/platform/http"
	"lsp/internal/platform/storage"
)

type Handler struct {
	service *app.Service
	files   storage.ObjectStorage
}

func NewHandler(service *app.Service, files storage.ObjectStorage) *Handler {
	return &Handler{service: service, files: files}
}

// --- Job ---

func (h *Handler) ListJobs(ctx context.Context, input *ListJobsInput) (*httpplatform.PagedResponse[JobDTO], error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	limit := input.SafeLimit()
	params := app.JobListParams{
		ApplicationID: input.ApplicationID,
		Status:        input.Status,
		Search:        strings.TrimSpace(input.Search),
		Limit:         limit,
		Offset:        input.Offset(),
	}
	if strings.EqualFold(claims.Role, "ASESI") {
		params.UserID = claims.UserID
	}
	result, err := h.service.ListJobs(ctx, params)
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]JobDTO, 0, len(result.Items))
	for _, j := range result.Items {
		items = append(items, toJobDTO(j))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

func (h *Handler) GetJob(ctx context.Context, input *GetJobInput) (*JobOutput, error) {
	job, err := h.service.GetJob(ctx, input.JobID)
	if err != nil {
		return nil, mapError(err)
	}
	return &JobOutput{Body: toJobDTO(job)}, nil
}

// --- Participant ---

// ListParticipants mendaftar peserta (satu baris per akun asesi) beserta seri
// yang sudah mereka unggah.
func (h *Handler) ListParticipants(ctx context.Context, input *ListParticipantsInput) (*ParticipantListOutput, error) {
	limit := input.SafeLimit()
	result, err := h.service.ListParticipants(ctx, domain.ParticipantListParams{
		Search: strings.TrimSpace(input.Search),
		Limit:  limit,
		Offset: input.Offset(),
	})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]ParticipantDTO, 0, len(result.Items))
	for _, p := range result.Items {
		items = append(items, toParticipantDTO(p))
	}
	return httpplatform.NewPagedResponse(items, input.Page, limit, result.Total), nil
}

// GetParticipant mengembalikan satu peserta beserta seluruh job (semua seri),
// dikelompokkan per kategori drill.
func (h *Handler) GetParticipant(ctx context.Context, input *GetParticipantInput) (*ParticipantOutput, error) {
	participant, groups, err := h.service.GetParticipantGrouped(ctx, input.UserID)
	if err != nil {
		return nil, mapError(err)
	}
	all := make([]JobDTO, 0)
	categories := make([]CategoryGroupDTO, 0, len(groups))
	for _, g := range groups {
		jobs := make([]JobDTO, 0, len(g.Jobs))
		for _, j := range g.Jobs {
			dto := toJobDTO(j)
			jobs = append(jobs, dto)
			all = append(all, dto)
		}
		categories = append(categories, CategoryGroupDTO{
			Code: string(g.Category.Code), Label: g.Category.Label,
			Series: seriesOrEmpty(g.Category.Series), Available: g.Category.Available,
			Note: g.Category.Note, Jobs: jobs,
		})
	}
	return &ParticipantOutput{Body: ParticipantDetailDTO{
		ParticipantDTO: toParticipantDTO(participant),
		Categories:     categories,
		Jobs:           all,
	}}, nil
}

// ListCategories mengembalikan kategori drill beserta seri dan status
// ketersediaannya. UI memakai ini untuk memilih drill saat mengunggah.
func (h *Handler) ListCategories(ctx context.Context, _ *struct{}) (*CategoryListOutput, error) {
	defs := domain.Categories()
	items := make([]CategoryDTO, 0, len(defs))
	for _, c := range defs {
		items = append(items, CategoryDTO{
			Code: string(c.Code), Label: c.Label, Series: seriesOrEmpty(c.Series),
			Available: c.Available, Note: c.Note,
		})
	}
	return &CategoryListOutput{Body: CategoryListResponse{Items: items, Total: len(items)}}, nil
}

func seriesOrEmpty(in []string) []string {
	if in == nil {
		return []string{}
	}
	return in
}

// CreateJob membuat job analisis; video sudah diunggah klien langsung ke R2.
func (h *Handler) CreateJob(ctx context.Context, input *CreateJobInput) (*JobOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	job, err := h.service.CreateJob(ctx, app.CreateJobCommand{
		ApplicationID:    input.ApplicationID,
		UserID:           claims.UserID,
		ObjectKey:        input.Body.ObjectKey,
		DeclaredSeries:   input.Body.DeclaredSeries,
		SegmentationMode: input.Body.SegmentationMode,
		BatasObjectKey:   input.Body.BatasObjectKey,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &JobOutput{Body: toJobDTO(job)}, nil
}

// --- Movements ---

func (h *Handler) ListMovements(ctx context.Context, input *ListMovementsInput) (*MovementListOutput, error) {
	limit := input.Limit
	if limit <= 0 {
		limit = 100
	}
	offset := (input.Page - 1) * limit
	if offset < 0 {
		offset = 0
	}
	result, err := h.service.ListMovements(ctx, domain.MovementListParams{
		JobID: input.JobID, Kind: input.Kind, Limit: limit, Offset: offset,
	})
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]MovementDTO, 0, len(result.Items))
	for _, m := range result.Items {
		items = append(items, toMovementDTO(m))
	}
	return &MovementListOutput{Body: MovementListResponse{Items: items, Total: result.Total}}, nil
}

// VerifyBoundary menandai batas satu movement sebagai VERIFIED (asesor).
func (h *Handler) VerifyBoundary(ctx context.Context, input *VerifyBoundaryInput) (*VerifyBoundaryOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	err := h.service.VerifyBoundary(ctx, domain.VerifyBoundaryCommand{
		JobID:              input.JobID,
		MovementIdx:        input.MovementIdx,
		VerifierID:         claims.UserID,
		BoundaryConfidence: domain.BoundaryConfidence(input.Body.Confidence),
		Note:               input.Body.Note,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &VerifyBoundaryOutput{Body: VerifyBoundaryResponse{
		JobID: input.JobID, MovementIdx: input.MovementIdx, Status: "VERIFIED",
	}}, nil
}

// --- Rubrics (admin) ---

func (h *Handler) ListRubrics(ctx context.Context, input *ListRubricsInput) (*RubricListOutput, error) {
	rubrics, err := h.service.ListRubrics(ctx, input.SeriesCode, input.ActiveOnly)
	if err != nil {
		return nil, mapError(err)
	}
	items := make([]RubricDTO, 0, len(rubrics))
	for _, r := range rubrics {
		items = append(items, toRubricDTO(r))
	}
	return &RubricListOutput{Body: RubricListResponse{Items: items, Total: len(items)}}, nil
}

func (h *Handler) RatifyRubric(ctx context.Context, input *RatifyRubricInput) (*RubricOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	if err := h.service.RatifyRubric(ctx, domain.RatifyRubricCommand{
		ID: input.RubricID, Ratify: input.Body.Ratify,
	}, claims.UserID); err != nil {
		return nil, mapError(err)
	}
	rubric, err := h.service.GetRubric(ctx, input.RubricID)
	if err != nil {
		return nil, mapError(err)
	}
	return &RubricOutput{Body: toRubricDTO(rubric)}, nil
}

// --- Pemetaan DTO ---

func toJobDTO(j domain.Job) JobDTO {
	return JobDTO{
		ID: j.ID, ApplicationID: j.ApplicationID, UserID: j.UserID,
		AsesiName: j.AsesiName, ApplicationCode: j.ApplicationCode,
		SchemaName: j.SchemaName, NomorRegistrasi: j.NomorRegistrasi,
		ObjectKey: j.ObjectKey, DeclaredSeries: j.DeclaredSeries,
		Category:         string(j.Category),
		SegmentationMode: j.SegmentationMode, BatasObjectKey: j.BatasObjectKey,
		Status: string(j.Status), DeclarationStatus: j.DeclarationStatus,
		DominantLabel: j.DominantLabel, SegmentationStatus: j.SegmentationStatus,
		ErrorMessage: j.ErrorMessage, VideoDurationS: j.VideoDurationS, FPS: j.FPS,
		CreatedAt: j.CreatedAt, UpdatedAt: j.UpdatedAt,
		ProcessingStartedAt: j.ProcessingStartedAt, CompletedAt: j.CompletedAt,
	}
}

func toParticipantDTO(p domain.Participant) ParticipantDTO {
	series := p.Series
	if series == nil {
		series = []string{}
	}
	// Kategori diturunkan dari seri, urut sesuai katalog supaya tampilan stabil
	// dan hanya kategori yang benar-benar punya video yang muncul.
	seen := make(map[domain.Category]bool, len(series))
	drills := make([]string, 0, len(series))
	for _, c := range domain.Categories() {
		for _, s := range series {
			if domain.CategoryFromSeries(s) == c.Code && !seen[c.Code] {
				seen[c.Code] = true
				drills = append(drills, string(c.Code))
			}
		}
	}
	return ParticipantDTO{
		UserID: p.UserID, AsesiName: p.AsesiName, NomorRegistrasi: p.NomorRegistrasi,
		ApplicationID: p.ApplicationID, ApplicationCode: p.ApplicationCode,
		SchemaName: p.SchemaName, Series: series, DrillCategories: drills,
		VideoCount: p.VideoCount, DoneCount: p.DoneCount,
		ProcessingCount: p.ProcessingCount, PendingCount: p.PendingCount,
		FailedCount: p.FailedCount, LatestUploadAt: p.LatestUploadAt,
	}
}

func toMovementDTO(m domain.Movement) MovementDTO {
	return MovementDTO{
		ID: m.ID, Idx: m.Idx, MovementID: m.MovementID, Kind: string(m.Kind),
		StartFrame: m.StartFrame, EndFrame: m.EndFrame, StartS: m.StartS, EndS: m.EndS,
		BoundarySource: string(m.BoundarySource), BoundaryConfidence: confidencePtr(m.BoundaryConfidence),
		BoundaryNote: m.BoundaryNote, Observability: m.Observability, EdgeMarginF: m.EdgeMarginF,
		VerifiedBy: m.VerifiedBy, VerifiedAt: m.VerifiedAt, TechnicalScore: m.TechnicalScore,
		IndicatorScores: toIndicatorScoreDTOs(m.IndicatorScores),
		ScoredBy:        m.ScoredBy, ScoredAt: m.ScoredAt,
	}
}

func toRubricDTO(r domain.Rubric) RubricDTO {
	indicators := make([]RubricIndicatorDTO, 0, len(r.Indicators))
	for _, ind := range r.Indicators {
		indicators = append(indicators, RubricIndicatorDTO{Criterion: ind.Criterion, Weight: ind.Weight})
	}
	return RubricDTO{
		ID: r.ID, SeriesCode: r.SeriesCode, MovementLabel: r.MovementLabel, Title: r.Title,
		Description: r.Description, Indicators: indicators, StatusPengesahan: r.StatusPengesahan,
		DisahkanBy: r.DisahkanBy, DisahkanAt: r.DisahkanAt, SortOrder: r.SortOrder, IsActive: r.IsActive,
	}
}

func confidencePtr(c *domain.BoundaryConfidence) *string {
	if c == nil {
		return nil
	}
	s := string(*c)
	return &s
}

// --- Scoring (asesor) ---

// ScoreMovement menilai satu movement verified terhadap rubrik disahkan.
func (h *Handler) ScoreMovement(ctx context.Context, input *ScoreMovementInput) (*ScoreMovementOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	indicators := make([]domain.IndicatorScore, 0, len(input.Body.Indicators))
	for _, ind := range input.Body.Indicators {
		indicators = append(indicators, domain.IndicatorScore{
			Criterion: ind.Criterion,
			Score:     ind.Score,
		})
	}
	m, err := h.service.ScoreMovement(ctx, app.ScoreMovementCommand{
		JobID:       input.JobID,
		MovementIdx: input.MovementIdx,
		ScorerID:    claims.UserID,
		Indicators:  indicators,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &ScoreMovementOutput{Body: toMovementDTO(m)}, nil
}

func toIndicatorScoreDTOs(in []domain.IndicatorScore) []IndicatorScoreDTO {
	if len(in) == 0 {
		return nil
	}
	out := make([]IndicatorScoreDTO, 0, len(in))
	for _, s := range in {
		out = append(out, IndicatorScoreDTO{Criterion: s.Criterion, Score: s.Score})
	}
	return out
}

// GetVideoURL mengembalikan presigned GET URL untuk video job.
func (h *Handler) GetVideoURL(ctx context.Context, input *GetJobInput) (*VideoUrlOutput, error) {
	job, err := h.service.GetJob(ctx, input.JobID)
	if err != nil {
		return nil, mapError(err)
	}
	url, err := h.files.PresignedGetURL(ctx, job.ObjectKey, 15*time.Minute)
	if err != nil {
		return nil, mapError(err)
	}
	return &VideoUrlOutput{Body: struct {
		VideoURL string `json:"video_url"`
	}{VideoURL: url}}, nil
}

// GetJobSummary mengembalikan ringkasan nilai satu job.
func (h *Handler) GetJobSummary(ctx context.Context, input *GetJobInput) (*JobSummaryOutput, error) {
	job, summary, hasRubric, rubricStatus, err := h.service.GetJobScoreSummary(ctx, input.JobID)
	if err != nil {
		return nil, mapError(err)
	}
	return &JobSummaryOutput{Body: JobSummaryDTO{
		JobID: job.ID, Status: string(job.Status), DeclaredSeries: job.DeclaredSeries,
		VideoDurationS: job.VideoDurationS, FPS: job.FPS,
		TotalMovements: summary.TotalMovements, VerifiedCount: summary.VerifiedCount,
		ScoredCount: summary.ScoredCount, AverageScore: summary.AverageScore,
		HasRubric: hasRubric, RubrikStatus: rubricStatus,
	}}, nil
}
