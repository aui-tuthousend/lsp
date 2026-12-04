package domain

import "time"

// AsesorDecision adalah nilai enum asesor_decision (rekomendasi asesor).
type AsesorDecision string

const (
	AsesorDecisionRecommended    AsesorDecision = "RECOMMENDED"
	AsesorDecisionNotRecommended AsesorDecision = "NOT_RECOMMENDED"
)

// AssessmentRecord adalah header rekaman asesmen (FR.AK.02), 1:1 dengan permohonan.
type AssessmentRecord struct {
	ID             string
	ApplicationID  string
	Recommendation *AsesorDecision
	FollowUp       *string
	Comment        *string
	Status         FormStatus
	SubmittedAt    *time.Time
	ProcessedBy    *string
	ProcessedAt    *time.Time
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

// AssessmentRecordEvidence adalah bukti per unit kompetensi (unit <-> metode).
type AssessmentRecordEvidence struct {
	ID                 string
	AssessmentRecordID string
	CompetencyUnitID   string
	EvidenceMethod     EvidenceMethod
}

// AssessmentRecordUnit adalah baris rekaman: unit kompetensi + metode terpilih.
type AssessmentRecordUnit struct {
	CompetencyUnitID string
	UnitCode         string
	UnitTitle        string
	Methods          []EvidenceMethod
}

// AssessmentRecordDetail adalah agregat rekaman asesmen.
type AssessmentRecordDetail struct {
	Application ApplicationInfo
	// Form nil bila rekaman belum dibuat.
	Form   *AssessmentRecord
	Units  []AssessmentRecordUnit
	Locked bool
}

// AssessmentRecordListItem adalah ringkasan satu baris daftar rekaman.
type AssessmentRecordListItem struct {
	ApplicationID  string
	Recommendation *AsesorDecision
	Status         FormStatus
	AsesiName      string
	SchemaName     string
	SchemaCode     string
	SubmittedAt    *time.Time
	CreatedAt      time.Time
	UpdatedAt      time.Time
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
