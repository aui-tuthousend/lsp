package http

import (
	"time"

	httpplatform "lsp/internal/platform/http"
)

// --- Input ---

// --- FR.AK.01 (Pra-Asesmen & Persetujuan Asesmen) ---

type ListPreAssessmentsInput struct {
	httpplatform.PaginationQuery
	// Status memfilter status form FR.AK.01 (DRAFT/ACCEPTED/VALIDATED/REJECTED); kosong = semua.
	Status string `query:"status" enum:"DRAFT,ACCEPTED,VALIDATED,REJECTED" doc:"Filter status FR.AK.01"`
}

// GetPreAssessmentDetailInput mengambil header pra-asesmen + jejak validasi.
type GetPreAssessmentDetailInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32" doc:"ID permohonan APL-01"`
}

// ValidatePreAssessmentInput menetapkan keputusan validasi (validator).
type ValidatePreAssessmentInput struct {
	ApplicationID string                    `path:"application_id" minLength:"1" maxLength:"32"`
	Body          ValidatePreAssessmentBody `json:"body"`
}

type ValidatePreAssessmentBody struct {
	Valid bool   `json:"valid" doc:"true = valid, false = tidak valid"`
	Note  string `json:"note,omitempty" maxLength:"2000" doc:"Catatan validasi (opsional)"`
}

type GetAgreementInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32" doc:"ID permohonan APL-01"`
}

// SubmitAgreementInput mengajukan persetujuan asesmen (FR.AK.01) milik permohonan.
type SubmitAgreementInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
}

type SignatureStatusInput struct {
	Token string `query:"token" minLength:"1" doc:"Token hasil scan QR"`
}

// ExportSignaturesInput mengambil status ttd QR (kedua peran, tanpa masking)
// tiap step pra-asesmen sebuah permohonan untuk keperluan export dokumen.
type ExportSignaturesInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32" doc:"ID permohonan APL-01"`
}

type SaveAgreementInput struct {
	ApplicationID string            `path:"application_id" minLength:"1" maxLength:"32"`
	Body          SaveAgreementBody `json:"body"`
}

type VerifyAgreementInput struct {
	Body struct {
		Token string `json:"token" minLength:"1"`
	} `json:"body"`
	UserAgent    string `header:"User-Agent"`
	ForwardedFor string `header:"X-Forwarded-For"`
}

type GetAK07Input struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32" doc:"ID permohonan APL-01"`
}

type ListAK07Input struct {
	httpplatform.PaginationQuery
	// Status memfilter status form FR.AK.07 (DRAFT/ACCEPTED/REJECTED); kosong = semua.
	Status string `query:"status" enum:"DRAFT,ACCEPTED,REJECTED" doc:"Filter status FR.AK.07"`
}

type SaveAK07Input struct {
	ApplicationID string       `path:"application_id" minLength:"1" maxLength:"32"`
	Body          SaveAK07Body `json:"body"`
}

type SubmitAK07Input struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
}

type VerifyAK07Input struct {
	UserAgent    string         `header:"User-Agent"`
	ForwardedFor string         `header:"X-Forwarded-For"`
	Body         AK07VerifyBody `json:"body"`
}

type ListMastersInput struct {
	httpplatform.PaginationQuery
	// ActiveOnly membatasi ke master/opsi aktif saja (default true).
	ActiveOnly bool `query:"active_only" default:"true" doc:"Hanya tampilkan master/opsi aktif"`
}

type CreateMasterInput struct {
	Body MasterBody `json:"body"`
}

type GetMasterInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

type UpdateMasterInput struct {
	ID   string          `path:"id" minLength:"1" maxLength:"32"`
	Body MasterPatchBody `json:"body"`
}

type DeleteMasterInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

// --- FR.AK.04 (Banding Asesmen) ---

type GetAppealInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32" doc:"ID permohonan APL-01"`
}

type ListAppealsInput struct {
	httpplatform.PaginationQuery
	// Status memfilter status turunan banding; kosong = semua.
	Status string `query:"status" enum:"DRAFT,SUBMITTED,ACCEPTED,REJECTED" doc:"Filter status banding"`
}

type SaveAppealInput struct {
	ApplicationID string         `path:"application_id" minLength:"1" maxLength:"32"`
	Body          SaveAppealBody `json:"body"`
}

type SubmitAppealInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
}

type DecideAppealInput struct {
	ApplicationID string           `path:"application_id" minLength:"1" maxLength:"32"`
	Body          DecideAppealBody `json:"body"`
}

// --- FR.MAPA.01 (Rencana Asesmen) ---

type GetPlanInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
}

type ListPlansInput struct {
	httpplatform.PaginationQuery
	Status string `query:"status" enum:"DRAFT,ACCEPTED,REJECTED"`
}

type SavePlanInput struct {
	ApplicationID string       `path:"application_id" minLength:"1" maxLength:"32"`
	Body          SavePlanBody `json:"body"`
}

type SubmitPlanInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
}

type VerifyPlanInput struct {
	Body struct {
		Token string `json:"token" minLength:"1"`
	} `json:"body"`
	UserAgent    string `header:"User-Agent"`
	ForwardedFor string `header:"X-Forwarded-For"`
}

// --- FR.MAPA.02 (Peta Instrumen Asesmen) ---

type GetApplicationInstrumentsInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
}

type SaveApplicationInstrumentsInput struct {
	ApplicationID string                         `path:"application_id" minLength:"1" maxLength:"32"`
	Body          SaveApplicationInstrumentsBody `json:"body"`
}

// --- Master instrumen asesmen & potensi asesi ---

type GetInstrumentInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

type ListInstrumentsInput struct {
	httpplatform.PaginationQuery
	ActiveOnly bool `query:"active_only" default:"true"`
}

type CreateInstrumentInput struct {
	Body InstrumentBody `json:"body"`
}

type UpdateInstrumentInput struct {
	ID   string              `path:"id" minLength:"1" maxLength:"32"`
	Body InstrumentPatchBody `json:"body"`
}

type DeleteInstrumentInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

// Master metode asesmen (dipakai FR.MAPA.01).
type GetMethodInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

type ListMethodsInput struct {
	httpplatform.PaginationQuery
	ActiveOnly bool `query:"active_only" default:"true"`
	// MukID memfilter metode per MUK (kosong = semua MUK).
	MukID string `query:"muk_id" maxLength:"32" doc:"Filter metode per MUK"`
}

type CreateMethodInput struct {
	Body MethodBody `json:"body"`
}

type UpdateMethodInput struct {
	ID   string          `path:"id" minLength:"1" maxLength:"32"`
	Body MethodPatchBody `json:"body"`
}

type DeleteMethodInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

// Master MUK (Materi Uji Kompetensi).
type GetMUKInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

type ListMUKsInput struct {
	httpplatform.PaginationQuery
	ActiveOnly bool `query:"active_only" default:"true"`
}

type CreateMUKInput struct {
	Body MUKBody `json:"body"`
}

type UpdateMUKInput struct {
	ID   string       `path:"id" minLength:"1" maxLength:"32"`
	Body MUKPatchBody `json:"body"`
}

type DeleteMUKInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

// ActiveMUKInput tidak memiliki parameter (MUK aktif bersifat tunggal).
type ActiveMUKInput struct{}

type GetUnitMethodsInput struct {
	SchemaID    string `path:"schema_id" minLength:"1" maxLength:"32"`
	PotentialID string `query:"potential_id" required:"true" minLength:"1" maxLength:"32"`
	TukTypeID   string `query:"tuk_type_id" required:"true" minLength:"1" maxLength:"32"`
}

type SaveUnitMethodsInput struct {
	SchemaID    string              `path:"schema_id" minLength:"1" maxLength:"32"`
	PotentialID string              `query:"potential_id" required:"true" minLength:"1" maxLength:"32"`
	TukTypeID   string              `query:"tuk_type_id" required:"true" minLength:"1" maxLength:"32"`
	Body        SaveUnitMethodsBody `json:"body"`
}

type GetPotentialInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

type ListPotentialsInput struct {
	httpplatform.PaginationQuery
	ActiveOnly bool `query:"active_only" default:"true"`
}

type CreatePotentialInput struct {
	Body PotentialBody `json:"body"`
}

type UpdatePotentialInput struct {
	ID   string             `path:"id" minLength:"1" maxLength:"32"`
	Body PotentialPatchBody `json:"body"`
}

type DeletePotentialInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

// Potensi asesi pada permohonan (dipilih asesor).
type GetApplicationPotentialsInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
}

type SaveApplicationPotentialsInput struct {
	ApplicationID string                        `path:"application_id" minLength:"1" maxLength:"32"`
	Body          SaveApplicationPotentialsBody `json:"body"`
}

// --- FR.AK.03 (Umpan Balik Asesi) ---

type GetFeedbackInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
}

type ListFeedbackInput struct {
	httpplatform.PaginationQuery
	Status string `query:"status" enum:"DRAFT,SUBMITTED"`
}

type SaveFeedbackInput struct {
	ApplicationID string           `path:"application_id" minLength:"1" maxLength:"32"`
	Body          SaveFeedbackBody `json:"body"`
}

type SubmitFeedbackInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
	// Body opsional (pointer) agar submit tanpa body tetap valid; `verify_token`
	// hanya dikirim bila klien ingin memakai ulang token QR sebelumnya.
	Body *struct {
		VerifyToken *string `json:"verify_token,omitempty" doc:"Token QR sebelumnya (opsional)"`
	} `json:"body"`
}

type VerifyFeedbackInput struct {
	Body struct {
		Token string `json:"token" minLength:"1"`
	} `json:"body"`
	UserAgent    string `header:"User-Agent"`
	ForwardedFor string `header:"X-Forwarded-For"`
}

type GetFeedbackComponentInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

type ListFeedbackComponentsInput struct {
	httpplatform.PaginationQuery
	ActiveOnly bool `query:"active_only" default:"true"`
}

type CreateFeedbackComponentInput struct {
	Body FeedbackComponentBody `json:"body"`
}

type UpdateFeedbackComponentInput struct {
	ID   string                     `path:"id" minLength:"1" maxLength:"32"`
	Body FeedbackComponentPatchBody `json:"body"`
}

type DeleteFeedbackComponentInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

// --- FR.AK.02 (Rekaman Asesmen) ---

type GetRecordInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
}

type ListRecordsInput struct {
	httpplatform.PaginationQuery
	Status string `query:"status" enum:"DRAFT,ACCEPTED,REJECTED"`
}

type SaveRecordInput struct {
	ApplicationID string         `path:"application_id" minLength:"1" maxLength:"32"`
	Body          SaveRecordBody `json:"body"`
}

type SubmitRecordInput struct {
	ApplicationID string `path:"application_id" minLength:"1" maxLength:"32"`
}

type VerifyRecordInput struct {
	Body struct {
		Token string `json:"token" minLength:"1"`
	} `json:"body"`
	UserAgent    string `header:"User-Agent"`
	ForwardedFor string `header:"X-Forwarded-For"`
}

// --- Body ---

// SaveAgreementBody adalah isian persetujuan asesmen (FR.AK.01) oleh asesor.
// Bukti (metode) tidak lagi diisi manual — diturunkan dari pemetaan admin.
type SaveAgreementBody struct {
	ImplementationDate *string `json:"implementation_date,omitempty" doc:"Tanggal pelaksanaan (YYYY-MM-DD)"`
	ImplementationTime *string `json:"implementation_time,omitempty" doc:"Waktu pelaksanaan (HH:MM)"`
	Statements         []bool  `json:"statements,omitempty" maxItems:"5" doc:"Pernyataan persetujuan tetap"`
}

type SaveAK07Body struct {
	HasLimitation                *bool         `json:"has_limitation,omitempty" doc:"Kesimpulan: asesi punya keterbatasan?"`
	Note                         *string       `json:"note,omitempty" doc:"Catatan kesimpulan"`
	Answers                      []bool        `json:"answers,omitempty" maxItems:"2" doc:"Jawaban Bagian B (2 pertanyaan)"`
	IndustryStandardReference    *string       `json:"industry_standard_reference,omitempty"`
	SOPReference                 *string       `json:"sop_reference,omitempty"`
	TechnicalRegulationReference *string       `json:"technical_regulation_reference,omitempty"`
	Rows                         []AK07RowBody `json:"rows,omitempty" maxItems:"200" doc:"Jawaban per baris Bagian A (set-semantik)"`
}

type AK07RowBody struct {
	ReasonableAdjustmentID string   `json:"reasonable_adjustment_id" minLength:"1" maxLength:"32"`
	IsRequired             *bool    `json:"is_required,omitempty" doc:"Diperlukan penyesuaian? kosong = belum diisi"`
	Description            *string  `json:"description,omitempty"`
	OptionIDs              []string `json:"option_ids,omitempty" maxItems:"50" doc:"Opsi yang dicentang"`
}

type AK07VerifyBody struct {
	Token string `json:"token" minLength:"1" doc:"Token hasil scan QR"`
}

type MasterBody struct {
	Code           string             `json:"code" minLength:"1" maxLength:"50"`
	Characteristic string             `json:"characteristic" minLength:"1"`
	SortOrder      int                `json:"sort_order"`
	IsActive       *bool              `json:"is_active,omitempty" doc:"default true"`
	Options        []MasterOptionBody `json:"options,omitempty" maxItems:"50"`
}

type MasterOptionBody struct {
	ID        string `json:"id,omitempty" maxLength:"32" doc:"Kosongkan untuk opsi baru"`
	Option    string `json:"option" minLength:"1"`
	SortOrder int    `json:"sort_order"`
	IsActive  *bool  `json:"is_active,omitempty" doc:"default true"`
}

// MasterPatchBody adalah perubahan parsial master (PATCH): hanya field yang
// dikirim yang diubah; options, bila dikirim, menggantikan seluruh opsi master.
type MasterPatchBody struct {
	Code           *string             `json:"code,omitempty" minLength:"1" maxLength:"50"`
	Characteristic *string             `json:"characteristic,omitempty" minLength:"1"`
	SortOrder      *int                `json:"sort_order,omitempty"`
	IsActive       *bool               `json:"is_active,omitempty"`
	Options        *[]MasterOptionBody `json:"options,omitempty" maxItems:"50"`
}

// SaveAppealBody adalah isian banding asesi (FR.AK.04).
type SaveAppealBody struct {
	ProcessExplained    *bool   `json:"process_explained,omitempty" doc:"Proses banding sudah dijelaskan?"`
	DiscussedWithAsesor *bool   `json:"discussed_with_asesor,omitempty" doc:"Sudah didiskusikan dengan asesor?"`
	InvolvesThirdParty  *bool   `json:"involves_third_party,omitempty" doc:"Melibatkan pihak lain?"`
	AppealReason        *string `json:"appeal_reason,omitempty" doc:"Alasan banding"`
}

// DecideAppealBody adalah keputusan admin atas banding.
type DecideAppealBody struct {
	IsAccepted bool    `json:"is_accepted" doc:"Keputusan: true=diterima, false=ditolak"`
	AdminNote  *string `json:"admin_note,omitempty" doc:"Catatan admin (wajib bila ditolak)"`
}

// SavePlanBody adalah isian rencana asesmen (FR.MAPA.01) oleh asesor.
type SavePlanBody struct {
	Note  *string        `json:"note,omitempty"`
	Units []PlanUnitBody `json:"units" maxItems:"100"`
}

// PlanUnitBody adalah satu pasangan (unit + metode asesmen + instrumen) pada
// rencana asesmen. Satu unit boleh dikirim beberapa kali (banyak pasangan).
type PlanUnitBody struct {
	CompetencyUnitID   string  `json:"competency_unit_id" minLength:"1" maxLength:"32"`
	AssessmentMethodID string  `json:"assessment_method_id" minLength:"1" maxLength:"32"`
	InstrumentID       *string `json:"instrument_id,omitempty" maxLength:"32"`
	Evidence           *string `json:"evidence,omitempty"`
}

// SaveApplicationInstrumentsBody adalah peta instrumen asesmen (FR.MAPA.02) oleh
// asesor (set-semantik: menggantikan seluruh baris peta).
type SaveApplicationInstrumentsBody struct {
	Entries []ApplicationInstrumentEntryBody `json:"entries" maxItems:"500"`
}

// ApplicationInstrumentEntryBody adalah satu baris peta: instrumen dipetakan ke
// unit kompetensi (opsional per KUK/criteria).
type ApplicationInstrumentEntryBody struct {
	InstrumentID             string  `json:"instrument_id" minLength:"1" maxLength:"32"`
	CompetencyUnitID         string  `json:"competency_unit_id" minLength:"1" maxLength:"32"`
	CompetencyUnitCriteriaID *string `json:"competency_unit_criteria_id,omitempty" maxLength:"32"`
}

// InstrumentBody adalah isian master instrumen asesmen (create).
type InstrumentBody struct {
	Code      string `json:"code" minLength:"1" maxLength:"20"`
	Name      string `json:"name" minLength:"1"`
	SortOrder int    `json:"sort_order"`
	IsActive  *bool  `json:"is_active,omitempty"`
}

// InstrumentPatchBody adalah perubahan parsial master instrumen (PATCH).
type InstrumentPatchBody struct {
	Code      *string `json:"code,omitempty" minLength:"1" maxLength:"20"`
	Name      *string `json:"name,omitempty" minLength:"1"`
	SortOrder *int    `json:"sort_order,omitempty"`
	IsActive  *bool   `json:"is_active,omitempty"`
}

// MethodBody adalah isian master metode asesmen (create) beserta instrumennya.
type MethodBody struct {
	Code          string   `json:"code" minLength:"1" maxLength:"50"`
	Name          string   `json:"name" minLength:"1"`
	SortOrder     int      `json:"sort_order"`
	IsActive      *bool    `json:"is_active,omitempty"`
	MukID         *string  `json:"muk_id,omitempty" maxLength:"32" doc:"ID master MUK (opsional)"`
	InstrumentIDs []string `json:"instrument_ids" maxItems:"50" doc:"ID master instrumen asesmen terkait"`
}

// MethodPatchBody adalah perubahan parsial master metode (PATCH); instrument_ids,
// bila dikirim, menggantikan seluruh keterkaitan. muk_id kirim "" untuk melepas.
type MethodPatchBody struct {
	Code          *string   `json:"code,omitempty" minLength:"1" maxLength:"50"`
	Name          *string   `json:"name,omitempty" minLength:"1"`
	SortOrder     *int      `json:"sort_order,omitempty"`
	IsActive      *bool     `json:"is_active,omitempty"`
	MukID         *string   `json:"muk_id,omitempty" maxLength:"32" doc:"ID master MUK; kirim \"\" untuk melepas"`
	InstrumentIDs *[]string `json:"instrument_ids,omitempty" maxItems:"50"`
}

// MUKBody adalah isian master MUK (create).
type MUKBody struct {
	Code     string `json:"code" minLength:"1" maxLength:"50"`
	IsActive *bool  `json:"is_active,omitempty"`
}

// MUKPatchBody adalah perubahan parsial master MUK (PATCH).
type MUKPatchBody struct {
	Code     *string `json:"code,omitempty" minLength:"1" maxLength:"50"`
	IsActive *bool   `json:"is_active,omitempty"`
}

// SaveUnitMethodsBody adalah pemetaan unit->metode sebuah skema (set-semantik).
type SaveUnitMethodsBody struct {
	Units []UnitMethodItemBody `json:"units" maxItems:"200"`
}

// UnitMethodItemBody adalah metode asesmen terpilih untuk satu unit kompetensi.
type UnitMethodItemBody struct {
	CompetencyUnitID string   `json:"competency_unit_id" minLength:"1" maxLength:"32"`
	MethodIDs        []string `json:"method_ids" maxItems:"50"`
}

// PotentialBody adalah isian master potensi asesi (create).
type PotentialBody struct {
	Code      string `json:"code" minLength:"1" maxLength:"50"`
	Label     string `json:"label" minLength:"1"`
	SortOrder int    `json:"sort_order"`
	IsActive  *bool  `json:"is_active,omitempty"`
}

// PotentialPatchBody adalah perubahan parsial master potensi (PATCH).
type PotentialPatchBody struct {
	Code      *string `json:"code,omitempty" minLength:"1" maxLength:"50"`
	Label     *string `json:"label,omitempty" minLength:"1"`
	SortOrder *int    `json:"sort_order,omitempty"`
	IsActive  *bool   `json:"is_active,omitempty"`
}

// SaveApplicationPotentialsBody adalah pilihan potensi asesi pada permohonan (asesor).
type SaveApplicationPotentialsBody struct {
	PotentialIDs []string `json:"potential_ids" maxItems:"100"`
}

// SaveFeedbackBody adalah isian umpan balik asesi (FR.AK.03).
type SaveFeedbackBody struct {
	OtherNotes *string              `json:"other_notes,omitempty"`
	Rows       []FeedbackAnswerBody `json:"rows" maxItems:"50"`
}

// FeedbackAnswerBody adalah jawaban satu komponen.
type FeedbackAnswerBody struct {
	ComponentID string  `json:"component_id" minLength:"1" maxLength:"32"`
	Result      *bool   `json:"result,omitempty" doc:"Ya/Tidak"`
	Note        *string `json:"note,omitempty"`
}

// FeedbackComponentBody adalah isian master komponen umpan balik (create).
type FeedbackComponentBody struct {
	Code      string `json:"code" minLength:"1" maxLength:"50"`
	Component string `json:"component" minLength:"1"`
	SortOrder int    `json:"sort_order"`
	IsActive  *bool  `json:"is_active,omitempty"`
}

// FeedbackComponentPatchBody adalah perubahan parsial master komponen (PATCH).
type FeedbackComponentPatchBody struct {
	Code      *string `json:"code,omitempty" minLength:"1" maxLength:"50"`
	Component *string `json:"component,omitempty" minLength:"1"`
	SortOrder *int    `json:"sort_order,omitempty"`
	IsActive  *bool   `json:"is_active,omitempty"`
}

// SaveRecordBody adalah isian rekaman asesmen (FR.AK.02) oleh asesor.
type SaveRecordBody struct {
	IsRecommended *bool            `json:"is_recommended,omitempty"`
	FollowUp      *string          `json:"follow_up,omitempty"`
	Comment       *string          `json:"comment,omitempty"`
	Units         []RecordUnitBody `json:"units" maxItems:"100"`
}

// RecordUnitBody adalah baris unit + metode bukti terpilih (ID master metode).
type RecordUnitBody struct {
	CompetencyUnitID string   `json:"competency_unit_id" minLength:"1" maxLength:"32"`
	Methods          []string `json:"methods" maxItems:"50" doc:"ID master metode asesmen terpilih"`
}

// --- Output ---

type AK07Output struct {
	Body AK07DetailDTO `json:"body"`
}

type MasterOutput struct {
	Body MasterDTO `json:"body"`
}

type DeleteOutput struct{}

type AppealOutput struct {
	Body AppealDetailDTO `json:"body"`
}

type AgreementOutput struct {
	Body AgreementDetailDTO `json:"body"`
}

type SignatureStatusOutput struct {
	Body SignatureStatusDTO `json:"body"`
}

// ExportSignaturesOutput membungkus peta entity -> status ttd QR (kedua peran).
type ExportSignaturesOutput struct {
	Body map[string]ExportSignatureDTO `json:"body"`
}

// SignatureStatusDTO adalah status token QR untuk halaman verifikasi hasil scan.
type SignatureStatusDTO struct {
	Entity        string `json:"entity"`
	Status        string `json:"status"`
	ApplicationID string `json:"application_id"`
	Role          string `json:"role"`
}

type PlanOutput struct {
	Body PlanDetailDTO `json:"body"`
}

type ApplicationInstrumentsOutput struct {
	Body ApplicationInstrumentDetailDTO `json:"body"`
}

type InstrumentOutput struct {
	Body InstrumentDTO `json:"body"`
}

type MethodOutput struct {
	Body MethodDTO `json:"body"`
}

type MUKOutput struct {
	Body MUKDTO `json:"body"`
}

type ActiveMUKOutput struct {
	Body ActiveMUKDTO `json:"body"`
}

type UnitMethodsOutput struct {
	Body UnitMethodDetailDTO `json:"body"`
}

type PotentialOutput struct {
	Body PotentialDTO `json:"body"`
}

type ApplicationPotentialsOutput struct {
	Body ApplicationPotentialsDTO `json:"body"`
}

type FeedbackOutput struct {
	Body FeedbackDetailDTO `json:"body"`
}

type FeedbackSubmitOutput struct {
	Body FeedbackSubmitDTO `json:"body"`
}

type FeedbackComponentOutput struct {
	Body FeedbackComponentDTO `json:"body"`
}

type RecordOutput struct {
	Body RecordDetailDTO `json:"body"`
}

// --- DTO ---

type AK07DetailDTO struct {
	Application ApplicationInfoDTO `json:"application"`
	// Form nil bila asesor belum pernah menyimpan draf AK.07.
	Form       *AK07FormDTO      `json:"form,omitempty"`
	Rows       []AK07RowDTO      `json:"rows"`
	Locked     bool              `json:"locked"`
	Signatures StepSignaturesDTO `json:"signatures"`
}

// ApplicationInfoDTO — info permohonan/skema (read-only) untuk laman form.
type ApplicationInfoDTO struct {
	CertificationSchemaID string    `json:"certification_schema_id"`
	SchemaName            string    `json:"schema_name"`
	SchemaCode            string    `json:"schema_code"`
	AsesiName             string    `json:"asesi_name"`
	DataCreatedAt         time.Time `json:"data_created_at"`
	// SubmittedAt: tanggal pengajuan permohonan (YYYY-MM-DD); kosong bila belum diajukan.
	SubmittedAt *string `json:"submitted_at,omitempty"`
}

type AK07FormDTO struct {
	ID                           string     `json:"id"`
	Code                         string     `json:"code"`
	HasLimitation                *bool      `json:"has_limitation"`
	Note                         *string    `json:"note,omitempty"`
	Answers                      []bool     `json:"answers"`
	IndustryStandardReference    *string    `json:"industry_standard_reference,omitempty"`
	SOPReference                 *string    `json:"sop_reference,omitempty"`
	TechnicalRegulationReference *string    `json:"technical_regulation_reference,omitempty"`
	Status                       string     `json:"status"`
	SubmittedAt                  *time.Time `json:"submitted_at,omitempty"`
	ProcessedAt                  *time.Time `json:"processed_at,omitempty"`
	CreatedAt                    time.Time  `json:"created_at"`
	UpdatedAt                    time.Time  `json:"updated_at"`
}

type AK07RowDTO struct {
	ReasonableAdjustmentID string          `json:"reasonable_adjustment_id"`
	Code                   string          `json:"code"`
	Characteristic         string          `json:"characteristic"`
	Options                []AK07OptionDTO `json:"options"`
	IsRequired             *bool           `json:"is_required"`
	Description            *string         `json:"description,omitempty"`
	SelectedOptionIDs      []string        `json:"selected_option_ids"`
	HasAnswer              bool            `json:"has_answer"`
}

type AK07OptionDTO struct {
	ID     string `json:"id"`
	Option string `json:"option"`
}

type AK07ListItemDTO struct {
	ApplicationID string    `json:"application_id"`
	Code          string    `json:"code,omitempty"`
	Status        string    `json:"status"`
	AsesiName     string    `json:"asesi_name,omitempty"`
	SchemaName    string    `json:"schema_name,omitempty"`
	SchemaCode    string    `json:"schema_code,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// PreAssessmentListItemDTO adalah satu baris daftar pra-asesmen (FR.AK.01).
type PreAssessmentListItemDTO struct {
	ApplicationID string    `json:"application_id"`
	Code          string    `json:"code,omitempty"`
	Status        string    `json:"status"`
	AsesiName     string    `json:"asesi_name,omitempty"`
	SchemaName    string    `json:"schema_name,omitempty"`
	SchemaCode    string    `json:"schema_code,omitempty"`
	AsesorName    string    `json:"asesor_name,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// PreAssessmentDetailOutput membungkus header pra-asesmen + jejak validasi.
type PreAssessmentDetailOutput struct {
	Body PreAssessmentDetailDTO `json:"body"`
}

type PreAssessmentDetailDTO struct {
	ApplicationID  string     `json:"application_id"`
	Code           string     `json:"code,omitempty"`
	Status         string     `json:"status"`
	ValidatedBy    *string    `json:"validated_by,omitempty"`
	ValidatedAt    *time.Time `json:"validated_at,omitempty"`
	ValidationNote *string    `json:"validation_note,omitempty"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

// StepSignaturesDTO merangkum status tanda tangan QR berpasangan sebuah step.
// Token mentah milik pemanggil sendiri dikembalikan baik saat status menunggu
// maupun sudah dipakai (dipakai untuk merender ulang QR pada dokumen export),
// bukan hanya tepat setelah pembuatan.
type StepSignaturesDTO struct {
	AsesiScanned  bool    `json:"asesi_scanned"`
	AsesorScanned bool    `json:"asesor_scanned"`
	AsesiToken    *string `json:"asesi_token,omitempty" doc:"Token mentah QR asesi milik pemanggil (saat menunggu maupun sudah dipakai)"`
	AsesorToken   *string `json:"asesor_token,omitempty" doc:"Token mentah QR asesor milik pemanggil (saat menunggu maupun sudah dipakai)"`
}

// ExportSignatureDTO adalah status ttd QR satu step (kedua peran, tanpa masking)
// pada dokumen export; token disertakan bila peran sudah menandatangani.
type ExportSignatureDTO struct {
	AsesiScanned  bool    `json:"asesi_scanned"`
	AsesorScanned bool    `json:"asesor_scanned"`
	AsesiToken    *string `json:"asesi_token,omitempty"`
	AsesorToken   *string `json:"asesor_token,omitempty"`
}

type AgreementDetailDTO struct {
	Application ApplicationInfoDTO `json:"application"`
	// Form nil bila asesor belum pernah menyimpan draf.
	Form *AgreementDTO `json:"form,omitempty"`
	// DerivedMethods: bukti (metode) "yang akan dikumpulkan" (read-only). Bila
	// form sudah tersimpan, nilainya dari snapshot record (history stabil).
	DerivedMethods   []AgreementMethodDTO `json:"derived_methods"`
	AvailableMethods []MethodDTO          `json:"available_methods"`
	Locked           bool                 `json:"locked"`
	Signatures       StepSignaturesDTO    `json:"signatures"`
	// Zoom adalah jadwal zoom pra-asesmen (read-only) dari pre_assessments.
	Zoom *AgreementZoomDTO `json:"zoom,omitempty"`
}

// AgreementZoomDTO adalah jadwal zoom pra-asesmen (read-only, sumber tunggal di
// pre_assessments) yang ditampilkan pada FR.AK.01.
type AgreementZoomDTO struct {
	Link *string `json:"link"`
	Date *string `json:"date"`
	Time *string `json:"time"`
}

// AgreementMethodDTO adalah rujukan metode asesmen (id + snapshot kode/nama).
type AgreementMethodDTO struct {
	ID   string `json:"id"`
	Code string `json:"code"`
	Name string `json:"name"`
}

type AgreementDTO struct {
	ID                 string     `json:"id"`
	Code               string     `json:"code"`
	MethodIDs          []string   `json:"method_ids"`
	ImplementationDate *string    `json:"implementation_date,omitempty" doc:"Tanggal pelaksanaan (YYYY-MM-DD)"`
	ImplementationTime *string    `json:"implementation_time,omitempty"`
	Statements         []bool     `json:"statements"`
	Status             string     `json:"status"`
	SubmittedAt        *time.Time `json:"submitted_at,omitempty"`
	ProcessedAt        *time.Time `json:"processed_at,omitempty"`
	CreatedAt          time.Time  `json:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at"`
}

type MasterDTO struct {
	ID             string            `json:"id"`
	Code           string            `json:"code"`
	Characteristic string            `json:"characteristic"`
	SortOrder      int               `json:"sort_order"`
	IsActive       bool              `json:"is_active"`
	Options        []MasterOptionDTO `json:"options"`
}

type MasterOptionDTO struct {
	ID        string `json:"id"`
	Option    string `json:"option"`
	SortOrder int    `json:"sort_order"`
	IsActive  bool   `json:"is_active"`
}

// --- DTO FR.AK.04 (Banding Asesmen) ---

type AppealDetailDTO struct {
	Application ApplicationInfoDTO `json:"application"`
	// Form nil bila asesi belum pernah menyimpan draf banding.
	Form   *AppealDTO `json:"form,omitempty"`
	Locked bool       `json:"locked"`
}

type AppealDTO struct {
	ID                  string     `json:"id"`
	Code                string     `json:"code"`
	ProcessExplained    *bool      `json:"process_explained"`
	DiscussedWithAsesor *bool      `json:"discussed_with_asesor"`
	InvolvesThirdParty  *bool      `json:"involves_third_party"`
	AppealReason        *string    `json:"appeal_reason,omitempty"`
	Status              string     `json:"status"`
	SubmittedAt         *time.Time `json:"submitted_at,omitempty"`
	IsAccepted          *bool      `json:"is_accepted,omitempty"`
	AdminNote           *string    `json:"admin_note,omitempty"`
	ProcessedAt         *time.Time `json:"processed_at,omitempty"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
}

type AppealListItemDTO struct {
	ApplicationID string     `json:"application_id"`
	Code          string     `json:"code,omitempty"`
	Status        string     `json:"status"`
	AsesiName     string     `json:"asesi_name,omitempty"`
	SchemaName    string     `json:"schema_name,omitempty"`
	SchemaCode    string     `json:"schema_code,omitempty"`
	SubmittedAt   *time.Time `json:"submitted_at,omitempty"`
	IsAccepted    *bool      `json:"is_accepted,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// --- DTO FR.MAPA.01 (Rencana Asesmen) ---

type PlanDetailDTO struct {
	Application ApplicationInfoDTO `json:"application"`
	// Form nil bila asesor belum pernah menyimpan draf.
	Form                 *PlanDTO            `json:"form,omitempty"`
	Units                []PlanUnitDTO       `json:"units"`
	SchemaUnits          []PlanSchemaUnitDTO `json:"schema_units"`
	AvailableInstruments []InstrumentDTO     `json:"available_instruments"`
	AvailableMethods     []MethodDTO         `json:"available_methods"`
	Locked               bool                `json:"locked"`
	Signatures           StepSignaturesDTO   `json:"signatures"`
}

type PlanDTO struct {
	ID          string     `json:"id"`
	Code        string     `json:"code"`
	PreparedBy  string     `json:"prepared_by"`
	Note        *string    `json:"note,omitempty"`
	Status      string     `json:"status"`
	SubmittedAt *time.Time `json:"submitted_at,omitempty"`
	ProcessedAt *time.Time `json:"processed_at,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

type PlanUnitDTO struct {
	ID                 string  `json:"id"`
	CompetencyUnitID   string  `json:"competency_unit_id"`
	UnitCode           string  `json:"unit_code"`
	UnitTitle          string  `json:"unit_title"`
	AssessmentMethodID string  `json:"assessment_method_id"`
	MethodCode         string  `json:"method_code"`
	MethodName         string  `json:"method_name"`
	InstrumentID       *string `json:"instrument_id,omitempty"`
	Evidence           *string `json:"evidence,omitempty"`
	SortOrder          int     `json:"sort_order"`
}

type PlanSchemaUnitDTO struct {
	ID    string `json:"id"`
	Code  string `json:"code"`
	Title string `json:"title"`
}

type PlanListItemDTO struct {
	ApplicationID string    `json:"application_id"`
	Code          string    `json:"code,omitempty"`
	Status        string    `json:"status"`
	AsesiName     string    `json:"asesi_name,omitempty"`
	SchemaName    string    `json:"schema_name,omitempty"`
	SchemaCode    string    `json:"schema_code,omitempty"`
	UnitCount     int       `json:"unit_count"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// --- DTO FR.MAPA.02 (Peta Instrumen Asesmen) ---

type ApplicationInstrumentDetailDTO struct {
	Application          ApplicationInfoDTO         `json:"application"`
	Entries              []ApplicationInstrumentDTO `json:"entries"`
	AvailableInstruments []InstrumentDTO            `json:"available_instruments"`
	Units                []PlanSchemaUnitDTO        `json:"units"`
}

type ApplicationInstrumentDTO struct {
	ID                       string  `json:"id"`
	InstrumentID             string  `json:"instrument_id"`
	InstrumentCode           string  `json:"instrument_code"`
	InstrumentName           string  `json:"instrument_name"`
	CompetencyUnitID         string  `json:"competency_unit_id"`
	UnitCode                 string  `json:"unit_code"`
	UnitTitle                string  `json:"unit_title"`
	CompetencyUnitCriteriaID *string `json:"competency_unit_criteria_id,omitempty"`
	CriteriaContent          *string `json:"criteria_content,omitempty"`
	SortOrder                int     `json:"sort_order"`
}

// --- DTO master instrumen asesmen & potensi asesi ---

type InstrumentDTO struct {
	ID        string    `json:"id"`
	Code      string    `json:"code"`
	Name      string    `json:"name"`
	SortOrder int       `json:"sort_order"`
	IsActive  bool      `json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type MethodDTO struct {
	ID            string    `json:"id"`
	Code          string    `json:"code"`
	Name          string    `json:"name"`
	SortOrder     int       `json:"sort_order"`
	IsActive      bool      `json:"is_active"`
	MukID         *string   `json:"muk_id,omitempty" doc:"ID master MUK (opsional)"`
	InstrumentIDs []string  `json:"instrument_ids"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// MUKDTO adalah master MUK (Materi Uji Kompetensi).
type MUKDTO struct {
	ID        string    `json:"id"`
	Code      string    `json:"code"`
	IsActive  bool      `json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// ActiveMUKDTO adalah MUK yang sedang aktif; Code kosong bila belum ada MUK aktif.
type ActiveMUKDTO struct {
	Code string `json:"code"`
}

// UnitMethodDetailDTO adalah pemetaan unit->metode sebuah skema pada kombinasi
// (potensi asesi, jenis TUK) tertentu (Admin LSP).
type UnitMethodDetailDTO struct {
	SchemaID         string              `json:"schema_id"`
	PotentialID      string              `json:"potential_id"`
	TukTypeID        string              `json:"tuk_type_id"`
	Units            []UnitMethodItemDTO `json:"units"`
	AvailableMethods []MethodDTO         `json:"available_methods"`
}

type UnitMethodItemDTO struct {
	CompetencyUnitID string   `json:"competency_unit_id"`
	Code             string   `json:"code"`
	Title            string   `json:"title"`
	MethodIDs        []string `json:"method_ids"`
}

type PotentialDTO struct {
	ID        string    `json:"id"`
	Code      string    `json:"code"`
	Label     string    `json:"label"`
	SortOrder int       `json:"sort_order"`
	IsActive  bool      `json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type ApplicationPotentialsDTO struct {
	Application          ApplicationInfoDTO `json:"application"`
	SelectedPotentialIDs []string           `json:"selected_potential_ids"`
	AvailablePotentials  []PotentialDTO     `json:"available_potentials"`
}

// --- DTO FR.AK.03 (Umpan Balik Asesi) ---

type FeedbackDetailDTO struct {
	Application ApplicationInfoDTO `json:"application"`
	// Form nil bila asesi belum pernah menyimpan draf.
	Form       *FeedbackDTO      `json:"form,omitempty"`
	Rows       []FeedbackRowDTO  `json:"rows"`
	Locked     bool              `json:"locked"`
	Signatures StepSignaturesDTO `json:"signatures"`
}

type FeedbackDTO struct {
	ID          string     `json:"id"`
	OtherNotes  *string    `json:"other_notes,omitempty"`
	Status      string     `json:"status"`
	SubmittedAt *time.Time `json:"submitted_at,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

type FeedbackRowDTO struct {
	Component FeedbackComponentDTO `json:"component"`
	Answer    *FeedbackAnswerDTO   `json:"answer,omitempty"`
}

type FeedbackAnswerDTO struct {
	ID          string  `json:"id"`
	ComponentID string  `json:"component_id"`
	Result      *bool   `json:"result,omitempty"`
	Note        *string `json:"note,omitempty"`
}

type FeedbackComponentDTO struct {
	ID        string    `json:"id"`
	Code      string    `json:"code"`
	Component string    `json:"component"`
	SortOrder int       `json:"sort_order"`
	IsActive  bool      `json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type FeedbackSubmitDTO struct {
	Form        FeedbackDetailDTO `json:"form"`
	VerifyToken string            `json:"verify_token"`
}

type FeedbackListItemDTO struct {
	ApplicationID string     `json:"application_id"`
	Status        string     `json:"status"`
	AsesiName     string     `json:"asesi_name,omitempty"`
	SchemaName    string     `json:"schema_name,omitempty"`
	SchemaCode    string     `json:"schema_code,omitempty"`
	SubmittedAt   *time.Time `json:"submitted_at,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// --- DTO FR.AK.02 (Rekaman Asesmen) ---

type RecordDetailDTO struct {
	Application ApplicationInfoDTO `json:"application"`
	// Form nil bila rekaman belum dibuat.
	Form             *RecordDTO        `json:"form,omitempty"`
	Units            []RecordUnitDTO   `json:"units"`
	AvailableMethods []MethodDTO       `json:"available_methods"`
	Locked           bool              `json:"locked"`
	Signatures       StepSignaturesDTO `json:"signatures"`
}

type RecordDTO struct {
	ID            string     `json:"id"`
	IsRecommended *bool      `json:"is_recommended,omitempty"`
	FollowUp      *string    `json:"follow_up,omitempty"`
	Comment       *string    `json:"comment,omitempty"`
	Status        string     `json:"status"`
	SubmittedAt   *time.Time `json:"submitted_at,omitempty"`
	ProcessedAt   *time.Time `json:"processed_at,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

type RecordUnitDTO struct {
	CompetencyUnitID string   `json:"competency_unit_id"`
	UnitCode         string   `json:"unit_code"`
	UnitTitle        string   `json:"unit_title"`
	Methods          []string `json:"methods"`
}

type RecordListItemDTO struct {
	ApplicationID string     `json:"application_id"`
	IsRecommended *bool      `json:"is_recommended,omitempty"`
	Status        string     `json:"status"`
	AsesiName     string     `json:"asesi_name,omitempty"`
	SchemaName    string     `json:"schema_name,omitempty"`
	SchemaCode    string     `json:"schema_code,omitempty"`
	SubmittedAt   *time.Time `json:"submitted_at,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}
