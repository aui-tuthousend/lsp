package domain

import "time"

// --- FR.AK.01: Pra-Asesmen & Persetujuan Asesmen ---

// PreAssessmentListItem adalah ringkasan satu baris daftar pra-asesmen (FR.AK.01).
type PreAssessmentListItem struct {
	ApplicationID string
	Code          string
	Status        FormStatus
	AsesiName     string
	SchemaName    string
	SchemaCode    string
	AsesorName    string
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// PreAssessmentListParams membatasi daftar pra-asesmen (FR.AK.01). UserID untuk
// asesi (pemilik), AsesorID untuk asesor (yang di-plotting).
type PreAssessmentListParams struct {
	UserID   string
	AsesorID string
	Status   string
	Limit    int
	Offset   int
}

// PreAssessmentListResult adalah hasil daftar pra-asesmen.
type PreAssessmentListResult struct {
	Items []PreAssessmentListItem
	Total int
}

// PreAssessmentDetail adalah header pra-asesmen (FR.AK.01) + jejak validasi
// validator. Dipakai halaman validasi untuk menampilkan status & keputusan.
type PreAssessmentDetail struct {
	ApplicationID  string
	Code           string
	Status         FormStatus
	ValidatedBy    *string
	ValidatedAt    *time.Time
	ValidationNote *string
	CreatedAt      time.Time
	UpdatedAt      time.Time
}
