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
// (kedua pihak) agar pra-asesmen dianggap disetujui: persetujuan asesmen (ak01)
// + rencana asesmen (mapa). Step 5 ke atas menyusul.
var PreAssessmentApprovalEntities = []string{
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
