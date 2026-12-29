package domain

import (
	"context"
	"time"
)

// Entity asesmen mandiri pada tabel bersama form_signatures (FR.APL.02).
const (
	SignatureEntity     = "asesmen_mandiri"
	SignatureRoleAsesi  = "asesi"
	SignatureRoleAsesor = "asesor"

	SignatureStatusPending = "menunggu"
	SignatureStatusUsed    = "dipakai"
)

type ListParams struct {
	// UserID membatasi hasil ke asesi pemilik; kosong = semua (staff).
	UserID string
	// Status membatasi hasil ke satu status asesmen mandiri; kosong = semua.
	Status string
	// ApplicationStatus membatasi hasil ke status permohonan APL-01 (DRAFT/
	// SUBMITTED/APPROVED/REJECTED); kosong = semua.
	ApplicationStatus string
	// ExcludeDraft mengecualikan asesmen yang masih DRAFT. Dipakai antrian
	// verifikasi staff agar hanya asesmen yang sudah diajukan yang tampil.
	ExcludeDraft bool
	// Assigned memfilter berdasarkan ada/tidaknya penugasan asesor aktif
	// (PENDING/ACCEPTED); nil = tanpa filter. Dipakai antrian manager.
	Assigned *bool
	// AsesorID membatasi hasil ke penugasan asesor tertentu (id user asesor).
	AsesorID string
	// AssignmentStatus membatasi hasil ke status penugasan asesor tertentu
	// (PENDING/ACCEPTED/REJECTED/CANCELLED); kosong = semua.
	AssignmentStatus string
	// IsRecommended membatasi hasil ke keputusan asesor tertentu (true=
	// direkomendasikan, false=tidak); nil = tanpa filter.
	IsRecommended *bool
	Limit         int
	Offset        int
}

type ListResult struct {
	Items []Assessment
	Total int
}

// ApplicationContext adalah potongan data permohonan APL-01 yang dibutuhkan
// modul apl02 (pemilik, status, skema terpilih, asesor yang di-plotting) plus
// info skema/tujuan untuk ditampilkan pada laman asesmen mandiri.
type ApplicationContext struct {
	UserID        string
	Status        string
	SchemaID      string
	AsesorID      *string
	SchemaName    string
	SchemaCode    string
	Purpose       string
	DataCreatedAt time.Time
}

// Review membawa hasil tinjauan asesor atas asesmen mandiri.
type Review struct {
	AssessmentID  string
	IsRecommended *bool
	Note          *string
	ReviewedBy    string
	ReviewedAt    time.Time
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

type Repository interface {
	// Konteks permohonan APL-01 terkait (pemilik, status, skema, asesor).
	FindApplicationContext(ctx context.Context, applicationID string) (ApplicationContext, error)

	// Header asesmen mandiri.
	CreateAssessment(ctx context.Context, assessment Assessment) error
	FindAssessmentByID(ctx context.Context, id string) (Assessment, error)
	FindAssessmentByApplicationID(ctx context.Context, applicationID string) (Assessment, error)
	ListAssessments(ctx context.Context, params ListParams) (ListResult, error)
	MarkSubmitted(ctx context.Context, id string, submittedAt time.Time) (Assessment, error)
	MarkReviewed(ctx context.Context, review Review) (Assessment, error)
	// MarkApproved menandai asesmen APPROVED setelah asesor menandatangani QR.
	MarkApproved(ctx context.Context, id string) (Assessment, error)

	// UpdateScheduleDate menyelaraskan jadwal asesmen asesi (assessment_schedules)
	// dengan tanggal yang ditetapkan asesor saat menyetujui.
	UpdateScheduleDate(ctx context.Context, applicationID string, scheduledDate time.Time) error

	// Jawaban per elemen kompetensi.
	ListElementAnswers(ctx context.Context, assessmentID string) ([]ElementAnswer, error)
	// CreateElementAnswers membuat baris jawaban (kerangka) untuk daftar elemen.
	CreateElementAnswers(ctx context.Context, answers []ElementAnswer) error
	// ReplaceElementAnswers menyimpan jawaban asesi (set-semantik) per elemen.
	ReplaceElementAnswers(ctx context.Context, assessmentID string, answers []ElementAnswer) error
	// CountUnansweredElements menghitung elemen yang belum dijawab (is_competent null).
	CountUnansweredElements(ctx context.Context, assessmentID string) (int, error)
	// ListSchemaElements mengembalikan pasangan (elemen, unit induk) milik sebuah
	// skema untuk membentuk kerangka jawaban.
	ListSchemaElements(ctx context.Context, schemaID string) ([]SchemaElement, error)
	// SaveAsesorElementVerdicts menyimpan penilaian asesor per elemen (kesesuaian
	// jawaban asesi dengan bukti).
	SaveAsesorElementVerdicts(ctx context.Context, assessmentID string, verdicts []AsesorElementVerdict) error
	// SaveCriteriaScores menyimpan skor asesor per KUK (Kriteria Unjuk Kerja)
	// secara batch (satu round-trip); skor nil menghapus penilaian.
	SaveCriteriaScores(ctx context.Context, assessmentID string, scores []CriteriaScore) error

	// Token verifikasi QR (tabel bersama form_signatures).
	CreateSignature(ctx context.Context, signature Signature) error
	RevokeActiveSignatures(ctx context.Context, applicationID, entity, role string, revokedAt time.Time) error
	FindSignatureByTokenHash(ctx context.Context, tokenHash string) (Signature, error)
	MarkSignatureUsed(ctx context.Context, id string, usedAt time.Time, ip, userAgent *string) (Signature, error)
	// BackfillSignatureToken mengisi token_hash + token_plain pada tanda tangan
	// yang belum punya token_plain (tanda tangan lama sebelum kolom ini
	// dipersist) agar QR-nya bisa dirender ulang. Guard token_plain IS NULL
	// membuatnya idempoten.
	BackfillSignatureToken(ctx context.Context, signatureID, tokenHash, tokenPlain string) error
	// ListSignaturesByEntity mengambil seluruh token QR (semua status) untuk
	// sebuah permohonan & entity; dipakai menentukan token QR pending per peran.
	ListSignaturesByEntity(ctx context.Context, applicationID, entity string) ([]Signature, error)
	// HasPendingSignature melaporkan apakah asesmen mandiri masih punya token QR
	// asesi yang menunggu (belum dipakai & belum kedaluwarsa).
	HasPendingSignature(ctx context.Context, applicationID string) (bool, error)
}

// PreAssessmentPort adalah port ke modul pra-asesmen (FR.AK.01). Diimplementasikan
// oleh adapters/postgres modul praasesmen dan disambungkan hanya di bootstrap,
// sehingga modul apl02 tidak meng-import modul praasesmen secara langsung.
type PreAssessmentPort interface {
	// UpsertPreAssessment membuat/memperbarui draft pra-asesmen (FR.AK.01) untuk
	// sebuah permohonan beserta jadwal zoom (1:1 dengan permohonan).
	UpsertPreAssessment(ctx context.Context, preAssessment PreAssessment) error
	// FindPreAssessmentByApplicationID mengambil pra-asesmen milik permohonan.
	FindPreAssessmentByApplicationID(ctx context.Context, applicationID string) (PreAssessment, error)
	// UpdatePreAssessmentZoom memperbarui jadwal zoom pra-asesmen (link, tanggal,
	// jam) yang dijadwalkan Admin LSP setelah APL-02 disetujui.
	UpdatePreAssessmentZoom(ctx context.Context, applicationID, zoomLink string, zoomDate *time.Time, zoomTime *string) error
}
