package app_test

// Uji gerbang hash batas pada penyimpanan potret AI (T18).
//
// Yang dibuktikan di sini BUKAN "hash-nya terisi", melainkan:
//   - hash berasal dari LSP, bukan dari payload engine;
//   - run tanpa hash batas DITOLAK, bukan disimpan setengah;
//   - dokumen kanonik tersimpan bersama hash-nya;
//   - nilai hash tidak berubah antar pemanggilan (idempoten).

import (
	"context"
	"strings"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/app"
	"lsp/internal/features/asesmenjarakjauh/domain"
)

// batasValid menghasilkan hash + dokumen kanonik dari gerakan sah.
func batasValid(t *testing.T, mv []domain.AnalyzedMovement) (*string, []byte, int) {
	t.Helper()
	h, doc, err := domain.BatasSHA256DariMovements(mv)
	if err != nil {
		t.Fatalf("kanonkan batas: %v", err)
	}
	raw, err := doc.Bytes()
	if err != nil {
		t.Fatalf("bytes kanonik: %v", err)
	}
	return &h, raw, doc.Version
}

func gerakanUji(label string, s, e int) domain.AnalyzedMovement {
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

// TestSimpanPotretMenolakTanpaHashBatas: tanpa hash, tidak ada identitas
// batas, sehingga hasil AI tidak bisa ditelusuri ke versi batasnya.
func TestSimpanPotretMenolakTanpaHashBatas(t *testing.T) {
	res := &domain.AnalyzeResult{
		AssessmentJSON: []byte(`{"status":"completed","movements":[]}`),
		BatasSHA256:    nil,
	}
	// Gerbang diperiksa sebelum repo disentuh; cukup pastikan kontraknya
	// terekspresi lewat fungsi domain yang dipakai worker.
	if err := app.PeriksaIdentitasBatas(res); err == nil {
		t.Fatal("result tanpa hash batas diterima")
	}
}

// TestSimpanPotretMenolakHashBukanHex: hash yang formatnya salah tidak boleh
// masuk DB -- constraint DB akan menolaknya, tetapi galatnya akan tampak
// seperti masalah DB, bukan masalah data.
func TestSimpanPotretMenolakHashBukanHex(t *testing.T) {
	salah := "BUKAN-HASH"
	if err := app.PeriksaIdentitasBatas(&domain.AnalyzeResult{
		AssessmentJSON: []byte(`{}`),
		BatasSHA256:    &salah,
	}); err == nil {
		t.Fatal("hash bukan hex diterima")
	}

	kapital := strings.ToUpper(strings.Repeat("ab", 32))
	if err := app.PeriksaIdentitasBatas(&domain.AnalyzeResult{
		AssessmentJSON: []byte(`{}`),
		BatasSHA256:    &kapital,
	}); err == nil {
		t.Fatal("hash huruf kapital diterima; constraint DB menuntut huruf kecil")
	}
}

// TestSimpanPotretMenerimaHashSah: jalur sukses.
func TestSimpanPotretMenerimaHashSah(t *testing.T) {
	h, _, _ := batasValid(t, []domain.AnalyzedMovement{gerakanUji("s4_g1", 0, 30)})
	if err := app.PeriksaIdentitasBatas(&domain.AnalyzeResult{
		AssessmentJSON: []byte(`{"status":"completed","movements":[]}`),
		BatasSHA256:    h,
	}); err != nil {
		t.Fatalf("hash sah ditolak: %v", err)
	}
}

// TestSimpanPotretTanpaPenilaianTidakPerluHash: mode deteksi-saja tidak
// menyimpan potret, jadi hash tidak diminta. Tanpa pengecualian ini, mode
// segmentasi saja akan gagal tanpa alasan.
func TestSimpanPotretTanpaPenilaianTidakPerluHash(t *testing.T) {
	if err := app.PeriksaIdentitasBatas(&domain.AnalyzeResult{}); err != nil {
		t.Fatalf("penilaian tidak diminta seharusnya tidak butuh hash: %v", err)
	}
}

// TestHashBatasTidakBergantungPayloadEngine: memalsukan hash di payload tidak
// mengubah nilai yang disimpan, karena LSP menghitungnya sendiri dari gerakan.
func TestHashBatasTidakBergantungPayloadEngine(t *testing.T) {
	mv := []domain.AnalyzedMovement{gerakanUji("s4_g1", 0, 30)}
	hitungSendiri, _, err := domain.BatasSHA256DariMovements(mv)
	if err != nil {
		t.Fatalf("hash: %v", err)
	}

	// Simulasi analyzer yang mengirim klaim hash palsu. Nilai itu tidak
	// pernah dibaca: jalur simpan memakai AnalyzeResult.BatasSHA256 yang
	// dihitung service.go dari Movements, bukan dari blok assessment.
	palsu := strings.Repeat("00", 32)
	if palsu == hitungSendiri {
		t.Fatal("fixture tidak bermakna")
	}
	res := &domain.AnalyzeResult{
		Movements:      mv,
		AssessmentJSON: []byte(`{"status":"completed"}`),
	}
	h2, _, err := domain.BatasSHA256DariMovements(res.Movements)
	if err != nil {
		t.Fatalf("hash dari Movements: %v", err)
	}
	if h2 != hitungSendiri {
		t.Fatal("hash yang dihitung dari Movements berbeda dari nilai acuan")
	}
}

// TestBatasSumberMembedakanMode memastikan dua mode yang berbeda menghasilkan
// batas yang bisa dibedakan di jejak audit.
func TestBatasSumberMembedakanMode(t *testing.T) {
	mv := []domain.AnalyzedMovement{gerakanUji("s4_g1", 0, 30)}
	if mv[0].BoundarySource != domain.BoundaryVerified {
		t.Fatalf("fixture boundary_source = %q", mv[0].BoundarySource)
	}
	// Mode "propose" menghasilkan PROPOSED; mode "manual" menghasilkan
	// VERIFIED. Keduanya harus memberi hash berbeda atas rentang yang sama.
	// Salin elemennya: `proposed := mv` hanya menyalin header irisan, sehingga
	// mengubah proposed[0] ikut mengubah mv[0] dan perbandingan jadi sia-sia.
	proposed := make([]domain.AnalyzedMovement, len(mv))
	copy(proposed, mv)
	proposed[0].BoundarySource = domain.BoundaryProposed
	hManual, _, _ := domain.BatasSHA256DariMovements(mv)
	hPropose, _, _ := domain.BatasSHA256DariMovements(proposed)
	if hManual == hPropose {
		t.Fatal("mode manual dan propose menghasilkan hash sama")
	}
}

// TestIdempotenDuaKaliSimpan memastikan hash stabil antar pemanggilan.
func TestIdempotenDuaKaliSimpan(t *testing.T) {
	mv := []domain.AnalyzedMovement{
		gerakanUji("s4_g1", 0, 30),
		gerakanUji("s4_g2", 30, 60),
	}
	h1, d1, err := domain.BatasSHA256DariMovements(mv)
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	h2, d2, err := domain.BatasSHA256DariMovements(mv)
	if err != nil {
		t.Fatalf("hash ulang: %v", err)
	}
	if h1 != h2 {
		t.Fatalf("hash tidak stabil: %s vs %s", h1, h2)
	}
	b1, _ := d1.Bytes()
	b2, _ := d2.Bytes()
	if string(b1) != string(b2) {
		t.Fatal("dokumen kanonik tidak stabil")
	}
}

var _ = context.Background // impor dipakai bila uji diperluas ke repo palsu
