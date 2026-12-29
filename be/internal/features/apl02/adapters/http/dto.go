package http

import (
	"time"

	"lsp/internal/features/apl02/domain"
	httpplatform "lsp/internal/platform/http"
)

// --- Input ---

type CreateInput struct {
	Body CreateBody `json:"body"`
}

type ListMineInput struct {
	httpplatform.PaginationQuery
	// Status memfilter status asesmen mandiri (DRAFT/SUBMITTED/REVIEWED/APPROVED); kosong = semua.
	Status string `query:"status" enum:"DRAFT,SUBMITTED,REVIEWED,APPROVED" doc:"Filter status asesmen mandiri"`
}

type ListAllInput struct {
	httpplatform.PaginationQuery
	Status string `query:"status" enum:"DRAFT,SUBMITTED,REVIEWED,APPROVED" doc:"Filter status asesmen mandiri"`
	// ApplicationStatus memfilter berdasarkan status permohonan APL-01
	// (keputusan admin): SUBMITTED = menunggu, APPROVED/REJECTED = sudah diputuskan.
	ApplicationStatus string `query:"application_status" enum:"DRAFT,SUBMITTED,APPROVED,REJECTED" doc:"Filter status permohonan APL-01"`
	// Assigned memfilter ada/tidaknya penugasan asesor aktif (PENDING/ACCEPTED):
	// "true" = sudah ditugaskan, "false" = belum, kosong = tanpa filter.
	Assigned string `query:"assigned" enum:"true,false" doc:"Filter penugasan asesor: true=sudah, false=belum"`
}

// ListAssignedInput: daftar penugasan untuk asesor yang login (self-scoped).
type ListAssignedInput struct {
	httpplatform.PaginationQuery
	// Status penugasan: PENDING (menunggu tindakan) atau ACCEPTED (sudah diterima).
	Status string `query:"status" enum:"PENDING,ACCEPTED" default:"PENDING" doc:"Status penugasan asesor"`
	// AssessmentStatus memfilter status asesmen mandiri (mis. SUBMITTED = belum
	// ditinjau, APPROVED = sudah disetujui via QR); kosong = semua.
	AssessmentStatus string `query:"assessment_status" enum:"DRAFT,SUBMITTED,REVIEWED,APPROVED" doc:"Filter status asesmen mandiri"`
	// IsRecommended memfilter keputusan asesor: "true" = direkomendasikan,
	// "false" = tidak, kosong = semua.
	IsRecommended string `query:"is_recommended" enum:"true,false" doc:"Filter keputusan asesor: true=direkomendasikan, false=tidak"`
}

type GetInput struct {
	ID string `path:"id"`
}

// GetByApplicationInput mengambil asesmen mandiri dari id permohonan APL-01.
type GetByApplicationInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32" doc:"ID permohonan APL-01"`
}

type PutElementsInput struct {
	ID   string          `path:"id"`
	Body PutElementsBody `json:"body"`
}

type SubmitInput struct {
	ID   string               `path:"id"`
	Body AssessmentSubmitBody `json:"body"`
}

type VerifyInput struct {
	UserAgent    string               `header:"User-Agent"`
	ForwardedFor string               `header:"X-Forwarded-For"`
	Body         AssessmentVerifyBody `json:"body"`
}

type VerifyStatusInput struct {
	Token string `path:"token" minLength:"1" maxLength:"200" doc:"Token hasil scan QR"`
}

type ReviewInput struct {
	ID   string     `path:"id"`
	Body ReviewBody `json:"body"`
}

type SaveAsesorElementsInput struct {
	ID   string                 `path:"id"`
	Body SaveAsesorElementsBody `json:"body"`
}

type SaveCriteriaScoresInput struct {
	ID   string                 `path:"id"`
	Body SaveCriteriaScoresBody `json:"body"`
}

type UpdateZoomInput struct {
	ID   string         `path:"id"`
	Body UpdateZoomBody `json:"body"`
}

// --- Body ---

type CreateBody struct {
	ApplicationID string `json:"application_id" minLength:"1" maxLength:"32" doc:"ID permohonan APL-01"`
}

type ElementAnswerBody struct {
	CompetencyUnitElementID string `json:"competency_unit_element_id" minLength:"1" maxLength:"32"`
	IsCompetent             *bool  `json:"is_competent,omitempty" doc:"Pernyataan mandiri asesi; kosong = belum dijawab"`
}

type PutElementsBody struct {
	Items []ElementAnswerBody `json:"items" maxItems:"500" doc:"Daftar jawaban elemen (set-semantik)"`
}

type AssessmentSubmitBody struct {
	VerifyToken *string `json:"verify_token,omitempty" maxLength:"200" doc:"Token QR yang sudah dimiliki; bila masih aktif dipakai ulang"`
}

type AssessmentVerifyBody struct {
	Token string `json:"token" minLength:"1" doc:"Token hasil scan QR"`
}

type ReviewBody struct {
	IsRecommended *bool   `json:"is_recommended" doc:"Keputusan asesor: true=Setuju, false=Tolak"`
	Note          *string `json:"note,omitempty" doc:"Catatan tinjauan asesor (wajib bila Tolak)"`
}

// UpdateZoomBody menjadwalkan zoom pra-asesmen oleh Admin LSP setelah APL-02
// disetujui (link wajib; tanggal & jam opsional).
type UpdateZoomBody struct {
	ZoomLink string  `json:"zoom_link" minLength:"1" maxLength:"255" doc:"Link pertemuan zoom"`
	ZoomDate *string `json:"zoom_date,omitempty" pattern:"^\\d{4}-\\d{2}-\\d{2}$" doc:"Tanggal asesmen (YYYY-MM-DD)"`
	ZoomTime *string `json:"zoom_time,omitempty" pattern:"^\\d{2}:\\d{2}$" maxLength:"5" doc:"Jam asesmen (HH:MM)"`
}

// AsesorElementVerdictBody adalah penilaian asesor untuk satu elemen kompetensi:
// apakah jawaban mandiri asesi sesuai dengan bukti yang relevan (kosong = belum dinilai).
type AsesorElementVerdictBody struct {
	CompetencyUnitElementID string `json:"competency_unit_element_id" minLength:"1" maxLength:"32"`
	IsVerified              *bool  `json:"is_verified,omitempty" doc:"Sesuai/tidak sesuai; kosong = belum dinilai"`
}

type SaveAsesorElementsBody struct {
	Items []AsesorElementVerdictBody `json:"items" maxItems:"500" doc:"Daftar penilaian asesor per elemen"`
}

// CriteriaScoreBody adalah skor asesor untuk satu KUK (Kriteria Unjuk Kerja);
// skor kosong (null) berarti belum dinilai / menghapus penilaian.
type CriteriaScoreBody struct {
	CompetencyUnitCriteriaID string `json:"competency_unit_criteria_id" minLength:"1" maxLength:"32"`
	Score                    *int   `json:"score,omitempty" minimum:"1" maximum:"5" doc:"Skor asesor 1..5; kosong = belum dinilai"`
}

type SaveCriteriaScoresBody struct {
	Items []CriteriaScoreBody `json:"items" maxItems:"500" doc:"Daftar skor asesor per KUK (batch)"`
}

// --- Output ---

type AssessmentOutput struct {
	Body AssessmentDetailDTO `json:"body"`
}

type AssessmentSubmitOutput struct {
	Body AssessmentSubmitDTO `json:"body"`
}

type AssessmentSubmitDTO struct {
	Assessment  AssessmentDetailDTO `json:"assessment"`
	VerifyToken string              `json:"verify_token" doc:"Token mentah untuk QR (hanya muncul sekali)"`
}

type AssessmentReviewOutput struct {
	Body AssessmentReviewDTO `json:"body"`
}

type AssessmentReviewDTO struct {
	Assessment  AssessmentDetailDTO `json:"assessment"`
	VerifyToken string              `json:"verify_token" doc:"Token QR persetujuan asesor (kosong bila ditolak)"`
}

type AssessmentVerifyStatusOutput struct {
	Body AssessmentVerifyStatusDTO `json:"body"`
}

type AssessmentVerifyStatusDTO struct {
	Status     string     `json:"status" doc:"menunggu | dipakai | kadaluarsa | dibatalkan"`
	Code       string     `json:"code,omitempty"`
	ExpiresAt  time.Time  `json:"expires_at"`
	VerifiedAt *time.Time `json:"verified_at,omitempty"`
}

// --- DTO ---

type AssessmentDetailDTO struct {
	Assessment  AssessmentDTO      `json:"assessment"`
	Application ApplicationInfoDTO `json:"application"`
	Elements    []ElementAnswerDTO `json:"elements"`
	// Locked: formulir tidak boleh diubah (sudah diajukan / QR sudah terbit).
	Locked bool `json:"locked"`
	// PreAssessment terisi bila asesor sudah menyetujui (pra-asesmen dibuat).
	PreAssessment *PreAssessmentDTO `json:"pre_assessment,omitempty"`
	// AsesiVerifyToken/AsesorVerifyToken adalah token mentah QR (token_plain)
	// pending per peran untuk menampilkan ulang QR verifikasi APL-02; kosong
	// bila peran belum/tidak punya token pending.
	AsesiVerifyToken  *string `json:"asesi_verify_token,omitempty"`
	AsesorVerifyToken *string `json:"asesor_verify_token,omitempty"`
}

// PreAssessmentDTO — ringkasan pra-asesmen (FR.AK.01) pada laman APL-02.
type PreAssessmentDTO struct {
	ZoomLink *string `json:"zoom_link,omitempty"`
	ZoomDate *string `json:"zoom_date,omitempty"`
	ZoomTime *string `json:"zoom_time,omitempty"`
}

// ApplicationInfoDTO — info permohonan/skema untuk laman asesmen mandiri (read-only).
type ApplicationInfoDTO struct {
	CertificationSchemaID string    `json:"certification_schema_id"`
	SchemaName            string    `json:"schema_name"`
	SchemaCode            string    `json:"schema_code"`
	Purpose               string    `json:"purpose"`
	DataCreatedAt         time.Time `json:"data_created_at"`
}

type AssessmentDTO struct {
	ID            string     `json:"id"`
	ApplicationID string     `json:"application_id"`
	Code          string     `json:"code"`
	Status        string     `json:"status"`
	AsesorNote    *string    `json:"asesor_note,omitempty"`
	IsRecommended *bool      `json:"is_recommended,omitempty"`
	SubmittedAt   *time.Time `json:"submitted_at,omitempty"`
	ReviewedBy    *string    `json:"reviewed_by,omitempty"`
	ReviewedAt    *time.Time `json:"reviewed_at,omitempty"`
	SchemaName    string     `json:"schema_name,omitempty"`
	SchemaCode    string     `json:"schema_code,omitempty"`
	// AsesiName/ApplicationCode terisi pada daftar staff (antrian verifikasi).
	AsesiName       string `json:"asesi_name,omitempty"`
	ApplicationCode string `json:"application_code,omitempty"`
	// ApplicationStatus adalah status permohonan APL-01 (DRAFT/SUBMITTED/
	// APPROVED/REJECTED); terisi pada daftar staff.
	ApplicationStatus string `json:"application_status,omitempty"`
	// ApplicationNote adalah catatan verifikasi admin (mis. alasan penolakan).
	ApplicationNote *string `json:"application_note,omitempty"`
	// AsesorID/AsesorName/AsesorAssignmentStatus terisi pada daftar staff bila
	// permohonan sudah di-plotting ke seorang asesor.
	AsesorID               *string `json:"asesor_id,omitempty"`
	AsesorName             string  `json:"asesor_name,omitempty"`
	AsesorAssignmentStatus *string `json:"asesor_assignment_status,omitempty"`
	// ZoomLink/ZoomDate/ZoomTime terisi pada daftar staff (jadwal zoom pra-asesmen
	// yang dijadwalkan Admin LSP setelah APL-02 disetujui).
	ZoomLink  *string   `json:"zoom_link,omitempty"`
	ZoomDate  *string   `json:"zoom_date,omitempty"`
	ZoomTime  *string   `json:"zoom_time,omitempty"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type ElementAnswerDTO struct {
	ID                      string `json:"id"`
	CompetencyUnitElementID string `json:"competency_unit_element_id"`
	CompetencyUnitID        string `json:"competency_unit_id"`
	UnitCode                string `json:"unit_code"`
	UnitTitle               string `json:"unit_title"`
	UnitSortOrder           int    `json:"unit_sort_order"`
	ElementTitle            string `json:"element_title"`
	ElementSortOrder        int    `json:"element_sort_order"`
	// Criteria adalah daftar KUK (read-only) sebagai konteks jawaban elemen.
	Criteria []ElementCriterionDTO `json:"criteria"`
	// IsCompetent: pernyataan mandiri asesi (null = belum dijawab).
	IsCompetent *bool `json:"is_competent"`
	// AsesorIsVerified: penilaian asesor atas kesesuaian jawaban asesi (null = belum dinilai).
	AsesorIsVerified *bool `json:"asesor_is_verified"`
}

type ElementCriterionDTO struct {
	ID        string `json:"id"`
	Content   string `json:"content"`
	SortOrder int    `json:"sort_order"`
	// Score adalah skor asesor untuk KUK ini (1..5); null = belum dinilai.
	Score *int `json:"score"`
}

// --- Konversi ---

func (h *Handler) toAssessmentDetailDTO(d domain.AssessmentDetail) AssessmentDetailDTO {
	elements := make([]ElementAnswerDTO, 0, len(d.Elements))
	for _, element := range d.Elements {
		elements = append(elements, toElementAnswerDTO(element))
	}
	var preAssessment *PreAssessmentDTO
	if d.PreAssessment != nil {
		preAssessment = &PreAssessmentDTO{ZoomLink: d.PreAssessment.ZoomLink, ZoomTime: d.PreAssessment.ZoomTime}
		if d.PreAssessment.ZoomDate != nil {
			value := d.PreAssessment.ZoomDate.Format(time.DateOnly)
			preAssessment.ZoomDate = &value
		}
	}
	return AssessmentDetailDTO{
		Assessment: toAssessmentDTO(d.Assessment),
		Application: ApplicationInfoDTO{
			CertificationSchemaID: d.Application.SchemaID,
			SchemaName:            d.Application.SchemaName,
			SchemaCode:            d.Application.SchemaCode,
			Purpose:               d.Application.Purpose,
			DataCreatedAt:         d.Application.DataCreatedAt,
		},
		Elements:          elements,
		Locked:            d.Locked,
		PreAssessment:     preAssessment,
		AsesiVerifyToken:  d.AsesiVerifyToken,
		AsesorVerifyToken: d.AsesorVerifyToken,
	}
}

func toAssessmentDTO(a domain.Assessment) AssessmentDTO {
	dto := AssessmentDTO{
		ID:                     a.ID,
		ApplicationID:          a.ApplicationID,
		Code:                   a.Code,
		Status:                 string(a.Status),
		AsesorNote:             a.AsesorNote,
		IsRecommended:          a.IsRecommended,
		SubmittedAt:            a.SubmittedAt,
		ReviewedBy:             a.ReviewedBy,
		ReviewedAt:             a.ReviewedAt,
		SchemaName:             a.SchemaName,
		SchemaCode:             a.SchemaCode,
		AsesiName:              a.AsesiName,
		ApplicationCode:        a.ApplicationCode,
		ApplicationStatus:      a.ApplicationStatus,
		ApplicationNote:        a.ApplicationNote,
		AsesorID:               a.AsesorID,
		AsesorName:             a.AsesorName,
		AsesorAssignmentStatus: a.AsesorAssignmentStatus,
		ZoomLink:               a.ZoomLink,
		ZoomTime:               a.ZoomTime,
		CreatedAt:              a.CreatedAt,
		UpdatedAt:              a.UpdatedAt,
	}
	if a.ZoomDate != nil {
		value := a.ZoomDate.Format(time.DateOnly)
		dto.ZoomDate = &value
	}
	return dto
}

func toElementAnswerDTO(e domain.ElementAnswer) ElementAnswerDTO {
	criteria := make([]ElementCriterionDTO, 0, len(e.Criteria))
	for _, c := range e.Criteria {
		criteria = append(criteria, ElementCriterionDTO{
			ID:        c.ID,
			Content:   c.Content,
			SortOrder: c.SortOrder,
			Score:     c.Score,
		})
	}
	return ElementAnswerDTO{
		ID:                      e.ID,
		CompetencyUnitElementID: e.CompetencyUnitElementID,
		CompetencyUnitID:        e.CompetencyUnitID,
		UnitCode:                e.UnitCode,
		UnitTitle:               e.UnitTitle,
		UnitSortOrder:           e.UnitSortOrder,
		ElementTitle:            e.ElementTitle,
		ElementSortOrder:        e.ElementSortOrder,
		Criteria:                criteria,
		IsCompetent:             e.IsCompetent,
		AsesorIsVerified:        e.AsesorIsVerified,
	}
}
