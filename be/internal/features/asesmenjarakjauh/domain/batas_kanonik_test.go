package domain_test

// Uji kanonisasi batas gerakan dan hash SHA-256-nya (T18).
//
// Yang diuji adalah klaim yang membuat hash berguna sebagai bukti: data logis
// yang sama menghasilkan byte yang sama, dan perbedaan yang MEMPENGARUHI
// analisis menghasilkan hash berbeda. Uji yang hanya memeriksa "hash-nya 64
// hex" tidak membuktikan keduanya.

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// gerakan membentuk satu gerakan uji dengan field yang tidak mempengaruhi
// batas diisi nilai berbeda-beda, supaya bisa dibuktikan bahwa nilai itu
// memang diabaikan.
func gerakan(label string, start, end int, src domain.BoundarySource) domain.AnalyzedMovement {
	obs := 0.75
	margin := 12.0
	return domain.AnalyzedMovement{
		MovementID:     label,
		Kind:           domain.KindGerakan,
		StartFrame:     start,
		EndFrame:       end,
		StartS:         float64(start) / 30,
		EndS:           float64(end) / 30,
		BoundarySource: src,
		Observability:  &obs,
		EdgeMarginF:    &margin,
	}
}

func tigaGerakan() []domain.AnalyzedMovement {
	return []domain.AnalyzedMovement{
		gerakan("s1_g1", 0, 30, domain.BoundaryVerified),
		gerakan("s1_g2", 30, 60, domain.BoundaryVerified),
		gerakan("s1_g3", 60, 95, domain.BoundaryVerified),
	}
}

// TestKanonDeterministik: kanonisasi dua kali atas data yang sama
// menghasilkan byte identik. Ini prasyarat hash yang bisa dibandingkan.
func TestKanonDeterministik(t *testing.T) {
	a, err := domain.BatasEfektif(tigaGerakan())
	if err != nil {
		t.Fatalf("kanonkan: %v", err)
	}
	b, err := domain.BatasEfektif(tigaGerakan())
	if err != nil {
		t.Fatalf("kanonkan ulang: %v", err)
	}
	ba, _ := a.Bytes()
	bb, _ := b.Bytes()
	if string(ba) != string(bb) {
		t.Fatalf("byte berbeda untuk data yang sama:\n%s\n%s", ba, bb)
	}
	ha, _ := a.SHA256()
	hb, _ := b.SHA256()
	if ha != hb {
		t.Fatalf("hash berbeda: %s vs %s", ha, hb)
	}
}

// TestKanonMengabaikanFieldTakBermakna: observability, edge_margin, dan detik
// TIDAK boleh mengubah hash. Nilai-nilai itu adalah hasil pengukuran atas
// batas, bukan batasnya; dua run dengan batas sama tetapi model berbeda tetap
// memakai batas yang sama, dan hash berbeda akan menyiratkan sebaliknya.
func TestKanonMengabaikanFieldTakBermakna(t *testing.T) {
	dasar := tigaGerakan()
	h1, _, err := domain.BatasSHA256DariMovements(dasar)
	if err != nil {
		t.Fatalf("hash dasar: %v", err)
	}

	ubah := tigaGerakan()
	for i := range ubah {
		o := 0.11 // observability berbeda
		m := 99.0 // edge_margin berbeda
		ubah[i].Observability = &o
		ubah[i].EdgeMarginF = &m
		ubah[i].StartS = 123.456 // detik berbeda (bukan sumber kebenaran)
		ubah[i].EndS = 999.999
	}
	h2, _, err := domain.BatasSHA256DariMovements(ubah)
	if err != nil {
		t.Fatalf("hash ubah: %v", err)
	}
	if h1 != h2 {
		t.Fatalf("hash berubah karena field yang tidak mempengaruhi batas:\n%s\n%s", h1, h2)
	}
}

// TestKanonPekaPadaFrameAwal: perubahan satu frame awal mengubah hash.
func TestKanonPekaPadaFrameAwal(t *testing.T) {
	a := tigaGerakan()
	h1, _, _ := domain.BatasSHA256DariMovements(a)

	b := tigaGerakan()
	b[1].StartFrame = 31 // satu frame lebih lambat
	b[1].StartS = 31.0 / 30
	h2, _, err := domain.BatasSHA256DariMovements(b)
	if err != nil {
		// Gerakan b[0] berakhir 30, b[1] mulai 31 -> celah 1 frame. Ini SAH
		// (tidak tumpang tindih), jadi tidak boleh gagal.
		t.Fatalf("pergeseran 1 frame seharusnya sah: %v", err)
	}
	if h1 == h2 {
		t.Fatal("perubahan start_frame tidak mengubah hash")
	}
}

// TestKanonPekaPadaFrameAkhir: perubahan satu frame akhir mengubah hash.
func TestKanonPekaPadaFrameAkhir(t *testing.T) {
	h1, _, _ := domain.BatasSHA256DariMovements(tigaGerakan())

	b := tigaGerakan()
	b[2].EndFrame = 96
	b[2].EndS = 96.0 / 30
	h2, _, _ := domain.BatasSHA256DariMovements(b)
	if h1 == h2 {
		t.Fatal("perubahan end_frame tidak mengubah hash")
	}
}

// TestKanonPekaPadaLabel: label gerakan ikut menentukan identitas batas.
func TestKanonPekaPadaLabel(t *testing.T) {
	h1, _, _ := domain.BatasSHA256DariMovements(tigaGerakan())

	b := tigaGerakan()
	b[0].MovementID = "s1_g4"
	h2, _, _ := domain.BatasSHA256DariMovements(b)
	if h1 == h2 {
		t.Fatal("perubahan label tidak mengubah hash")
	}
}

// TestKanonPekaPadaBoundarySource: "proposed" dan "verified" adalah dua klaim
// berbeda atas batas yang sama; hanya yang kedua boleh berskor. Menyamakan
// hash-nya akan membuat keduanya tidak bisa dibedakan di jejak audit.
func TestKanonPekaPadaBoundarySource(t *testing.T) {
	proposed := tigaGerakan()
	for i := range proposed {
		proposed[i].BoundarySource = domain.BoundaryProposed
	}
	h1, _, _ := domain.BatasSHA256DariMovements(proposed)
	h2, _, _ := domain.BatasSHA256DariMovements(tigaGerakan()) // verified
	if h1 == h2 {
		t.Fatal("proposed dan verified menghasilkan hash sama")
	}
}

// TestKanonPekaPadaUrutan: menukar dua gerakan mengubah hash.
//
// Pengurutan ulang TIDAK dilakukan oleh kanonisasi: `idx` adalah posisi dalam
// urutan analisis dan dirujuk bukti, skor, serta riwayat asesor. Menormalkan
// urutan akan menyembunyikan perubahan yang justru mengubah arti.
func TestKanonPekaPadaUrutan(t *testing.T) {
	h1, _, err := domain.BatasSHA256DariMovements(tigaGerakan())
	if err != nil {
		t.Fatalf("hash: %v", err)
	}

	// Tukar dua gerakan yang bersebelahan. Hasilnya tetap sah secara rentang
	// (keduanya 30 frame) tetapi urutannya berbeda -> idx menunjuk gerakan
	// yang berbeda.
	tukar := tigaGerakan()
	tukar[0], tukar[1] = tukar[1], tukar[0]
	// Setelah ditukar, rentang menjadi 30..60 lalu 0..30 -> tumpang tindih,
	// sehingga kanonisasi menolaknya. Itu perilaku yang benar: urutan yang
	// saling menimpa bukan urutan yang sah.
	if _, _, err := domain.BatasSHA256DariMovements(tukar); err == nil {
		t.Fatal("urutan tumpang tindih diterima sebagai sah")
	}

	// Urutan sah yang berbeda: dua gerakan berdampingan yang ditukar labelnya.
	label := tigaGerakan()
	label[0].MovementID, label[1].MovementID = label[1].MovementID, label[0].MovementID
	h2, _, err := domain.BatasSHA256DariMovements(label)
	if err != nil {
		t.Fatalf("hash label tertukar: %v", err)
	}
	if h1 == h2 {
		t.Fatal("pertukaran label antar-idx tidak mengubah hash")
	}
}

// TestKanonMenolakBatasKosong: tanpa gerakan tidak ada identitas batas.
func TestKanonMenolakBatasKosong(t *testing.T) {
	if _, _, err := domain.BatasSHA256DariMovements(nil); !errors.Is(err, domain.ErrBatasKosong) {
		t.Fatalf("galat = %v, mau ErrBatasKosong", err)
	}
	if _, _, err := domain.BatasSHA256DariMovements([]domain.AnalyzedMovement{}); !errors.Is(err, domain.ErrBatasKosong) {
		t.Fatalf("galat = %v, mau ErrBatasKosong", err)
	}
}

// TestKanonMenolakBatasTidakSah: gerakan cacat DITOLAK, bukan dilewati.
// Melewatinya akan menghasilkan hash atas subset sambil mengklaim integritas
// atas keseluruhan.
func TestKanonMenolakBatasTidakSah(t *testing.T) {
	kasus := []struct {
		nama string
		mv   []domain.AnalyzedMovement
	}{
		{"rentang terbalik", []domain.AnalyzedMovement{gerakan("a", 30, 30, domain.BoundaryProposed)}},
		{"end sebelum start", []domain.AnalyzedMovement{gerakan("a", 40, 10, domain.BoundaryProposed)}},
		{"frame negatif", []domain.AnalyzedMovement{gerakan("a", -5, 10, domain.BoundaryProposed)}},
		{"tumpang tindih", []domain.AnalyzedMovement{
			gerakan("a", 0, 20, domain.BoundaryProposed),
			gerakan("b", 10, 30, domain.BoundaryProposed),
		}},
	}
	for _, k := range kasus {
		t.Run(k.nama, func(t *testing.T) {
			if _, _, err := domain.BatasSHA256DariMovements(k.mv); !errors.Is(err, domain.ErrBatasTidakSah) {
				t.Fatalf("galat = %v, mau ErrBatasTidakSah", err)
			}
		})
	}
}

// TestKanonBytesDokumentasi mengunci bentuk byte kanonik.
//
// Bentuk ini adalah kontrak: bila berubah tanpa naiknya KanonBatasVersion,
// semua hash lama menjadi tidak sebanding tanpa ada yang menyadarinya. Uji ini
// gagal lebih dulu.
func TestKanonBytesDokumentasi(t *testing.T) {
	doc, err := domain.BatasEfektif([]domain.AnalyzedMovement{
		gerakan("s1_g1", 0, 30, domain.BoundaryVerified),
	})
	if err != nil {
		t.Fatalf("kanonkan: %v", err)
	}
	raw, err := doc.Bytes()
	if err != nil {
		t.Fatalf("bytes: %v", err)
	}
	want := `{"version":1,"unit":"gerakan","movements":[{"idx":0,"movement_id":"s1_g1","start_frame":0,"end_frame":30,"boundary_source":"VERIFIED"}]}`
	if string(raw) != want {
		t.Fatalf("bentuk kanonik berubah.\n dapat: %s\n  mau : %s", raw, want)
	}
	// Tanpa spasi dan tanpa newline di akhir.
	if strings.ContainsAny(string(raw), "\n\t") {
		t.Fatal("representasi kanonik memuat newline/tab")
	}
	if json.Valid(raw) != true {
		t.Fatal("representasi kanonik bukan JSON sah")
	}
}

// TestKanonHashDokumentasi mengunci nilai hash untuk bentuk di atas, sehingga
// perubahan tak sengaja pada aturan kanonisasi langsung terlihat.
func TestKanonHashDokumentasi(t *testing.T) {
	doc, _ := domain.BatasEfektif([]domain.AnalyzedMovement{
		gerakan("s1_g1", 0, 30, domain.BoundaryVerified),
	})
	h, err := doc.SHA256()
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	if !domain.HexSHA256Valid(h) {
		t.Fatalf("hash %q bukan 64 hex huruf kecil", h)
	}
	// Nilai ini dihitung dari bentuk kanonik di TestKanonBytesDokumentasi.
	// Konstanta ini yang membuat perubahan aturan kanonisasi gagal di sini,
	// bukan diam-diam mengubah semua hash historis.
	const want = "659fbd504ae09606ef9932ab8846da4c82cde58639bd0a9edc9844f3d7a9fa7d"
	if h != want {
		t.Fatalf("hash kanonik berubah.\n dapat: %s\n  mau : %s\n"+
			"bila perubahan ini disengaja, naikkan KanonBatasVersion sebelum "+
			"memperbarui konstanta", h, want)
	}
}

// TestDokumenVersionWajib: dokumen tanpa versi tidak bisa di-hash, karena
// pembaca tidak akan tahu aturan mana yang berlaku.
func TestDokumenVersionWajib(t *testing.T) {
	d := domain.KanonBatasDokumen{
		Unit:      "gerakan",
		Movements: []domain.KanonBatas{{Idx: 0, MovementID: "a", StartFrame: 0, EndFrame: 10}},
	}
	if _, err := d.Bytes(); !errors.Is(err, domain.ErrBatasTidakSah) {
		t.Fatalf("galat = %v, mau ErrBatasTidakSah", err)
	}
}

// TestDokumenIdxHarusBerurutan: idx yang tidak naik dari 0 akan membuat
// pembaca memetakan gerakan ke posisi yang salah.
func TestDokumenIdxHarusBerurutan(t *testing.T) {
	d := domain.KanonBatasDokumen{
		Version: 1, Unit: "gerakan",
		Movements: []domain.KanonBatas{
			{Idx: 0, MovementID: "a", StartFrame: 0, EndFrame: 10},
			{Idx: 5, MovementID: "b", StartFrame: 10, EndFrame: 20},
		},
	}
	if _, err := d.Bytes(); !errors.Is(err, domain.ErrBatasTidakSah) {
		t.Fatalf("galat = %v, mau ErrBatasTidakSah", err)
	}
}

// TestKanonTidakBergantungDetik: dua set gerakan dengan detik berbeda tetapi
// frame sama menghasilkan hash sama. Frame adalah kebenaran; detik adalah
// turunannya, dan FPS yang dilaporkan berbeda tidak boleh mengubah identitas
// batas.
func TestKanonTidakBergantungDetik(t *testing.T) {
	a := []domain.AnalyzedMovement{gerakan("s1_g1", 0, 30, domain.BoundaryVerified)}
	b := []domain.AnalyzedMovement{gerakan("s1_g1", 0, 30, domain.BoundaryVerified)}
	b[0].StartS, b[0].EndS = 0, 1.0000001 // pembulatan FPS berbeda

	ha, _, _ := domain.BatasSHA256DariMovements(a)
	hb, _, _ := domain.BatasSHA256DariMovements(b)
	if ha != hb {
		t.Fatal("detik mempengaruhi hash; frame seharusnya satu-satunya sumber")
	}
}
