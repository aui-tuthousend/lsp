package app

// Uji persistensi & riwayat (T04) di lapisan service.
//
// Klaim yang dibuktikan:
//
// 1. Menyimpan potret hasil AI tidak memanggil ScoreMovement dan tidak
//    menyentuh penilaian asesor.
// 2. Keputusan asesor dicatat sebagai baris riwayat baru dengan identitas dan
//    waktu; penilaian sebelumnya tidak dihapus.
// 3. Koreksi menunjuk baris yang digantikan (supersedes), sehingga rangkaian
//    keputusan terbaca.
// 4. Bukti yang tidak lengkap dilaporkan sebagai error, bukan diam-diam
//    dianggap lengkap.

import (
	"context"
	"errors"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// t04Repo adalah repository palsu: mencatat panggilan, dengan perilaku cukup
// untuk menegakkan klaim.
type t04Repo struct {
	domain.Repository // sengaja nil

	scoreCalled bool
	savedRuns   []domain.AIRun
	savedEvid   []domain.AIEvidence
	reviews     []domain.AssessorReview
	audits      []domain.DecisionAudit
	evidenceErr error
	job         domain.Job
	movement    domain.Movement
	latestRun   *domain.AIRun
	videoHash   string
	videoBytes  int64
}

func (r *t04Repo) GetJob(context.Context, string) (domain.Job, error) {
	return r.job, nil
}

func (r *t04Repo) GetMovementByJobIdx(context.Context, string, int) (domain.Movement, error) {
	return r.movement, nil
}

func (r *t04Repo) ScoreMovement(context.Context, string, int, string, []domain.IndicatorScore, float64) error {
	r.scoreCalled = true
	return nil
}

func (r *t04Repo) SaveAIRun(_ context.Context, run domain.AIRun) (domain.AIRun, error) {
	run.ID = "run-1"
	if run.RunSeq == 0 {
		run.RunSeq = len(r.savedRuns) + 1
	}
	r.savedRuns = append(r.savedRuns, run)
	return run, nil
}

func (r *t04Repo) SaveEvidence(_ context.Context, items []domain.AIEvidence) error {
	if r.evidenceErr != nil {
		return r.evidenceErr
	}
	r.savedEvid = append(r.savedEvid, items...)
	return nil
}

func (r *t04Repo) AppendAssessorReview(_ context.Context, v domain.AssessorReview) (domain.AssessorReview, error) {
	v.ID = "review-" + itoaTest(len(r.reviews)+1)
	v.Seq = len(r.reviews) + 1
	// Tiru alokasi repo nyata: koreksi tanpa supersedes menunjuk review terakhir.
	if v.SupersedesID == nil && len(r.reviews) > 0 {
		prev := r.reviews[len(r.reviews)-1].ID
		v.SupersedesID = &prev
	}
	r.reviews = append(r.reviews, v)
	return v, nil
}

func (r *t04Repo) AppendAudit(_ context.Context, a domain.DecisionAudit) error {
	r.audits = append(r.audits, a)
	return nil
}

func (r *t04Repo) ListAssessorReviews(context.Context, string, *int) ([]domain.AssessorReview, error) {
	return r.reviews, nil
}

func (r *t04Repo) GetJobScopedJob(ctx context.Context, id string, scope domain.JobScope) (domain.Job, error) {
	return domain.Job{ID: id}, nil
}

func (r *t04Repo) GetLatestAIRun(context.Context, string) (*domain.AIRun, error) {
	return r.latestRun, nil
}

func (r *t04Repo) GetJobVideoHash(context.Context, string) (string, int64, error) {
	return r.videoHash, r.videoBytes, nil
}

func (r *t04Repo) SetJobVideoHash(_ context.Context, _ string, hash string, size int64) error {
	if r.videoHash != "" {
		return domain.ErrConflict
	}
	r.videoHash, r.videoBytes = hash, size
	return nil
}

func (r *t04Repo) ListEvidence(context.Context, string, *int) ([]domain.AIEvidence, error) {
	return r.savedEvid, nil
}

func (r *t04Repo) ListAudit(context.Context, string) ([]domain.DecisionAudit, error) {
	return r.audits, nil
}

func itoaTest(n int) string {
	if n < 10 {
		return string(rune('0' + n))
	}
	return "n" + string(rune('0'+n%10))
}

// --- uji ---

func TestSimpanPotretAI_TidakMenyentuhPenilaianAsesor(t *testing.T) {
	repo := &t04Repo{job: domain.Job{ID: "job-1"}}
	svc := NewService(repo, nil, noTx{})

	run, err := svc.SimpanPotretAI(context.Background(), SimpanPotretAICommand{
		JobID:         "job-1",
		MovementsJSON: []byte(`{"movements":[{"movement_id":1}]}`),
		AIResult:      []byte(`{"movements":[]}`),
		FPSUsed:       f(30),
	})
	if err != nil {
		t.Fatalf("simpan potret gagal: %v", err)
	}
	if repo.scoreCalled {
		t.Fatal("SimpanPotretAI memanggil ScoreMovement: hasil AI akan menimpa penilaian asesor")
	}
	if run.MovementsSHA256 == "" {
		t.Fatal("hash movements tidak dihitung: potret tidak bisa diperiksa ulang")
	}
	if len(repo.audits) == 0 || repo.audits[0].Action != "ai_run_stored" {
		t.Fatalf("audit hasil AI tidak tercatat: %+v", repo.audits)
	}
}

func TestSimpanPotretAI_HashDihitungDariIsiBukanDariKlien(t *testing.T) {
	// Hash yang dikirim klien bisa saja salah atau berasal dari berkas lain.
	// Service menghitungnya sendiri dari movements yang benar-benar disimpan.
	repo := &t04Repo{job: domain.Job{ID: "job-1"}}
	svc := NewService(repo, nil, noTx{})

	same := []byte(`{"movements":[]}`)
	a, err := svc.SimpanPotretAI(context.Background(), SimpanPotretAICommand{
		JobID: "job-1", MovementsJSON: same, AIResult: []byte(`{}`),
	})
	if err != nil {
		t.Fatalf("simpan 1 gagal: %v", err)
	}
	b, err := svc.SimpanPotretAI(context.Background(), SimpanPotretAICommand{
		JobID: "job-1", MovementsJSON: []byte(`{"movements":[1]}`), AIResult: []byte(`{}`),
	})
	if err != nil {
		t.Fatalf("simpan 2 gagal: %v", err)
	}
	if a.MovementsSHA256 == b.MovementsSHA256 {
		t.Fatal("isi movements berbeda tetapi hash sama")
	}
	if a.RunSeq == b.RunSeq {
		t.Fatalf("run_seq tidak naik: run kedua akan terlihat sebagai run pertama (%d)", a.RunSeq)
	}
}

func TestSimpanPotretAI_BuktiTanpaRentangFrameDitolak(t *testing.T) {
	repo := &t04Repo{job: domain.Job{ID: "job-1"}}
	svc := NewService(repo, nil, noTx{})

	_, err := svc.SimpanPotretAI(context.Background(), SimpanPotretAICommand{
		JobID:         "job-1",
		MovementsJSON: []byte(`{}`),
		AIResult:      []byte(`{}`),
		AIEvidence: []domain.AIEvidence{{
			Idx: 0, Kind: domain.EvidenceIndicatorFinding,
			FrameStart: 0, FrameEnd: 0, // tidak ada rentang
			StartS: 1, EndS: 2, ClipRef: "job-1:0",
		}},
	})
	if !errors.Is(err, domain.ErrInvalidEvidence) {
		t.Fatalf("bukti tanpa rentang frame harus ditolak, dapat %v", err)
	}
	if len(repo.savedEvid) != 0 {
		t.Fatal("bukti tidak sah tetap tersimpan")
	}
}

func TestSimpanPotretAI_BuktiGagalTetapMelaporkanError(t *testing.T) {
	// Hasil AI sudah sah dan tersimpan; kegagalan bukti harus terlihat, bukan
	// diam-diam dianggap lengkap.
	repo := &t04Repo{job: domain.Job{ID: "job-1"}, evidenceErr: domain.ErrMovementNotFound}
	svc := NewService(repo, nil, noTx{})

	run, err := svc.SimpanPotretAI(context.Background(), SimpanPotretAICommand{
		JobID:         "job-1",
		MovementsJSON: []byte(`{}`),
		AIResult:      []byte(`{}`),
		AIEvidence: []domain.AIEvidence{{
			Idx: 0, FrameStart: 10, FrameEnd: 20, StartS: 0.3, EndS: 0.7, ClipRef: "job-1:0",
		}},
	})
	if err == nil {
		t.Fatal("kegagalan bukti harus dilaporkan sebagai error")
	}
	if run.ID == "" {
		t.Fatal("run yang sudah tersimpan tidak dikembalikan: pemanggil kehilangan jejak hasil yang sah")
	}
	var adaAuditGagal bool
	for _, a := range repo.audits {
		if a.Action == "ai_evidence_failed" {
			adaAuditGagal = true
		}
	}
	if !adaAuditGagal {
		t.Fatal("kegagalan bukti tidak tercatat di audit")
	}
}

func TestCatatKeputusanAsesor_KoreksiMenunjukSebelumnya(t *testing.T) {
	repo := &t04Repo{
		job:      domain.Job{ID: "job-1"},
		movement: domain.Movement{Idx: 0, Kind: domain.KindGerakan},
	}
	svc := NewService(repo, nil, noTx{})

	alasan := "batas digeser 3 frame"
	catatan := "awal"
	first, err := svc.CatatKeputusanAsesor(context.Background(), CatatKeputusanAsesorCommand{
		JobID: "job-1", MovementIdx: 0, AssessorID: "asesor-1",
		Decision: domain.DecisionScored, AssessorNotes: &catatan,
		Scope: domain.TanpaBatas(),
	})
	if err != nil {
		t.Fatalf("catat keputusan pertama gagal: %v", err)
	}
	second, err := svc.CatatKeputusanAsesor(context.Background(), CatatKeputusanAsesorCommand{
		JobID: "job-1", MovementIdx: 0, AssessorID: "asesor-2",
		Decision: domain.DecisionCorrected, CorrectionReason: &alasan,
		Scope: domain.TanpaBatas(),
	})
	if err != nil {
		t.Fatalf("catat koreksi gagal: %v", err)
	}

	if first.Seq != 1 || second.Seq != 2 {
		t.Fatalf("urutan riwayat salah: %d, %d", first.Seq, second.Seq)
	}
	if second.SupersedesID == nil || *second.SupersedesID != first.ID {
		t.Fatalf("koreksi tidak menunjuk keputusan sebelumnya: %+v", second.SupersedesID)
	}
	if len(repo.reviews) != 2 {
		t.Fatalf("keputusan sebelumnya terhapus: hanya %d baris", len(repo.reviews))
	}
	if repo.reviews[0].AssessorID != "asesor-1" {
		t.Fatal("identitas asesor pada baris pertama berubah: riwayat ditimpa")
	}
	if second.CorrectionReason == nil || *second.CorrectionReason != alasan {
		t.Fatal("alasan koreksi tidak tersimpan")
	}
}

func TestCatatKeputusanAsesor_KoreksiTanpaRujukanDitolak(t *testing.T) {
	repo := &t04Repo{
		job:      domain.Job{ID: "job-1"},
		movement: domain.Movement{Idx: 0, Kind: domain.KindGerakan},
	}
	svc := NewService(repo, nil, noTx{})

	_, err := svc.CatatKeputusanAsesor(context.Background(), CatatKeputusanAsesorCommand{
		JobID: "job-1", MovementIdx: 0, AssessorID: "asesor-1",
		Decision: domain.DecisionCorrected,
		Scope:    domain.TanpaBatas(),
	})
	if !errors.Is(err, domain.ErrCorrectionTargetRequired) {
		t.Fatalf("koreksi tanpa rujukan harus ditolak, dapat %v", err)
	}
	if len(repo.reviews) != 0 {
		t.Fatal("koreksi tidak sah tetap tercatat")
	}
}

func TestPeriksaIntegritasVideo_MendeteksiSatuByteBerubah(t *testing.T) {
	repo := &t04Repo{job: domain.Job{ID: "job-1"}}
	svc := NewService(repo, nil, noTx{})

	asli := []byte("isi-video-yang-dianalisis")
	hashAsli, baru, err := svc.PeriksaIntegritasVideo(context.Background(), "job-1", asli, domain.TanpaBatas())
	if err != nil {
		t.Fatalf("periksa integritas gagal: %v", err)
	}
	if !baru {
		t.Fatal("hash pertama seharusnya dicatat sebagai acuan")
	}

	ubah := []byte("isi-video-yang-dianalisiT") // satu byte
	hashUbah, cocok, err := svc.PeriksaIntegritasVideo(context.Background(), "job-1", ubah, domain.TanpaBatas())
	if err != nil {
		t.Fatalf("periksa integritas kedua gagal: %v", err)
	}
	if hashAsli == hashUbah {
		t.Fatal("hash tidak berubah padahal isi berbeda satu byte")
	}
	if cocok {
		t.Fatal("perubahan satu byte tidak terdeteksi")
	}
	if repo.videoHash != hashAsli {
		t.Fatal("hash acuan tertimpa oleh berkas yang berubah: bukti kehilangan pembanding")
	}
}
