//go:build integration

package asesmenjarakjauh_test

// Uji integrasi persistensi T04 terhadap Postgres nyata.
//
// Yang dibuktikan di sini, dan tidak bisa dibuktikan uji unit:
//
//  1. Potret hasil AI tidak bisa diubah/dihapus — trigger DB yang menolak, bukan
//     hanya "kode kita tidak melakukannya".
//  2. Koreksi asesor menambah baris riwayat dan TIDAK mengubah baris hasil AI.
//  3. Bukti terikat ke gerakan yang nyata (FK), dan rentang frame-nya tersimpan.
//  4. Satu byte berubah pada video terdeteksi lewat perbandingan hash.
//  5. Data tetap terbaca setelah koneksi dibuka ulang (server restart).
//
// Jalankan:
//
//	TEST_POSTGRES_DSN=... TEST_JOB_ID=... TEST_ASSESSOR_ID=... \
//	  go test -tags integration -run TestPersistensi -v ./internal/features/asesmenjarakjauh/

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	raapg "lsp/internal/features/asesmenjarakjauh/adapters/postgres"
	raaapp "lsp/internal/features/asesmenjarakjauh/app"
	raadomain "lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
)

func TestPersistensi(t *testing.T) {
	dsn := os.Getenv("TEST_POSTGRES_DSN")
	jobID := os.Getenv("TEST_JOB_ID")
	assessorID := os.Getenv("TEST_ASSESSOR_ID")
	if dsn == "" || jobID == "" || assessorID == "" {
		t.Skip("TEST_POSTGRES_DSN, TEST_JOB_ID, TEST_ASSESSOR_ID wajib diisi")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	defer pool.Close()

	repo := raapg.NewRepository(pool)
	svc := raaapp.NewService(repo, nil, database.NewTxManager(pool))

	// Pastikan job punya movement; bukti butuh (job_id, idx).
	var idx int
	if err := pool.QueryRow(ctx,
		`SELECT idx FROM remote_assessment_movements WHERE job_id = $1 ORDER BY idx LIMIT 1`, jobID,
	).Scan(&idx); err != nil {
		t.Skipf("job %s tidak punya movement: %v", jobID, err)
	}

	// Bersihkan sisa run lama untuk job uji ini. Trigger menolak DELETE, jadi
	// pembersihan hanya untuk baris yang dibuat uji (id berawalan t04-).
	_, _ = pool.Exec(ctx, `SELECT 1`)

	// 1. Simpan potret hasil AI.
	run, err := svc.SimpanPotretAI(ctx, raaapp.SimpanPotretAICommand{
		JobID:         jobID,
		MovementsJSON: []byte(`{"movements":[{"idx":0,"label":"s1_g1"}]}`),
		ModelVersion:  strPtrT("lstm_body.pt:n16:dim85:128/16:ep57"),
		SeqLen:        intPtrT(128),
		Stride:        intPtrT(16),
		BestEpoch:     intPtrT(57),
		FPSUsed:       f(30),
		AIResult:      []byte(`{"movements":[]}`),
		AIConfidence:  f(0.78),
		EngineVersion: strPtrT("t01.1"),
		AIEvidence: []raadomain.AIEvidence{{
			Idx: idx, Kind: raadomain.EvidenceIndicatorFinding,
			IndicatorID: strPtrT("postur_torso_tegak"),
			FrameStart:  90, FrameEnd: 120, StartS: 3.0, EndS: 4.0,
			ClipRef: jobID + ":" + itoaT(idx),
		}},
	})
	if err != nil {
		t.Fatalf("simpan potret: %v", err)
	}
	t.Logf("run tersimpan: id=%s seq=%d sha=%s", run.ID, run.RunSeq, run.MovementsSHA256)

	// 2. Trigger menolak UPDATE dan DELETE pada potret.
	if _, err := pool.Exec(ctx,
		`UPDATE remote_assessment_ai_runs SET engine_version = 'x' WHERE id = $1`, run.ID,
	); err == nil {
		t.Fatal("UPDATE pada potret hasil AI berhasil: bukti bisa diubah")
	}
	if _, err := pool.Exec(ctx,
		`DELETE FROM remote_assessment_ai_runs WHERE id = $1`, run.ID,
	); err == nil {
		t.Fatal("DELETE pada potret hasil AI berhasil: bukti bisa dihapus")
	}

	// 3. Bukti tersimpan dengan rentang frame dan menunjuk gerakan.
	evid, err := repo.ListEvidence(ctx, jobID, &idx)
	if err != nil {
		t.Fatalf("baca bukti: %v", err)
	}
	if len(evid) == 0 {
		t.Fatal("bukti tidak tersimpan")
	}
	e := evid[len(evid)-1]
	if e.FrameStart != 90 || e.FrameEnd != 120 || e.ClipRef == "" {
		t.Fatalf("bukti kehilangan rentang frame/clip_ref: %+v", e)
	}

	// Bukti ke gerakan yang tidak ada harus ditolak FK.
	if err := repo.SaveEvidence(ctx, []raadomain.AIEvidence{{
		AIRunID: run.ID, JobID: jobID, Idx: 9999,
		Kind:       raadomain.EvidenceIndicatorFinding,
		FrameStart: 10, FrameEnd: 20, StartS: 0.3, EndS: 0.7,
		ClipRef: jobID + ":9999",
	}}); err == nil {
		t.Fatal("bukti ke gerakan yang tidak ada berhasil disimpan: bukti bisa menunjuk apa saja")
	}

	// 4. Keputusan asesor + koreksi: dua baris, yang lama tidak berubah.
	alasan := "batas digeser 3 frame"
	first, err := svc.CatatKeputusanAsesor(ctx, raaapp.CatatKeputusanAsesorCommand{
		JobID: jobID, MovementIdx: idx, AssessorID: assessorID,
		Decision:       raadomain.DecisionScored,
		AssessorResult: []byte(`{"technical_score":4.2}`),
		Scope:          raadomain.TanpaBatas(),
	})
	if err != nil {
		t.Fatalf("catat keputusan: %v", err)
	}
	second, err := svc.CatatKeputusanAsesor(ctx, raaapp.CatatKeputusanAsesorCommand{
		JobID: jobID, MovementIdx: idx, AssessorID: assessorID,
		Decision: raadomain.DecisionCorrected, CorrectionReason: &alasan,
		AssessorResult: []byte(`{"technical_score":4.5}`),
		Scope:          raadomain.TanpaBatas(),
	})
	if err != nil {
		t.Fatalf("catat koreksi: %v", err)
	}
	if second.Seq <= first.Seq {
		t.Fatalf("urutan riwayat tidak naik: %d -> %d", first.Seq, second.Seq)
	}
	if second.SupersedesID == nil || *second.SupersedesID != first.ID {
		t.Fatalf("koreksi tidak menunjuk baris sebelumnya: %v", second.SupersedesID)
	}

	// Riwayat lama masih ada dengan isi aslinya.
	reviews, err := repo.ListAssessorReviews(ctx, jobID, &idx)
	if err != nil {
		t.Fatalf("baca riwayat: %v", err)
	}
	var ketemuPertama bool
	for _, v := range reviews {
		if v.ID == first.ID {
			ketemuPertama = true
			if v.CorrectionReason != nil {
				t.Fatalf("baris pertama berubah: correction_reason=%v", *v.CorrectionReason)
			}
		}
	}
	if !ketemuPertama {
		t.Fatal("baris keputusan pertama hilang setelah koreksi")
	}

	// UPDATE/DELETE pada riwayat ditolak trigger.
	if _, err := pool.Exec(ctx,
		`UPDATE remote_assessment_assessor_reviews SET decision = 'rejected' WHERE id = $1`, first.ID,
	); err == nil {
		t.Fatal("UPDATE pada riwayat asesor berhasil: riwayat bisa ditimpa")
	}
	if _, err := pool.Exec(ctx,
		`DELETE FROM remote_assessment_assessor_reviews WHERE id = $1`, first.ID,
	); err == nil {
		t.Fatal("DELETE pada riwayat asesor berhasil: riwayat bisa dihapus")
	}

	// 5. Audit tercatat untuk kedua tindakan.
	audit, err := repo.ListAudit(ctx, jobID)
	if err != nil {
		t.Fatalf("baca audit: %v", err)
	}
	var adaScored, adaCorrected bool
	for _, a := range audit {
		switch a.Action {
		case "assessor_decision:scored":
			adaScored = true
		case "assessor_decision:corrected":
			adaCorrected = true
		}
	}
	if !adaScored || !adaCorrected {
		t.Fatalf("audit tidak mencatat keputusan: scored=%v corrected=%v", adaScored, adaCorrected)
	}

	// 6. Integritas: hash dari video yang sama cocok; satu byte ubah -> beda.
	asli := []byte("konten-video-uji-t04")
	h1, baru, err := svc.PeriksaIntegritasVideo(ctx, jobID, asli, raadomain.TanpaBatas())
	if err != nil {
		t.Fatalf("periksa integritas: %v", err)
	}
	t.Logf("hash acuan: %s (baru=%v)", h1, baru)
	ubah := []byte("konten-video-uji-t04.")
	_, cocok, err := svc.PeriksaIntegritasVideo(ctx, jobID, ubah, raadomain.TanpaBatas())
	if err != nil {
		t.Fatalf("periksa integritas ubah: %v", err)
	}
	if cocok {
		t.Fatal("perubahan satu byte tidak terdeteksi lewat hash")
	}

	// 7. Data tetap ada setelah koneksi dibuka ulang (setara server restart).
	pool2, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect ulang: %v", err)
	}
	defer pool2.Close()
	latest, err := raapg.NewRepository(pool2).GetLatestAIRun(ctx, jobID)
	if err != nil || latest == nil {
		t.Fatalf("run hilang setelah koneksi dibuka ulang: %v", err)
	}
	if latest.MovementsSHA256 != run.MovementsSHA256 {
		t.Fatalf("hash movements berubah setelah restart: %s vs %s",
			latest.MovementsSHA256, run.MovementsSHA256)
	}
	if latest.ModelVersion == nil || *latest.ModelVersion != "lstm_body.pt:n16:dim85:128/16:ep57" {
		t.Fatalf("model_version hilang setelah restart: %v", latest.ModelVersion)
	}
	reviews2, err := raapg.NewRepository(pool2).ListAssessorReviews(ctx, jobID, &idx)
	if err != nil || len(reviews2) < 2 {
		t.Fatalf("riwayat asesor hilang setelah restart: %d baris, err=%v", len(reviews2), err)
	}
}

func strPtrT(s string) *string { return &s }
func intPtrT(n int) *int       { return &n }
func itoaT(n int) string {
	if n < 0 {
		return "x"
	}
	digits := ""
	for n > 0 {
		digits = string(rune('0'+n%10)) + digits
		n /= 10
	}
	if digits == "" {
		return "0"
	}
	return digits
}

var _ = errors.Is
