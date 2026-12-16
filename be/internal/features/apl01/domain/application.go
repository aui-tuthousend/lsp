package domain

import "time"

// Status adalah status siklus hidup permohonan APL-01.
type Status string

const (
	StatusDraft     Status = "DRAFT"
	StatusSubmitted Status = "SUBMITTED"
	StatusApproved  Status = "APPROVED"
	StatusRejected  Status = "REJECTED"
)

// Purpose adalah tujuan asesmen (istilah regulasi BNSP).
type Purpose string

const (
	PurposeCertification     Purpose = "SERTIFIKASI"
	PurposeRecertification   Purpose = "SERTIFIKASI_ULANG"
	PurposeRPL               Purpose = "REKOGNISI_PEMBELAJARAN_LAMPAU"
	PurposeCurrentCompetency Purpose = "PENGAKUAN_KOMPETENSI_TERKINI"
)

// DocumentStatus adalah status kelengkapan satu bukti dasar.
type DocumentStatus string

const (
	DocumentIncomplete DocumentStatus = "BELUM_LENGKAP"
	DocumentMeets      DocumentStatus = "MEMENUHI_SYARAT"
	DocumentNotMeets   DocumentStatus = "TIDAK_MEMENUHI_SYARAT"
)

// Application adalah header permohonan APL-01 (1 baris = 1 pengajuan asesi).
type Application struct {
	ID               string
	UserID           string
	Code             string
	Status           Status
	CurrentStep      int
	SubmittedAt      *time.Time
	VerifiedBy       *string
	VerifiedAt       *time.Time
	VerificationNote *string
	AsesorID         *string
	AsesorAssignedAt *time.Time
	CreatedAt        time.Time
	UpdatedAt        time.Time
	DeletedAt        *time.Time

	// AsesiName & APL02Status hanya diisi pada query daftar (ListApplications):
	// nama asesi (join users) dan status asesmen mandiri APL-02 (bila sudah ada).
	AsesiName   string
	APL02Status *string
}

// ApplicationDetail menggabungkan seluruh data tahap APL-01: data sertifikasi,
// bukti kelengkapan, jadwal, dan token verifikasi.
type ApplicationDetail struct {
	Application Application
	Data        *ApplicationData
	Documents   []ApplicationDocument
	Schedule    *AssessmentSchedule
	Signatures  []FormSignature
	// Assignment adalah penugasan asesor aktif (PENDING/ACCEPTED) bila ada.
	Assignment *AsesorAssignment
	// Locked menandai formulir tidak boleh diubah lagi: status bukan DRAFT,
	// atau QR sudah terbit (token asesi masih aktif/menunggu).
	Locked bool
}

// Status penugasan asesor (plotting).
const (
	AssignmentStatusPending  = "PENDING"
	AssignmentStatusAccepted = "ACCEPTED"
	AssignmentStatusRejected = "REJECTED"
)

// AsesorAssignment adalah penugasan asesor atas sebuah permohonan (plotting).
type AsesorAssignment struct {
	ID            string
	ApplicationID string
	AsesorID      string
	// AsesorName diisi hasil join ke users (untuk tampilan).
	AsesorName  string
	Status      string
	AssignedBy  *string
	AssignedAt  time.Time
	RespondedAt *time.Time
	Note        *string
	CreatedAt   time.Time
	UpdatedAt   time.Time
}

// Decision membawa hasil verifikasi admin atas sebuah permohonan. Plotting
// asesor bukan bagian dari keputusan ini (ditangani terpisah oleh manager).
type Decision struct {
	ApplicationID string
	Status        Status
	VerifiedBy    string
	VerifiedAt    time.Time
	Note          *string
}

// AsesorCandidate adalah kandidat asesor untuk plotting: asesor yang terdaftar
// pada TUK jadwal asesi, beserta jumlah penugasan aktif pada tanggal tersebut
// dan total penugasan aktifnya.
type AsesorCandidate struct {
	UserID               string
	Name                 string
	Province             string
	City                 string
	DailyAssignmentLimit int
	// AssignedCount adalah jumlah penugasan aktif (PENDING/ACCEPTED) pada tanggal
	// jadwal permohonan (dipakai untuk cek kapasitas harian).
	AssignedCount int
	// TotalAssignedCount adalah jumlah seluruh penugasan aktif asesor (semua tanggal).
	TotalAssignedCount int
	// Disabled menandai asesor tidak dapat dipilih karena penugasan aktifnya
	// pada tanggal jadwal sudah mencapai batas harian.
	Disabled bool
	// SchemeAssignments merinci total penugasan aktif asesor per skema
	// sertifikasi (semua tanggal). Jumlahnya menjumlah ke TotalAssignedCount.
	SchemeAssignments []AsesorSchemeCount
	// Certifications adalah daftar sertifikasi yang dimiliki asesor.
	Certifications []AsesorCertification
}

// AsesorSchemeCount adalah jumlah penugasan aktif seorang asesor pada satu skema
// sertifikasi. Skema diambil dari data permohonan tiap penugasan.
type AsesorSchemeCount struct {
	SchemaID   string
	SchemaName string
	Count      int
}

// AsesorCertification adalah satu record sertifikasi milik asesor.
type AsesorCertification struct {
	ID        string
	Name      string
	Issuer    string
	Number    string
	IssuedAt  *time.Time
	ExpiredAt *time.Time
}
