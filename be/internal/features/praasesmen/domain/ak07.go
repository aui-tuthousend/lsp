package domain

import "time"

// ReasonableAdjustmentApplication adalah header form FR.AK.07 (Ceklis Penyesuaian
// yang Wajar dan Beralasan) untuk sebuah permohonan — 1:1 dengan permohonan.
type ReasonableAdjustmentApplication struct {
	ID                           string
	ApplicationID                string
	Code                         string
	HasLimitation                *bool   // kesimpulan: asesi punya keterbatasan?
	Note                         *string // catatan kesimpulan
	Answers                      []bool  // [pertanyaan 1, pertanyaan 2] Bagian B
	IndustryStandardReference    *string
	SOPReference                 *string
	TechnicalRegulationReference *string
	Status                       FormStatus
	SubmittedAt                  *time.Time
	ProcessedBy                  *string
	ProcessedAt                  *time.Time
	CreatedAt                    time.Time
	UpdatedAt                    time.Time
}

// ReasonableAdjustment adalah satu baris master Bagian A (karakteristik baku),
// dikelola Admin dan sama untuk semua pengajuan.
type ReasonableAdjustment struct {
	ID             string
	Code           string
	Characteristic string
	SortOrder      int
	IsActive       bool
	Options        []ReasonableAdjustmentOption
}

// ReasonableAdjustmentOption adalah opsi checkbox baku untuk satu baris Bagian A.
type ReasonableAdjustmentOption struct {
	ID                     string
	ReasonableAdjustmentID string
	Option                 string
	SortOrder              int
	IsActive               bool
}

// ReasonableAdjustmentAnswer adalah jawaban untuk satu baris master pada satu
// form FR.AK.07 (kolom "Diperlukan penyesuaian?" + keterangan + opsi terpilih).
type ReasonableAdjustmentAnswer struct {
	ID                                 string
	ReasonableAdjustmentsApplicationID string
	ReasonableAdjustmentID             string
	IsRequired                         *bool
	Description                        *string
	OptionIDs                          []string
}

// AK07Row menggabungkan baris master (beserta opsinya) dengan jawaban (bila ada).
type AK07Row struct {
	ReasonableAdjustment ReasonableAdjustment
	Answer               *ReasonableAdjustmentAnswer
}

// ApplicationInfo adalah info permohonan/skema (read-only) untuk laman AK.07.
type ApplicationInfo struct {
	SchemaID      string
	SchemaName    string
	SchemaCode    string
	AsesiName     string
	DataCreatedAt time.Time
	// SubmittedAt adalah tanggal pengajuan permohonan (nil bila belum diajukan).
	SubmittedAt *time.Time
}

// AK07Detail adalah agregat FR.AK.07: konteks permohonan + header + seluruh baris.
type AK07Detail struct {
	Application ApplicationInfo
	// Form nil bila asesor belum pernah menyimpan draf AK.07.
	Form   *ReasonableAdjustmentApplication
	Rows   []AK07Row
	Locked bool
	// Signatures berisi status token QR persetujuan asesi (token mentah di-mask
	// untuk pemanggil yang bukan penandatangan).
	Signatures StepSignatureStatus
}

// AK07ListItem adalah ringkasan satu baris daftar AK.07.
type AK07ListItem struct {
	ApplicationID string
	Code          string
	Status        FormStatus
	AsesiName     string
	SchemaName    string
	SchemaCode    string
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// AK07ListParams membatasi daftar AK.07.
type AK07ListParams struct {
	// UserID membatasi ke asesi pemilik permohonan; kosong = tanpa batas.
	UserID string
	// AsesorID membatasi ke permohonan yang di-plotting ke asesor tsb.
	AsesorID string
	// Status membatasi status form (DRAFT/ACCEPTED/REJECTED); kosong = semua.
	Status string
	// ExcludeDraft mengecualikan form yang masih DRAFT.
	ExcludeDraft bool
	Limit        int
	Offset       int
}

// AK07ListResult adalah hasil daftar AK.07.
type AK07ListResult struct {
	Items []AK07ListItem
	Total int
}

// MasterListParams membatasi daftar master Bagian A. Limit <= 0 berarti tanpa
// batas (dipakai saat menyusun detail AK.07).
type MasterListParams struct {
	ActiveOnly bool
	Limit      int
	Offset     int
}

// MasterListResult adalah hasil daftar master Bagian A.
type MasterListResult struct {
	Items []ReasonableAdjustment
	Total int
}

// MasterPatch adalah perubahan parsial satu baris master Bagian A (PATCH):
// hanya field yang tidak nil yang diubah. Options, bila tidak nil, menggantikan
// seluruh opsi master.
type MasterPatch struct {
	ID             string
	Code           *string
	Characteristic *string
	SortOrder      *int
	IsActive       *bool
	Options        *[]ReasonableAdjustmentOption
}
