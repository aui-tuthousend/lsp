package http

import (
	"encoding/json"
	"time"

	httpplatform "lsp/internal/platform/http"
)

// --- Input ---

// ListJobsInput mendaftar job asesmen jarak jauh sesuai peran pemanggil.
type ListJobsInput struct {
	httpplatform.PaginationQuery
	ApplicationID string `query:"application_id" maxLength:"32" doc:"Filter per permohonan APL-01"`
	Status        string `query:"status" enum:"PENDING,PROCESSING,DONE,FAILED" doc:"Filter status job"`
	Search        string `query:"search,omitempty" maxLength:"255" doc:"Cari nama asesi atau kode permohonan"`
}

// ListParticipantsInput mendaftar peserta pengunggah video (satu baris per akun asesi).
type ListParticipantsInput struct {
	httpplatform.PaginationQuery
	Search string `query:"search,omitempty" maxLength:"255" doc:"Cari nama peserta, kode permohonan, atau nomor registrasi"`
}

// GetParticipantInput mengambil satu peserta beserta seluruh seri unggahannya.
type GetParticipantInput struct {
	UserID string `path:"user_id" minLength:"1" maxLength:"32" doc:"ID user (akun asesi) peserta"`
}

// GetJobInput mengambil detail satu job.
type GetJobInput struct {
	JobID string `path:"job_id" minLength:"1" maxLength:"32"`
}

// CreateJobInput membuat job analisis video baru.
type CreateJobInput struct {
	ApplicationID string        `path:"application_id" minLength:"1" maxLength:"32" doc:"ID permohonan APL-01"`
	Body          CreateJobBody `json:"body"`
}

// CreateJobBody adalah isian pembuatan job. object_key berasal dari presigned
// PUT /uploads/presign (pola B: backend tidak menerima file biner).
type CreateJobBody struct {
	ObjectKey        string  `json:"object_key" minLength:"1" maxLength:"500" doc:"Object key video di R2 hasil presigned upload"`
	DeclaredSeries   string  `json:"declared_series" minLength:"1" maxLength:"30" doc:"Seri yang diklaim asesi, mis. seri1"`
	SegmentationMode string  `json:"segmentation_mode,omitempty" enum:"off,propose,manual" default:"propose" doc:"Mode segmentasi gerakan"`
	BatasObjectKey   *string `json:"batas_object_key,omitempty" maxLength:"500" doc:"Wajib saat segmentation_mode=manual: CSV batas di R2"`
}

// ListMovementsInput mendaftar movements satu job.
type ListMovementsInput struct {
	JobID string `path:"job_id" minLength:"1" maxLength:"32"`
	Kind  string `query:"kind,omitempty" enum:"GERAKAN,NON_GERAKAN" doc:"Filter jenis segmen"`
	Page  int    `query:"page,omitempty" minimum:"1" default:"1"`
	Limit int    `query:"limit,omitempty" minimum:"1" maximum:"500" default:"100"`
}

// VerifyBoundaryInput memverifikasi batas satu movement oleh asesor.
type VerifyBoundaryInput struct {
	JobID       string             `path:"job_id" minLength:"1" maxLength:"32"`
	MovementIdx int                `path:"idx" minimum:"0" doc:"Indeks movement (0..N-1)"`
	Body        VerifyBoundaryBody `json:"body"`
}

// VerifyBoundaryBody adalah keputusan asesor atas batas satu movement.
type VerifyBoundaryBody struct {
	Confidence string  `json:"confidence" enum:"RENDAH,SEDANG,TINGGI" doc:"Keyakinan asesor atas batas ini"`
	Note       *string `json:"note,omitempty" maxLength:"2000"`
}

// ListRubricsInput mendaftar rubrik per seri.
type ListRubricsInput struct {
	SeriesCode string `query:"series_code,omitempty" maxLength:"30" doc:"Filter seri, mis. seri1"`
	ActiveOnly bool   `query:"active_only,omitempty" default:"true"`
}

// RatifyRubricInput menetapkan status pengesahan rubrik (admin).
type RatifyRubricInput struct {
	RubricID string           `path:"rubric_id" minLength:"1" maxLength:"32"`
	Body     RatifyRubricBody `json:"body"`
}

// RatifyRubricBody memilih mengesahkan atau mengembalikan ke draf.
type RatifyRubricBody struct {
	Ratify bool `json:"ratify" doc:"true = disahkan (membuka skor), false = kembali draf"`
}

// --- Output ---

type JobOutput struct {
	Body JobDTO `json:"body"`
}

type JobListOutput = httpplatform.PagedResponse[JobDTO]

// CategoryListOutput adalah daftar kategori drill beserta seri dan status
// ketersediaannya, supaya UI tidak menyalin pemetaan seri ke kategori.
type CategoryListOutput struct {
	Body CategoryListResponse `json:"body"`
}

type CategoryListResponse struct {
	Items []CategoryDTO `json:"items"`
	Total int           `json:"total"`
}

// ParticipantOutput adalah satu peserta beserta seluruh job (semua seri) miliknya.
type ParticipantOutput struct {
	Body ParticipantDetailDTO `json:"body"`
}

type ParticipantListOutput = httpplatform.PagedResponse[ParticipantDTO]

type ParticipantListResponse struct {
	Items []ParticipantDTO `json:"items"`
	Total int              `json:"total"`
}

type MovementListOutput struct {
	Body MovementListResponse `json:"body"`
}

type MovementListResponse struct {
	Items []MovementDTO `json:"items"`
	Total int           `json:"total"`
}

type VerifyBoundaryOutput struct {
	Body VerifyBoundaryResponse `json:"body"`
}

type VerifyBoundaryResponse struct {
	JobID       string `json:"job_id"`
	MovementIdx int    `json:"idx"`
	Status      string `json:"boundary_status"`
}

type RubricListOutput struct {
	Body RubricListResponse `json:"body"`
}

type RubricListResponse struct {
	Items []RubricDTO `json:"items"`
	Total int         `json:"total"`
}

type RubricOutput struct {
	Body RubricDTO `json:"body"`
}

// --- DTO ---

type JobDTO struct {
	ID            string `json:"id"`
	ApplicationID string `json:"application_id"`
	UserID        string `json:"user_id"`
	// Identitas kandidat (hasil join). Kosong berarti data master belum lengkap,
	// bukan berarti job tanpa pemilik — UserID tetap terisi.
	AsesiName       string `json:"asesi_name"`
	ApplicationCode string `json:"application_code,omitempty"`
	SchemaName      string `json:"schema_name,omitempty"`
	NomorRegistrasi string `json:"nomor_registrasi,omitempty"`
	ObjectKey       string `json:"object_key"`
	DeclaredSeries  string `json:"declared_series"`
	// Category adalah kategori drill dari declared_series; menentukan bagian
	// mana di halaman peserta video ini muncul.
	Category           string  `json:"category,omitempty"`
	SegmentationMode   string  `json:"segmentation_mode"`
	BatasObjectKey     *string `json:"batas_object_key,omitempty"`
	Status             string  `json:"status"`
	DeclarationStatus  *string `json:"declaration_status,omitempty"`
	DominantLabel      *string `json:"dominant_label,omitempty"`
	SegmentationStatus *string `json:"segmentation_status,omitempty"`
	ErrorMessage       *string `json:"error_message,omitempty"`
	// AssessmentStatus menyatakan hasil lapisan PENILAIAN (T20), terpisah dari
	// `status` job. Job bisa DONE dengan penilaian ditolak: segmentasi dan
	// observasi tetap sah, yang tidak terbit hanya skor rubrik.
	//
	// Nilainya TIDAK menyatakan status rubrik LSP dan TIDAK menyatakan bahwa
	// skor boleh terbit -- dua hal itu ada di ringkasan hasil AI.
	AssessmentStatus *string `json:"assessment_status,omitempty"`
	// AssessmentError adalah sebab penolakan penilaian apa adanya dari engine.
	AssessmentError     *string    `json:"assessment_error,omitempty"`
	VideoDurationS      *float64   `json:"video_duration_s,omitempty"`
	FPS                 *float64   `json:"fps,omitempty"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
	ProcessingStartedAt *time.Time `json:"processing_started_at,omitempty"`
	CompletedAt         *time.Time `json:"completed_at,omitempty"`
}

type ParticipantDTO struct {
	UserID          string   `json:"user_id"`
	AsesiName       string   `json:"asesi_name"`
	NomorRegistrasi string   `json:"nomor_registrasi,omitempty"`
	ApplicationID   string   `json:"application_id,omitempty"`
	ApplicationCode string   `json:"application_code,omitempty"`
	SchemaName      string   `json:"schema_name,omitempty"`
	Series          []string `json:"series"`
	// DrillCategories adalah kategori drill yang tercakup seri di atas (mis.
	// ["tongkat"]). Dipakai daftar peserta agar asesor tahu jenis drill peserta
	// tanpa membuka satu per satu. Nama dibedakan dari Categories di detail
	// peserta yang berisi video per kategori.
	DrillCategories []string  `json:"drill_categories"`
	VideoCount      int       `json:"video_count"`
	DoneCount       int       `json:"done_count"`
	ProcessingCount int       `json:"processing_count"`
	PendingCount    int       `json:"pending_count"`
	FailedCount     int       `json:"failed_count"`
	LatestUploadAt  time.Time `json:"latest_upload_at"`
}

// ParticipantDetailDTO menambahkan job peserta yang SUDAH dikelompokkan per
// kategori drill, sehingga asesor melihat tiga bagian (tongkat/borgol/lalu
// lintas) tanpa UI perlu tahu seri mana masuk kategori mana.
type ParticipantDetailDTO struct {
	ParticipantDTO
	Categories []CategoryGroupDTO `json:"categories"`
	Jobs       []JobDTO           `json:"jobs"`
}

// CategoryGroupDTO adalah satu kategori drill beserta video peserta di dalamnya.
// Kategori tanpa video tetap dikirim (jobs kosong) agar tiga bagian selalu
// tampil dan asesor bisa membedakan "belum unggah" dari "tidak ada kategori".
type CategoryGroupDTO struct {
	Code      string   `json:"code"`
	Label     string   `json:"label"`
	Series    []string `json:"series"`
	Available bool     `json:"available"`
	Note      string   `json:"note,omitempty"`
	Jobs      []JobDTO `json:"jobs"`
}

type CategoryDTO struct {
	Code      string   `json:"code"`
	Label     string   `json:"label"`
	Series    []string `json:"series"`
	Available bool     `json:"available"`
	Note      string   `json:"note,omitempty"`
}

type MovementDTO struct {
	ID                 string  `json:"id"`
	Idx                int     `json:"idx"`
	MovementID         *string `json:"movement_id,omitempty"`
	Kind               string  `json:"kind"`
	StartFrame         int     `json:"start_frame"`
	EndFrame           int     `json:"end_frame"`
	StartS             float64 `json:"start_s"`
	EndS               float64 `json:"end_s"`
	BoundarySource     string  `json:"boundary_source"`
	BoundaryConfidence *string `json:"boundary_confidence,omitempty"`
	BoundaryNote       *string `json:"boundary_note,omitempty"`
	// Observability null berarti "tidak terukur", BUKAN 0. Render sebagai N/A.
	Observability   *float64            `json:"observability"`
	EdgeMarginF     *float64            `json:"edge_margin_f,omitempty"`
	VerifiedBy      *string             `json:"verified_by,omitempty"`
	VerifiedAt      *time.Time          `json:"verified_at,omitempty"`
	TechnicalScore  *float64            `json:"technical_score,omitempty"`
	IndicatorScores []IndicatorScoreDTO `json:"indicator_scores,omitempty"`
	ScoredBy        *string             `json:"scored_by,omitempty"`
	ScoredAt        *time.Time          `json:"scored_at,omitempty"`
}

type RubricDTO struct {
	ID               string               `json:"id"`
	SeriesCode       string               `json:"series_code"`
	MovementLabel    string               `json:"movement_label"`
	Title            string               `json:"title"`
	Description      *string              `json:"description,omitempty"`
	Indicators       []RubricIndicatorDTO `json:"indicators"`
	StatusPengesahan string               `json:"status_pengesahan"`
	DisahkanBy       *string              `json:"disahkan_by,omitempty"`
	DisahkanAt       *time.Time           `json:"disahkan_at,omitempty"`
	SortOrder        int                  `json:"sort_order"`
	IsActive         bool                 `json:"is_active"`
}

type RubricIndicatorDTO struct {
	Criterion string  `json:"criterion"`
	Weight    float64 `json:"weight"`
}

// --- Scoring ---

type ScoreMovementInput struct {
	JobID       string            `path:"job_id" minLength:"1" maxLength:"32"`
	MovementIdx int               `path:"idx" minimum:"0"`
	Body        ScoreMovementBody `json:"body"`
}

// ScoreMovementBody membawa nilai per indikator rubrik (0..5).
type ScoreMovementBody struct {
	Indicators []IndicatorScoreDTO `json:"indicators" minItems:"1" maxItems:"20"`
	// CorrectionReason wajib bila menilai ulang gerakan yang sudah bernilai:
	// koreksi tanpa alasan tidak bisa dipertanggungjawabkan ke asesi.
	CorrectionReason *string `json:"correction_reason,omitempty" maxLength:"2000"`
}

type IndicatorScoreDTO struct {
	Criterion string  `json:"criterion" minLength:"1" maxLength:"200"`
	Score     float64 `json:"score" minimum:"0" maximum:"5"`
}

type ScoreMovementOutput struct {
	Body MovementDTO `json:"body"`
}

// JobSummaryDTO adalah ringkasan nilai satu job.
type JobSummaryDTO struct {
	JobID          string   `json:"job_id"`
	Status         string   `json:"status"`
	DeclaredSeries string   `json:"declared_series"`
	VideoDurationS *float64 `json:"video_duration_s,omitempty"`
	FPS            *float64 `json:"fps,omitempty"`
	TotalMovements int      `json:"total_movements"`
	VerifiedCount  int      `json:"verified_count"`
	ScoredCount    int      `json:"scored_count"`
	AverageScore   *float64 `json:"average_score,omitempty"`
	HasRubric      bool     `json:"has_rubric"`
	RubrikStatus   string   `json:"rubrik_status"`
}

type JobSummaryOutput struct {
	Body JobSummaryDTO `json:"body"`
}

// VideoUrlOutput mengembalikan presigned GET URL untuk video job.
type VideoUrlOutput struct {
	Body struct {
		VideoURL string `json:"video_url"`
	} `json:"body"`
}

// --- Hasil analisis AI (T01) ---------------------------------------------
//
// DTO ini SENGAJA tidak memakai nama field `score` atau `kelulusan`. Field
// bernama `ai_score` dan `keputusan_akhir` dibedakan agar klien yang membaca
// JSON tidak memiliki jalan untuk menyangka skor AI sebagai keputusan akhir.

// AIIndicatorDTO adalah hasil analisis satu indikator.
//
// `nilai` bertipe pointer dengan `omitempty` TIDAK dipakai di sini: untuk
// indikator unobservable, field `nilai` harus tetap muncul bernilai null supaya
// klien tidak bisa membedakan "tidak ada key" dari "tidak terukur". Karena itu
// field ini tidak memakai omitempty.
type AIIndicatorDTO struct {
	IndicatorID        string   `json:"indicator_id"`
	Nama               string   `json:"nama,omitempty"`
	Satuan             string   `json:"satuan,omitempty"`
	Nilai              *float64 `json:"nilai"`
	Status             string   `json:"status"`
	Skor01             *float64 `json:"skor_0_1,omitempty"`
	Toleransi          *float64 `json:"toleransi,omitempty"`
	Target             *float64 `json:"target,omitempty"`
	Deviation          *float64 `json:"deviation,omitempty"`
	BobotRubrik        *float64 `json:"bobot_rubrik,omitempty"`
	Observability      float64  `json:"observability"`
	NFramesTotal       int      `json:"n_frames_total"`
	NFramesObserved    int      `json:"n_frames_observed"`
	AlasanUnobservable *string  `json:"alasan_unobservable,omitempty"`
	RisikoObservasi    *string  `json:"risiko_observasi,omitempty"`

	// Bukti: kosong bila indikator compliant atau unobservable.
	ErrorCode      *string  `json:"error_code,omitempty"`
	TimestampStart *float64 `json:"timestamp_start,omitempty"`
	TimestampEnd   *float64 `json:"timestamp_end,omitempty"`
	FrameStart     *int     `json:"frame_start,omitempty"`
	FrameEnd       *int     `json:"frame_end,omitempty"`
	ClipRef        *string  `json:"clip_ref,omitempty"`
	Rekomendasi    *string  `json:"rekomendasi,omitempty"`
}

// AIMovementDTO adalah ringkasan AI satu gerakan.
type AIMovementDTO struct {
	Idx            int              `json:"idx"`
	MovementID     *string          `json:"movement_id,omitempty"`
	AIScore        *float64         `json:"ai_score"` // null = tidak diterbitkan
	Coverage       float64          `json:"coverage"`
	Status         string           `json:"status"`
	BoundarySource string           `json:"boundary_source"`
	StartFrame     *int             `json:"start_frame,omitempty"`
	EndFrame       *int             `json:"end_frame,omitempty"`
	StartS         *float64         `json:"start_s,omitempty"`
	EndS           *float64         `json:"end_s,omitempty"`
	Indicators     []AIIndicatorDTO `json:"indicators"`
}

// AISummaryDTO adalah ringkasan AI tingkat job.
//
// `keputusan_akhir` selalu false dan ikut dikirim eksplisit, supaya klien yang
// mencari "apakah AI memutuskan lulus" tidak menyimpulkan dari ai_technical_score.
type AISummaryDTO struct {
	RubricSeries  *string `json:"rubric_series,omitempty"`
	RubricVersion *int    `json:"rubric_version,omitempty"`
	// RubricStatus adalah klaim ENGINE tentang rubrik Alumada
	// ("disahkan_instruktur" dst). BUKAN status rubrik LSP: klien yang memakai
	// field ini untuk memutuskan boleh tidaknya menilai akan salah.
	RubricStatus *string `json:"rubric_status,omitempty"`
	// LspRubricStatus dibaca dari database LSP. NULL = tidak diketahui.
	LspRubricID          *string  `json:"lsp_rubric_id,omitempty"`
	LspRubricStatus      *string  `json:"lsp_rubric_status,omitempty"`
	IndicatorMapStatus   string   `json:"indicator_map_status"`
	Status               string   `json:"status"`
	AITechnicalScore     *float64 `json:"ai_technical_score"`
	Coverage             float64  `json:"coverage"`
	AssessmentConfidence *float64 `json:"assessment_confidence,omitempty"`
	CoverageMinimum      *float64 `json:"coverage_minimum,omitempty"`
	Penolakan            []string `json:"penolakan"`
	EngineVersion        *string  `json:"engine_version,omitempty"`
	ComputedAt           string   `json:"computed_at,omitempty"`
	KeputusanAkhir       bool     `json:"keputusan_akhir"`
}

// HasilAIDTO adalah paket hasil AI satu job.
type HasilAIDTO struct {
	JobID            string          `json:"job_id"`
	Ringkasan        *AISummaryDTO   `json:"ringkasan_ai"`
	Movements        []AIMovementDTO `json:"movements"`
	KeputusanAkhir   bool            `json:"keputusan_akhir"`
	CatatanPemisahan string          `json:"catatan_pemisahan"`
}

type HasilAIOutput struct {
	Body HasilAIDTO `json:"body"`
}

// --- Persistensi & riwayat (T04) ---

// RiwayatInput membaca riwayat satu job, opsional dibatasi satu gerakan.
type RiwayatInput struct {
	JobID string `path:"job_id" minLength:"1" maxLength:"32"`
	// Huma tidak menerima parameter pointer (panics saat registrasi route), jadi
	// "tidak diisi" diwakili -1. Nilai 0 tetap sah sebagai idx gerakan pertama.
	Idx int `query:"idx,omitempty" default:"-1" doc:"Batasi riwayat ke satu gerakan (idx); kosongkan untuk semua"`
}

// RiwayatOutput adalah riwayat verifikasi asesor + audit + bukti satu job.
//
// `hasil_ai` dan `riwayat_asesor` sengaja dua blok terpisah: klien yang
// menggabungkannya sendiri akan menampilkan angka mesin sebagai keputusan.
type RiwayatOutput struct {
	Body RiwayatDTO `json:"body"`
}

type RiwayatDTO struct {
	JobID         string `json:"job_id"`
	VideoSHA256   string `json:"video_sha256,omitempty"`
	VideoBytes    int64  `json:"video_bytes,omitempty"`
	HashAlgo      string `json:"hash_algo"`
	HashTersimpan bool   `json:"hash_tersimpan"`

	// HasilAi adalah potret run TERAKHIR. `run_seq` menunjukkan versi mana yang
	// dibaca; hasil run sebelumnya tetap ada dan bisa dibaca lewat /ai-runs.
	HasilAi *AIRunDTO `json:"hasil_ai,omitempty"`

	RiwayatAsesor []AssessorReviewDTO `json:"riwayat_asesor"`
	Audit         []AuditDTO          `json:"audit"`
	Bukti         []EvidenceDTO       `json:"bukti"`

	KeputusanAkhir   bool   `json:"keputusan_akhir"`
	CatatanPemisahan string `json:"catatan_pemisahan"`
}

// AIRunDTO adalah potret satu kali jalan engine. Field provenance dikirim apa
// adanya: nil berarti tidak dilaporkan, bukan nol.
type AIRunDTO struct {
	RunID           string  `json:"run_id"`
	RunSeq          int     `json:"run_seq"`
	ComputedAt      string  `json:"computed_at"`
	MovementsSHA256 string  `json:"movements_sha256"`
	SourceSHA256    *string `json:"source_sha256,omitempty"`
	BatasSHA256     *string `json:"batas_sha256,omitempty"`
	// BatasKanonikVersion adalah versi aturan kanonisasi yang menghasilkan
	// BatasSHA256. Hash beda versi TIDAK sebanding.
	BatasKanonikVersion *int `json:"batas_kanonik_version,omitempty"`
	// BatasSumber: "manual" (CSV reviewer) atau "propose" (detektor).
	BatasSumber   *string `json:"batas_sumber,omitempty"`
	ModelVersion  *string `json:"model_version,omitempty"`
	ModelSHA256   *string `json:"model_sha256,omitempty"`
	SeqLen        *int    `json:"seq_len,omitempty"`
	Stride        *int    `json:"stride,omitempty"`
	BestEpoch     *int    `json:"best_epoch,omitempty"`
	RubricSeries  *string `json:"rubric_series,omitempty"`
	RubricVersion *int    `json:"rubric_version,omitempty"`
	RubricSHA256  *string `json:"rubric_sha256,omitempty"`
	// RubricStatus adalah klaim ENGINE tentang rubrik Alumada. BUKAN status
	// rubrik LSP -- pembaca yang memakai field ini untuk memutuskan boleh
	// tidaknya menilai akan salah. Gunakan LspRubricStatus.
	RubricStatus *string `json:"rubric_status,omitempty"`
	// LspRubricID dan LspRubricStatus dibaca dari database LSP (T17). NULL =
	// tidak diketahui, bukan "draf".
	LspRubricID        *string  `json:"lsp_rubric_id,omitempty"`
	LspRubricStatus    *string  `json:"lsp_rubric_status,omitempty"`
	IndicatorMapStatus string   `json:"indicator_map_status"`
	FPSUsed            *float64 `json:"fps_used,omitempty"`
	AIConfidence       *float64 `json:"ai_confidence,omitempty"`
	EngineVersion      *string  `json:"engine_version,omitempty"`
}

// AssessorReviewDTO adalah satu baris riwayat keputusan asesor.
type AssessorReviewDTO struct {
	ReviewID         string          `json:"review_id"`
	Seq              int             `json:"seq"`
	Idx              int             `json:"idx"`
	Decision         string          `json:"decision"`
	AssessorID       string          `json:"assessor_id"`
	ReviewedAt       string          `json:"reviewed_at"`
	AssessorNotes    *string         `json:"assessor_notes,omitempty"`
	CorrectionReason *string         `json:"correction_reason,omitempty"`
	SupersedesID     *string         `json:"supersedes_id,omitempty"`
	HasilAsesor      json.RawMessage `json:"hasil_asesor,omitempty"`
	MenunjukHasilAi  *string         `json:"ai_run_id,omitempty"`
}

// AuditDTO adalah satu catatan perubahan keputusan.
type AuditDTO struct {
	AuditID     string          `json:"audit_id"`
	Idx         *int            `json:"idx,omitempty"`
	Action      string          `json:"action"`
	ActorID     *string         `json:"actor_id,omitempty"`
	ActorRole   *string         `json:"actor_role,omitempty"`
	At          string          `json:"at"`
	BeforeState json.RawMessage `json:"before_state,omitempty"`
	AfterState  json.RawMessage `json:"after_state,omitempty"`
	Reason      *string         `json:"reason,omitempty"`
}

// EvidenceDTO adalah satu potongan bukti yang menunjuk gerakan + segmen video.
type EvidenceDTO struct {
	EvidenceID  string  `json:"evidence_id"`
	Idx         int     `json:"idx"`
	IndicatorID *string `json:"indicator_id,omitempty"`
	Kind        string  `json:"kind"`
	FrameStart  int     `json:"frame_start"`
	FrameEnd    int     `json:"frame_end"`
	StartS      float64 `json:"start_s"`
	EndS        float64 `json:"end_s"`
	ClipRef     string  `json:"clip_ref"`
	RunID       string  `json:"ai_run_id"`
}

// --- Integritas video ---

// IntegritasInput memeriksa hash video satu job terhadap isi berkas sekarang.
type IntegritasInput struct {
	JobID string `path:"job_id" minLength:"1" maxLength:"32"`
}

type IntegritasOutput struct {
	Body IntegritasDTO `json:"body"`
}

// IntegritasDTO melaporkan hasil pembandingan hash. `cocok=false` berarti isi
// berkas berbeda dari yang dianalisis — semua bukti frame pada job ini tidak
// lagi menunjuk apa yang mereka klaim.
type IntegritasDTO struct {
	JobID         string `json:"job_id"`
	HashAlgo      string `json:"hash_algo"`
	HashTersimpan string `json:"hash_tersimpan,omitempty"`
	HashSekarang  string `json:"hash_sekarang"`
	Cocok         bool   `json:"cocok"`
	HashBaru      bool   `json:"hash_baru_disimpan"`
	Catatan       string `json:"catatan"`
}
