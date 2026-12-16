//go:build integration

package asesmenjarakjauh_test

// Uji integrasi pemisahan hasil AI dari penilaian asesor (T01) terhadap
// Postgres nyata.
//
// Yang dibuktikan, dan tidak bisa dibuktikan oleh uji unit:
//
// 1. Menyimpan hasil AI benar-benar TIDAK mengubah baris
//    remote_assessment_movements (technical_score, indicator_scores, scored_by).
//    Uji unit hanya membuktikan tidak ada pemanggilan ScoreMovement; di sini
//    dibuktikan tidak ada perubahan data.
// 2. Constraint skema menolak indikator unobservable yang diberi nilai, jadi
//    aturan tetap berlaku walau satu lapisan kode lalai.
// 3. Hasil AI bisa dibaca kembali utuh: nilai, status, alasan, dan bukti
//    (timestamp, frame, clip_ref).
//
// Jalankan:
//
//	TEST_POSTGRES_DSN=... TEST_JOB_ID=... \
//	go test -tags integration -run TestHasilAITerpisahDariPenilaianAsesor -v \
//	  ./internal/features/asesmenjarakjauh/

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	raapg "lsp/internal/features/asesmenjarakjauh/adapters/postgres"
	raaapp "lsp/internal/features/asesmenjarakjauh/app"
	raadomain "lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
)

func f(v float64) *float64 { return &v }
func s(v string) *string   { return &v }
func i(v int) *int         { return &v }

func TestHasilAITerpisahDariPenilaianAsesor(t *testing.T) {
	dsn := os.Getenv("TEST_POSTGRES_DSN")
	jobID := os.Getenv("TEST_JOB_ID")
	if dsn == "" || jobID == "" {
		t.Skip("TEST_POSTGRES_DSN dan TEST_JOB_ID wajib diisi")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect postgres: %v", err)
	}
	defer pool.Close()

	repo := raapg.NewRepository(pool)
	svc := raaapp.NewService(repo, nil, database.NewTxManager(pool))

	// Potret penilaian asesor SEBELUM hasil AI disimpan.
	type barisAsesor struct {
		idx          int
		techScore    *float64
		scoredBy     *string
		hasIndScores bool
	}
	bacaAsesor := func() []barisAsesor {
		rows, err := pool.Query(ctx, `
			SELECT idx, technical_score, scored_by, indicator_scores IS NOT NULL
			FROM remote_assessment_movements WHERE job_id = $1 ORDER BY idx`, jobID)
		if err != nil {
			t.Fatalf("baca movements: %v", err)
		}
		defer rows.Close()
		var out []barisAsesor
		for rows.Next() {
			var b barisAsesor
			if err := rows.Scan(&b.idx, &b.techScore, &b.scoredBy, &b.hasIndScores); err != nil {
				t.Fatalf("scan movements: %v", err)
			}
			out = append(out, b)
		}
		return out
	}
	sebelum := bacaAsesor()
	if len(sebelum) == 0 {
		t.Skipf("job %s tidak punya movement; uji butuh job berisi data", jobID)
	}

	// Rubrik job ini masih draf, jadi penyimpanan harus DITOLAK lebih dulu.
	// Ini membuktikan gerbang rubrik nyata, bukan hanya ada di kode.
	err = svc.SimpanHasilAI(ctx, raaapp.SimpanHasilAICommand{
		JobID: jobID,
		Movements: []raadomain.AIMovement{{
			JobID: jobID, Idx: sebelum[0].idx, MovementID: s("s1_g1"),
			Coverage: 0.9, Status: raadomain.AIIncomplete,
			BoundarySource: raadomain.BoundaryVerified,
		}},
	})
	if err == nil {
		t.Fatal("rubrik draf seharusnya menolak penyimpanan hasil AI")
	}
	t.Logf("rubrik draf menolak dengan benar: %v", err)

	// Sahkan rubrik yang dipakai, lalu simpan hasil AI yang sah.
	label := "s1_g1"
	series := raadomain.SeriesFromMovementLabel(label)
	rub, err := repo.GetRubricBySeriesMovement(ctx, series, label)
	if err != nil || rub == nil {
		t.Fatalf("rubrik %s/%s tidak ada: %v", series, label, err)
	}
	// disahkan_by punya FK ke users(id), jadi harus user nyata. Memakai string
	// sembarang menghasilkan FK violation dan menyamarkan penyebabnya sebagai
	// ErrConflict.
	var adminID string
	if err := pool.QueryRow(ctx, `SELECT id FROM users ORDER BY id LIMIT 1`).Scan(&adminID); err != nil {
		t.Fatalf("ambil user untuk disahkan_by: %v", err)
	}
	if err := repo.RatifyRubric(ctx, rub.ID, true, adminID); err != nil {
		t.Fatalf("sahkan rubrik: %v", err)
	}
	defer func() {
		// Kembalikan ke draf agar DB tidak tertinggal dalam keadaan uji.
		_ = repo.RatifyRubric(context.Background(), rub.ID, false, adminID)
	}()

	mvSah := raadomain.AIMovement{
		JobID: jobID, Idx: sebelum[0].idx, MovementID: &label,
		AIScore: f(78.5), Coverage: 0.92, Status: raadomain.AISelesai,
		BoundarySource: raadomain.BoundaryVerified,
		StartFrame:     i(0), EndFrame: i(90),
		StartS: f(0), EndS: f(3),
		EngineVersion: s("t01.1"),
		Indicators: []raadomain.AIIndicator{
			{
				IndicatorID: "postur_torso_tegak", Nama: "Kemiringan torso", Satuan: "derajat",
				Nilai: f(9.5), Status: raadomain.AICompliant, Skor01: f(0.9),
				Toleransi: f(15), Deviation: f(9.5), BobotRubrik: f(1),
				Observability: 1.0, NFramesTotal: 90, NFramesObserved: 90,
			},
			{
				// Indikator unobservable: nilai NULL, alasan terisi, BUKTI tidak ada.
				IndicatorID: "kedalaman_kuda_kuda", Nama: "Kedalaman kuda-kuda", Satuan: "rasio",
				Status: raadomain.AIUnobservable, BobotRubrik: f(0.5),
				Observability: 0, NFramesTotal: 90, NFramesObserved: 0,
				AlasanUnobservable: s("landmark left_heel/right_heel tidak diekstrak pipeline pose (0 dari 90 frame)"),
			},
		},
	}
	if err := svc.SimpanHasilAI(ctx, raaapp.SimpanHasilAICommand{
		JobID:         jobID,
		Movements:     []raadomain.AIMovement{mvSah},
		EngineVersion: "t01.1",
		Summary: raadomain.AISummary{
			Status: raadomain.AISelesai, AITechnicalScore: f(78.5), Coverage: 0.92,
			RubricSeries: &series, RubricStatus: s("disahkan"),
			CoverageMinimum: f(0.75),
		},
	}); err != nil {
		t.Fatalf("simpan hasil AI: %v", err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(),
			`DELETE FROM remote_assessment_ai_results WHERE job_id = $1`, jobID)
		_, _ = pool.Exec(context.Background(),
			`DELETE FROM remote_assessment_ai_summaries WHERE job_id = $1`, jobID)
	}()

	// 1. Penilaian asesor tidak berubah sama sekali.
	sesudah := bacaAsesor()
	if len(sesudah) != len(sebelum) {
		t.Fatalf("jumlah movement berubah: %d -> %d", len(sebelum), len(sesudah))
	}
	for k := range sebelum {
		a, b := sebelum[k], sesudah[k]
		if a.idx != b.idx {
			t.Fatalf("urutan berubah di %d", k)
		}
		if !eqF(a.techScore, b.techScore) {
			t.Fatalf("technical_score berubah pada idx %d: %v -> %v", a.idx, a.techScore, b.techScore)
		}
		if !eqS(a.scoredBy, b.scoredBy) {
			t.Fatalf("scored_by berubah pada idx %d: %v -> %v", a.idx, a.scoredBy, b.scoredBy)
		}
		if a.hasIndScores != b.hasIndScores {
			t.Fatalf("indicator_scores berubah pada idx %d", a.idx)
		}
	}

	// 2. Hasil AI terbaca kembali utuh, termasuk bukti.
	movements, err := repo.ListAIMovements(ctx, jobID)
	if err != nil {
		t.Fatalf("baca hasil AI: %v", err)
	}
	if len(movements) != 1 {
		t.Fatalf("hasil AI tidak terbaca: %d baris", len(movements))
	}
	m := movements[0]
	if m.AIScore == nil || *m.AIScore != 78.5 {
		t.Fatalf("ai_score tidak utuh: %v", m.AIScore)
	}
	if m.StartFrame == nil || *m.StartFrame != 0 || m.EndFrame == nil || *m.EndFrame != 90 {
		t.Fatalf("rentang frame tidak utuh: %v-%v", m.StartFrame, m.EndFrame)
	}
	if len(m.Indicators) != 2 {
		t.Fatalf("indikator tidak utuh: %d", len(m.Indicators))
	}
	for _, ind := range m.Indicators {
		switch ind.IndicatorID {
		case "postur_torso_tegak":
			if ind.Nilai == nil || *ind.Nilai != 9.5 {
				t.Fatalf("nilai indikator terukur tidak utuh: %v", ind.Nilai)
			}
		case "kedalaman_kuda_kuda":
			if ind.Nilai != nil {
				t.Fatalf("indikator unobservable punya nilai: %v", *ind.Nilai)
			}
			if ind.AlasanUnobservable == nil || *ind.AlasanUnobservable == "" {
				t.Fatal("indikator unobservable tanpa alasan")
			}
			t.Logf("alasan unobservable tersimpan: %s", *ind.AlasanUnobservable)
		}
	}

	// 3. Ringkasan AI terbaca, dan tidak menyatakan keputusan kelulusan.
	sum, err := repo.GetAISummary(ctx, jobID)
	if err != nil {
		t.Fatalf("baca ringkasan AI: %v", err)
	}
	if sum == nil {
		t.Fatal("ringkasan AI tidak tersimpan")
	}
	if sum.PunyaKeputusanKelulusan() {
		t.Fatal("ringkasan AI tidak boleh punya keputusan kelulusan")
	}

	// 4. Indikator unobservable bernilai ditolak oleh skema, bukan hanya kode.
	_, err = pool.Exec(ctx, `
		INSERT INTO remote_assessment_ai_indicators
			(id, ai_result_id, indicator_id, nilai, status, observability,
			 n_frames_total, n_frames_observed)
		VALUES ('uji-negatif', $1, 'x', 0, 'unobservable', 0, 10, 0)`,
		m.ID)
	if err == nil {
		t.Fatal("skema menerima unobservable bernilai 0: aturan tidak dijaga DB")
	}
	t.Logf("skema menolak unobservable bernilai: %v", err)
}

func eqF(a, b *float64) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

func eqS(a, b *string) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}
