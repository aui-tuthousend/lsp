package domain

import "time"

// Status adalah status siklus hidup asesmen mandiri (FR.APL.02).
type Status string

const (
	StatusDraft     Status = "DRAFT"
	StatusSubmitted Status = "SUBMITTED"
	StatusReviewed  Status = "REVIEWED"
	// StatusApproved: asesor menyetujui dan menandatangani QR persetujuan APL-02.
	StatusApproved Status = "APPROVED"
)

// Assessment adalah header asesmen mandiri (1:1 dengan permohonan APL-01).
type Assessment struct {
	ID            string
	ApplicationID string
	Code          string
	Status        Status
	AsesorNote    *string
	IsRecommended *bool
	SubmittedAt   *time.Time
	ReviewedBy    *string
	ReviewedAt    *time.Time
	CreatedAt     time.Time
	UpdatedAt     time.Time
	// SchemaName/SchemaCode hanya diisi pada daftar (hasil join ke permohonan
	// APL-01) untuk menampilkan skema yang dipilih; kosong pada pengambilan tunggal.
	SchemaName string
	SchemaCode string
	// ApplicationCode/AsesiName/ApplicationStatus hanya diisi pada daftar
	// staff (antrian verifikasi) hasil join ke permohonan & profil asesi.
	ApplicationCode   string
	AsesiName         string
	ApplicationStatus string
	// ApplicationNote adalah catatan verifikasi admin pada permohonan APL-01
	// (mis. alasan penolakan); hanya diisi pada daftar.
	ApplicationNote *string
	// AsesorID/AsesorName/AsesorAssignmentStatus hanya diisi pada daftar staff
	// (hasil join ke penugasan asesor aktif pada permohonan).
	AsesorID               *string
	AsesorName             string
	AsesorAssignmentStatus *string
	// ZoomLink/ZoomDate/ZoomTime hanya diisi pada daftar staff (hasil join ke
	// pre_assessments) untuk menampilkan jadwal zoom pra-asesmen yang
	// dijadwalkan Admin LSP; kosong pada pengambilan tunggal.
	ZoomLink *string
	ZoomDate *time.Time
	ZoomTime *string
}

// ElementAnswer adalah jawaban asesi untuk satu ELEMEN kompetensi (FR.APL.02),
// beserta penilaian asesor. Field tampilan (unit, elemen, KUK) diisi dari hasil
// join ke master skema.
type ElementAnswer struct {
	ID                      string
	AssessmentID            string
	CompetencyUnitElementID string
	// CompetencyUnitID adalah unit induk elemen (untuk grouping/filter).
	CompetencyUnitID string
	// IsCompetent adalah pernyataan mandiri asesi (nil = belum dijawab).
	IsCompetent *bool
	// AsesorIsVerified adalah penilaian asesor: apakah jawaban mandiri asesi
	// sesuai dengan bukti yang relevan (nil = belum dinilai).
	AsesorIsVerified *bool
	CreatedAt        time.Time
	UpdatedAt        time.Time
	// Field tampilan (hasil join master skema).
	UnitCode         string
	UnitTitle        string
	UnitSortOrder    int
	ElementTitle     string
	ElementSortOrder int
	Criteria         []Criterion
}

// Criterion adalah satu butir KUK (Kriteria Unjuk Kerja) milik sebuah elemen;
// hanya konteks read-only pada laman asesmen mandiri.
type Criterion struct {
	ID        string
	Content   string
	SortOrder int
	// Score adalah skor asesor untuk KUK ini (1..5); nil = belum dinilai.
	Score *int
}

// CriteriaScore adalah skor asesor untuk satu KUK (1..5); nil = belum dinilai.
// Dipakai saat menyimpan penilaian per KUK secara batch.
type CriteriaScore struct {
	CompetencyUnitCriteriaID string
	Score                    *int
}

// SchemaElement adalah pasangan id elemen kompetensi dengan unit induknya,
// dipakai membentuk kerangka jawaban (satu baris per elemen) milik sebuah skema.
type SchemaElement struct {
	ElementID string
	UnitID    string
}

// AsesorElementVerdict adalah penilaian asesor untuk satu elemen kompetensi
// (kesesuaian jawaban asesi dengan bukti); nil = belum dinilai.
type AsesorElementVerdict struct {
	CompetencyUnitElementID string
	IsVerified              *bool
}

// PreAssessment adalah draft form pra-asesmen (FR.AK.01) untuk sebuah
// permohonan. Pada tahap ini hanya menyimpan jadwal zoom; atribut lain diisi
// pada laman detail pra-asesmen.
type PreAssessment struct {
	ID            string
	ApplicationID string
	Code          string
	ZoomLink      *string
	ZoomDate      *time.Time
	ZoomTime      *string
}

// ApplicationInfo adalah info permohonan/skema yang ditampilkan pada laman
// asesmen mandiri (read-only).
type ApplicationInfo struct {
	SchemaID      string
	SchemaName    string
	SchemaCode    string
	Purpose       string
	DataCreatedAt time.Time
}

// AssessmentDetail menggabungkan header dengan info permohonan & seluruh jawaban elemen.
type AssessmentDetail struct {
	Assessment  Assessment
	Application ApplicationInfo
	Elements    []ElementAnswer
	// Locked menandai formulir tidak boleh diubah lagi: status bukan DRAFT,
	// atau QR sudah terbit (token asesi masih aktif/menunggu).
	Locked bool
	// PreAssessment adalah draft pra-asesmen terkait (jadwal zoom); nil bila
	// asesor belum menyetujui (pra-asesmen belum dibuat).
	PreAssessment *PreAssessment
	// AsesiVerifyToken/AsesorVerifyToken adalah token mentah QR (token_plain)
	// pending per peran untuk menampilkan ulang QR verifikasi APL-02 tanpa
	// menerbitkan token baru; nil bila peran belum/tidak punya token pending.
	AsesiVerifyToken  *string
	AsesorVerifyToken *string
}
