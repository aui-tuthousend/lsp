package app

// Uji pemisahan hasil AI dari penilaian asesor (T01).
//
// Yang dibuktikan di sini bukan "fungsi mengembalikan nilai" melainkan klaim
// yang mudah salah tanpa terlihat:
//
// 1. Menyimpan hasil AI TIDAK memanggil ScoreMovement, tidak menulis
//    technical_score/indicator_scores/scored_by.
// 2. Rubrik yang belum disahkan menolak penyimpanan — bukan menyimpan dengan
//    skor null.
// 3. Gerakan tanpa label ditolak: menilai tanpa rubrik berarti mengarang kriteria.
// 4. Indikator unobservable bernilai tidak pernah bisa tersimpan.

import (
	"context"
	"errors"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// aiRepo adalah repository palsu yang mencatat setiap penulisan.
type aiRepo struct {
	domain.Repository // sengaja nil: metode yang tidak dipakai akan panic
	saved             []domain.AIMovement
	savedSummary      []domain.AISummary
	scoreCalled       bool
	rubric            *domain.Rubric
	rubricErr         error
}

func (r *aiRepo) SaveAIResult(_ context.Context, mv domain.AIMovement) (string, error) {
	r.saved = append(r.saved, mv)
	return "ai-" + mv.JobID, nil
}

func (r *aiRepo) SaveAISummary(_ context.Context, s domain.AISummary) error {
	r.savedSummary = append(r.savedSummary, s)
	return nil
}

func (r *aiRepo) GetRubricBySeriesMovement(context.Context, string, string) (*domain.Rubric, error) {
	return r.rubric, r.rubricErr
}

// ScoreMovement sengaja "berhasil" bila dipanggil: uji menegaskan jalur AI
// tidak boleh menyentuhnya, bukan bahwa ia error.
func (r *aiRepo) ScoreMovement(context.Context, string, int, string, []domain.IndicatorScore, float64) error {
	r.scoreCalled = true
	return nil
}

type noTx struct{}

func (noTx) WithinTransaction(ctx context.Context, fn func(context.Context) error) error {
	return fn(ctx)
}

func f(v float64) *float64 { return &v }
func s(v string) *string   { return &v }

func rubrikDisahkan() *domain.Rubric {
	return &domain.Rubric{
		SeriesCode:       "seri1",
		MovementLabel:    "s1_g1",
		StatusPengesahan: "disahkan",
	}
}

func gerakanSah() domain.AIMovement {
	return domain.AIMovement{
		JobID:          "job-1",
		Idx:            0,
		MovementID:     s("s1_g1"),
		AIScore:        f(82.0),
		Coverage:       0.9,
		Status:         domain.AISelesai,
		BoundarySource: domain.BoundaryVerified,
		Indicators: []domain.AIIndicator{{
			IndicatorID:     "postur_torso_tegak",
			Nama:            "Kemiringan torso",
			Satuan:          "derajat",
			Nilai:           f(8.5),
			Status:          domain.AICompliant,
			Skor01:          f(0.9),
			Observability:   1.0,
			NFramesTotal:    30,
			NFramesObserved: 30,
		}},
	}
}

func TestSimpanHasilAI_TidakMenyentuhPenilaianAsesor(t *testing.T) {
	repo := &aiRepo{rubric: rubrikDisahkan()}
	svc := NewService(repo, nil, noTx{})

	err := svc.SimpanHasilAI(context.Background(), SimpanHasilAICommand{
		JobID:     "job-1",
		Movements: []domain.AIMovement{gerakanSah()},
		Summary:   domain.AISummary{Status: domain.AISelesai, AITechnicalScore: f(82.0), Coverage: 0.9},
	})
	if err != nil {
		t.Fatalf("simpan hasil AI gagal: %v", err)
	}
	if repo.scoreCalled {
		t.Fatal("SimpanHasilAI memanggil ScoreMovement: hasil AI akan menimpa penilaian asesor")
	}
	if len(repo.saved) != 1 {
		t.Fatalf("hasil AI tidak tersimpan: %d", len(repo.saved))
	}
	if len(repo.savedSummary) != 1 {
		t.Fatalf("ringkasan AI tidak tersimpan: %d", len(repo.savedSummary))
	}
}

func TestSimpanHasilAI_RubrikDrafDitolak(t *testing.T) {
	for _, status := range []string{"draf", "", "menunggu_review"} {
		repo := &aiRepo{rubric: &domain.Rubric{StatusPengesahan: status}}
		svc := NewService(repo, nil, noTx{})

		err := svc.SimpanHasilAI(context.Background(), SimpanHasilAICommand{
			JobID:     "job-1",
			Movements: []domain.AIMovement{gerakanSah()},
		})
		if !errors.Is(err, domain.ErrRubricNotSah) {
			t.Fatalf("status %q harus ditolak dengan ErrRubricNotSah, dapat: %v", status, err)
		}
		if len(repo.saved) != 0 {
			t.Fatalf("status %q: hasil tetap tersimpan padahal rubrik belum disahkan", status)
		}
	}
}

func TestSimpanHasilAI_TanpaRubrikDitolak(t *testing.T) {
	repo := &aiRepo{rubric: nil}
	svc := NewService(repo, nil, noTx{})

	err := svc.SimpanHasilAI(context.Background(), SimpanHasilAICommand{
		JobID:     "job-1",
		Movements: []domain.AIMovement{gerakanSah()},
	})
	if !errors.Is(err, domain.ErrAINoRubricForMovement) {
		t.Fatalf("rubrik tidak ada harus ditolak, dapat: %v", err)
	}
	if len(repo.saved) != 0 {
		t.Fatal("hasil tersimpan padahal rubrik tidak ada")
	}
}

func TestSimpanHasilAI_GerakanTanpaLabelDitolak(t *testing.T) {
	repo := &aiRepo{rubric: rubrikDisahkan()}
	svc := NewService(repo, nil, noTx{})

	mv := gerakanSah()
	mv.MovementID = nil
	err := svc.SimpanHasilAI(context.Background(), SimpanHasilAICommand{
		JobID:     "job-1",
		Movements: []domain.AIMovement{mv},
	})
	if !errors.Is(err, domain.ErrAINoRubricForMovement) {
		t.Fatalf("gerakan tanpa label harus ditolak, dapat: %v", err)
	}
	if len(repo.saved) != 0 {
		t.Fatal("gerakan tanpa label tetap tersimpan")
	}
}

func TestSimpanHasilAI_IndikatorUnobservableBernilaiDitolak(t *testing.T) {
	repo := &aiRepo{rubric: rubrikDisahkan()}
	svc := NewService(repo, nil, noTx{})

	mv := gerakanSah()
	mv.Indicators[0] = domain.AIIndicator{
		IndicatorID:   "kedalaman_kuda_kuda",
		Status:        domain.AIUnobservable,
		Nilai:         f(0), // pelanggaran: 0 bukan "tidak terukur"
		Observability: 0,
		NFramesTotal:  30,
	}
	err := svc.SimpanHasilAI(context.Background(), SimpanHasilAICommand{
		JobID:     "job-1",
		Movements: []domain.AIMovement{mv},
	})
	if !errors.Is(err, domain.ErrAIUnobservableHasValue) {
		t.Fatalf("unobservable bernilai harus ditolak, dapat: %v", err)
	}
	if len(repo.saved) != 0 {
		t.Fatal("gerakan dengan indikator melanggar tetap tersimpan")
	}
}

func TestSimpanHasilAI_SeluruhGerakanDivalidasiSebelumMenulis(t *testing.T) {
	// Gerakan kedua tidak sah. Yang pertama pun tidak boleh tersimpan: hasil
	// setengah jadi terlihat lengkap padahal tidak.
	repo := &aiRepo{rubric: rubrikDisahkan()}
	svc := NewService(repo, nil, noTx{})

	baik := gerakanSah()
	baik.Idx = 0
	buruk := gerakanSah()
	buruk.Idx = 1
	buruk.AIScore = nil // completed tanpa skor -> pelanggaran
	err := svc.SimpanHasilAI(context.Background(), SimpanHasilAICommand{
		JobID:     "job-1",
		Movements: []domain.AIMovement{baik, buruk},
	})
	if !errors.Is(err, domain.ErrAIScoreMissing) {
		t.Fatalf("gerakan tidak sah harus ditolak, dapat: %v", err)
	}
	if len(repo.saved) != 0 {
		t.Fatalf("gerakan pertama tersimpan padahal gerakan kedua tidak sah: %d", len(repo.saved))
	}
}

func TestSimpanHasilAI_JobIDBerbedaDitolak(t *testing.T) {
	repo := &aiRepo{rubric: rubrikDisahkan()}
	svc := NewService(repo, nil, noTx{})

	mv := gerakanSah()
	mv.JobID = "job-lain"
	err := svc.SimpanHasilAI(context.Background(), SimpanHasilAICommand{
		JobID:     "job-1",
		Movements: []domain.AIMovement{mv},
	})
	if err == nil {
		t.Fatal("gerakan dengan job_id berbeda harus ditolak: hasil akan tertulis ke job lain")
	}
	if len(repo.saved) != 0 {
		t.Fatal("gerakan dengan job_id berbeda tetap tersimpan")
	}
}

func TestAISummary_TidakPunyaKeputusanKelulusan(t *testing.T) {
	// Klaim T01: sistem tidak menetapkan kelulusan dari AI saja.
	var sum domain.AISummary
	if sum.PunyaKeputusanKelulusan() {
		t.Fatal("AISummary tidak boleh menyatakan keputusan kelulusan")
	}
}
