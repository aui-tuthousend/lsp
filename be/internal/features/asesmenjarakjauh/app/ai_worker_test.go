package app

// Uji jalur worker -> SimpanPotretAI (T05).
//
// Yang diuji di sini adalah klaim yang paling mahal kalau salah, dan semuanya
// tidak terlihat dari "fungsi mengembalikan nil":
//
//  1. Worker TIDAK memanggil ScoreMovement. Memanggilnya akan membuat nilai
//     asesi terlihat sudah dinilai padahal belum disentuh siapa pun.
//  2. Memproses ulang job yang isinya sama TIDAK menulis run kedua. Worker
//     memang diproses ulang saat mati di tengah jalan, jadi ini bukan kasus
//     teoretis.
//  3. Penolakan engine (rubrik draf) dicatat sebagai penolakan, BUKAN
//     kegagalan job: klasifikasi sudah sah, dan job yang ditandai gagal
//     memaksa unggah ulang video 100 MB.
//  4. Isi yang berbeda menghasilkan run baru, bukan menimpa run lama. Run lama
//     adalah bukti.

import (
	"context"
	"errors"
	"strings"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// workerRepo mencatat pemanggilan yang relevan. Metode yang tidak diuji
// dibiarkan dari domain.Repository (nil) supaya pemanggilan tak terduga panic
// -- lebih baik gagal keras daripada lolos diam-diam.
type workerRepo struct {
	domain.Repository
	runs        []domain.AIRun
	evidence    [][]domain.AIEvidence
	aiMovements []domain.AIMovement
	aiSummaries []domain.AISummary
	audits      []domain.DecisionAudit
	scoreCalled bool
	latest      *domain.AIRun
	latestErr   error
	saveErr     error
	nextID      string
	nextSeq     int

	// gerbang rubrik (T17)
	rubrics       map[string]*domain.Rubric
	rubricErr     error
	rubricQueries []string

	// status penilaian (T20): dicatat supaya uji bisa memastikan penolakan
	// rubrik TIDAK diwakili oleh status FAILED.
	assessmentStatus []string
	assessmentErr    []*string
}

// SetJobAssessment mencatat status lapisan penilaian. Implementasi nyata ada
// di adapter postgres; di sini hanya direkam supaya uji bisa memeriksanya.
func (r *workerRepo) SetJobAssessment(_ context.Context, _ string, status string, errMsg *string) error {
	r.assessmentStatus = append(r.assessmentStatus, status)
	r.assessmentErr = append(r.assessmentErr, errMsg)
	return nil
}

func (r *workerRepo) GetLatestAIRun(context.Context, string) (*domain.AIRun, error) {
	return r.latest, r.latestErr
}

func (r *workerRepo) SaveAIRun(_ context.Context, run domain.AIRun) (domain.AIRun, error) {
	if r.saveErr != nil {
		return domain.AIRun{}, r.saveErr
	}
	r.nextSeq++
	run.ID = r.nextID
	run.RunSeq = r.nextSeq
	r.runs = append(r.runs, run)
	r.latest = &run
	return run, nil
}

func (r *workerRepo) SaveEvidence(_ context.Context, items []domain.AIEvidence) error {
	r.evidence = append(r.evidence, items)
	return nil
}

func (r *workerRepo) SaveAIResult(_ context.Context, mv domain.AIMovement) (string, error) {
	r.aiMovements = append(r.aiMovements, mv)
	return "res-" + mv.JobID, nil
}

func (r *workerRepo) SaveAISummary(_ context.Context, s domain.AISummary) error {
	r.aiSummaries = append(r.aiSummaries, s)
	return nil
}

func (r *workerRepo) AppendAudit(_ context.Context, a domain.DecisionAudit) error {
	r.audits = append(r.audits, a)
	return nil
}

// GetRubricBySeriesMovement mengembalikan rubrik yang disiapkan uji.
//
// Tanpa metode ini, gerbang rubrik memanggil metode embedded nil dan panic --
// perilaku yang diinginkan untuk pemanggilan tak terduga, tetapi gerbang
// rubrik MEMANG memanggilnya. Default nil = "belum ada rubrik", yang membuat
// uji lama tetap menguji hal yang sama (penyimpanan observasi tanpa skor).
func (r *workerRepo) GetRubricBySeriesMovement(
	_ context.Context, series, label string,
) (*domain.Rubric, error) {
	r.rubricQueries = append(r.rubricQueries, series+"/"+label)
	if r.rubricErr != nil {
		return nil, r.rubricErr
	}
	if r.rubrics == nil {
		return nil, nil
	}
	if rb, ok := r.rubrics[series+"/"+label]; ok {
		return rb, nil
	}
	return nil, nil
}

// ScoreMovement berhasil bila dipanggil: uji menegaskan jalur AI TIDAK
// menyentuhnya, bukan bahwa ia gagal.
func (r *workerRepo) ScoreMovement(context.Context, string, int, string, []domain.IndicatorScore, float64) error {
	r.scoreCalled = true
	return nil
}

// blokPenilaian membentuk blok assessment seperti keluaran engine.
func blokPenilaian(t *testing.T, mvID string) []byte {
	t.Helper()
	return []byte(`{
		"job_id": null,
		"engine_version": "t01.1",
		"movements": [{
			"idx": 0,
			"movement_id": "` + mvID + `",
			"ai_score": null,
			"coverage": 0.8,
			"status": "incomplete",
			"boundary_source": "proposed",
			"indicators": [{
				"indicator_id": "tinggi_loncatan",
				"status": "needs_improvement",
				"nilai": 0.45,
				"observability": 0.9,
				"frame_start": 10,
				"frame_end": 40,
				"timestamp_start": 0.33,
				"timestamp_end": 1.33,
				"clip_ref": "clip-0-10-40.mp4"
			}]
		}],
		"summary": {
			"rubric_series": "seri4",
			"rubric_version": 1,
			"rubric_status": "disahkan_instruktur",
			"status": "incomplete",
			"ai_technical_score": null,
			"coverage": 0.8,
			"assessment_confidence": 0.25,
			"coverage_minimum": 0.65,
			"penolakan": ["batas belum diverifikasi"]
		},
		"keputusan_akhir": false
	}`)
}

func jobUji() domain.Job {
	return domain.Job{
		ID:               "job-1",
		DeclaredSeries:   "seri4",
		SegmentationMode: "propose",
	}
}

// batasHashUji menghasilkan hash batas sah dari gerakan yang diberikan.
//
// Dipakai semua fixture AnalyzeResult: sejak T18 penyimpanan potret MENOLAK
// run tanpa hash batas, jadi fixture tanpa hash bukan fixture yang lebih
// sederhana -- ia menguji jalur yang seharusnya gagal.
func batasHashUji(t *testing.T, movements []domain.AnalyzedMovement) *string {
	t.Helper()
	if movements == nil {
		movements = []domain.AnalyzedMovement{{
			MovementID: "s4_g1", StartFrame: 0, EndFrame: 30,
			BoundarySource: domain.BoundaryProposed,
		}}
	}
	h, _, err := domain.BatasSHA256DariMovements(movements)
	if err != nil {
		t.Fatalf("kanonkan batas uji: %v", err)
	}
	return &h
}

func hasilAnalisis(t *testing.T, assessment []byte) *domain.AnalyzeResult {
	t.Helper()
	return &domain.AnalyzeResult{
		MovementsJSON:  []byte(`{"movements":[{"movement_id":"s4_g1"}]}`),
		ModelVersion:   "lstm_body-t01",
		SeqLen:         128,
		Stride:         16,
		FPS:            30,
		AssessmentJSON: assessment,
		BatasSHA256:    batasHashUji(t, nil),
	}
}

func TestSimpanPotretPenilaian_TidakMenyentuhPenilaianAsesor(t *testing.T) {
	repo := &workerRepo{nextID: "run-1"}
	svc := NewService(repo, nil, noTx{})

	err := svc.simpanPotretPenilaian(context.Background(), jobUji(),
		hasilAnalisis(t, blokPenilaian(t, "s4_g1")), "sha-video")
	if err != nil {
		t.Fatalf("simpan potret gagal: %v", err)
	}
	if repo.scoreCalled {
		t.Fatal("jalur worker memanggil ScoreMovement: penilaian asesor akan tertimpa")
	}
	if len(repo.runs) != 1 {
		t.Fatalf("run tersimpan = %d, mau 1", len(repo.runs))
	}
	if len(repo.aiMovements) != 1 {
		t.Fatalf("gerakan AI tersimpan = %d, mau 1", len(repo.aiMovements))
	}
	if len(repo.aiSummaries) != 1 {
		t.Fatalf("ringkasan AI tersimpan = %d, mau 1", len(repo.aiSummaries))
	}
	if len(repo.evidence) != 1 || len(repo.evidence[0]) != 1 {
		t.Fatalf("bukti tersimpan = %v, mau 1 baris", repo.evidence)
	}
}

func TestSimpanPotretPenilaian_ProvenanceTersimpan(t *testing.T) {
	repo := &workerRepo{nextID: "run-1"}
	svc := NewService(repo, nil, noTx{})

	if err := svc.simpanPotretPenilaian(context.Background(), jobUji(),
		hasilAnalisis(t, blokPenilaian(t, "s4_g1")), "sha-video"); err != nil {
		t.Fatalf("simpan potret gagal: %v", err)
	}
	run := repo.runs[0]
	if derefStr(run.ModelVersion) != "lstm_body-t01" {
		t.Fatalf("model_version = %q", derefStr(run.ModelVersion))
	}
	if run.SeqLen == nil || *run.SeqLen != 128 {
		t.Fatalf("seq_len = %v, mau 128", run.SeqLen)
	}
	if run.RubricVersion == nil || *run.RubricVersion != 1 {
		t.Fatalf("rubric_version = %v, mau 1", run.RubricVersion)
	}
	if derefStr(run.RubricStatus) != "disahkan_instruktur" {
		t.Fatalf("rubric_status = %q", derefStr(run.RubricStatus))
	}
	if derefStr(run.EngineVersion) != "t01.1" {
		t.Fatalf("engine_version = %q", derefStr(run.EngineVersion))
	}
	if len(run.AIResult) == 0 {
		t.Fatal("AIResult kosong: potret penilaian tidak tersimpan utuh")
	}
}

func TestSimpanPotretPenilaian_IdempotenSaatDiprosesUlang(t *testing.T) {
	repo := &workerRepo{nextID: "run-1"}
	svc := NewService(repo, nil, noTx{})
	hasil := hasilAnalisis(t, blokPenilaian(t, "s4_g1"))

	// Dua kali dengan isi sama: keadaan "worker mati setelah menulis, job
	// diklaim ulang". Yang kedua tidak boleh menambah run.
	for i := 0; i < 2; i++ {
		if err := svc.simpanPotretPenilaian(context.Background(), jobUji(), hasil, "sha-video"); err != nil {
			t.Fatalf("percobaan %d gagal: %v", i+1, err)
		}
	}
	if len(repo.runs) != 1 {
		t.Fatalf("run tersimpan = %d, mau 1 (diproses ulang tidak boleh menduplikasi)", len(repo.runs))
	}
	if len(repo.aiMovements) != 1 {
		t.Fatalf("gerakan AI tersimpan = %d, mau 1", len(repo.aiMovements))
	}
}

func TestSimpanPotretPenilaianIsiBerbedaBuatRunBaru(t *testing.T) {
	repo := &workerRepo{nextID: "run-1"}
	svc := NewService(repo, nil, noTx{})
	ctx := context.Background()

	if err := svc.simpanPotretPenilaian(ctx, jobUji(),
		hasilAnalisis(t, blokPenilaian(t, "s4_g1")), "sha-video"); err != nil {
		t.Fatalf("run pertama gagal: %v", err)
	}

	// Video yang sama, engine baru: hasil lama adalah bukti dan tidak boleh
	// ditimpa, jadi run baru harus dibuat. Versi engine ada DI DALAM blok
	// (bukan field AnalyzeResult): itulah yang benar-benar dipakai.
	blokBaru := strings.Replace(string(blokPenilaian(t, "s4_g1")),
		`"engine_version": "t01.1"`, `"engine_version": "t01.2"`, 1)
	kedua := hasilAnalisis(t, []byte(blokBaru))
	if err := svc.simpanPotretPenilaian(ctx, jobUji(), kedua, "sha-video"); err != nil {
		t.Fatalf("run kedua gagal: %v", err)
	}
	if len(repo.runs) != 2 {
		t.Fatalf("run tersimpan = %d, mau 2 (isi berbeda = run baru)", len(repo.runs))
	}
	if repo.runs[1].RunSeq != 2 {
		t.Fatalf("run_seq kedua = %d, mau 2", repo.runs[1].RunSeq)
	}
}

func TestSimpanPotretPenilaianPenolakanEngineTidakGagal(t *testing.T) {
	repo := &workerRepo{nextID: "run-1"}
	svc := NewService(repo, nil, noTx{})

	// Bentuk penolakan engine: rubrik draf. Tidak ada hasil untuk disimpan,
	// tetapi job TIDAK boleh gagal -- klasifikasi sudah sah.
	tolak := []byte(`{"error":{"kind":"rubric_rejected","message":"rubrik seri4 berstatus draf, tidak boleh menilai"}}`)
	err := svc.simpanPotretPenilaian(context.Background(), jobUji(), hasilAnalisis(t, tolak), "sha-video")
	if err != nil {
		t.Fatalf("penolakan engine menggagalkan job: %v", err)
	}
	if len(repo.runs) != 0 {
		t.Fatalf("run tersimpan = %d, mau 0 (tidak ada hasil)", len(repo.runs))
	}
	if len(repo.audits) != 1 {
		t.Fatalf("audit = %d, mau 1 (penolakan harus tercatat)", len(repo.audits))
	}
	if repo.audits[0].Reason == nil ||
		!strings.Contains(*repo.audits[0].Reason, "draf") {
		t.Fatalf("alasan penolakan tidak tercatat: %v", repo.audits[0].Reason)
	}
}

func TestSimpanPotretPenilaianTanpaBlokTidakMenulis(t *testing.T) {
	repo := &workerRepo{nextID: "run-1"}
	svc := NewService(repo, nil, noTx{})

	// Penilaian tidak diminta: tidak ada blok. Tidak boleh ada tulisan apa pun
	// -- termasuk audit, karena tidak ada yang perlu dicatat.
	if err := svc.simpanPotretPenilaian(context.Background(), jobUji(),
		hasilAnalisis(t, nil), "sha-video"); err != nil {
		t.Fatalf("galat padahal penilaian tidak diminta: %v", err)
	}
	if len(repo.runs) != 0 || len(repo.audits) != 0 {
		t.Fatalf("runs=%d audits=%d, mau 0/0", len(repo.runs), len(repo.audits))
	}
}

func TestSimpanPotretPenilaianKegagalanSimpanDikembalikan(t *testing.T) {
	repo := &workerRepo{saveErr: errors.New("kolam habis")}
	svc := NewService(repo, nil, noTx{})

	err := svc.simpanPotretPenilaian(context.Background(), jobUji(),
		hasilAnalisis(t, blokPenilaian(t, "s4_g1")), "sha-video")
	if err == nil {
		t.Fatal("kegagalan simpan ditelan: job akan ditandai selesai tanpa potret")
	}
	// Tidak ada gerakan yang ditulis bila run gagal: menulis gerakan tanpa run
	// induk akan meninggalkan hasil AI yang tidak bisa ditelusuri.
	if len(repo.aiMovements) != 0 {
		t.Fatalf("gerakan AI ditulis padahal run gagal: %d", len(repo.aiMovements))
	}
}

func TestSimpanPotretPenilaianBlokRusakMenggagalkan(t *testing.T) {
	repo := &workerRepo{nextID: "run-1"}
	svc := NewService(repo, nil, noTx{})

	// Blok ada, bukan penolakan engine, tetapi tidak bisa dipetakan.
	//
	// Perilaku yang diuji SEKARANG: kegagalan dicatat sebagai gagal_teknis dan
	// TIDAK menulis apa pun ke tabel penilaian, tetapi juga TIDAK membatalkan
	// penyimpanan segmentasi. Dulu galatnya dinaikkan sehingga job FAILED dan
	// 19 gerakan yang sudah divalidasi ikut hilang.
	err := svc.simpanPotretPenilaian(context.Background(), jobUji(),
		hasilAnalisis(t, []byte(`{"movements": "bukan array"}`)), "sha-video")
	if err != nil {
		t.Fatalf("blok rusak seharusnya dicatat, bukan menggagalkan simpan: %v", err)
	}
	if len(repo.assessmentStatus) != 1 || repo.assessmentStatus[0] != domain.AssessmentGagalTeknis {
		t.Fatalf("status penilaian = %v, mau [%s]", repo.assessmentStatus, domain.AssessmentGagalTeknis)
	}
	if len(repo.aiSummaries) != 0 {
		t.Fatal("blok rusak tidak boleh menghasilkan ringkasan penilaian")
	}
	if len(repo.runs) != 0 {
		t.Fatal("blok rusak tidak boleh menghasilkan run penilaian")
	}
}

func TestAssessmentModeHanyaBilaAdaSegmentasi(t *testing.T) {
	kasus := map[string]string{
		"":        "",
		"off":     "",
		"propose": "technical_quality",
		"manual":  "technical_quality",
	}
	for mode, mau := range kasus {
		if got := assessmentModeFor(mode); got != mau {
			t.Fatalf("segmentation %q -> assessment %q, mau %q", mode, got, mau)
		}
	}
}
