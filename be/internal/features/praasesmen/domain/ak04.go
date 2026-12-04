package domain

import "time"

// AppealDecision adalah keputusan admin atas banding (enum appeal_decision).
type AppealDecision string

const (
	AppealDecisionAccepted AppealDecision = "ACCEPTED"
	AppealDecisionRejected AppealDecision = "REJECTED"
)

// AppealStatus adalah status turunan banding. Tabel assessment_appeals tidak
// punya kolom status; status diturunkan dari waktu pengajuan & keputusan admin.
type AppealStatus string

const (
	AppealStatusDraft     AppealStatus = "DRAFT"
	AppealStatusSubmitted AppealStatus = "SUBMITTED"
	AppealStatusAccepted  AppealStatus = "ACCEPTED"
	AppealStatusRejected  AppealStatus = "REJECTED"
)

// AssessmentAppeal adalah form banding asesmen (FR.AK.04) untuk sebuah
// permohonan (1:1). Diajukan Asesi, diputuskan Admin.
type AssessmentAppeal struct {
	ID                  string
	ApplicationID       string
	Code                string
	ProcessExplained    *bool   // proses banding sudah dijelaskan?
	DiscussedWithAsesor *bool   // sudah didiskusikan dengan asesor?
	InvolvesThirdParty  *bool   // melibatkan pihak lain?
	AppealReason        *string // alasan banding
	SubmittedAt         *time.Time
	Decision            *AppealDecision // keputusan admin
	AdminNote           *string
	ProcessedBy         *string
	ProcessedAt         *time.Time
	CreatedAt           time.Time
	UpdatedAt           time.Time
}

// Status menurunkan status banding dari waktu pengajuan & keputusan admin.
func (a AssessmentAppeal) Status() AppealStatus {
	switch {
	case a.Decision != nil:
		return AppealStatus(*a.Decision)
	case a.SubmittedAt != nil:
		return AppealStatusSubmitted
	default:
		return AppealStatusDraft
	}
}

// AppealDetail adalah agregat banding: konteks permohonan + form (bila ada).
type AppealDetail struct {
	Application ApplicationInfo
	// Form nil bila asesi belum pernah menyimpan draf banding.
	Form *AssessmentAppeal
}

// AppealListItem adalah ringkasan satu baris daftar banding.
type AppealListItem struct {
	ApplicationID string
	Code          string
	Status        AppealStatus
	AsesiName     string
	SchemaName    string
	SchemaCode    string
	SubmittedAt   *time.Time
	Decision      *AppealDecision
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// AppealListParams membatasi daftar banding.
type AppealListParams struct {
	// UserID membatasi ke asesi pemilik permohonan; kosong = tanpa batas.
	UserID string
	// AsesorID membatasi ke permohonan yang di-plotting ke asesor tsb.
	AsesorID string
	// Status membatasi status turunan (DRAFT/SUBMITTED/ACCEPTED/REJECTED).
	Status string
	// ExcludeDraft mengecualikan banding yang masih DRAFT.
	ExcludeDraft bool
	Limit        int
	Offset       int
}

// AppealListResult adalah hasil daftar banding.
type AppealListResult struct {
	Items []AppealListItem
	Total int
}
