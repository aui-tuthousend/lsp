package domain

import (
	"context"
	"time"
)

type ListParams struct {
	// UserID membatasi hasil ke satu asesi; kosong = semua asesi (admin).
	UserID string
	Status *Status
	Limit  int
	Offset int
}

type ListResult struct {
	Items []Application
	Total int
}

type Repository interface {
	// Header permohonan.
	CreateApplication(ctx context.Context, application Application) error
	FindApplicationByID(ctx context.Context, id string) (Application, error)
	FindActiveDraft(ctx context.Context, userID string) (Application, error)
	ListApplications(ctx context.Context, params ListParams) (ListResult, error)
	UpdateCurrentStep(ctx context.Context, id string, step int) (Application, error)
	// MarkSubmitted menandai permohonan SUBMITTED (dipanggil saat asesi
	// memverifikasi via QR).
	MarkSubmitted(ctx context.Context, id string, submittedAt time.Time) (Application, error)
	ApplyDecision(ctx context.Context, decision Decision) (Application, error)
	// DeleteApplication menghapus PERMANEN sebuah permohonan beserta seluruh
	// turunannya (via ON DELETE CASCADE). Hanya dipakai zona eksperimental Admin
	// LSP; alur normal memakai soft-delete (deleted_at).
	DeleteApplication(ctx context.Context, id string) error
	// ListApplicationStorageKeys mengumpulkan object key berkas milik sebuah
	// permohonan (dokumen APL-01 + berkas unit APL-02) agar dapat dibersihkan di
	// object storage saat purge. Berkas profil asesi/asesor tidak termasuk.
	ListApplicationStorageKeys(ctx context.Context, applicationID string) ([]string, error)

	// Penugasan asesor (plotting).
	// FindActiveAssignment mengembalikan penugasan aktif (PENDING/ACCEPTED) atau
	// nil bila belum ada.
	FindActiveAssignment(ctx context.Context, applicationID string) (*AsesorAssignment, error)
	// AssignAsesor membatalkan penugasan aktif sebelumnya lalu menyimpan
	// penugasan baru, sekaligus menyinkronkan asesor di header permohonan.
	AssignAsesor(ctx context.Context, assignment AsesorAssignment) error
	// ListAsesorCandidates mengembalikan asesor yang terdaftar pada TUK jadwal
	// permohonan beserta jumlah penugasan aktifnya pada tanggal jadwal tersebut.
	ListAsesorCandidates(ctx context.Context, applicationID string) ([]AsesorCandidate, error)
	// FindAssignmentByID mengambil satu penugasan berdasarkan id.
	FindAssignmentByID(ctx context.Context, id string) (AsesorAssignment, error)
	// RespondAssignment menandai penugasan diterima/ditolak asesor (hanya bila
	// masih PENDING) beserta catatan dan waktu respons.
	RespondAssignment(ctx context.Context, id, status string, note *string, respondedAt time.Time) error
	// ClearApplicationAsesor mengosongkan pointer asesor pada header permohonan
	// (dipakai saat penugasan ditolak sehingga tidak ada asesor aktif).
	ClearApplicationAsesor(ctx context.Context, applicationID string) error

	// Data sertifikasi (step 2).
	UpsertApplicationData(ctx context.Context, data ApplicationData) (ApplicationData, error)
	FindApplicationData(ctx context.Context, applicationID string) (ApplicationData, error)

	// Bukti kelengkapan (step 3). Penggantian set bersifat transaksional:
	// hapus yang tidak lagi dikirim lalu upsert yang dikirim.
	ListApplicationDocuments(ctx context.Context, applicationID string) ([]ApplicationDocument, error)
	ReplaceApplicationDocuments(ctx context.Context, applicationID string, documents []ApplicationDocument) error
	// CountMissingRequiredDocuments menghitung dokumen wajib (sesuai skema) yang
	// belum memiliki file.
	CountMissingRequiredDocuments(ctx context.Context, applicationID string) (int, error)
	// ListSchemaRequiredDocumentTypes mengembalikan ID tipe dokumen wajib sebuah
	// skema (is_required = true). Dipakai generator dev untuk mengisi dokumen dummy.
	ListSchemaRequiredDocumentTypes(ctx context.Context, schemaID string) ([]string, error)
	// ListAsesiUsers mengembalikan user ber-role asesi (dropdown generator dev).
	ListAsesiUsers(ctx context.Context) ([]DevUserOption, error)
	// ListAsesorUsersByTuk mengembalikan user asesor yang terafiliasi sebuah TUK
	// (dropdown generator dev).
	ListAsesorUsersByTuk(ctx context.Context, tukID string) ([]DevUserOption, error)

	// Jadwal asesmen (step 4).
	UpsertAssessmentSchedule(ctx context.Context, schedule AssessmentSchedule) (AssessmentSchedule, error)
	FindAssessmentSchedule(ctx context.Context, applicationID string) (AssessmentSchedule, error)
	// HasScheduleConflict melaporkan apakah asesi pemilik permohonan sudah punya
	// permohonan lain (status selain REJECTED) pada tanggal jadwal yang sama.
	HasScheduleConflict(ctx context.Context, applicationID string, date time.Time) (bool, error)

	// Token verifikasi QR.
	CreateSignature(ctx context.Context, signature FormSignature) error
	RevokeActiveSignatures(ctx context.Context, applicationID string, entity FormEntity, role SignerRole, revokedAt time.Time) error
	FindSignatureByTokenHash(ctx context.Context, tokenHash string) (FormSignature, error)
	MarkSignatureUsed(ctx context.Context, id string, usedAt time.Time, ip, userAgent *string) (FormSignature, error)
	// BackfillSignatureToken mengisi token_hash + token_plain pada tanda tangan
	// yang belum punya token_plain (tanda tangan lama sebelum kolom ini
	// dipersist) agar QR-nya bisa dirender ulang. Guard token_plain IS NULL
	// membuatnya idempoten.
	BackfillSignatureToken(ctx context.Context, signatureID, tokenHash, tokenPlain string) error
	ListSignatures(ctx context.Context, applicationID string) ([]FormSignature, error)
	// HasPendingSignature melaporkan apakah masih ada token QR asesi yang
	// menunggu (belum dipakai & belum kedaluwarsa) untuk permohonan ini.
	HasPendingSignature(ctx context.Context, applicationID string) (bool, error)
}
