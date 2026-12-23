package domain

import (
	"context"
	"time"
)

// Repository adalah port penyimpanan modul pra-asesmen (FR.AK.07).
type Repository interface {
	// FindApplicationContext mengambil konteks permohonan APL-01 terkait.
	FindApplicationContext(ctx context.Context, applicationID string) (ApplicationContext, error)

	// --- Daftar pra-asesmen (FR.AK.01) ---

	// ListPreAssessments mendaftar pra-asesmen sesuai filter (asesi/asesor/staff).
	ListPreAssessments(ctx context.Context, params PreAssessmentListParams) (PreAssessmentListResult, error)
	// FindPreAssessmentDetail mengambil header pra-asesmen + jejak validasi.
	FindPreAssessmentDetail(ctx context.Context, applicationID string) (PreAssessmentDetail, error)
	// ValidatePreAssessment menyimpan keputusan validator (VALIDATED/REJECTED)
	// beserta catatan opsional pada pra-asesmen.
	ValidatePreAssessment(ctx context.Context, applicationID, validatorID string, valid bool, note *string, at time.Time) error
	// ResetStepsForRevision mengembalikan FR.AK.07 & FR.MAPA.01 (asesor) ke draf
	// saat pra-asesmen ditolak validator: header AK.07 & MAPA menjadi DRAFT dan
	// hanya tanda tangan asesor pada keduanya yang dibatalkan. Tanda tangan asesi
	// pada keduanya, serta FR.AK.01 beserta ttd-nya, dibiarkan utuh — asesor cukup
	// menyesuaikan lalu mengajukan & menandatangani ulang AK.07 & MAPA.
	ResetStepsForRevision(ctx context.Context, applicationID string, revokedAt time.Time) error

	// --- Persetujuan asesmen (FR.AK.01) ---

	// UpsertAgreement membuat (bila belum ada) atau memperbarui draf persetujuan
	// asesmen untuk sebuah permohonan (1:1), lalu mengembalikan form terbaru.
	UpsertAgreement(ctx context.Context, agreement AssessmentAgreement) (AssessmentAgreement, error)
	// FindAgreementByApplicationID mengambil persetujuan asesmen milik permohonan.
	FindAgreementByApplicationID(ctx context.Context, applicationID string) (AssessmentAgreement, error)
	// MarkAgreementSubmitted mencatat waktu asesor mengajukan persetujuan asesmen
	// (status tetap DRAFT sampai kedua pihak menandatangani via QR).
	MarkAgreementSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error
	// MarkAgreementAccepted menandai persetujuan asesmen ACCEPTED (kedua pihak ttd).
	MarkAgreementAccepted(ctx context.Context, applicationID, processedBy string) error
	// ListAgreementMethods mengambil metode asesmen FR.AK.01 beserta snapshot
	// kode/nama (dibekukan saat baris dibuat).
	ListAgreementMethods(ctx context.Context, agreementID string) ([]AgreementMethodRef, error)
	// ReplaceAgreementMethods mengganti snapshot metode (bukti) FR.AK.01 tanpa
	// mengubah status/ttd (dipakai saat potensi asesi berubah).
	ReplaceAgreementMethods(ctx context.Context, agreementID string, methodIDs []string) error
	// FindPreAssessmentZoom membaca jadwal zoom pra-asesmen (sumber tunggal di
	// pre_assessments) untuk sebuah permohonan; nilai nol bila belum ada.
	FindPreAssessmentZoom(ctx context.Context, applicationID string) (PreAssessmentZoom, error)

	// --- Header FR.AK.07 ---

	// UpsertApplication membuat (bila belum ada) atau memperbarui draf FR.AK.07
	// untuk sebuah permohonan (1:1), lalu mengembalikan header terbaru.
	UpsertApplication(ctx context.Context, app ReasonableAdjustmentApplication) (ReasonableAdjustmentApplication, error)
	// FindApplicationByApplicationID mengambil header FR.AK.07 milik permohonan.
	FindApplicationByApplicationID(ctx context.Context, applicationID string) (ReasonableAdjustmentApplication, error)
	// ListApplications mendaftar FR.AK.07 sesuai filter (untuk list asesi/asesor/staff).
	ListApplications(ctx context.Context, params AK07ListParams) (AK07ListResult, error)
	// MarkSubmitted mencatat waktu asesor mengajukan FR.AK.07 (status tetap DRAFT
	// sampai asesi menandatangani via QR).
	MarkSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error
	// MarkAccepted menandai FR.AK.07 ACCEPTED (asesi menandatangani via QR).
	MarkAccepted(ctx context.Context, applicationID, processedBy string) error

	// --- Jawaban per baris Bagian A ---

	// ReplaceAnswers menyimpan jawaban (set-semantik) beserta opsi terpilih untuk
	// sebuah form (formID = id header FR.AK.07).
	ReplaceAnswers(ctx context.Context, formID string, answers []ReasonableAdjustmentAnswer) error
	// ListAnswers mengambil jawaban beserta opsi terpilih untuk sebuah form.
	ListAnswers(ctx context.Context, formID string) ([]ReasonableAdjustmentAnswer, error)

	// --- Master Bagian A (dikelola Admin) ---

	// ListMasters mengambil baris master beserta opsinya (urut sort_order).
	ListMasters(ctx context.Context, params MasterListParams) (MasterListResult, error)
	// FindMasterByID mengambil satu baris master beserta opsinya.
	FindMasterByID(ctx context.Context, id string) (ReasonableAdjustment, error)
	// CreateMaster membuat baris master baru beserta opsinya.
	CreateMaster(ctx context.Context, master ReasonableAdjustment) (ReasonableAdjustment, error)
	// PatchMaster mengubah sebagian baris master; bila patch.Options tidak nil,
	// seluruh opsi master digantikan.
	PatchMaster(ctx context.Context, patch MasterPatch) (ReasonableAdjustment, error)
	// DeleteMaster menghapus baris master (beserta opsinya via CASCADE).
	DeleteMaster(ctx context.Context, id string) error

	// --- Banding asesmen (FR.AK.04) ---

	// UpsertAppeal membuat (bila belum ada) atau memperbarui draf banding untuk
	// sebuah permohonan (1:1), lalu mengembalikan form terbaru.
	UpsertAppeal(ctx context.Context, appeal AssessmentAppeal) (AssessmentAppeal, error)
	// FindAppealByApplicationID mengambil banding milik permohonan.
	FindAppealByApplicationID(ctx context.Context, applicationID string) (AssessmentAppeal, error)
	// ListAppeals mendaftar banding sesuai filter.
	ListAppeals(ctx context.Context, params AppealListParams) (AppealListResult, error)
	// MarkAppealSubmitted mencatat waktu asesi mengajukan banding.
	MarkAppealSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error
	// MarkAppealDecided mencatat keputusan admin atas banding.
	MarkAppealDecided(ctx context.Context, applicationID string, isAccepted bool, adminNote *string, processedBy string, processedAt time.Time) error

	// --- Rencana asesmen (FR.MAPA.01) ---

	// UpsertPlan membuat (bila belum ada) atau memperbarui draf header rencana.
	UpsertPlan(ctx context.Context, plan AssessmentPlan) (AssessmentPlan, error)
	// FindPlanByApplicationID mengambil header rencana milik permohonan.
	FindPlanByApplicationID(ctx context.Context, applicationID string) (AssessmentPlan, error)
	// ListPlans mendaftar rencana asesmen sesuai filter.
	ListPlans(ctx context.Context, params PlanListParams) (PlanListResult, error)
	// ReplacePlanUnits menggantikan seluruh baris unit rencana (set-semantik).
	ReplacePlanUnits(ctx context.Context, planID string, units []AssessmentPlanUnit) error
	// ListPlanUnits mengambil baris unit rencana.
	ListPlanUnits(ctx context.Context, planID string) ([]AssessmentPlanUnit, error)
	// ListSchemaUnits mengambil unit kompetensi milik sebuah skema.
	ListSchemaUnits(ctx context.Context, schemaID string) ([]PlanSchemaUnit, error)
	// MarkPlanSubmitted mencatat waktu asesor mengajukan rencana.
	MarkPlanSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error
	// MarkPlanAccepted menandai rencana diterima (asesor + asesi sudah menandatangani).
	MarkPlanAccepted(ctx context.Context, applicationID, processedBy string) error

	// --- Peta instrumen (FR.MAPA.02 / instance hub) ---

	// ListApplicationInstruments mengambil baris peta instrumen milik permohonan.
	ListApplicationInstruments(ctx context.Context, applicationID string) ([]ApplicationInstrument, error)
	// ReplaceApplicationInstruments menggantikan seluruh baris peta (set-semantik).
	ReplaceApplicationInstruments(ctx context.Context, applicationID string, entries []ApplicationInstrumentEntry) error

	// --- Master instrumen asesmen & potensi asesi (bagian FR.AK.07) ---

	ListInstruments(ctx context.Context, params InstrumentListParams) (InstrumentListResult, error)
	FindInstrumentByID(ctx context.Context, id string) (AssessmentInstrument, error)
	CreateInstrument(ctx context.Context, instrument AssessmentInstrument) (AssessmentInstrument, error)
	PatchInstrument(ctx context.Context, patch InstrumentPatch) (AssessmentInstrument, error)
	DeleteInstrument(ctx context.Context, id string) error

	ListPotentials(ctx context.Context, params PotentialListParams) (PotentialListResult, error)
	FindPotentialByID(ctx context.Context, id string) (AsesiPotential, error)
	CreatePotential(ctx context.Context, potential AsesiPotential) (AsesiPotential, error)
	PatchPotential(ctx context.Context, patch PotentialPatch) (AsesiPotential, error)
	DeletePotential(ctx context.Context, id string) error

	// Master metode asesmen (dipakai FR.MAPA.01).
	ListMethods(ctx context.Context, params MethodListParams) (MethodListResult, error)
	FindMethodByID(ctx context.Context, id string) (AssessmentMethod, error)
	CreateMethod(ctx context.Context, method AssessmentMethod) (AssessmentMethod, error)
	PatchMethod(ctx context.Context, patch MethodPatch) (AssessmentMethod, error)
	DeleteMethod(ctx context.Context, id string) error

	// Master MUK (Materi Uji Kompetensi) — versi materi uji kompetensi; metode
	// asesmen dapat dipetakan ke satu MUK.
	ListMUKs(ctx context.Context, params MUKListParams) (MUKListResult, error)
	FindMUKByID(ctx context.Context, id string) (MUK, error)
	CreateMUK(ctx context.Context, muk MUK) (MUK, error)
	PatchMUK(ctx context.Context, patch MUKPatch) (MUK, error)
	DeleteMUK(ctx context.Context, id string) error

	// --- Pemetaan default unit kompetensi -> metode asesmen (Admin LSP) ---

	// ListUnitMethods mengambil pemetaan unit-unit sebuah skema pada kombinasi
	// (potensi asesi, jenis TUK) tertentu.
	ListUnitMethods(ctx context.Context, schemaID, potentialID, tukTypeID string) ([]CompetencyUnitMethod, error)
	// ReplaceUnitMethods menggantikan (set-semantik) pemetaan unit->metode untuk
	// unit-unit sebuah skema pada kombinasi (potensi asesi, jenis TUK) tertentu.
	ReplaceUnitMethods(ctx context.Context, schemaID, potentialID, tukTypeID string, mappings []CompetencyUnitMethod) error

	// --- Potensi asesi pada permohonan (dipilih asesor) ---

	ListApplicationPotentialIDs(ctx context.Context, applicationID string) ([]string, error)
	ReplaceApplicationPotentials(ctx context.Context, applicationID string, potentialIDs []string) error

	// --- Master komponen umpan balik asesi (FR.AK.03) ---

	ListFeedbackComponents(ctx context.Context, params FeedbackComponentListParams) (FeedbackComponentListResult, error)
	FindFeedbackComponentByID(ctx context.Context, id string) (FeedbackComponent, error)
	CreateFeedbackComponent(ctx context.Context, component FeedbackComponent) (FeedbackComponent, error)
	PatchFeedbackComponent(ctx context.Context, patch FeedbackComponentPatch) (FeedbackComponent, error)
	DeleteFeedbackComponent(ctx context.Context, id string) error

	// --- Form umpan balik asesi (FR.AK.03) ---

	UpsertFeedbackApplication(ctx context.Context, form AsesiFeedbackApplication) (AsesiFeedbackApplication, error)
	FindFeedbackApplicationByApplicationID(ctx context.Context, applicationID string) (AsesiFeedbackApplication, error)
	ListFeedbackApplications(ctx context.Context, params AsesiFeedbackListParams) (AsesiFeedbackListResult, error)
	ReplaceFeedbackAnswers(ctx context.Context, formID string, answers []AsesiFeedbackAnswer) error
	ListFeedbackAnswers(ctx context.Context, formID string) ([]AsesiFeedbackAnswer, error)
	MarkFeedbackSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error

	// --- Rekaman asesmen (FR.AK.02) ---

	UpsertRecord(ctx context.Context, record AssessmentRecord) (AssessmentRecord, error)
	FindRecordByApplicationID(ctx context.Context, applicationID string) (AssessmentRecord, error)
	ListRecords(ctx context.Context, params AssessmentRecordListParams) (AssessmentRecordListResult, error)
	ReplaceRecordEvidences(ctx context.Context, recordID string, evidences []AssessmentRecordEvidence) error
	ListRecordEvidences(ctx context.Context, recordID string) ([]AssessmentRecordEvidence, error)
	MarkRecordSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error
	MarkRecordAccepted(ctx context.Context, applicationID, processedBy string) error

	// EnsureFeedbackApplication memastikan baris umpan balik asesi ada (dipakai
	// sebagai efek samping saat Asesi menandatangani rekaman FR.AK.02).
	EnsureFeedbackApplication(ctx context.Context, id, applicationID string) error
	// EnsureAppeal memastikan baris banding ada (efek samping bila rekomendasi
	// NOT_RECOMMENDED).
	EnsureAppeal(ctx context.Context, id, applicationID, code string) error

	// --- Token verifikasi QR (tabel bersama form_signatures) ---

	CreateSignature(ctx context.Context, signature Signature) error
	RevokeActiveSignatures(ctx context.Context, applicationID, entity, role string, revokedAt time.Time) error
	FindSignatureByTokenHash(ctx context.Context, tokenHash string) (Signature, error)
	MarkSignatureUsed(ctx context.Context, id string, usedAt time.Time, ip, userAgent *string) (Signature, error)
	// BackfillSignatureToken mengisi token_hash + token_plain pada tanda tangan
	// yang belum punya token_plain (tanda tangan lama yang dibuat sebelum kolom
	// ini dipersist) agar QR-nya bisa dirender ulang. Guard token_plain IS NULL
	// membuatnya idempoten (tidak pernah menimpa token yang sudah ada).
	BackfillSignatureToken(ctx context.Context, signatureID, tokenHash, tokenPlain string) error
	// HasPendingSignature melaporkan apakah masih ada token QR asesi menunggu
	// (belum dipakai & belum kedaluwarsa) untuk permohonan ini pada entity tertentu.
	HasPendingSignature(ctx context.Context, applicationID, entity string) (bool, error)
	// CountUsedSignatures menghitung token entity yang sudah dipakai (untuk
	// menentukan kelengkapan tanda tangan berpasangan).
	CountUsedSignatures(ctx context.Context, applicationID, entity string) (int, error)
	// ListSignaturesByEntity mengambil seluruh token QR (semua status) untuk
	// sebuah permohonan & entity; dipakai menentukan status tanda tangan.
	ListSignaturesByEntity(ctx context.Context, applicationID, entity string) ([]Signature, error)
	// SyncPreAssessmentAccepted menandai pre_assessments ACCEPTED bila seluruh
	// step approval (PreAssessmentApprovalEntities) sudah ditandatangani kedua pihak.
	// Idempoten; tidak menurunkan status yang sudah ACCEPTED. Mengembalikan true
	// bila status akhirnya ACCEPTED.
	SyncPreAssessmentAccepted(ctx context.Context, applicationID string) (bool, error)
}
