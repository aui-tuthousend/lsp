package domain

import "time"

// EvidenceMethod adalah nilai enum evidence_option (metode pengumpulan bukti)
// pada FR.MAPA.01.
type EvidenceMethod string

const (
	EvidenceObservasiDemonstrasi EvidenceMethod = "OBSERVASI_DEMONSTRASI"
	EvidencePortofolio           EvidenceMethod = "PORTOFOLIO"
	EvidencePertanyaanWawancara  EvidenceMethod = "PERTANYAAN_WAWANCARA"
	EvidencePertanyaanLisan      EvidenceMethod = "PERTANYAAN_LISAN"
	EvidencePertanyaanTertulis   EvidenceMethod = "PERTANYAAN_TERTULIS"
	EvidenceProyekKerja          EvidenceMethod = "PROYEK_KERJA"
	EvidenceLainnya              EvidenceMethod = "LAINNYA"
)

// AssessmentPlan adalah header rencana asesmen (FR.MAPA.01), 1:1 dengan permohonan.
type AssessmentPlan struct {
	ID            string
	ApplicationID string
	Code          string
	PreparedBy    string // asesor penyusun
	Note          *string
	Status        FormStatus
	SubmittedAt   *time.Time
	ProcessedBy   *string
	ProcessedAt   *time.Time
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// AssessmentPlanUnit adalah baris rencana asesmen per unit kompetensi.
type AssessmentPlanUnit struct {
	ID               string
	AssessmentPlanID string
	CompetencyUnitID string
	UnitCode         string
	UnitTitle        string
	EvidenceMethod   EvidenceMethod
	InstrumentID     *string
	Evidence         *string
	SortOrder        int
}

// PlanSchemaUnit adalah unit kompetensi skema yang bisa dipilih asesor.
type PlanSchemaUnit struct {
	ID    string
	Code  string
	Title string
}

// PlanDetail adalah agregat rencana asesmen: konteks permohonan + form + baris
// unit + daftar unit skema (untuk dipilih) + master instrumen aktif.
type PlanDetail struct {
	Application ApplicationInfo
	// Form nil bila asesor belum pernah menyimpan draf.
	Form                 *AssessmentPlan
	Units                []AssessmentPlanUnit
	SchemaUnits          []PlanSchemaUnit
	AvailableInstruments []AssessmentInstrument
	Locked               bool
	Signatures           StepSignatureStatus
}

// SignaturePair adalah token QR mentah berpasangan (asesi & asesor); hanya
// muncul sekali. Dipakai MAPA.01 & FR.AK.02.
type SignaturePair struct {
	AsesiToken  string
	AsesorToken string
}

// PlanListItem adalah ringkasan satu baris daftar rencana asesmen.
type PlanListItem struct {
	ApplicationID string
	Code          string
	Status        FormStatus
	AsesiName     string
	SchemaName    string
	SchemaCode    string
	UnitCount     int
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// PlanListParams membatasi daftar rencana asesmen.
type PlanListParams struct {
	UserID       string
	AsesorID     string
	Status       string
	ExcludeDraft bool
	Limit        int
	Offset       int
}

// PlanListResult adalah hasil daftar rencana asesmen.
type PlanListResult struct {
	Items []PlanListItem
	Total int
}
