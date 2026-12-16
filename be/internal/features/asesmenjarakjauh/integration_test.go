//go:build integration

package asesmenjarakjauh_test

import (
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	alumadaadapter "lsp/internal/features/asesmenjarakjauh/adapters/alumada"
	raapg "lsp/internal/features/asesmenjarakjauh/adapters/postgres"
	raaapp "lsp/internal/features/asesmenjarakjauh/app"
	raadomain "lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
	"lsp/internal/platform/id"
)

// TestProcessClaimedJobEndToEnd menjalankan rantai lengkap terhadap Postgres
// nyata dan server Alumada nyata: klaim job -> analyzer -> validasi invariant
// -> simpan movements -> job DONE. Dilewati bila env tidak diisi.
//
// Jalankan:
//
//	TEST_POSTGRES_DSN=... TEST_ALUMADA_URL=http://127.0.0.1:8796 \
//	TEST_VIDEO=/path/video.mp4 TEST_APPLICATION_ID=... TEST_USER_ID=... \
//	go test -tags integration -run TestProcessClaimedJob -v ./internal/features/asesmenjarakjauh/
func TestProcessClaimedJobEndToEnd(t *testing.T) {
	dsn := os.Getenv("TEST_POSTGRES_DSN")
	alumadaURL := os.Getenv("TEST_ALUMADA_URL")
	videoPath := os.Getenv("TEST_VIDEO")
	applicationID := os.Getenv("TEST_APPLICATION_ID")
	userID := os.Getenv("TEST_USER_ID")
	if dsn == "" || alumadaURL == "" || videoPath == "" || applicationID == "" || userID == "" {
		t.Skip("TEST_POSTGRES_DSN / TEST_ALUMADA_URL / TEST_VIDEO / TEST_APPLICATION_ID / TEST_USER_ID wajib diisi")
	}

	videoBytes, err := os.ReadFile(videoPath)
	if err != nil {
		t.Fatalf("read video: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect postgres: %v", err)
	}
	defer pool.Close()

	repo := raapg.NewRepository(pool)
	tx := database.NewTxManager(pool)
	analyzer := alumadaadapter.NewClient(alumadaURL, "")
	service := raaapp.NewService(repo, analyzer, tx)

	// 1. Buat job PENDING lewat service (bukan INSERT manual).
	// Object key harus lolos validasi domain: uploads/video/<user>/<YYYY>/<MM>/<22 char>.mp4.
	// Sebelumnya uji ini memakai "test/video.mp4" sehingga gagal di CreateJob,
	// bukan di logika yang diuji -- kegagalan yang menyamar sebagai regresi.
	objectKey := fmt.Sprintf("uploads/video/%s/%s/%s.mp4",
		userID, time.Now().UTC().Format("2006/01"), id.New())
	job, err := service.CreateJob(ctx, raaapp.CreateJobCommand{
		ApplicationID:    applicationID,
		UserID:           userID,
		ObjectKey:        objectKey,
		DeclaredSeries:   "seri1",
		SegmentationMode: "propose",
	})
	if err != nil {
		t.Fatalf("create job: %v", err)
	}
	if job.Status != raadomain.JobPending {
		t.Fatalf("new job status = %q, want PENDING", job.Status)
	}
	t.Logf("job created: %s", job.ID)

	// 2. Klaim: status harus jadi PROCESSING dan tidak bisa diklaim dua kali.
	claimed, err := service.ClaimPendingJob(ctx)
	if err != nil {
		t.Fatalf("claim: %v", err)
	}
	if claimed == nil {
		t.Fatal("claim returned nil, want the job we just created")
	}
	if claimed.ID != job.ID {
		t.Fatalf("claimed job %s, want %s (FIFO order)", claimed.ID, job.ID)
	}
	if claimed.Status != raadomain.JobProcessing {
		t.Fatalf("claimed status = %q, want PROCESSING", claimed.Status)
	}

	// 3. Proses: analyzer nyata + simpan movements.
	if err := service.ProcessClaimedJob(ctx, *claimed, videoBytes, nil); err != nil {
		t.Fatalf("process claimed job: %v", err)
	}

	// 4. Job harus DONE dengan movements tersimpan.
	done, err := service.GetJob(ctx, job.ID)
	if err != nil {
		t.Fatalf("get job: %v", err)
	}
	if done.Status != raadomain.JobDone {
		t.Fatalf("job status = %q, want DONE (error: %v)", done.Status, deref(done.ErrorMessage))
	}
	if done.SegmentationStatus == nil || *done.SegmentationStatus == "" {
		t.Error("segmentation_status is empty after processing")
	}
	if done.FPS == nil || *done.FPS <= 0 {
		t.Error("fps not recorded")
	}

	// Scope TanpaBatas: uji ini berjalan sebagai sistem, bukan sebagai asesor
	// tertentu. Jalur HTTP tetap wajib ber-scope (lihat scopeFor).
	movs, err := service.ListMovements(ctx, raadomain.MovementListParams{JobID: job.ID, Limit: 500}, raadomain.TanpaBatas())
	if err != nil {
		t.Fatalf("list movements: %v", err)
	}
	if len(movs.Items) == 0 {
		t.Fatal("no movements stored")
	}
	t.Logf("stored %d movements, fps=%.0f, status=%s", len(movs.Items), derefF(done.FPS), deref(done.SegmentationStatus))

	// 5. Invariant: tidak tumpang tindih, start<end, observability terdefinisi benar.
	for i, m := range movs.Items {
		if m.StartFrame >= m.EndFrame {
			t.Errorf("movement %d: start_frame %d >= end_frame %d", i, m.StartFrame, m.EndFrame)
		}
		if i > 0 && m.StartFrame < movs.Items[i-1].EndFrame {
			t.Errorf("movement %d overlaps previous: %d < %d", i, m.StartFrame, movs.Items[i-1].EndFrame)
		}
		if m.Observability != nil && (*m.Observability < 0 || *m.Observability > 1) {
			t.Errorf("movement %d: observability %.3f out of range", i, *m.Observability)
		}
	}

	// 6. Semua movements dari analyzer harus PROPOSED, bukan VERIFIED:
	//    detektor tidak boleh mengklaim batas manusia.
	verified := 0
	for _, m := range movs.Items {
		if m.BoundarySource == raadomain.BoundaryVerified {
			verified++
		}
	}
	if verified != 0 {
		t.Errorf("%d movements came back VERIFIED from the analyzer, want 0", verified)
	}

	// 7. Verifikasi oleh asesor: satu movement jadi VERIFIED + keyakinan tercatat.
	asesorID := os.Getenv("TEST_ASESOR_ID")
	if asesorID != "" {
		if err := service.VerifyBoundary(ctx, raadomain.VerifyBoundaryCommand{
			JobID: job.ID, MovementIdx: 0, VerifierID: asesorID,
			BoundaryConfidence: raadomain.ConfidenceTinggi,
		}, raadomain.TanpaBatas()); err != nil {
			t.Fatalf("verify boundary: %v", err)
		}
		m0, err := repo.GetMovementByJobIdx(ctx, job.ID, 0)
		if err != nil {
			t.Fatalf("re-read movement: %v", err)
		}
		if m0.BoundarySource != raadomain.BoundaryVerified {
			t.Errorf("movement 0 source = %q, want VERIFIED", m0.BoundarySource)
		}
		if m0.VerifiedBy == nil || *m0.VerifiedBy != asesorID {
			t.Error("verified_by not recorded")
		}

		// Verifikasi kedua harus ditolak (batas sudah terkunci).
		err = service.VerifyBoundary(ctx, raadomain.VerifyBoundaryCommand{
			JobID: job.ID, MovementIdx: 0, VerifierID: asesorID,
			BoundaryConfidence: raadomain.ConfidenceTinggi,
		}, raadomain.TanpaBatas())
		if err != raadomain.ErrMovementLocked {
			t.Errorf("second verify error = %v, want ErrMovementLocked", err)
		}
	}
}

func deref(s *string) string {
	if s == nil {
		return "<nil>"
	}
	return *s
}

func derefF(f *float64) float64 {
	if f == nil {
		return 0
	}
	return *f
}
