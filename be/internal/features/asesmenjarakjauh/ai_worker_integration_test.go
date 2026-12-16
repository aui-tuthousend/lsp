//go:build integration

package asesmenjarakjauh_test

// Uji integrasi jalur worker -> SimpanPotretAI (T05) terhadap Postgres nyata.
//
// Yang dibuktikan, dan tidak bisa dibuktikan uji unit:
//
//  1. Baris hasil AI benar-benar TERTULIS ke tabel hasil AI (ai_runs, evidence,
//     ai_results, ai_indicators) dengan nilai dan provenance yang utuh.
//  2. Penilaian asesor TIDAK berubah sesudahnya -- dibandingkan baris demi
//     baris, bukan hanya "ScoreMovement tidak dipanggil". Skema punya trigger
//     immutabilitas pada ai_runs yang menolak UPDATE; di sini juga dipastikan
//     movements asesor tetap seperti sebelum penulisan.
//  3. Memproses ulang isi yang sama TIDAK menambah baris: satu-satunya cara
//     memastikan idempotensi nyata, karena constraint (job_id, run_seq) hanya
//     menolak duplikat nomor, bukan duplikat ISI.
//  4. Restart tidak menghilangkan hasil: run dibaca kembali lewat service baru
//     (koneksi baru), bukan dari variabel yang masih hidup di memori.
//
// Jalankan:
//
//	TEST_POSTGRES_DSN=... TEST_JOB_ID=... \
//	go test -tags integration -run TestWorkerSimpanPotretAI -v \
//	  ./internal/features/asesmenjarakjauh/

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	raapg "lsp/internal/features/asesmenjarakjauh/adapters/postgres"
	raaapp "lsp/internal/features/asesmenjarakjauh/app"
	raadomain "lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
)

// blokPenilaianPG membentuk blok assessment seperti keluaran engine, dengan
// movement_id yang benar-benar ada di rubrik job uji.
func blokPenilaianPG(t *testing.T, mvID, engineVersion string) []byte {
	t.Helper()
	return []byte(strings.ReplaceAll(`{
		"job_id": null,
		"engine_version": "ENGINE_VERSI_UJI",
		"movements": [{
			"idx": 0,
			"movement_id": "` + mvID + `",
			"ai_score": null,
			"coverage": 0.8,
			"status": "incomplete",
			"boundary_source": "proposed",
			"start_frame": 10,
			"end_frame": 40,
			"start_s": 0.33,
			"end_s": 1.33,
			"indicators": [{
				"indicator_id": "tinggi_loncatan",
				"nama": "Tinggi loncatan",
				"satuan": "meter",
				"status": "needs_improvement",
				"nilai": 0.45,
				"skor_0_1": 0.62,
				"toleransi": 0.15,
				"target": 0.0,
				"observability": 0.9,
				"n_frames_total": 30,
				"n_frames_observed": 27,
				"frame_start": 10,
				"frame_end": 40,
				"timestamp_start": 0.33,
				"timestamp_end": 1.33,
				"clip_ref": "clip-0-10-40.mp4"
			},{
				"indicator_id": "orientasi_tongkat",
				"nama": "Orientasi tongkat",
				"status": "unobservable",
				"nilai": null,
				"observability": 0.0,
				"alasan_unobservable": "landmark pergelangan tangan tidak terdeteksi pada 100% frame"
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
			"penolakan": ["tidak ada satu pun gerakan yang menghasilkan skor"]
		},
		"keputusan_akhir": false
	}`, "ENGINE_VERSI_UJI", engineVersion))
}

func TestWorkerSimpanPotretAI(t *testing.T) {
	dsn := os.Getenv("TEST_POSTGRES_DSN")
	jobID := os.Getenv("TEST_JOB_ID")
	if dsn == "" || jobID == "" {
		t.Skip("TEST_POSTGRES_DSN dan TEST_JOB_ID wajib diisi")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect postgres: %v", err)
	}
	defer pool.Close()

	repo := raapg.NewRepository(pool)
	svc := raaapp.NewService(repo, nil, database.NewTxManager(pool))

	// Keadaan asesor SEBELUM: dibandingkan lagi di akhir.
	type barisAsesor struct {
		techScore *float64
		scoredBy  *string
	}
	bacaAsesor := func() map[int]barisAsesor {
		rows, err := pool.Query(ctx, `
			SELECT idx, technical_score, scored_by
			FROM remote_assessment_movements WHERE job_id = $1 ORDER BY idx`, jobID)
		if err != nil {
			t.Fatalf("baca movements: %v", err)
		}
		defer rows.Close()
		out := map[int]barisAsesor{}
		for rows.Next() {
			var idx int
			var b barisAsesor
			if err := rows.Scan(&idx, &b.techScore, &b.scoredBy); err != nil {
				t.Fatalf("scan movements: %v", err)
			}
			out[idx] = b
		}
		return out
	}
	sebelum := bacaAsesor()
	if len(sebelum) == 0 {
		t.Skipf("job %s tidak punya movement; uji butuh job berisi data", jobID)
	}

	hitungRun := func() int {
		var n int
		if err := pool.QueryRow(ctx,
			`SELECT count(*) FROM remote_assessment_ai_runs WHERE job_id = $1`, jobID,
		).Scan(&n); err != nil {
			t.Fatalf("hitung run: %v", err)
		}
		return n
	}
	runAwal := hitungRun()
	t.Logf("run AI sebelum uji: %d", runAwal)

	// Label gerakan dari job nyata, bukan karangan: rubrik harus benar-benar ada.
	var label string
	if err := pool.QueryRow(ctx, `
		SELECT movement_id FROM remote_assessment_movements
		WHERE job_id = $1 AND movement_id IS NOT NULL
		ORDER BY idx LIMIT 1`, jobID).Scan(&label); err != nil {
		t.Skipf("job %s tidak punya movement_id: %v", jobID, err)
	}

	// Jalur worker memakai ProcessClaimedJob, yang butuh analyzer. Uji ini
	// memanggil penyimpan potretnya langsung -- itu bagian yang menghubungkan
	// worker ke penyimpanan, dan tidak butuh model 300 MB untuk diuji.
	// Nonce: setiap eksekusi uji memakai engine_version berbeda. Tanpa ini,
	// sisa run dari percobaan sebelumnya yang isinya identik membuat panggilan
	// PERTAMA sudah dianggap duplikat, sehingga uji tidak bisa membedakan
	// "idempoten" dari "tidak pernah menulis".
	// Panjang dipotong karena kolom engine_version hanya varchar(30):
	// "t01.1-uji-" (10) + 18 karakter masih muat, dan batas itu NYATA --
	// teruji gagal saat nonce terlalu panjang.
	nonce := time.Now().UTC().Format("060102-150405.000000")
	engineVersi := "t01.1-uji-" + nonce
	hasil := &raadomain.AnalyzeResult{
		MovementsJSON:  []byte(`{"movements":[{"movement_id":"` + label + `"}]}`),
		ModelVersion:   "lstm_body-uji",
		SeqLen:         128,
		Stride:         16,
		FPS:            30,
		AssessmentJSON: blokPenilaianPG(t, label, engineVersi),
	}
	job := raadomain.Job{
		ID:               jobID,
		DeclaredSeries:   raadomain.SeriesFromMovementLabel(label),
		SegmentationMode: "propose",
	}

	// Dipanggil lewat metode publik service: ini jalur yang sama dengan worker.
	// Hash video harus 64 hex huruf kecil: domain menolak nilai lain, dan itu
	// perilaku yang benar -- hash yang bentuknya salah tidak membuktikan apa pun.
	shaUji := strings.Repeat("ab", 32)
	simpan := func() error {
		return svc.SimpanPotretPenilaianDariWorker(ctx, job, hasil, shaUji)
	}
	if err := simpan(); err != nil {
		t.Fatalf("simpan potret gagal: %v", err)
	}

	setelah := hitungRun()
	if setelah != runAwal+1 {
		t.Fatalf("run AI sesudah = %d, mau %d (satu run baru)", setelah, runAwal+1)
	}

	// Idempotensi: isi yang sama TIDAK boleh menambah run.
	if err := simpan(); err != nil {
		t.Fatalf("simpan ulang gagal: %v", err)
	}
	if n := hitungRun(); n != setelah {
		t.Fatalf("run AI = %d setelah simpan ulang, mau %d (tidak boleh menduplikasi)", n, setelah)
	}

	// Penilaian asesor tidak berubah satu baris pun.
	sesudah := bacaAsesor()
	if len(sesudah) != len(sebelum) {
		t.Fatalf("jumlah movement berubah: %d -> %d", len(sebelum), len(sesudah))
	}
	for idx, b := range sebelum {
		c := sesudah[idx]
		if (b.techScore == nil) != (c.techScore == nil) {
			t.Fatalf("idx %d: technical_score berubah kepemilikan", idx)
		}
		if b.techScore != nil && c.techScore != nil && *b.techScore != *c.techScore {
			t.Fatalf("idx %d: technical_score %v -> %v (penilaian asesor tersentuh)",
				idx, *b.techScore, *c.techScore)
		}
		if (b.scoredBy == nil) != (c.scoredBy == nil) {
			t.Fatalf("idx %d: scored_by berubah", idx)
		}
	}

	// Potret bisa dibaca kembali dari koneksi BARU: setara restart proses.
	pool2, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect postgres (baru): %v", err)
	}
	defer pool2.Close()
	svc2 := raaapp.NewService(raapg.NewRepository(pool2), nil, database.NewTxManager(pool2))

	run, err := svc2.GetLatestAIRunPublik(ctx, jobID)
	if err != nil {
		t.Fatalf("baca run terakhir: %v", err)
	}
	if run == nil {
		t.Fatal("run hilang setelah koneksi baru: hasil tidak persisten")
	}
	if run.EngineVersion == nil || *run.EngineVersion == "" {
		t.Fatal("engine_version kosong pada run tersimpan")
	}
	if len(run.AIResult) == 0 {
		t.Fatal("AIResult kosong: potret penilaian tidak tersimpan")
	}
	if run.RubricVersion == nil || *run.RubricVersion != 1 {
		t.Fatalf("rubric_version = %v, mau 1", run.RubricVersion)
	}
	t.Logf("run tersimpan: id=%s seq=%d engine=%s movements_sha=%s",
		run.ID, run.RunSeq, *run.EngineVersion, run.MovementsSHA256[:12])

	// Bukti tersimpan dan menunjuk run ini.
	var nBukti int
	if err := pool2.QueryRow(ctx,
		`SELECT count(*) FROM remote_assessment_ai_evidence WHERE ai_run_id = $1`,
		run.ID).Scan(&nBukti); err != nil {
		t.Fatalf("hitung bukti: %v", err)
	}
	if nBukti == 0 {
		t.Fatal("bukti tidak tersimpan: temuan tanpa bukti tidak bisa diperiksa")
	}
	t.Logf("bukti tersimpan: %d baris", nBukti)

	// Indikator unobservable tetap NULL DENGAN alasan di DB.
	var nilaiPtr *float64
	var alasan *string
	if err := pool2.QueryRow(ctx, `
		SELECT i.nilai, i.alasan_unobservable
		FROM remote_assessment_ai_indicators i
		JOIN remote_assessment_ai_results r ON r.id = i.ai_result_id
		WHERE r.job_id = $1 AND i.indicator_id = 'orientasi_tongkat'
		ORDER BY r.updated_at DESC LIMIT 1`, jobID).Scan(&nilaiPtr, &alasan); err != nil {
		t.Fatalf("baca indikator unobservable: %v", err)
	}
	if nilaiPtr != nil {
		t.Fatalf("nilai unobservable = %v, mau NULL", *nilaiPtr)
	}
	if alasan == nil || *alasan == "" {
		t.Fatal("alasan_unobservable kosong di DB")
	}
}
