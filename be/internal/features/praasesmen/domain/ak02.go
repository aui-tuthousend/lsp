package domain

import "time"

// AssessmentRecord adalah header rekaman asesmen (FR.AK.02), 1:1 dengan permohonan.
type AssessmentRecord struct {
	ID            string
	ApplicationID string
	IsRecommended *bool
	FollowUp      *string
	Comment       *string
	Status        FormStatus
	SubmittedAt   *time.Time
	ProcessedBy   *string
	ProcessedAt   *time.Time
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// AssessmentRecordEvidence adalah bukti per unit kompetensi (unit <-> metode).
type AssessmentRecordEvidence struct {
	ID                 string
	AssessmentRecordID string
	CompetencyUnitID   string
	AssessmentMethodID string
}

// AssessmentRecordUnit adalah baris rekaman: unit kompetensi + metode terpilih.
type AssessmentRecordUnit struct {
	CompetencyUnitID string
	UnitCode         string
	UnitTitle        string
	Methods          []string // ID master metode asesmen
}

// AssessmentRecordDetail adalah agregat rekaman asesmen.
type AssessmentRecordDetail struct {
	Application ApplicationInfo
	// Form nil bila rekaman belum dibuat.
	Form             *AssessmentRecord
	Units            []AssessmentRecordUnit
	AvailableMethods []AssessmentMethod // master metode aktif (untuk dipilih)
	Locked           bool
	Signatures       StepSignatureStatus
}

// AssessmentRecordListItem adalah ringkasan satu baris daftar rekaman.
type AssessmentRecordListItem struct {
	ApplicationID string
	IsRecommended *bool
	Status        FormStatus
	AsesiName     string
	SchemaName    string
	SchemaCode    string
	SubmittedAt   *time.Time
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// AssessmentRecordListParams membatasi daftar rekaman asesmen.
type AssessmentRecordListParams struct {
	UserID       string
	AsesorID     string
	Status       string
	ExcludeDraft bool
	Limit        int
	Offset       int
}

// AssessmentRecordListResult adalah hasil daftar rekaman asesmen.
type AssessmentRecordListResult struct {
	Items []AssessmentRecordListItem
	Total int
}
