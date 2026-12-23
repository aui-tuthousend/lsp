package domain

import "time"

// --- FR.AK.01: Persetujuan Asesmen & Kerahasiaan (assessment_agreements) ---

// AssessmentAgreement adalah header form persetujuan asesmen (FR.AK.01) — 1:1
// dengan permohonan. Disusun asesor; ditandatangani berpasangan (asesor lalu asesi).
type AssessmentAgreement struct {
	ID                 string
	ApplicationID      string
	Code               string
	MethodIDs          []string // multi-pilih metode pengumpulan bukti (master)
	ImplementationDate *time.Time
	ImplementationTime *string
	Statements         []bool // pernyataan persetujuan tetap
	Status             FormStatus
	SubmittedAt        *time.Time
	ProcessedBy        *string
	ProcessedAt        *time.Time
	CreatedAt          time.Time
	UpdatedAt          time.Time
}

// PreAssessmentZoom adalah jadwal zoom pra-asesmen (read-only) yang bersumber
// dari pre_assessments (sumber tunggal), dipakai menampilkan zoom pada FR.AK.01.
type PreAssessmentZoom struct {
	Link *string
	Date *time.Time
	Time *string
}

// StepSignatureStatus merangkum status tanda tangan QR berpasangan untuk satu
// step (entity). Token mentah (dari token_plain) diisi selama peran tersebut
// punya token pending yang masih berlaku, sehingga QR bisa ditampilkan ulang
// tanpa menerbitkan token baru; nil bila peran sudah menandatangani atau belum
// punya token aktif.
type StepSignatureStatus struct {
	AsesiScanned  bool
	AsesorScanned bool
	AsesiToken    *string
	AsesorToken   *string
}

// AgreementMethodRef adalah rujukan metode asesmen pada FR.AK.01 beserta
// snapshot kode/nama metode pada saat record dibuat. Dipakai agar history tidak
// ikut berubah bila master metode atau pemetaannya diubah setelahnya.
type AgreementMethodRef struct {
	ID   string
	Code string
	Name string
}

// AgreementDetail adalah agregat FR.AK.01 persetujuan asesmen.
type AgreementDetail struct {
	Application ApplicationInfo
	// Form nil bila asesor belum pernah menyimpan draf.
	Form *AssessmentAgreement
	// DerivedMethods adalah bukti (metode) "yang akan dikumpulkan": saat form
	// sudah dibuat, diambil dari baris tersimpan (snapshot, history stabil); bila
	// belum, diturunkan live dari pemetaan admin untuk kombinasi (skema, potensi
	// asesi terpilih, jenis TUK).
	DerivedMethods   []AgreementMethodRef
	AvailableMethods []AssessmentMethod // master metode aktif (untuk nama/penyajian)
	Locked           bool
	Signatures       StepSignatureStatus
	// Zoom adalah jadwal zoom pra-asesmen (read-only) dari pre_assessments.
	Zoom PreAssessmentZoom
}

// SignatureStatusInfo merangkum status sebuah token QR untuk halaman verifikasi
// hasil scan (dipakai lintas step pra-asesmen).
type SignatureStatusInfo struct {
	Entity        string
	Status        string
	ApplicationID string
	Role          string
}
