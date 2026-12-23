// Package domain berisi entitas, nilai, dan port (interface) modul pra-asesmen
// (FR.AK.01, FR.AK.07, dst). Modul ini satu modul dengan file dipecah per
// dokumen; lihat ak07.go untuk FR.AK.07.
package domain

import (
	"errors"
	"time"
)

// FormStatus adalah status siklus hidup formulir asesmen (enum form_status).
type FormStatus string

const (
	StatusDraft     FormStatus = "DRAFT"
	StatusAccepted  FormStatus = "ACCEPTED"
	StatusValidated FormStatus = "VALIDATED"
	StatusRejected  FormStatus = "REJECTED"
)

// Entitas & peran pada tabel bersama form_signatures.
const (
	SignatureEntityAK07      = "penyesuaian_wajar"
	SignatureEntityAgreement = "persetujuan_asesmen" // FR.AK.01 (persetujuan asesmen)
	SignatureEntityPlan      = "rencana_asesmen"
	SignatureEntityFeedback  = "umpan_balik"
	SignatureEntityRecord    = "rekaman_asesmen"
	SignatureRoleAsesi       = "asesi"
	SignatureRoleAsesor      = "asesor"
	SignatureStatusPending   = "menunggu"
	SignatureStatusUsed      = "dipakai"
)

// PreAssessmentApprovalEntities adalah step QR berpasangan yang harus selesai
// (kedua pihak) agar pra-asesmen dianggap disetujui: penyesuaian wajar (AK.07),
// persetujuan asesmen (AK.01), dan rencana asesmen (MAPA). Urut sesuai alur.
var PreAssessmentApprovalEntities = []string{
	SignatureEntityAK07,
	SignatureEntityAgreement,
	SignatureEntityPlan,
}

var (
	ErrNotFound     = errors.New("reasonable adjustment not found")
	ErrConflict     = errors.New("reasonable adjustment already exists")
	ErrNotDraft     = errors.New("reasonable adjustment is not a draft")
	ErrLocked       = errors.New("reasonable adjustment is locked after submission")
	ErrNotEligible  = errors.New("application is not eligible for reasonable adjustment")
	ErrIncomplete   = errors.New("reasonable adjustment is incomplete")
	ErrInvalidToken = errors.New("invalid or expired verification token")
	ErrTokenUsed    = errors.New("verification token already used")
	// ErrInUse: master/opsi masih dipakai (mis. direferensikan jawaban).
	ErrInUse = errors.New("reasonable adjustment master is still in use")
	// ErrNotSubmitted: banding belum diajukan oleh asesi.
	ErrNotSubmitted = errors.New("assessment appeal is not submitted")
	// ErrNoteRequired: keputusan Tolak banding wajib disertai catatan admin.
	ErrNoteRequired = errors.New("note is required when rejecting an appeal")
	// ErrStepLocked: step sebelumnya belum selesai (kedua pihak belum verifikasi).
	ErrStepLocked = errors.New("previous step is not completed yet")
	// ErrSignerOrder: asesi mencoba verifikasi sebelum asesor (urutan wajib asesor dulu).
	ErrSignerOrder = errors.New("asesor must verify before asesi")
	// ErrNotAccepted: pra-asesmen belum berstatus ACCEPTED (kedua pihak belum ttd).
	ErrNotAccepted = errors.New("pre-assessment is not ready for validation")
	// ErrAgreementIncomplete: FR.AK.01 belum lengkap (bukti/tanggal/waktu belum diisi).
	ErrAgreementIncomplete = errors.New("agreement is incomplete")
	// ErrScheduleInvalid: jadwal pelaksanaan harus setelah tanggal pengajuan permohonan.
	ErrScheduleInvalid = errors.New("assessment schedule must be after the application submission date")
	// ErrPotentialRequired: potensi asesi belum dipilih sebelum submit.
	ErrPotentialRequired = errors.New("asesi potential must be selected")
	// ErrAK07NotSigned: FR.AK.01 tidak boleh diajukan sebelum FR.AK.07
	// ditandatangani asesor (urutan step wajib).
	ErrAK07NotSigned = errors.New("FR.AK.07 must be signed by the asesor first")
	// ErrPreAssessmentNotValidated: FR.AK.02 (rekaman asesmen) hanya boleh diisi
	// setelah pra-asesmen divalidasi validator (status VALIDATED).
	ErrPreAssessmentNotValidated = errors.New("pre-assessment must be validated before filling the assessment record")
	// ErrMUKAlreadyActive: hanya satu MUK yang boleh aktif; MUK aktif lain harus
	// dinonaktifkan lebih dulu sebelum mengaktifkan MUK ini.
	ErrMUKAlreadyActive = errors.New("another MUK is already active")
)

// ApplicationContext adalah potongan data permohonan APL-01 yang dibutuhkan
// modul pra-asesmen (pemilik, status, asesor yang di-plotting, skema, asesi).
type ApplicationContext struct {
	UserID        string
	Status        string
	SchemaID      string
	AsesorID      *string
	SchemaName    string
	SchemaCode    string
	AsesiName     string
	DataCreatedAt time.Time
	// SubmittedAt adalah saat asesi mengajukan permohonan (tanggal pengajuan).
	SubmittedAt *time.Time
	// TukTypeID adalah jenis TUK yang dipilih asesi pada APL-01 (opsional).
	TukTypeID *string
}

// Signature adalah token verifikasi QR pada tabel bersama form_signatures.
type Signature struct {
	ID            string
	ApplicationID string
	Entity        string
	Role          string
	TokenHash     string
	// TokenPlain adalah salinan token mentah untuk menampilkan QR (bukan untuk
	// verifikasi). Verifikasi selalu memakai TokenHash.
	TokenPlain *string
	Status     string
	ExpiresAt  time.Time
	UsedAt     *time.Time
	RevokedAt  *time.Time
	CreatedAt  time.Time
	UpdatedAt  time.Time
}
