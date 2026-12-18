package http

import (
	"context"
	"strings"
	"time"

	"lsp/internal/features/apl01/domain"
	httpplatform "lsp/internal/platform/http"
)

// --- Input ---

type CreateDraftInput struct{}

type ListMineInput struct {
	httpplatform.PaginationQuery
	Status string `query:"status" enum:"DRAFT,SUBMITTED,APPROVED,REJECTED" doc:"Filter status"`
}

type ListAllInput struct {
	httpplatform.PaginationQuery
	UserID string `query:"user_id" maxLength:"32" doc:"Filter berdasarkan id asesi"`
	Status string `query:"status" enum:"DRAFT,SUBMITTED,APPROVED,REJECTED" doc:"Filter status"`
}

type GetInput struct {
	ID string `path:"id"`
}

type UpdateStepInput struct {
	ID   string         `path:"id"`
	Body UpdateStepBody `json:"body"`
}

type PutDataInput struct {
	ID   string   `path:"id"`
	Body DataBody `json:"body"`
}

type PutDocumentsInput struct {
	ID   string        `path:"id"`
	Body DocumentsBody `json:"body"`
}

type PutScheduleInput struct {
	ID   string       `path:"id"`
	Body ScheduleBody `json:"body"`
}

type SubmitInput struct {
	ID   string     `path:"id"`
	Body SubmitBody `json:"body"`
}

type VerifyInput struct {
	UserAgent    string     `header:"User-Agent"`
	ForwardedFor string     `header:"X-Forwarded-For"`
	Body         VerifyBody `json:"body"`
}

type VerifyStatusInput struct {
	Token string `path:"token" minLength:"1" maxLength:"200" doc:"Token hasil scan QR"`
}

type DecideInput struct {
	ID   string     `path:"id"`
	Body DecideBody `json:"body"`
}

type AssignAsesorInput struct {
	ID   string           `path:"id"`
	Body AssignAsesorBody `json:"body"`
}

type AsesorCandidatesInput struct {
	ID string `path:"id"`
}

type AcceptAssignmentInput struct {
	ID string `path:"id"`
}

type RejectAssignmentInput struct {
	ID   string               `path:"id"`
	Body RejectAssignmentBody `json:"body"`
}

// PurgeInput menargetkan satu permohonan untuk dihapus permanen (zona eksperimental).
type PurgeInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

// DevGenerateInput adalah parameter generator permohonan APL-01 (zona eksperimental).
type DevGenerateInput struct {
	Body DevGenerateBody `json:"body"`
}

// --- Body ---

type UpdateStepBody struct {
	CurrentStep int `json:"current_step" minimum:"1" maximum:"4" doc:"Step terakhir yang dikerjakan (1..4)"`
}

type DataBody struct {
	CertificationSchemaID string  `json:"certification_schema_id" minLength:"1" maxLength:"32" doc:"ID skema sertifikasi"`
	Purpose               string  `json:"purpose" enum:"SERTIFIKASI,SERTIFIKASI_ULANG,REKOGNISI_PEMBELAJARAN_LAMPAU,PENGAKUAN_KOMPETENSI_TERKINI" doc:"Tujuan asesmen"`
	TukTypeID             *string `json:"tuk_type_id,omitempty" maxLength:"32" doc:"ID jenis TUK (mandiri/sewaktu/tempat kerja); opsional"`
}

type DocumentsBody struct {
	Items []DocumentItemBody `json:"items" maxItems:"200" doc:"Daftar lengkap bukti kelengkapan yang diunggah"`
}

type DocumentItemBody struct {
	DocumentTypeID string  `json:"document_type_id" minLength:"1" maxLength:"32" doc:"ID master jenis dokumen"`
	FileURL        *string `json:"file_url,omitempty" maxLength:"255" doc:"URL hasil upload; kosong bila belum diunggah"`
}

type ScheduleBody struct {
	IsOnline      bool    `json:"is_online" doc:"Metode pelaksanaan: true=ONLINE, false=OFFLINE"`
	ScheduledDate string  `json:"scheduled_date" pattern:"^\\d{4}-\\d{2}-\\d{2}$" doc:"Tanggal jadwal (YYYY-MM-DD)"`
	TukID         *string `json:"tuk_id,omitempty" maxLength:"32" doc:"ID TUK (opsional, untuk offline)"`
}

type VerifyBody struct {
	Token string `json:"token" minLength:"1" doc:"Token hasil scan QR"`
}

type SubmitBody struct {
	VerifyToken *string `json:"verify_token,omitempty" maxLength:"200" doc:"Token QR yang sudah dimiliki; bila masih aktif, token yang sama dipakai ulang (tidak diterbitkan baru)"`
}

type DecideBody struct {
	Decision string  `json:"decision" enum:"APPROVED,REJECTED" doc:"Hasil verifikasi admin"`
	Note     *string `json:"note,omitempty" doc:"Catatan verifikasi"`
}

type AssignAsesorBody struct {
	AsesorID string `json:"asesor_id" minLength:"1" maxLength:"32" doc:"ID asesor yang ditugaskan"`
}

type RejectAssignmentBody struct {
	Note *string `json:"note,omitempty" doc:"Alasan mengajukan ke asesor lain"`
}

// DevGenerateBody adalah parameter generator permohonan (dev): membuat
// permohonan lengkap milik asesi terpilih sampai status APPROVED.
type DevGenerateBody struct {
	AsesiID               string `json:"asesi_id" minLength:"1" maxLength:"32" doc:"ID user asesi pemilik permohonan"`
	CertificationSchemaID string `json:"certification_schema_id" minLength:"1" maxLength:"32" doc:"ID skema sertifikasi"`
	Purpose               string `json:"purpose" enum:"SERTIFIKASI,SERTIFIKASI_ULANG,REKOGNISI_PEMBELAJARAN_LAMPAU,PENGAKUAN_KOMPETENSI_TERKINI" doc:"Tujuan asesmen"`
	TukTypeID             string `json:"tuk_type_id" minLength:"1" maxLength:"32" doc:"ID jenis TUK"`
	TukID                 string `json:"tuk_id" minLength:"1" maxLength:"32" doc:"ID TUK (tempat uji) untuk jadwal asesmen"`
	AsesorID              string `json:"asesor_id,omitempty" maxLength:"32" doc:"ID asesor (wajib hanya untuk target pra_asesmen)"`
	Target                string `json:"target" enum:"asesor_assigned,pra_asesmen" doc:"Target akhir alur: asesor_assigned (berhenti di APPROVED) | pra_asesmen"`
}

// --- Output ---

// DeleteOutput adalah respons tanpa body untuk operasi hapus (HTTP 204).
type DeleteOutput struct{}

type ApplicationOutput struct {
	Body ApplicationDetailDTO `json:"body"`
}

type SubmitOutput struct {
	Body SubmitDTO `json:"body"`
}

type SubmitDTO struct {
	Application ApplicationDetailDTO `json:"application"`
	VerifyToken string               `json:"verify_token" doc:"Token mentah untuk ditampilkan sebagai QR (hanya muncul sekali)"`
}

type VerifyStatusOutput struct {
	Body VerifyStatusDTO `json:"body"`
}

type AsesorCandidatesOutput struct {
	Body AsesorCandidatesDTO `json:"body"`
}

// DevGenerateOutput adalah hasil generator permohonan (dev).
type DevGenerateOutput struct {
	Body DevGenerateResultDTO `json:"body"`
}

type DevGenerateResultDTO struct {
	ApplicationID    string `json:"application_id" doc:"ID permohonan yang dibuat"`
	Code             string `json:"code" doc:"Kode permohonan"`
	Status           string `json:"status" doc:"Status akhir permohonan"`
	VerifyToken      string `json:"verify_token,omitempty" doc:"Token QR verifikasi asesi (mentah)"`
	AsesorID         string `json:"asesor_id,omitempty" doc:"ID asesor yang ditugaskan"`
	AssignmentID     string `json:"assignment_id,omitempty" doc:"ID penugasan asesor"`
	AssignmentStatus string `json:"assignment_status,omitempty" doc:"Status penugasan asesor"`
}

// DevListAsesiInput tidak memerlukan parameter.
type DevListAsesiInput struct{}

// DevListAsesorInput menerima filter TUK untuk daftar asesor (dev).
type DevListAsesorInput struct {
	TukID string `query:"tuk_id" minLength:"1" maxLength:"32" doc:"ID TUK (tempat uji)"`
}

// DevUserOptionDTO adalah pilihan user ringkas untuk dropdown generator dev.
type DevUserOptionDTO struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Email string `json:"email"`
}

type DevUserOptionListDTO struct {
	Data []DevUserOptionDTO `json:"data"`
}

type DevListAsesiOutput struct {
	Body DevUserOptionListDTO `json:"body"`
}

type DevListAsesorOutput struct {
	Body DevUserOptionListDTO `json:"body"`
}

func toDevUserOptionDTOs(items []domain.DevUserOption) []DevUserOptionDTO {
	out := make([]DevUserOptionDTO, 0, len(items))
	for _, item := range items {
		out = append(out, DevUserOptionDTO{ID: item.ID, Name: item.Name, Email: item.Email})
	}
	return out
}

type VerifyStatusDTO struct {
	Status          string     `json:"status" doc:"menunggu | dipakai | kadaluarsa | dibatalkan"`
	ApplicationCode string     `json:"application_code,omitempty"`
	ExpiresAt       time.Time  `json:"expires_at"`
	VerifiedAt      *time.Time `json:"verified_at,omitempty"`
}

// --- DTO ---

type ApplicationDetailDTO struct {
	Application ApplicationDTO           `json:"application"`
	Data        *ApplicationDataDTO      `json:"data,omitempty"`
	Documents   []ApplicationDocumentDTO `json:"documents"`
	Schedule    *AssessmentScheduleDTO   `json:"schedule,omitempty"`
	Signatures  []FormSignatureDTO       `json:"signatures"`
	// Assignment: penugasan asesor aktif (bila sudah di-plotting).
	Assignment *AsesorAssignmentDTO `json:"assignment,omitempty"`
	// Locked: formulir tidak boleh diubah (sudah diajukan / QR sudah terbit).
	Locked bool `json:"locked"`
	// VerifyToken adalah token mentah QR (token_plain) permohonan+asesi untuk
	// menampilkan ulang QR verifikasi APL-01; kosong bila tidak ada token pending.
	VerifyToken *string `json:"verify_token,omitempty"`
}

type AsesorAssignmentDTO struct {
	ID            string     `json:"id"`
	ApplicationID string     `json:"application_id"`
	AsesorID      string     `json:"asesor_id"`
	AsesorName    string     `json:"asesor_name,omitempty"`
	Status        string     `json:"status"`
	AssignedBy    *string    `json:"assigned_by,omitempty"`
	AssignedAt    time.Time  `json:"assigned_at"`
	RespondedAt   *time.Time `json:"responded_at,omitempty"`
	Note          *string    `json:"note,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

type AsesorCandidateDTO struct {
	UserID               string                   `json:"user_id"`
	Name                 string                   `json:"name"`
	Province             string                   `json:"province,omitempty"`
	City                 string                   `json:"city,omitempty"`
	DailyAssignmentLimit int                      `json:"daily_assignment_limit" doc:"0 = tanpa batas"`
	AssignedCount        int                      `json:"assigned_count" doc:"Jumlah penugasan aktif (PENDING/ACCEPTED) pada tanggal jadwal"`
	TotalAssignedCount   int                      `json:"total_assigned_count" doc:"Jumlah seluruh penugasan aktif (PENDING/ACCEPTED), semua tanggal"`
	Disabled             bool                     `json:"disabled" doc:"True bila kapasitas harian sudah penuh"`
	Schemes              []AsesorSchemeCountDTO   `json:"schemes" doc:"Jumlah penugasan aktif per skema sertifikasi (semua tanggal)"`
	Certifications       []AsesorCertificationDTO `json:"certifications" doc:"Daftar sertifikasi milik asesor"`
}

// AsesorSchemeCountDTO adalah jumlah penugasan aktif asesor pada satu skema.
type AsesorSchemeCountDTO struct {
	SchemaID   string `json:"schema_id"`
	SchemaName string `json:"schema_name"`
	Count      int    `json:"count"`
}

// AsesorCertificationDTO adalah satu sertifikasi milik asesor.
type AsesorCertificationDTO struct {
	ID        string     `json:"id"`
	Name      string     `json:"name"`
	Issuer    string     `json:"issuer"`
	Number    string     `json:"number,omitempty"`
	IssuedAt  *time.Time `json:"issued_at,omitempty"`
	ExpiredAt *time.Time `json:"expired_at,omitempty"`
}

type AsesorCandidatesDTO struct {
	Data []AsesorCandidateDTO `json:"data"`
}

type ApplicationDTO struct {
	ID               string     `json:"id"`
	UserID           string     `json:"user_id"`
	AsesiName        string     `json:"asesi_name,omitempty"`
	Code             string     `json:"code"`
	Status           string     `json:"status"`
	APL02Status      *string    `json:"apl02_status,omitempty"`
	CurrentStep      int        `json:"current_step"`
	SubmittedAt      *time.Time `json:"submitted_at,omitempty"`
	VerifiedBy       *string    `json:"verified_by,omitempty"`
	VerifiedAt       *time.Time `json:"verified_at,omitempty"`
	VerificationNote *string    `json:"verification_note,omitempty"`
	AsesorID         *string    `json:"asesor_id,omitempty"`
	AsesorAssignedAt *time.Time `json:"asesor_assigned_at,omitempty"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`
}

type ApplicationDataDTO struct {
	ID                    string    `json:"id"`
	ApplicationID         string    `json:"application_id"`
	CertificationSchemaID string    `json:"certification_schema_id"`
	Purpose               string    `json:"purpose"`
	TukTypeID             *string   `json:"tuk_type_id,omitempty"`
	CreatedAt             time.Time `json:"created_at"`
	UpdatedAt             time.Time `json:"updated_at"`
}

type ApplicationDocumentDTO struct {
	ID             string     `json:"id"`
	ApplicationID  string     `json:"application_id"`
	DocumentTypeID string     `json:"document_type_id"`
	FileURL        *string    `json:"file_url,omitempty" doc:"Object key berkas (dipakai saat menyimpan ulang)"`
	FileViewURL    *string    `json:"file_view_url,omitempty" doc:"URL presigned untuk pratinjau"`
	Status         string     `json:"status"`
	Note           *string    `json:"note,omitempty"`
	VerifiedAt     *time.Time `json:"verified_at,omitempty"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

type AssessmentScheduleDTO struct {
	ID            string    `json:"id"`
	ApplicationID string    `json:"application_id"`
	IsOnline      bool      `json:"is_online"`
	ScheduledDate string    `json:"scheduled_date"`
	TukID         *string   `json:"tuk_id,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type FormSignatureDTO struct {
	ID            string     `json:"id"`
	ApplicationID string     `json:"application_id"`
	Entity        string     `json:"entity"`
	Role          string     `json:"role"`
	Status        string     `json:"status"`
	ExpiresAt     time.Time  `json:"expires_at"`
	UsedAt        *time.Time `json:"used_at,omitempty"`
	RevokedAt     *time.Time `json:"revoked_at,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// --- Konversi ---

func toApplicationDTO(a domain.Application) ApplicationDTO {
	return ApplicationDTO{
		ID:               a.ID,
		UserID:           a.UserID,
		AsesiName:        a.AsesiName,
		Code:             a.Code,
		Status:           string(a.Status),
		APL02Status:      a.APL02Status,
		CurrentStep:      a.CurrentStep,
		SubmittedAt:      a.SubmittedAt,
		VerifiedBy:       a.VerifiedBy,
		VerifiedAt:       a.VerifiedAt,
		VerificationNote: a.VerificationNote,
		AsesorID:         a.AsesorID,
		AsesorAssignedAt: a.AsesorAssignedAt,
		CreatedAt:        a.CreatedAt,
		UpdatedAt:        a.UpdatedAt,
	}
}

func (h *Handler) toApplicationDetailDTO(ctx context.Context, d domain.ApplicationDetail) ApplicationDetailDTO {
	// Token QR permohonan+asesi yang sudah diverifikasi (status "dipakai") untuk
	// QR pada dokumen export (menggantikan gambar tanda tangan digital).
	var verifyToken *string
	for _, sig := range d.Signatures {
		if sig.Entity == domain.EntityPermohonan && sig.Role == domain.SignerAsesi &&
			sig.Status == domain.SignatureUsed {
			verifyToken = sig.TokenPlain
			break
		}
	}
	detail := ApplicationDetailDTO{
		Application: toApplicationDTO(d.Application),
		Documents:   h.toApplicationDocumentDTOs(ctx, d.Documents),
		Signatures:  toFormSignatureDTOs(d.Signatures),
		Locked:      d.Locked,
		VerifyToken: verifyToken,
	}
	if d.Data != nil {
		data := toApplicationDataDTO(*d.Data)
		detail.Data = &data
	}
	if d.Schedule != nil {
		schedule := toAssessmentScheduleDTO(*d.Schedule)
		detail.Schedule = &schedule
	}
	if d.Assignment != nil {
		assignment := toAsesorAssignmentDTO(*d.Assignment)
		detail.Assignment = &assignment
	}
	return detail
}

func toAsesorCandidateDTOs(items []domain.AsesorCandidate) []AsesorCandidateDTO {
	result := make([]AsesorCandidateDTO, 0, len(items))
	for _, item := range items {
		schemes := make([]AsesorSchemeCountDTO, 0, len(item.SchemeAssignments))
		for _, s := range item.SchemeAssignments {
			schemes = append(schemes, AsesorSchemeCountDTO{
				SchemaID:   s.SchemaID,
				SchemaName: s.SchemaName,
				Count:      s.Count,
			})
		}
		certs := make([]AsesorCertificationDTO, 0, len(item.Certifications))
		for _, c := range item.Certifications {
			certs = append(certs, AsesorCertificationDTO{
				ID:        c.ID,
				Name:      c.Name,
				Issuer:    c.Issuer,
				Number:    c.Number,
				IssuedAt:  c.IssuedAt,
				ExpiredAt: c.ExpiredAt,
			})
		}
		result = append(result, AsesorCandidateDTO{
			UserID:               item.UserID,
			Name:                 item.Name,
			Province:             item.Province,
			City:                 item.City,
			DailyAssignmentLimit: item.DailyAssignmentLimit,
			AssignedCount:        item.AssignedCount,
			TotalAssignedCount:   item.TotalAssignedCount,
			Disabled:             item.Disabled,
			Schemes:              schemes,
			Certifications:       certs,
		})
	}
	return result
}

func toAsesorAssignmentDTO(a domain.AsesorAssignment) AsesorAssignmentDTO {
	return AsesorAssignmentDTO{
		ID:            a.ID,
		ApplicationID: a.ApplicationID,
		AsesorID:      a.AsesorID,
		AsesorName:    a.AsesorName,
		Status:        a.Status,
		AssignedBy:    a.AssignedBy,
		AssignedAt:    a.AssignedAt,
		RespondedAt:   a.RespondedAt,
		Note:          a.Note,
		CreatedAt:     a.CreatedAt,
		UpdatedAt:     a.UpdatedAt,
	}
}

func toApplicationDataDTO(d domain.ApplicationData) ApplicationDataDTO {
	return ApplicationDataDTO{
		ID:                    d.ID,
		ApplicationID:         d.ApplicationID,
		CertificationSchemaID: d.CertificationSchemaID,
		Purpose:               string(d.Purpose),
		TukTypeID:             d.TukTypeID,
		CreatedAt:             d.CreatedAt,
		UpdatedAt:             d.UpdatedAt,
	}
}

// fileURLExpiry adalah masa berlaku presigned GET URL untuk file privat.
const fileURLExpiry = 15 * time.Minute

// fileURL menandatangani object key menjadi presigned GET URL. Bila storage
// tidak dikonfigurasi, nilai sudah berupa URL penuh, atau penandatanganan
// gagal, nilai asli dikembalikan apa adanya.
func (h *Handler) fileURL(ctx context.Context, key *string) *string {
	if key == nil || *key == "" {
		return key
	}
	if h.files == nil || strings.HasPrefix(*key, "http://") || strings.HasPrefix(*key, "https://") {
		return key
	}
	url, err := h.files.PresignedGetURL(ctx, *key, fileURLExpiry)
	if err != nil {
		return key
	}
	return &url
}

func (h *Handler) toApplicationDocumentDTO(ctx context.Context, d domain.ApplicationDocument) ApplicationDocumentDTO {
	return ApplicationDocumentDTO{
		ID:             d.ID,
		ApplicationID:  d.ApplicationID,
		DocumentTypeID: d.DocumentTypeID,
		FileURL:        d.FileURL,
		FileViewURL:    h.fileURL(ctx, d.FileURL),
		Status:         string(d.Status),
		Note:           d.Note,
		VerifiedAt:     d.VerifiedAt,
		CreatedAt:      d.CreatedAt,
		UpdatedAt:      d.UpdatedAt,
	}
}

func (h *Handler) toApplicationDocumentDTOs(ctx context.Context, items []domain.ApplicationDocument) []ApplicationDocumentDTO {
	result := make([]ApplicationDocumentDTO, 0, len(items))
	for _, item := range items {
		result = append(result, h.toApplicationDocumentDTO(ctx, item))
	}
	return result
}

func toAssessmentScheduleDTO(s domain.AssessmentSchedule) AssessmentScheduleDTO {
	return AssessmentScheduleDTO{
		ID:            s.ID,
		ApplicationID: s.ApplicationID,
		IsOnline:      s.IsOnline,
		ScheduledDate: s.ScheduledDate.Format(time.DateOnly),
		TukID:         s.TukID,
		CreatedAt:     s.CreatedAt,
		UpdatedAt:     s.UpdatedAt,
	}
}

func toFormSignatureDTO(s domain.FormSignature) FormSignatureDTO {
	return FormSignatureDTO{
		ID:            s.ID,
		ApplicationID: s.ApplicationID,
		Entity:        string(s.Entity),
		Role:          string(s.Role),
		Status:        string(s.Status),
		ExpiresAt:     s.ExpiresAt,
		UsedAt:        s.UsedAt,
		RevokedAt:     s.RevokedAt,
		CreatedAt:     s.CreatedAt,
		UpdatedAt:     s.UpdatedAt,
	}
}

func toFormSignatureDTOs(items []domain.FormSignature) []FormSignatureDTO {
	result := make([]FormSignatureDTO, 0, len(items))
	for _, item := range items {
		result = append(result, toFormSignatureDTO(item))
	}
	return result
}
