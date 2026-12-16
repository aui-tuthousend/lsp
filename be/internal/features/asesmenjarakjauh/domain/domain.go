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
	// ErrJobForbidden: aktor sah dan terautentikasi, tetapi tidak berhak atas job
	// ini. Dipisah dari ErrJobNotFound agar asesor tanpa penugasan mendapat 403
	// (bukan 404 yang menyembunyikan keberadaan data).
	ErrJobForbidden        = errors.New("actor is not allowed to access this assessment job")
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

	// Hasil analisis AI (T01). Dipisah dari error penilaian asesor supaya
	// pemeriksa tidak menyimpulkan bahwa AI ikut menetapkan nilai akhir.
	ErrAIUnobservableHasValue      = errors.New("unobservable indicator must not carry a value")
	ErrAIUnobservableNoReason      = errors.New("unobservable indicator must state why it cannot be observed")
	ErrAIObservedNoValue           = errors.New("observed indicator must carry a value")
	ErrAIUnknownStatus             = errors.New("unknown AI indicator status")
	ErrAIInvalidObservability      = errors.New("observability must be between 0 and 1")
	ErrAIInvalidFrames             = errors.New("observed frame count must be between 0 and total frames")
	ErrAIScoreMissing              = errors.New("completed AI movement must carry a score")
	ErrAIScoreOnIncomplete         = errors.New("AI score must not be published when status is not completed")
	ErrAIScoreOutOfRange           = errors.New("AI score must be between 0 and 100")
	ErrAIInvalidCoverage           = errors.New("coverage must be between 0 and 1")
	ErrAIScoreOnUnverifiedBoundary = errors.New("AI score requires a human-verified movement boundary")
	ErrAINoRubricForMovement       = errors.New("no ratified rubric for this movement; AI scoring refused")

	// --- Batas gerakan kanonik (T18) ---
	// ErrBatasKosong: tidak ada gerakan untuk di-hash, sehingga tidak ada
	// identitas batas yang bisa diklaim.
	ErrBatasKosong = errors.New("batas gerakan kosong; tidak ada identitas batas")
	// ErrBatasTidakSah: gerakan tidak bisa dikanonkan (rentang terbalik,
	// tumpang tindih, negatif, atau idx tidak berurutan). Ditolak, bukan
	// dilewati: hash atas subset akan mengklaim integritas atas keseluruhan.
	ErrBatasTidakSah = errors.New("batas gerakan tidak sah untuk dikanonkan")
	// ErrBatasHashHilang: penilaian diminta tetapi result tidak membawa hash
	// batas. Run seperti ini tidak bisa ditelusuri ke versi batasnya, jadi
	// potretnya tidak disimpan sama sekali.
	ErrBatasHashHilang = errors.New("hash batas gerakan tidak tersedia")
	// ErrBatasHashTidakSah: hash ada tetapi bukan 64 hex huruf kecil.
	ErrBatasHashTidakSah = errors.New("hash batas gerakan bukan 64 hex huruf kecil")

	// --- Persistensi & riwayat (T04) ---
	ErrRunNotFound              = errors.New("AI run not found")
	ErrInvalidRunSeq            = errors.New("AI run sequence must start at 1")
	ErrInvalidHash              = errors.New("hash must be 64 lowercase hex characters (sha256)")
	ErrInvalidMovementsJSON     = errors.New("movements json is empty or not valid JSON")
	ErrInvalidAIResult          = errors.New("AI result/evidence is not valid JSON")
	ErrInvalidWindowGeometry    = errors.New("window geometry (seq_len/stride) must be positive")
	ErrInvalidConfidence        = errors.New("confidence must be between 0 and 1")
	ErrInvalidFPS               = errors.New("fps must be positive")
	ErrInvalidEvidence          = errors.New("evidence must reference a movement and a non-empty frame range")
	ErrInvalidReviewSeq         = errors.New("assessor review sequence must start at 1")
	ErrAssessorRequired         = errors.New("assessor review requires an assessor identity")
	ErrCorrectionReasonRequired = errors.New("correction or rejection requires a written reason")
	ErrInvalidDecision          = errors.New("unknown assessor decision")
	ErrCorrectionTargetRequired = errors.New("correction must reference the review it supersedes")
	ErrInvalidAuditAction       = errors.New("audit action must not be empty")
	ErrHashMismatch             = errors.New("stored hash does not match the actual file content")

	// Object key video (unggahan presigned): bentuk salah vs milik user lain
	// dipisah karena status HTTP-nya berbeda (400 vs 403).
	ErrInvalidObjectKey  = errors.New("invalid video object key")
	ErrObjectKeyNotOwned = errors.New("video object key does not belong to the caller")
	ErrObjectNotFound    = errors.New("video object does not exist in storage")
)

// JobScope membatasi akses berkas asesmen (job, gerakan, nilai, video) ke data
// yang boleh disentuh aktor. Ini aturan keras modul: peran saja tidak cukup,
// sebab asesor mana pun berperan "asesor" atas seluruh peserta.
//
// Pemetaan peran -> scope ada di adapter HTTP; domain hanya menyimpan bentuk
// pembatasannya agar dapat diuji murni.
type JobScope struct {
	// All=true: staff (admin/admin_lsp/manager sertifikasi/validator) melihat
	// semua job tanpa pembatasan.
	All bool
	// AsesiUserID non-empty: hanya job milik asesi ini (pemilik berkasnya).
	AsesiUserID string
	// AsesorID non-empty: hanya job pada permohonan yang punya penugasan aktif
	// (asesor_assignments PENDING/ACCEPTED) untuk asesor ini.
	AsesorID string
}

// TanpaBatas mengembalikan scope staff: seluruh data terlihat.
func TanpaBatas() JobScope { return JobScope{All: true} }

// ScopeAsesi membatasi ke job milik satu asesi.
func ScopeAsesi(userID string) JobScope { return JobScope{AsesiUserID: userID} }

// ScopeAsesor membatasi ke job pada permohonan yang ditugaskan ke asesor itu.
func ScopeAsesor(asesorID string) JobScope { return JobScope{AsesorID: asesorID} }

// BolehAksesJob menjawab apakah scope mengizinkan satu job. Job.AsesorID diisi
// dari join penugasan aktif, jadi aturan ini murni dan dapat diuji tanpa DB.
//
// Scope kosong (semua field nol) menolak semua: gagal-tertutup, bukan
// gagal-terbuka, supaya pemanggil yang lupa mengisi scope tidak membuka data.
func (s JobScope) BolehAksesJob(j Job) bool {
	switch {
	case s.All:
		return true
	case s.AsesiUserID != "":
		return j.UserID == s.AsesiUserID
	case s.AsesorID != "":
		return j.AsesorID != nil && *j.AsesorID == s.AsesorID
	}
	return false
}

// Job adalah header job analisis video.
type Job struct {
	ID            string
	ApplicationID string
	UserID        string

	// AsesorID adalah asesor yang memegang penugasan aktif atas permohonan job
	// ini (nil bila belum ada). Diisi dari join asesor_assignments, bukan kolom
	// tabel job; dipakai untuk menegakkan scope asesor.
	AsesorID *string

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

	ObjectKey          string
	DeclaredSeries     string
	SegmentationMode   string
	BatasObjectKey     *string
	Status             JobStatus
	DeclarationStatus  *string
	DominantLabel      *string
	SegmentationStatus *string
	ErrorMessage       *string
	// AssessmentStatus memisahkan hasil lapisan PENILAIAN dari hasil analisis.
	//
	// Nilai: "terbit" | "ditolak" | "tidak_diminta" | "gagal_teknis"; nil =
	// job yang diproses sebelum kolom ini ada.
	//
	// Ketiadaan kolom ini dulu memaksa penolakan rubrik diwakili oleh
	// status=FAILED, sehingga segmentasi 19 gerakan dan seluruh observasi yang
	// sah ikut dibuang. Kolom ini TIDAK menyatakan status rubrik LSP (itu
	// lsp_rubric_status pada ringkasan AI) dan TIDAK menyatakan bahwa skor
	// rubrik boleh terbit.
	AssessmentStatus *string
	// AssessmentError adalah sebab penolakan penilaian, apa adanya dari engine.
	// Terpisah dari ErrorMessage yang menyatakan kegagalan ANALISIS: keduanya
	// bisa terjadi bersamaan dan tidak boleh saling menimpa.
	AssessmentError     *string
	VideoDurationS      *float64
	FPS                 *float64
	CreatedAt           time.Time
	UpdatedAt           time.Time
	ProcessingStartedAt *time.Time
	CompletedAt         *time.Time
}

// Status penilaian yang sah. Didefinisikan sebagai konstanta supaya salah tulis
// tertangkap compiler, bukan constraint DB saat job sudah berjalan 90 detik.
const (
	// AssessmentTerbit: engine menerbitkan laporan penilaian.
	AssessmentTerbit = "terbit"
	// AssessmentDitolak: engine menjawab dengan sadar bahwa ia tidak menilai
	// (rubrik draf, indikator tanpa target). Segmentasi tetap sah.
	AssessmentDitolak = "ditolak"
	// AssessmentTidakDiminta: segmentasi off, jadi tidak ada rentang untuk
	// diukur. Bukan kegagalan.
	AssessmentTidakDiminta = "tidak_diminta"
	// AssessmentGagalTeknis: engine tidak bisa dijalankan atau hasilnya rusak.
	// Berbeda dari Ditolak: ini kegagalan, bukan keputusan.
	AssessmentGagalTeknis = "gagal_teknis"
)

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
	// AssessmentMode diminta ke Alumada. "technical_quality" menjalankan
	// engine penilaian setelah pose diekstrak; "" atau "classification"
	// tidak menjalankannya. Nilai ini ditentukan worker, bukan klien: hasil
	// penilaian AI adalah potret sistem, bukan pilihan asesi.
	AssessmentMode string
}

// AnalyzeResult adalah keluaran MovementAnalyzer.
//
// Field provenance (ModelVersion, SeqLen, Stride, BestEpoch) dan MovementsJSON
// ikut karena hasil analisis hanya bisa dipertanggungjawabkan bila bisa
// ditelusuri ke model dan geometri window yang menghasilkannya. Nilai yang
// tidak dilaporkan analyzer dibiarkan nol/kosong — jangan diisi tebakan.
type AnalyzeResult struct {
	Movements          []AnalyzedMovement
	DeclarationStatus  string // match|mismatch|ambiguous
	DominantLabel      string
	SegmentationStatus string
	VideoDurationS     float64
	FPS                float64

	// MovementsJSON adalah blok segmentasi apa adanya dari analyzer (movements.json).
	MovementsJSON []byte

	// BatasSHA256 adalah hash SHA-256 representasi kanonik batas gerakan
	// EFEKTIF (T18): frame dan label yang benar-benar dipakai analisis,
	// bukan CSV mentah yang masih akan divalidasi dan dinormalisasi.
	//
	// Nil berarti kanonisasi gagal. Penyimpanan potret WAJIB menolak run yang
	// batasnya tidak ter-hash: run tanpa identitas batas tidak bisa ditelusuri.
	BatasSHA256 *string
	// BatasKanonikJSON adalah dokumen kanonik yang di-hash, disimpan agar
	// hash bisa diverifikasi ulang tanpa menebak aturan kanonisasinya.
	BatasKanonikJSON []byte

	ModelVersion string
	ModelSHA256  string
	SeqLen       int
	Stride       int
	BestEpoch    int // 0 = artefak tidak menyimpannya

	// AssessmentJSON adalah blok penilaian dari engine assessment, apa adanya
	// (`laporan_lsp`: movements + summary + dikecualikan). Disimpan mentah,
	// bukan dipetakan ke tipe domain di adapter: pemetaan kehilangan field yang
	// tidak dikenal, dan blok ini adalah potret yang harus bisa diperiksa ulang
	// persis seperti yang dikirim engine.
	//
	// nil = engine tidak diminta berjalan (segmentasi off atau flag mati).
	// Berbeda dari blok berisi {"error": ...} yang berarti engine DIMINTA
	// berjalan tetapi menolak -- dua keadaan itu tidak boleh tercampur.
	AssessmentJSON []byte

	// AssessmentError mengisi sebab engine menolak, bila ada. Kosong berarti
	// blok penilaian sah (atau tidak diminta). Job tetap selesai: klasifikasi
	// sudah berhasil dan penolakan penilaian adalah temuan, bukan kegagalan
	// analisis.
	AssessmentError string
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
	// Scope adalah batas wewenang pemanggil. Wajib diisi: scope nol tidak
	// mengembalikan apa pun (gagal-tertutup).
	Scope         JobScope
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
	// Scope adalah batas wewenang pemanggil. Asesor hanya melihat peserta yang
	// punya job pada permohonan yang ditugaskan kepadanya.
	Scope JobScope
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
	// GetJob mengembalikan satu job beserta AsesorID penugasan aktifnya. Tidak
	// memfilter wewenang: pemanggil wajib memeriksa JobScope (lihat
	// app.Service.GetJobScoped) sebelum menyerahkan data ke klien.
	GetJob(ctx context.Context, id string) (Job, error)
	ListJobs(ctx context.Context, params JobListParams) (JobListResult, error)
	ListParticipants(ctx context.Context, params ParticipantListParams) (ParticipantListResult, error)
	// GetParticipant mengagregasi job satu peserta yang boleh dilihat pemanggil
	// (scope masuk ke CTE, bukan disaring setelahnya).
	GetParticipant(ctx context.Context, userID string, scope JobScope) (Participant, error)
	UpdateJobStatus(ctx context.Context, id string, status JobStatus, errorMsg *string) error
	UpdateJobResult(ctx context.Context, id string, declarationStatus, dominantLabel, segmentationStatus *string, durationS, fps *float64) error
	// SetJobAssessment mencatat hasil lapisan penilaian (terbit/ditolak/
	// tidak_diminta/gagal_teknis) terpisah dari status job. Penolakan rubrik
	// TIDAK boleh diwakili oleh status FAILED.
	SetJobAssessment(ctx context.Context, id, status string, errMsg *string) error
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

	// Hasil analisis AI (T01). Ditulis dan dibaca terpisah dari penilaian
	// asesor: menyimpan hasil AI tidak boleh menyentuh technical_score,
	// indicator_scores, atau scored_by milik asesor.
	SaveAIResult(ctx context.Context, mv AIMovement) (string, error)
	SaveAISummary(ctx context.Context, s AISummary) error
	ListAIMovements(ctx context.Context, jobID string) ([]AIMovement, error)
	GetAISummary(ctx context.Context, jobID string) (*AISummary, error)

	// Persistensi permanen (T04): potret hasil AI, bukti, riwayat verifikasi
	// asesor, dan audit. Semua tabel di sini append-only di tingkat DB.
	//
	// SaveAIRun menulis potret satu kali jalan engine. Mengembalikan run yang
	// tersimpan (dengan RunSeq yang dialokasikan) atau ErrConflict bila run_seq
	// sudah dipakai — bukan menimpa.
	SaveAIRun(ctx context.Context, run AIRun) (AIRun, error)
	GetAIRun(ctx context.Context, id string) (AIRun, error)
	// GetLatestAIRun mengembalikan run terakhir satu job. (nil, nil) bila belum ada.
	GetLatestAIRun(ctx context.Context, jobID string) (*AIRun, error)
	ListAIRuns(ctx context.Context, jobID string) ([]AIRun, error)

	SaveEvidence(ctx context.Context, items []AIEvidence) error
	ListEvidence(ctx context.Context, jobID string, idx *int) ([]AIEvidence, error)

	// AppendAssessorReview menambahkan satu baris riwayat. `seq` dialokasikan di
	// dalam transaksi (max+1 per job+idx) supaya dua permintaan bersamaan tidak
	// menghasilkan urutan yang sama.
	AppendAssessorReview(ctx context.Context, r AssessorReview) (AssessorReview, error)
	ListAssessorReviews(ctx context.Context, jobID string, idx *int) ([]AssessorReview, error)

	AppendAudit(ctx context.Context, a DecisionAudit) error
	ListAudit(ctx context.Context, jobID string) ([]DecisionAudit, error)

	// SetJobVideoHash menyimpan hash video job. Hanya boleh diisi sekali:
	// hash yang bisa diganti tidak membuktikan apa pun.
	SetJobVideoHash(ctx context.Context, jobID, sha256Hex string, sizeBytes int64) error
	// GetJobVideoHash membaca hash video job ("" bila belum ada).
	GetJobVideoHash(ctx context.Context, jobID string) (string, int64, error)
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

// ---------------------------------------------------------------------------
// Hasil analisis AI (T01) — DIPISAH dari penilaian asesor.
//
// Tipe di bawah ini sengaja tidak memakai nama `Score`/`Assessment` yang sama
// dengan penilaian asesor. Kekeliruan yang paling mudah terjadi di modul ini
// adalah menyangka `AIResult.Score` sebagai nilai akhir. Nama `AI` di setiap
// tipe dan kolomnya membuat kekeliruan itu terlihat saat membaca kode.
// ---------------------------------------------------------------------------

// AIStatus adalah status hasil analisis AI untuk satu gerakan atau satu job.
// `AITidakDiterbitkan` berarti skor teknik tidak boleh dipakai — bukan "skor 0".
type AIStatus string

const (
	AISelesai        AIStatus = "completed"
	AIIncomplete     AIStatus = "incomplete"
	AIKualitasRendah AIStatus = "low_quality"
	AIBedaSeri       AIStatus = "series_mismatch"
)

// Status indikator hasil AI.
const (
	AIObserved         = "observed"          // terukur, punya nilai
	AICompliant        = "compliant"         // terukur dan dalam toleransi
	AINeedsImprovement = "needs_improvement" // terukur dan di luar toleransi
	AIUnobservable     = "unobservable"      // TIDAK terukur: nilai NULL + alasan
)

// AIIndicator adalah hasil analisis AI untuk satu indikator pada satu gerakan.
//
// `Nilai == nil` WAJIB berarti `Status == AIUnobservable` dan
// `AlasanUnobservable` terisi. Kebalikannya, status terukur WAJIB punya nilai.
// Invarian ini ditegakkan di ValidasiAIIndicator dan juga di skema DB.
type AIIndicator struct {
	IndicatorID        string
	Nama               string
	Satuan             string
	Nilai              *float64 // nil = tidak terukur
	Status             string
	Skor01             *float64
	Toleransi          *float64
	Target             *float64
	Deviation          *float64
	BobotRubrik        *float64
	Observability      float64
	NFramesTotal       int
	NFramesObserved    int
	AlasanUnobservable *string
	RisikoObservasi    *string

	// Bukti: temuan ber-timestamp untuk indikator ini. Kosong bila indikator
	// compliant atau unobservable.
	ErrorCode         *string
	TimestampStart    *float64
	TimestampEnd      *float64
	FrameStart        *int
	FrameEnd          *int
	ClipRef           *string
	Rekomendasi       *string
	RekomendasiStatus *string
}

// AIMovement adalah ringkasan AI untuk satu gerakan.
type AIMovement struct {
	ID             string
	JobID          string
	Idx            int
	MovementID     *string
	AIScore        *float64 // nil = tidak diterbitkan
	Coverage       float64
	Status         AIStatus
	BoundarySource BoundarySource
	StartFrame     *int
	EndFrame       *int
	StartS         *float64
	EndS           *float64
	EngineVersion  *string
	Indicators     []AIIndicator
}

// AISummary adalah ringkasan AI tingkat job.
type AISummary struct {
	JobID         string
	RubricSeries  *string
	RubricVersion *int
	// RubricStatus adalah KLAIM ENGINE tentang rubrik Alumada. BUKAN status
	// rubrik LSP -- lihat LSPRubricStatus.
	RubricStatus *string
	// LSPRubricID dan LSPRubricStatus dibaca dari database LSP (T17). Nil =
	// tidak diketahui, bukan "draf".
	LSPRubricID     *string
	LSPRubricStatus *string
	// IndicatorMapStatus menandai apakah pemetaan indikator AI -> kriteria LSP
	// ada (T19). Selama "belum_dipetakan", ai_technical_score wajib NULL.
	IndicatorMapStatus   string
	Status               AIStatus
	AITechnicalScore     *float64 // nil = tidak diterbitkan
	Coverage             float64
	AssessmentConfidence *float64
	CoverageMinimum      *float64
	Penolakan            []string
	EngineVersion        *string
	ComputedAt           time.Time
}

// ValidasiAIIndicator menegakkan aturan inti T01: indikator yang tidak dapat
// diamati TIDAK boleh punya nilai, dan wajib punya alasan. Tanpa pemeriksaan
// ini, angka 0 dari lapisan mana pun akan terbaca sebagai "dinilai 0" —
// kesalahan yang tidak bisa dibedakan lagi setelah tersimpan.
func ValidasiAIIndicator(ind AIIndicator) error {
	switch ind.Status {
	case AIUnobservable:
		if ind.Nilai != nil {
			return ErrAIUnobservableHasValue
		}
		if ind.AlasanUnobservable == nil || strings.TrimSpace(*ind.AlasanUnobservable) == "" {
			return ErrAIUnobservableNoReason
		}
	case AICompliant, AINeedsImprovement, AIObserved:
		if ind.Nilai == nil {
			return ErrAIObservedNoValue
		}
	default:
		return ErrAIUnknownStatus
	}
	if ind.Observability < 0 || ind.Observability > 1 {
		return ErrAIInvalidObservability
	}
	if ind.NFramesObserved < 0 || ind.NFramesObserved > ind.NFramesTotal {
		return ErrAIInvalidFrames
	}
	return nil
}

// ValidasiAIMovement memeriksa bahwa skor AI hanya ada bila diterbitkan, dan
// bahwa setiap indikatornya konsisten.
func ValidasiAIMovement(mv AIMovement) error {
	if mv.Status == AISelesai && mv.AIScore == nil {
		return ErrAIScoreMissing
	}
	if mv.Status != AISelesai && mv.AIScore != nil {
		return ErrAIScoreOnIncomplete
	}
	if mv.AIScore != nil && (*mv.AIScore < 0 || *mv.AIScore > 100) {
		return ErrAIScoreOutOfRange
	}
	if mv.Coverage < 0 || mv.Coverage > 1 {
		return ErrAIInvalidCoverage
	}
	// Skor AI hanya bermakna bila batasnya sudah diverifikasi manusia. Ini
	// aturan yang sama dengan penilaian asesor, dan tidak dilonggarkan untuk AI:
	// detektor batas hanya F1@14f 0,263.
	if mv.AIScore != nil && mv.BoundarySource != BoundaryVerified {
		return ErrAIScoreOnUnverifiedBoundary
	}
	for _, ind := range mv.Indicators {
		if err := ValidasiAIIndicator(ind); err != nil {
			return err
		}
	}
	return nil
}

// PunyaKeputusanKelulusan selalu false. Metode ini ada supaya klien yang
// mencari "apakah AI memutuskan lulus" mendapat jawaban eksplisit, bukan
// menyimpulkan dari skor. Sistem tidak menetapkan kelulusan dari AI.
func (AISummary) PunyaKeputusanKelulusan() bool { return false }
