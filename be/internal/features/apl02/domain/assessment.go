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

// UnitAnswer adalah jawaban asesi untuk satu unit kompetensi, beserta berkas
// bukti. UnitCode/UnitTitle diisi dari hasil join ke competency_units.
type UnitAnswer struct {
	ID               string
	AssessmentID     string
	CompetencyUnitID string
	IsCompetent      *bool
	// AsesorIsVerified adalah penilaian asesor: apakah jawaban mandiri asesi
	// sesuai dengan dokumen/bukti yang dicantumkan (nil = belum dinilai).
	AsesorIsVerified *bool
	CreatedAt        time.Time
	UpdatedAt        time.Time
	UnitCode         string
	UnitTitle        string
	Files            []UnitFile
}

// AsesorUnitVerdict adalah penilaian asesor untuk satu unit kompetensi
// (kesesuaian jawaban asesi dengan dokumen); nil = belum dinilai.
type AsesorUnitVerdict struct {
	CompetencyUnitID string
	IsVerified       *bool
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

// UnitFile adalah satu berkas bukti untuk sebuah jawaban unit.
type UnitFile struct {
	ID               string
	AssessmentUnitID string
	FileURL          string
	CreatedAt        time.Time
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

// AssessmentDetail menggabungkan header dengan info permohonan & seluruh jawaban unit.
type AssessmentDetail struct {
	Assessment  Assessment
	Application ApplicationInfo
	Units       []UnitAnswer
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
