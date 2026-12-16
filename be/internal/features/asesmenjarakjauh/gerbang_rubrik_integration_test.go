//go:build integration

package asesmenjarakjauh_test

// Uji integrasi gerbang rubrik jalur worker terhadap Postgres nyata (T17).
//
// Uji unit membuktikan gerbang menolak di memori. Di sini yang dibuktikan
// adalah klaim yang hanya bisa diuji dengan database sungguhan:
//
//  1. Status rubrik yang TERSIMPAN berasal dari tabel remote_assessment_rubrics,
//     bukan dari payload engine -- dibaca ulang dari kolom, bukan dari variabel.
//  2. Skor yang dikirim engine benar-benar NULL di tabel hasil AI setelah
//     disimpan, sementara nilai observasi tetap ada.
//  3. Constraint dan trigger DB memang menolak baris yang mencoba menerbitkan
//     skor turunan AI tanpa dasar -- bukan hanya kode Go yang menolak.
//  4. Kosakata 21 indikator AI dan kriteria rubrik LSP benar-benar tidak
//     beririsan di database, bukan hanya di daftar yang ditulis tangan di uji.
//
// Jalankan:
//
//	TEST_POSTGRES_DSN=... TEST_JOB_ID=... \
//	go test -tags integration -run TestGerbangRubrik -v \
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

// blokBerskorPG membentuk blok assessment yang membawa skor lengkap, seperti
// engine yang menghitung dengan rubrik Alumada yang disahkan instruktur.
func blokBerskorPG(mvID, engineVersion string) []byte {
	return []byte(`{
		"job_id": null,
		"engine_version": "` + engineVersion + `",
		"movements": [{
			"idx": 0,
			"movement_id": "` + mvID + `",
			"ai_score": 3.5,
			"coverage": 0.9,
			"status": "completed",
			"boundary_source": "verified",
			"start_frame": 10,
			"end_frame": 40,
			"start_s": 0.33,
			"end_s": 1.33,
			"indicators": [{
				"indicator_id": "tinggi_loncatan",
				"nama": "Tinggi loncatan",
				"satuan": "meter",
				"status": "compliant",
				"nilai": 0.45,
				"skor_0_1": 0.92,
				"bobot_rubrik": 0.25,
				"observability": 0.95,
				"n_frames_total": 30,
				"n_frames_observed": 29,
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
			"status": "completed",
			"ai_technical_score": 3.5,
			"coverage": 0.9,
			"assessment_confidence": 0.8,
			"coverage_minimum": 0.65,
			"penolakan": []
		},
		"keputusan_akhir": false
	}`)
}

func TestGerbangRubrikWorkerPostgres(t *testing.T) {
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

	// Label gerakan dari job nyata.
	var label string
	if err := pool.QueryRow(ctx, `
		SELECT movement_id FROM remote_assessment_movements
		WHERE job_id = $1 AND movement_id IS NOT NULL
		ORDER BY idx LIMIT 1`, jobID).Scan(&label); err != nil {
		t.Skipf("job %s tidak punya movement_id: %v", jobID, err)
	}
	series := raadomain.SeriesFromMovementLabel(label)

	// Kolom rubrik LSP yang akan dibandingkan, dicatat SEBELUM uji.
	var statusDB *string
	var idDB *string
	err = pool.QueryRow(ctx, `
		SELECT id, status_pengesahan FROM remote_assessment_rubrics
		WHERE series_code = $1 AND movement_label = $2 AND is_active = true`,
		series, label).Scan(&idDB, &statusDB)
	adaRubrik := err == nil
	if err != nil && !strings.Contains(err.Error(), "no rows") {
		t.Fatalf("baca rubrik LSP: %v", err)
	}
	if adaRubrik {
		t.Logf("rubrik LSP: id=%v status=%v", *idDB, *statusDB)
	} else {
		t.Logf("rubrik LSP untuk %s/%s: TIDAK ADA", series, label)
	}

	svc := raaapp.NewService(raapg.NewRepository(pool), nil, database.NewTxManager(pool))

	nonce := time.Now().UTC().Format("060102-150405.000000")
	hasil := &raadomain.AnalyzeResult{
		MovementsJSON:  []byte(`{"movements":[{"movement_id":"` + label + `"}]}`),
		ModelVersion:   "lstm_body-t17",
		SeqLen:         128,
		Stride:         16,
		FPS:            30,
		AssessmentJSON: blokBerskorPG(label, "t17-uji-"+nonce),
	}
	job := raadomain.Job{
		ID:               jobID,
		DeclaredSeries:   series,
		SegmentationMode: "propose",
	}
	if err := svc.SimpanPotretPenilaianDariWorker(ctx, job, hasil, strings.Repeat("cd", 32)); err != nil {
		t.Fatalf("simpan potret gagal: %v", err)
	}

	run, err := svc.GetLatestAIRunPublik(ctx, jobID)
	if err != nil {
		t.Fatalf("baca run terakhir: %v", err)
	}
	if run == nil {
		t.Fatal("run tidak tersimpan")
	}

	// 1. Status rubrik tersimpan = fakta DB LSP, bukan payload engine.
	if run.IndicatorMapStatus != raadomain.MapBelumDipetakan {
		t.Fatalf("indicator_map_status = %q, mau %q",
			run.IndicatorMapStatus, raadomain.MapBelumDipetakan)
	}
	if adaRubrik {
		if run.LSPRubricStatus == nil {
			t.Fatal("lsp_rubric_status NULL padahal rubrik LSP ada")
		}
		if *run.LSPRubricStatus != *statusDB {
			t.Fatalf("lsp_rubric_status = %q, mau %q (dari DB LSP)",
				*run.LSPRubricStatus, *statusDB)
		}
		if run.LSPRubricID == nil || *run.LSPRubricID != *idDB {
			t.Fatalf("lsp_rubric_id = %v, mau %v", run.LSPRubricID, *idDB)
		}
	} else if run.LSPRubricStatus != nil {
		t.Fatalf("lsp_rubric_status = %q padahal tidak ada rubrik", *run.LSPRubricStatus)
	}
	// Provenance engine tetap tersimpan dan TERPISAH.
	if run.RubricStatus == nil || *run.RubricStatus != "disahkan_instruktur" {
		t.Fatalf("provenance engine hilang: %v", run.RubricStatus)
	}
	if run.LSPRubricStatus != nil && *run.RubricStatus == *run.LSPRubricStatus {
		t.Fatalf("status engine == status LSP (%q): pemisahan gagal", *run.RubricStatus)
	}

	// 2. Skor NULL di tabel hasil AI; observasi tetap ada.
	var aiScore *float64
	if err := pool.QueryRow(ctx,
		`SELECT ai_score FROM remote_assessment_ai_results WHERE job_id = $1 AND idx = 0`,
		jobID).Scan(&aiScore); err != nil {
		t.Fatalf("baca ai_results: %v", err)
	}
	if aiScore != nil {
		t.Fatalf("ai_score = %v di DB, mau NULL", *aiScore)
	}
	var skor01 *float64
	var nilai *float64
	if err := pool.QueryRow(ctx, `
		SELECT i.skor_0_1, i.nilai
		FROM remote_assessment_ai_indicators i
		JOIN remote_assessment_ai_results r ON r.id = i.ai_result_id
		WHERE r.job_id = $1 AND i.indicator_id = 'tinggi_loncatan'
		ORDER BY r.updated_at DESC LIMIT 1`, jobID).Scan(&skor01, &nilai); err != nil {
		t.Fatalf("baca indikator: %v", err)
	}
	if skor01 == nil {
		t.Fatal("skor_0_1 hilang: itu pengukuran indikator (0..1), bukan skor rubrik")
	}
	if nilai == nil {
		t.Fatal("nilai observasi ikut hilang: pengukuran tidak boleh tercabut")
	}
	t.Logf("observasi tetap: nilai=%.2f, skor_0_1=%.2f, skor rubrik=NULL",
		*nilai, *skor01)

	var tech *float64
	if err := pool.QueryRow(ctx,
		`SELECT ai_technical_score FROM remote_assessment_ai_summaries WHERE job_id = $1`,
		jobID).Scan(&tech); err != nil {
		t.Fatalf("baca ringkasan: %v", err)
	}
	if tech != nil {
		t.Fatalf("ai_technical_score = %v di DB, mau NULL", *tech)
	}

	// 3. Trigger DB menolak skor turunan AI tanpa rujukan run.
	_, err = pool.Exec(ctx, `
		UPDATE remote_assessment_movements
		SET ai_derived = true, technical_score = 3.5
		WHERE job_id = $1 AND idx = 0`, jobID)
	if err == nil {
		t.Fatal("DB menerima baris ai_derived tanpa ai_source_run_id")
	}
	if !strings.Contains(err.Error(), "ai_source_run_id") {
		t.Fatalf("pesan galat tidak menyebut ai_source_run_id: %v", err)
	}
	t.Logf("trigger menolak: %v", err)

	// Bersihkan bila percobaan mengubah baris (seharusnya tidak).
	_, _ = pool.Exec(ctx, `
		UPDATE remote_assessment_movements
		SET ai_derived = false, ai_source_run_id = NULL
		WHERE job_id = $1 AND idx = 0`, jobID)

	// 4. Kosakata dua sistem tidak beririsan, diukur dari database.
	var irisan int
	if err := pool.QueryRow(ctx, `
		SELECT count(*) FROM (
			SELECT indicator_id FROM remote_assessment_ai_indicator_vocab
			INTERSECT
			SELECT jsonb_array_elements(indicators)->>'criterion'
			FROM remote_assessment_rubrics
		) x`).Scan(&irisan); err != nil {
		t.Fatalf("hitung irisan: %v", err)
	}
	if irisan != 0 {
		t.Fatalf("kosakata AI dan kriteria LSP beririsan di %d id: "+
			"pemetaan otomatis berdasarkan nama akan menggoda di sini", irisan)
	}
	var nAI, nKriteria int
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM remote_assessment_ai_indicator_vocab`).Scan(&nAI)
	// Distinct dihitung lewat subquery: set-returning function di dalam agregat
	// mengembalikan 0 di Postgres (ia dievaluasi per baris, bukan per himpunan),
	// dan angka 0 itu akan terbaca sebagai "tidak ada kriteria" -- laporan yang
	// tampak masuk akal tetapi salah.
	if err := pool.QueryRow(ctx, `
		SELECT count(*) FROM (
			SELECT DISTINCT jsonb_array_elements(indicators)->>'criterion'
			FROM remote_assessment_rubrics
		) k`).Scan(&nKriteria); err != nil {
		t.Fatalf("hitung kriteria LSP: %v", err)
	}
	if nAI == 0 {
		t.Fatal("kosakata indikator AI kosong: migrasi 0008 belum dijalankan")
	}
	if nKriteria == 0 {
		t.Fatal("kriteria rubrik LSP kosong: rubrik belum di-seed")
	}
	t.Logf("kosakata: %d indikator AI vs %d kriteria LSP, irisan %d", nAI, nKriteria, irisan)
}
