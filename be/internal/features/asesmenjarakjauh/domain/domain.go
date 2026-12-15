// Package domain berisi entitas, nilai, dan port (interface) modul asesmen
// jarak jauh (observasi demonstrasi terkomputerisasi latihan tongkat Alumada).
//
// Modul ini memanggil server Alumada eksternal sebagai layanan analisis
// gerakan. Domain tidak tahu tentang HTTP, SQL, atau ML — hanya port interface.
package domain

import (
	"context"
	"errors"
	"strings"
	"time"
)

// JobStatus adalah status siklus hidup job analisis video.
type JobStatus string

const (
	JobPending    JobStatus = "PENDING"
	JobProcessing JobStatus = "PROCESSING"
	JobDone       JobStatus = "DONE"
	JobFailed     JobStatus = "FAILED"
)

// BoundarySource adalah sumber batas gerakan: PROPOSED (detektor) atau VERIFIED
// (asesor manusia). Skor teknik hanya boleh dari VERIFIED.
type BoundarySource string

const (
	BoundaryProposed BoundarySource = "PROPOSED"
	BoundaryVerified BoundarySource = "VERIFIED"
)

// BoundaryConfidence adalah keyakinan asesor atas batas yang diverifikasi.
// Harus jujur: RENDAH tidak boleh menghasilkan skor sekuat TINGGI.
type BoundaryConfidence string

const (
	ConfidenceRendah BoundaryConfidence = "RENDAH"
	ConfidenceSedang BoundaryConfidence = "SEDANG"
	ConfidenceTinggi BoundaryConfidence = "TINGGI"
)

// MovementKind membedakan segmen gerakan dari non-gerakan
// (persiapan/transisi/penutupan). Non-gerakan tidak boleh berskor.
type MovementKind string

const (
	KindGerakan    MovementKind = "GERAKAN"
	KindNonGerakan MovementKind = "NON_GERAKAN"
)

// Category adalah jenis drill yang diujikan. Satu kategori menaungi beberapa
// seri (mis. tongkat = seri1..seri4). Dipisah dari seri karena asesor memilih
// drill lebih dulu, baru seri di dalamnya — dan karena kategori yang model
// analisisnya belum ada tidak boleh menerima unggahan.
type Category string

const (
	CategoryTongkat    Category = "tongkat"
	CategoryBorgol     Category = "borgol"
	CategoryLalulintas Category = "lalulintas"
)

// CategoryDef mendeskripsikan satu kategori drill.
//
// Available=false berarti server Alumada belum punya model untuk kategori itu
// (lihat docs/SKEMA-LABEL.md: borgol/lalulintas masih tanpa data). Unggahan
// untuk kategori tersebut ditolak di service, bukan hanya disembunyikan di UI:
// job yang masuk akan FAILED di worker dan asesi tidak tahu sebabnya.
type CategoryDef struct {
	Code      Category
	Label     string
	Series    []string
	Available bool
	Note      string
}

// categoryDefs adalah satu-satunya sumber kebenaran kategori. Urutan di sini
// menentukan urutan tampilan di UI.
var categoryDefs = []CategoryDef{
	{
		Code: CategoryTongkat, Label: "Drill Tongkat",
		Series:    []string{"seri1", "seri2", "seri3", "seri4"},
		Available: true,
	},
	{
		Code: CategoryBorgol, Label: "Drill Borgol",
		Available: false,
		Note:      "Model analisis gerakan borgol belum tersedia, jadi unggahan dikunci sampai model itu siap.",
	},
	{
		Code: CategoryLalulintas, Label: "12 Gerakan Lalu Lintas",
		Available: false,
		Note:      "Model analisis 12 gerakan lalu lintas belum tersedia, jadi unggahan dikunci sampai model itu siap.",
	},
}

// Categories mengembalikan daftar kategori dalam urutan tampilan.
func Categories() []CategoryDef {
	out := make([]CategoryDef, len(categoryDefs))
	copy(out, categoryDefs)
	return out
}

// FindCategory mengembalikan definisi kategori berdasarkan kode.
func FindCategory(code Category) (CategoryDef, bool) {
	for _, c := range categoryDefs {
		if c.Code == code {
			return c, true
		}
	}
	return CategoryDef{}, false
}

// CategoryFromSeries memetakan seri ke kategorinya. Mengembalikan "" bila seri
// tidak dikenal — pemanggil harus memperlakukan itu sebagai data tidak sah,
// bukan menebak kategori.
func CategoryFromSeries(series string) Category {
	for _, c := range categoryDefs {
		for _, s := range c.Series {
			if s == series {
				return c.Code
			}
		}
	}
	return ""
}

// SeriesAvailable melaporkan apakah unggahan untuk seri tersebut boleh diterima
// sekarang (kategori dikenal DAN model analisisnya sudah ada).
func SeriesAvailable(series string) bool {
	cat, ok := FindCategory(CategoryFromSeries(series))
	return ok && cat.Available
}

// Sentinel errors.
var (
	ErrJobNotFound         = errors.New("remote assessment job not found")
	ErrParticipantNotFound = errors.New("assessment participant not found")
	ErrCategoryUnavailable = errors.New("drill category is not available for upload yet")
	ErrMovementNotFound    = errors.New("movement not found")
	ErrRubricNotFound      = errors.New("rubric not found")
	ErrConflict            = errors.New("remote assessment record conflicts with existing data")
	ErrRubricNotSah        = errors.New("rubric is not yet ratified (still draft)")
	ErrMovementLocked      = errors.New("movement is already verified")
	ErrCannotScore         = errors.New("cannot score: boundary not verified or rubric not ratified")
	ErrInvalidSegmentation = errors.New("invalid segmentation data")
	ErrAnalyzerUnavailable = errors.New("movement analyzer is unavailable")
	ErrInvalidScore        = errors.New("indicator score must be between 0 and 5")
	ErrUnknownCriterion    = errors.New("criterion is not part of the ratified rubric")
	ErrNoRubricForMovement = errors.New("no active rubric for this movement label")

	// Object key video (unggahan presigned): bentuk salah vs milik user lain
	// dipisah karena status HTTP-nya berbeda (400 vs 403).
	ErrInvalidObjectKey  = errors.New("invalid video object key")
	ErrObjectKeyNotOwned = errors.New("video object key does not belong to the caller")
	ErrObjectNotFound    = errors.New("video object does not exist in storage")
)

// Job adalah header job analisis video.
type Job struct {
	ID            string
	ApplicationID string
	UserID        string

	// Identitas kandidat, diisi dari join ke permohonan + profil asesi saat
	// membaca (bukan kolom tabel job). Tanpa ini asesor melihat video tanpa tahu
	// milik asesi mana yang dinilai. String kosong = data master belum lengkap.
	AsesiName       string
	ApplicationCode string
	SchemaName      string
	NomorRegistrasi string

	// Category adalah kategori drill dari declared_series (tongkat/borgol/
	// lalulintas). Dihitung, bukan kolom DB, supaya pemetaan hanya ada di satu
	// tempat (domain.CategoryFromSeries).
	Category Category

	ObjectKey           string
	DeclaredSeries      string
	SegmentationMode    string
	BatasObjectKey      *string
	Status              JobStatus
	DeclarationStatus   *string
	DominantLabel       *string
	SegmentationStatus  *string
	ErrorMessage        *string
	VideoDurationS      *float64
	FPS                 *float64
	CreatedAt           time.Time
	UpdatedAt           time.Time
	ProcessingStartedAt *time.Time
	CompletedAt         *time.Time
}

// Movement adalah satu segmen gerakan hasil analisis Alumada.
type Movement struct {
	ID                 string
	JobID              string
	Idx                int
	MovementID         *string
	Kind               MovementKind
	StartFrame         int
	EndFrame           int
	StartS             float64
	EndS               float64
	BoundarySource     BoundarySource
	BoundaryConfidence *BoundaryConfidence
	BoundaryNote       *string
	Observability      *float64
	EdgeMarginF        *float64
	VerifiedBy         *string
	VerifiedAt         *time.Time
	TechnicalScore     *float64
	IndicatorScores    []IndicatorScore
	ScoredBy           *string
	ScoredAt           *time.Time
	CreatedAt          time.Time
	UpdatedAt          time.Time
}

// Rubric adalah rubrik penilaian teknik per seri + gerakan.
type Rubric struct {
	ID               string
	SeriesCode       string
	MovementLabel    string
	Title            string
	Description      *string
	Indicators       []RubricIndicator
	StatusPengesahan string // "draf" | "disahkan"
	DisahkanBy       *string
	DisahkanAt       *time.Time
	SortOrder        int
	IsActive         bool
}

// RubricIndicator adalah satu kriteria dalam rubrik.
type RubricIndicator struct {
	Criterion string
	Weight    float64
}

// IndicatorScore adalah nilai satu indikator rubrik untuk satu movement.
// Disimpan per indikator agar bobot rubrik punya arti dan jejak penilaian
// tidak hilang saat skor akhir dihitung.
type IndicatorScore struct {
	Criterion string  `json:"criterion"`
	Score     float64 `json:"score"` // 0..5
}

// ScoreMovementCommand menilai satu movement terhadap rubrik yang disahkan.
type ScoreMovementCommand struct {
	JobID       string
	MovementIdx int
	ScorerID    string
	Indicators  []IndicatorScore
}

// ValidasiSkor memastikan setiap nilai indikator berada pada skala 0..5 dan
// kriterianya dikenal rubrik. Skor di luar skala akan membuat rata-rata
// berbobot menyesatkan, jadi ditolak di domain, bukan hanya di HTTP.
func ValidasiSkor(indikator []IndicatorScore, rubric *Rubric) error {
	if rubric == nil {
		return ErrRubricNotFound
	}
	if rubric.StatusPengesahan != "disahkan" {
		return ErrRubricNotSah
	}
	if len(indikator) == 0 {
		return ErrCannotScore
	}
	known := make(map[string]struct{}, len(rubric.Indicators))
	for _, r := range rubric.Indicators {
		known[r.Criterion] = struct{}{}
	}
	for _, s := range indikator {
		if s.Score < 0 || s.Score > 5 {
			return ErrInvalidScore
		}
		if _, ok := known[s.Criterion]; !ok {
			return ErrUnknownCriterion
		}
	}
	return nil
}

// HitungSkorAkhir menghitung rata-rata berbobot indikator. Indikator rubrik
// yang tidak dinilai dianggap 0 — asesor tidak boleh mendapat skor penuh
// karena melewatkan kriteria.
func HitungSkorAkhir(indikator []IndicatorScore, rubric *Rubric) float64 {
	scores := make(map[string]float64, len(indikator))
	for _, s := range indikator {
		scores[s.Criterion] = s.Score
	}
	var totalWeight, total float64
	for _, r := range rubric.Indicators {
		totalWeight += r.Weight
		total += scores[r.Criterion] * r.Weight
	}
	if totalWeight == 0 {
		return 0
	}
	return total / totalWeight
}

// MovementAnalyzer adalah port ke layanan analisis gerakan eksternal (Alumada).
// Implementasi di adapters/alumada, dipanggil oleh worker.
type MovementAnalyzer interface {
	// Analyze mengirim video bytes ke Alumada, mengembalikan movements + metadata.
	Analyze(req AnalyzeRequest) (*AnalyzeResult, error)
}

// AnalyzeRequest adalah input ke MovementAnalyzer.
type AnalyzeRequest struct {
	VideoBytes       []byte
	DeclaredSeries   string
	SegmentationMode string // "off" | "propose" | "manual"
	BatasBytes       []byte // optional: CSV batas manual
}

// AnalyzeResult adalah keluaran MovementAnalyzer.
type AnalyzeResult struct {
	Movements          []AnalyzedMovement
	DeclarationStatus  string // match|mismatch|ambiguous
	DominantLabel      string
	SegmentationStatus string
	VideoDurationS     float64
	FPS                float64
}

// AnalyzedMovement adalah satu segmen dari Alumada (belum punya ID DB).
type AnalyzedMovement struct {
	MovementID     string
	Kind           MovementKind
	StartFrame     int
	EndFrame       int
	StartS         float64
	EndS           float64
	BoundarySource BoundarySource
	Observability  *float64
	EdgeMarginF    *float64
}

// JobListParams membatasi daftar job.
type JobListParams struct {
	UserID        string
	ApplicationID string
	Status        string
	// Search mencocokkan nama asesi atau kode permohonan (ILIKE).
	Search string
	Limit  int
	Offset int
}

// JobListResult adalah hasil daftar job.
type JobListResult struct {
	Items []Job
	Total int
}

// Participant adalah agregat satu peserta (akun asesi) beserta seluruh video
// yang ia unggah. Asesor menilai per kandidat, jadi daftar dibuka per peserta —
// bukan per video — agar seri yang sama tidak terpisah-pisah.
type Participant struct {
	UserID          string
	AsesiName       string
	NomorRegistrasi string
	ApplicationID   string
	ApplicationCode string
	SchemaName      string
	Series          []string // seri yang pernah diunggah, urut abjad
	VideoCount      int
	DoneCount       int
	ProcessingCount int
	PendingCount    int
	FailedCount     int
	LatestUploadAt  time.Time
}

// ParticipantListParams membatasi daftar peserta.
type ParticipantListParams struct {
	// Search mencocokkan nama asesi, kode permohonan, atau nomor registrasi.
	Search string
	Limit  int
	Offset int
}

// ParticipantListResult adalah hasil daftar peserta.
type ParticipantListResult struct {
	Items []Participant
	Total int
}

// GroupedJobs mengelompokkan job per kategori drill, mengikuti urutan
// Categories() dan urutan job apa adanya. Kategori tanpa job tetap muncul
// sebagai irisan kosong supaya asesor melihat seluruh kategori yang dinilai,
// bukan hanya yang kebetulan ada videonya.
type GroupedJobs struct {
	Category CategoryDef
	Jobs     []Job
}

// GroupJobsByCategory mengelompokkan job per kategori drill.
func GroupJobsByCategory(jobs []Job) []GroupedJobs {
	byCat := make(map[Category][]Job, len(categoryDefs))
	for _, j := range jobs {
		byCat[j.Category] = append(byCat[j.Category], j)
	}
	out := make([]GroupedJobs, 0, len(categoryDefs))
	for _, c := range Categories() {
		out = append(out, GroupedJobs{Category: c, Jobs: byCat[c.Code]})
	}
	return out
}

// MovementListParams membatasi daftar movements per job.
type MovementListParams struct {
	JobID  string
	Kind   string // "" | GERAKAN | NON_GERAKAN
	Limit  int
	Offset int
}

// MovementListResult adalah hasil daftar movements.
type MovementListResult struct {
	Items []Movement
	Total int
}

// VerifyBoundaryCommand adalah perintah verifikasi batas oleh asesor.
type VerifyBoundaryCommand struct {
	JobID              string
	MovementIdx        int
	VerifierID         string
	BoundaryConfidence BoundaryConfidence
	Note               *string
}

// RatifyRubricCommand menetapkan status pengesahan rubrik (admin).
type RatifyRubricCommand struct {
	ID     string
	Ratify bool
}

// BolehBerskor menentukan apakah sebuah movement boleh diberi skor teknik.
// Aturan keras Alumada: hanya batas VERIFIED + rubrik disahkan.
// Dipisah sebagai fungsi murni agar pengesahan rubrik hanya membuka satu gerbang.
func BolehBerskor(m Movement, r *Rubric) bool {
	if m.BoundarySource != BoundaryVerified {
		return false
	}
	if m.Kind != KindGerakan {
		return false
	}
	if r == nil || r.StatusPengesahan != "disahkan" {
		return false
	}
	if m.VerifiedBy == nil || m.VerifiedAt == nil {
		return false
	}
	return true
}

// ValidasiMovements memeriksa 7 invariant Alumada pada satu set movements.
// Dipanggil saat menyimpan hasil dari analyzer.
func ValidasiMovements(movements []AnalyzedMovement) error {
	for i := range movements {
		m := &movements[i]
		// 1. start_frame < end_frame
		if m.StartFrame >= m.EndFrame {
			return ErrInvalidSegmentation
		}
		// 6. observability di [0,1] bila tidak null
		if m.Observability != nil {
			v := *m.Observability
			if v < 0 || v > 1 {
				return ErrInvalidSegmentation
			}
		}
	}
	// 2. Tidak tumpang tindih
	for i := 1; i < len(movements); i++ {
		if movements[i].StartFrame < movements[i-1].EndFrame {
			return ErrInvalidSegmentation
		}
	}
	return nil
}

// Repository adalah port persistence modul asesmen jarak jauh.
type Repository interface {
	// Job
	CreateJob(ctx context.Context, job Job) (Job, error)
	GetJob(ctx context.Context, id string) (Job, error)
	ListJobs(ctx context.Context, params JobListParams) (JobListResult, error)
	ListParticipants(ctx context.Context, params ParticipantListParams) (ParticipantListResult, error)
	GetParticipant(ctx context.Context, userID string) (Participant, error)
	UpdateJobStatus(ctx context.Context, id string, status JobStatus, errorMsg *string) error
	UpdateJobResult(ctx context.Context, id string, declarationStatus, dominantLabel, segmentationStatus *string, durationS, fps *float64) error
	// Worker: claim pending job atomically
	ClaimPendingJob(ctx context.Context) (*Job, error)

	// Movements
	InsertMovements(ctx context.Context, jobID string, movements []AnalyzedMovement) error
	ListMovements(ctx context.Context, params MovementListParams) (MovementListResult, error)
	SummarizeJobScores(ctx context.Context, jobID string) (JobScoreSummary, error)
	GetMovementByJobIdx(ctx context.Context, jobID string, idx int) (Movement, error)
	VerifyMovement(ctx context.Context, jobID string, idx int, verifierID string, confidence BoundaryConfidence, note *string) error
	ScoreMovement(ctx context.Context, jobID string, idx int, scorerID string, indicators []IndicatorScore, finalScore float64) error

	// Rubrics
	ListRubrics(ctx context.Context, seriesCode string, activeOnly bool) ([]Rubric, error)
	GetRubric(ctx context.Context, id string) (Rubric, error)
	GetRubricBySeriesMovement(ctx context.Context, seriesCode, movementLabel string) (*Rubric, error)
	RatifyRubric(ctx context.Context, id string, ratify bool, adminID string) error
}

// SeriesFromMovementLabel mengambil kode seri dari label gerakan model Alumada.
// Label berbentuk "s1_g1".."s4_g4": karakter sebelum underscore adalah nomor
// seri. Mengembalikan "" bila bentuknya tidak dikenal, agar pemanggil bisa
// jatuh ke seri yang dideklarasikan.
func SeriesFromMovementLabel(label string) string {
	i := strings.IndexByte(label, '_')
	if i <= 1 {
		return ""
	}
	prefix := label[:i]
	if prefix[0] != 's' {
		return ""
	}
	for _, c := range prefix[1:] {
		if c < '0' || c > '9' {
			return ""
		}
	}
	return "seri" + prefix[1:]
}

// JobScoreSummary adalah agregat nilai satu job: berapa movement yang dinilai,
// rata-ratanya, dan berapa yang masih menunggu verifikasi. Dipakai API agar
// tampilan tidak perlu menjumlahkan sendiri (dan tidak salah menjumlahkan yang
// belum verified sebagai 0).
type JobScoreSummary struct {
	TotalMovements int
	VerifiedCount  int
	ScoredCount    int
	AverageScore   *float64
}
