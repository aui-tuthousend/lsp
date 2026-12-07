package domain

import "time"

// FeedbackComponent adalah master komponen baku umpan balik asesi (FR.AK.03).
type FeedbackComponent struct {
	ID        string
	Code      string
	Component string
	SortOrder int
	IsActive  bool
	CreatedAt time.Time
	UpdatedAt time.Time
}

// FeedbackComponentPatch adalah perubahan parsial master komponen (PATCH).
type FeedbackComponentPatch struct {
	ID        string
	Code      *string
	Component *string
	SortOrder *int
	IsActive  *bool
}

// FeedbackComponentListParams membatasi daftar master komponen.
type FeedbackComponentListParams struct {
	ActiveOnly bool
	Limit      int
	Offset     int
}

// FeedbackComponentListResult adalah hasil daftar master komponen.
type FeedbackComponentListResult struct {
	Items []FeedbackComponent
	Total int
}

// AsesiFeedbackApplication adalah form umpan balik asesi (FR.AK.03), 1:1 dengan
// permohonan. Diajukan asesi (satu arah).
type AsesiFeedbackApplication struct {
	ID            string
	ApplicationID string
	OtherNotes    *string
	SubmittedAt   *time.Time
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// AsesiFeedbackAnswer adalah jawaban per komponen (Ya/Tidak + catatan).
type AsesiFeedbackAnswer struct {
	ID                    string
	FeedbackApplicationID string
	ComponentID           string
	Result                *bool
	Note                  *string
}

// AsesiFeedbackRow adalah baris detail: komponen + jawaban (bila ada).
type AsesiFeedbackRow struct {
	Component FeedbackComponent
	Answer    *AsesiFeedbackAnswer
}

// AsesiFeedbackDetail adalah agregat form umpan balik asesi.
type AsesiFeedbackDetail struct {
	Application ApplicationInfo
	// Form nil bila asesi belum pernah menyimpan draf.
	Form       *AsesiFeedbackApplication
	Rows       []AsesiFeedbackRow
	Locked     bool
	Signatures StepSignatureStatus
}

// AsesiFeedbackListItem adalah ringkasan satu baris daftar umpan balik.
type AsesiFeedbackListItem struct {
	ApplicationID string
	Status        string // DRAFT / SUBMITTED
	AsesiName     string
	SchemaName    string
	SchemaCode    string
	SubmittedAt   *time.Time
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// AsesiFeedbackListParams membatasi daftar umpan balik asesi.
type AsesiFeedbackListParams struct {
	UserID       string
	AsesorID     string
	Status       string
	ExcludeDraft bool
	Limit        int
	Offset       int
}

// AsesiFeedbackListResult adalah hasil daftar umpan balik asesi.
type AsesiFeedbackListResult struct {
	Items []AsesiFeedbackListItem
	Total int
}
