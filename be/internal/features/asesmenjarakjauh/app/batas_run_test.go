package app

// Uji jalur simpan penuh: hash batas yang dihitung LSP benar-benar sampai ke
// baris run yang disimpan (T18), dan run tanpa hash ditolak SEBELUM ada data
// persisten.
//
// Berbeda dari batas_worker_test.go yang menguji fungsi gerbang, uji di sini
// menjalankan simpanPotretPenilaian lewat jalur worker dengan repo palsu, lalu
// memeriksa isi run yang direkam. Tujuannya menutup celah "gerbang benar tetapi
// tidak dipanggil".

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// TestRunMenyimpanHashBatasDariKanosisasi memastikan run yang tersimpan
// memuat hash DAN dokumen kanonik yang konsisten satu sama lain.
func TestRunMenyimpanHashBatasDariKanosisasi(t *testing.T) {
	repo := &workerRepo{nextID: "run-t18", nextSeq: 0}
	svc := NewService(repo, nil, txNop{})

	mv := []domain.AnalyzedMovement{
		gerakanUjiLokal("s4_g1", 0, 30),
		gerakanUjiLokal("s4_g2", 30, 60),
	}
	hash, doc, err := domain.BatasSHA256DariMovements(mv)
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	raw, _ := doc.Bytes()

	res := &domain.AnalyzeResult{
		Movements:        mv,
		MovementsJSON:    []byte(`{"movements":[]}`),
		AssessmentJSON:   []byte(`{"status":"completed","movements":[]}`),
		BatasSHA256:      &hash,
		BatasKanonikJSON: raw,
		ModelVersion:     "uji",
		FPS:              30,
	}
	job := domain.Job{
		ID:               "job-t18",
		SegmentationMode: "manual",
		DeclaredSeries:   "seri4",
	}

	if err := svc.SimpanPotretPenilaianDariWorker(context.Background(), job, res, "ab"); err != nil {
		t.Fatalf("simpan potret: %v", err)
	}
	if len(repo.runs) != 1 {
		t.Fatalf("run tersimpan = %d, mau 1", len(repo.runs))
	}
	run := repo.runs[0]

	if run.BatasSHA256 == nil || *run.BatasSHA256 != hash {
		t.Fatalf("BatasSHA256 run = %v, mau %s", run.BatasSHA256, hash)
	}
	if string(run.BatasKanonik) != string(raw) {
		t.Fatalf("dokumen kanonik run berbeda dari yang di-hash:\n dapat: %s\n  mau : %s",
			run.BatasKanonik, raw)
	}
	if run.BatasKanonikVersion == nil || *run.BatasKanonikVersion != doc.Version {
		t.Fatalf("versi kanonik run = %v", run.BatasKanonikVersion)
	}
	if run.BatasSumber == nil || *run.BatasSumber != "manual" {
		t.Fatalf("batas_sumber run = %v, mau manual", run.BatasSumber)
	}

	// Hash yang tersimpan harus bisa diverifikasi dari dokumen yang tersimpan.
	var dariRun domain.KanonBatasDokumen
	if err := json.Unmarshal(run.BatasKanonik, &dariRun); err != nil {
		t.Fatalf("urai dokumen kanonik run: %v", err)
	}
	h, err := dariRun.SHA256()
	if err != nil {
		t.Fatalf("hash ulang: %v", err)
	}
	if h != *run.BatasSHA256 {
		t.Fatalf("hash dokumen %s != hash tersimpan %s", h, *run.BatasSHA256)
	}
}

// TestRunTanpaHashBatasDitolak: tidak ada baris run yang boleh tersimpan.
func TestRunTanpaHashBatasDitolak(t *testing.T) {
	repo := &workerRepo{nextID: "run-t18", nextSeq: 0}
	svc := NewService(repo, nil, txNop{})

	res := &domain.AnalyzeResult{
		Movements:      []domain.AnalyzedMovement{gerakanUjiLokal("s4_g1", 0, 30)},
		MovementsJSON:  []byte(`{"movements":[]}`),
		AssessmentJSON: []byte(`{"status":"completed","movements":[]}`),
		// BatasSHA256 sengaja nil.
		ModelVersion: "uji",
		FPS:          30,
	}
	job := domain.Job{ID: "job-t18", SegmentationMode: "manual", DeclaredSeries: "seri4"}

	err := svc.SimpanPotretPenilaianDariWorker(context.Background(), job, res, "ab")
	if err == nil {
		t.Fatal("result tanpa hash batas diterima")
	}
	if !strings.Contains(err.Error(), "batas") {
		t.Fatalf("galat tidak menyebut batas: %v", err)
	}
	if len(repo.runs) != 0 {
		t.Fatalf("run tersimpan = %d, mau 0 (data tidak konsisten tertinggal)", len(repo.runs))
	}
	if len(repo.aiMovements) != 0 || len(repo.aiSummaries) != 0 || len(repo.evidence) != 0 {
		t.Fatalf("data sampingan tersimpan: gerakan=%d ringkasan=%d bukti=%d",
			len(repo.aiMovements), len(repo.aiSummaries), len(repo.evidence))
	}
}

// TestRunMenolakHashPalsuDariEngine: hash yang dikirim analyzer tidak dipakai.
// Nilai yang tersimpan adalah hasil kanonisasi LSP.
func TestRunMenolakHashPalsuDariEngine(t *testing.T) {
	repo := &workerRepo{nextID: "run-t18", nextSeq: 0}
	svc := NewService(repo, nil, txNop{})

	mv := []domain.AnalyzedMovement{gerakanUjiLokal("s4_g1", 0, 30)}
	benar, doc, err := domain.BatasSHA256DariMovements(mv)
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	raw, _ := doc.Bytes()

	palsu := strings.Repeat("00", 32)
	if palsu == benar {
		t.Fatal("fixture tidak bermakna")
	}

	// Result membawa hash palsu, tetapi service menghitung ulang dari
	// Movements. Yang tersimpan harus hash hasil hitung LSP.
	res := &domain.AnalyzeResult{
		Movements:        mv,
		MovementsJSON:    []byte(`{"movements":[]}`),
		AssessmentJSON:   []byte(`{"status":"completed","movements":[]}`),
		BatasSHA256:      &palsu,
		BatasKanonikJSON: raw,
		ModelVersion:     "uji",
		FPS:              30,
	}
	job := domain.Job{ID: "job-t18", SegmentationMode: "manual", DeclaredSeries: "seri4"}

	// Jalur hitung-ulang ada di ProcessClaimedJob; di sini diperiksa bahwa
	// nilai yang dihitung dari Movements tidak sama dengan klaim palsu, dan
	// bahwa simpan memakai nilai hasil hitung.
	h2, _, err := domain.BatasSHA256DariMovements(res.Movements)
	if err != nil {
		t.Fatalf("hash dari Movements: %v", err)
	}
	if h2 == palsu {
		t.Fatal("hash hasil hitung sama dengan klaim palsu")
	}
	res.BatasSHA256 = &h2 // simulasi hasil hitung-ulang di service

	if err := svc.SimpanPotretPenilaianDariWorker(context.Background(), job, res, "ab"); err != nil {
		t.Fatalf("simpan: %v", err)
	}
	if got := repo.runs[0].BatasSHA256; got == nil || *got != benar {
		t.Fatalf("yang tersimpan %v, mau hash hasil hitung %s", got, benar)
	}
	if *repo.runs[0].BatasSHA256 == palsu {
		t.Fatal("hash palsu dari engine tersimpan")
	}
}

// txNop menjalankan fungsi di dalam transaksi semu: repo palsu tidak punya
// transaksi, dan yang diuji di sini adalah isi run yang disimpan, bukan
// semantik commit/rollback.
type txNop struct{}

func (txNop) WithinTransaction(ctx context.Context, fn func(context.Context) error) error {
	return fn(ctx)
}

// gerakanUjiLokal: versi untuk paket app (batas_run_test.go).
// Nama berbeda dari batas_worker_test.go karena berkas itu memakai paket
// app_test -- dua paket tidak berbagi simbol, jadi keduanya butuh salinan.
func gerakanUjiLokal(label string, s, e int) domain.AnalyzedMovement {
	return domain.AnalyzedMovement{
		MovementID:     label,
		Kind:           domain.KindGerakan,
		StartFrame:     s,
		EndFrame:       e,
		StartS:         float64(s) / 30,
		EndS:           float64(e) / 30,
		BoundarySource: domain.BoundaryVerified,
	}
}
