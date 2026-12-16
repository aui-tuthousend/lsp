//go:build integration

// T20: uji integrasi pemisahan status segmentasi dari status penilaian.
//
// Tiga jenis kegagalan yang WAJIB dibedakan, diuji terhadap Postgres nyata
// (bukan fake): rubrik draf, indikator tanpa target, dan kegagalan teknis
// engine. Semuanya memakai jalur produksi -- CreateJob, ClaimPendingJob,
// ProcessClaimedJob -- supaya yang diuji adalah kode yang benar-benar berjalan.
//
// Jalankan:
//
//	TEST_POSTGRES_DSN=$(docker exec lsp-api printenv POSTGRES_DSN) \
//	TEST_ALUMADA_URL=http://127.0.0.1:8081 \
//	TEST_APPLICATION_ID=... TEST_USER_ID=... \
//	go test -tags integration -run TestT20 -v ./internal/features/asesmenjarakjauh/
package asesmenjarakjauh_test

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	alumadaadapter "lsp/internal/features/asesmenjarakjauh/adapters/alumada"
	raapg "lsp/internal/features/asesmenjarakjauh/adapters/postgres"
	raaapp "lsp/internal/features/asesmenjarakjauh/app"
	raadomain "lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
)

// t20Env menyiapkan service + pool, melewati uji bila env belum diisi.
func t20Env(t *testing.T) (*raaapp.Service, *pgxpool.Pool, context.Context) {
	t.Helper()
	dsn := os.Getenv("TEST_POSTGRES_DSN")
	alumadaURL := os.Getenv("TEST_ALUMADA_URL")
	if dsn == "" || alumadaURL == "" {
		t.Skip("TEST_POSTGRES_DSN dan TEST_ALUMADA_URL wajib diisi")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	t.Cleanup(cancel)

	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect postgres: %v", err)
	}
	t.Cleanup(pool.Close)

	repo := raapg.NewRepository(pool)
	svc := raaapp.NewService(repo, alumadaadapter.NewClient(alumadaURL, ""), database.NewTxManager(pool))
	return svc, pool, ctx
}

// bacaStatusPenilaian membaca kolom yang diperkenalkan T20.
func bacaStatusPenilaian(t *testing.T, ctx context.Context, pool *pgxpool.Pool, jobID string) (status, alasan string, jobStatus string) {
	t.Helper()
	var st, al *string
	err := pool.QueryRow(ctx, `
		SELECT assessment_status, assessment_error, status::text
		FROM remote_assessment_jobs WHERE id = $1`, jobID).Scan(&st, &al, &jobStatus)
	if err != nil {
		t.Fatalf("baca status penilaian: %v", err)
	}
	if st != nil {
		status = *st
	}
	if al != nil {
		alasan = *al
	}
	return status, alasan, jobStatus
}

// TestT20RubrikDrafTidakMembuangSegmentasi adalah inti acceptance criteria:
// rubrik yang belum disahkan membuat PENILAIAN ditolak, tetapi segmentasi dan
// observasi tetap tersimpan dan job tetap DONE.
//
// Sebelum perbaikan ini, sidecar membalas 422 dan klien memperlakukannya
// sebagai kegagalan fatal: 19 gerakan hilang dan job FAILED.
func TestT20RubrikDrafTidakMembuangSegmentasi(t *testing.T) {
	svc, pool, ctx := t20Env(t)
	appID := os.Getenv("TEST_APPLICATION_ID")
	userID := os.Getenv("TEST_USER_ID")
	if appID == "" || userID == "" {
		t.Skip("TEST_APPLICATION_ID dan TEST_USER_ID wajib diisi")
	}

	// seri2 rubriknya draf + tanpa target -> engine menolak menilai.
	job, err := svc.CreateJob(ctx, raaapp.CreateJobCommand{
		ApplicationID:    appID,
		UserID:           userID,
		ObjectKey:        "uploads/video/Qq4yaJ7TgyGZBYduXSbk86/2026/12/SzYgDfdFRPwobcB2kHqFiM.mp4",
		DeclaredSeries:   "seri2",
		SegmentationMode: "propose",
	})
	if err != nil {
		t.Fatalf("create job: %v", err)
	}
	claimed, err := svc.ClaimPendingJob(ctx)
	if err != nil || claimed == nil || claimed.ID != job.ID {
		t.Fatalf("claim: %v (job=%v)", err, claimed)
	}

	videoPath := os.Getenv("TEST_VIDEO")
	if videoPath == "" {
		t.Skip("TEST_VIDEO wajib diisi untuk menjalankan analisis nyata")
	}
	videoBytes, err := os.ReadFile(videoPath)
	if err != nil {
		t.Fatalf("read video: %v", err)
	}

	err = svc.ProcessClaimedJob(ctx, job, videoBytes, nil)
	if err != nil {
		t.Fatalf("job harus selesai walau rubrik menolak, dapat: %v", err)
	}

	status, alasan, jobStatus := bacaStatusPenilaian(t, ctx, pool, job.ID)
	if jobStatus != "DONE" {
		t.Errorf("status job = %q, mau DONE: penolakan rubrik bukan kegagalan analisis", jobStatus)
	}
	if status != raadomain.AssessmentDitolak {
		t.Errorf("assessment_status = %q, mau %q", status, raadomain.AssessmentDitolak)
	}
	if alasan == "" {
		t.Error("penolakan tanpa alasan: tidak bisa ditindaklanjuti")
	}

	// Yang paling penting: segmentasi TIDAK hilang.
	var nMov int
	if err := pool.QueryRow(ctx,
		`SELECT count(*) FROM remote_assessment_movements WHERE job_id = $1`, job.ID).Scan(&nMov); err != nil {
		t.Fatalf("hitung movements: %v", err)
	}
	if nMov == 0 {
		t.Fatal("segmentasi hilang padahal analisisnya berhasil")
	}
	t.Logf("job %s: %d gerakan tersimpan, assessment_status=%s (%s)", job.ID, nMov, status, alasan)

	// Dan tidak ada satu pun skor rubrik yang terbit.
	var nScored int
	if err := pool.QueryRow(ctx, `
		SELECT count(*) FROM remote_assessment_movements
		WHERE job_id = $1 AND technical_score IS NOT NULL`, job.ID).Scan(&nScored); err != nil {
		t.Fatalf("hitung skor: %v", err)
	}
	if nScored != 0 {
		t.Fatalf("%d gerakan punya technical_score padahal rubrik belum sah", nScored)
	}
}

// TestT20KegagalanTeknisTetapGagal memastikan perbaikan ini TIDAK melunakkan
// penanganan kegagalan nyata: analyzer yang tidak bisa dihubungi harus tetap
// menghasilkan job FAILED dengan status gagal_teknis, bukan "ditolak".
func TestT20KegagalanTeknisTetapGagal(t *testing.T) {
	dsn := os.Getenv("TEST_POSTGRES_DSN")
	if dsn == "" {
		t.Skip("TEST_POSTGRES_DSN wajib diisi")
	}
	appID := os.Getenv("TEST_APPLICATION_ID")
	userID := os.Getenv("TEST_USER_ID")
	if appID == "" || userID == "" {
		t.Skip("TEST_APPLICATION_ID dan TEST_USER_ID wajib diisi")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect postgres: %v", err)
	}
	defer pool.Close()

	// Port yang tidak ada: kegagalan transport, bukan penolakan engine.
	repo := raapg.NewRepository(pool)
	svc := raaapp.NewService(repo,
		alumadaadapter.NewClient("http://127.0.0.1:1", ""),
		database.NewTxManager(pool))

	job, err := svc.CreateJob(ctx, raaapp.CreateJobCommand{
		ApplicationID:    appID,
		UserID:           userID,
		ObjectKey:        "uploads/video/Qq4yaJ7TgyGZBYduXSbk86/2026/12/3waHwsfBKowD8o2A9Vnnvx.mp4",
		DeclaredSeries:   "seri4",
		SegmentationMode: "propose",
	})
	if err != nil {
		t.Fatalf("create job: %v", err)
	}
	if _, err := svc.ClaimPendingJob(ctx); err != nil {
		t.Fatalf("claim: %v", err)
	}

	videoPath := os.Getenv("TEST_VIDEO")
	if videoPath == "" {
		t.Skip("TEST_VIDEO wajib diisi")
	}
	videoBytes, err := os.ReadFile(videoPath)
	if err != nil {
		t.Fatalf("read video: %v", err)
	}

	err = svc.ProcessClaimedJob(ctx, job, videoBytes, nil)
	if err == nil {
		t.Fatal("analyzer tidak tersedia seharusnya menggagalkan job")
	}

	status, _, jobStatus := bacaStatusPenilaian(t, ctx, pool, job.ID)
	if jobStatus != "FAILED" {
		t.Errorf("status job = %q, mau FAILED untuk kegagalan teknis", jobStatus)
	}
	if status != raadomain.AssessmentGagalTeknis {
		t.Errorf("assessment_status = %q, mau %q -- kegagalan teknis tidak boleh "+
			"terbaca sebagai penolakan rubrik", status, raadomain.AssessmentGagalTeknis)
	}
}
