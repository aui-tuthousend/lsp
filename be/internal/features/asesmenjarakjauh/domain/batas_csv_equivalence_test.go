package domain_test

// Uji kesetaraan CSV -> batas efektif (T18), bagian dari skenario pengujian
// pada spesifikasi:
//
//   - CSV yang sama diproses dua kali menghasilkan hash sama.
//   - CSV berbeda tetapi secara logis menghasilkan batas efektif yang sama
//     menghasilkan hash sama setelah kanonisasi.
//
// LSP tidak mem-parse CSV: detik diubah menjadi frame oleh analyzer, dan yang
// dikirim ke LSP adalah frame. Karena itu uji ini membuktikan hal yang tepat di
// lapisan LSP, yaitu bahwa bentuk CSV permukaan (jumlah desimal, CRLF, spasi)
// tidak pernah mencapai hash -- hanya frame hasil pembulatannya.

import (
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// csvKeGerakan meniru aturan analyzer: frame = int(round(detik * fps)),
// dijepit ke [0, nFrames]. Fungsi ini menyalin aturan tersebut secara lokal
// supaya uji memperlihatkan bahwa yang sampai ke LSP adalah frame, bukan teks.
func csvKeGerakan(t *testing.T, fps float64, nFrames int, baris []struct {
	Label        string
	MulaiDetik   float64
	SelesaiDetik float64
}) []domain.AnalyzedMovement {
	t.Helper()
	out := make([]domain.AnalyzedMovement, 0, len(baris))
	for _, b := range baris {
		s := int(b.MulaiDetik*fps + 0.5)
		e := int(b.SelesaiDetik*fps + 0.5)
		if s < 0 {
			s = 0
		}
		if e > nFrames {
			e = nFrames
		}
		out = append(out, domain.AnalyzedMovement{
			MovementID:     b.Label,
			Kind:           domain.KindGerakan,
			StartFrame:     s,
			EndFrame:       e,
			StartS:         b.MulaiDetik,
			EndS:           b.SelesaiDetik,
			BoundarySource: domain.BoundaryVerified,
		})
	}
	return out
}

// TestCSVSetaraMenghasilkanHashSama: dua CSV yang ditulis berbeda (desimal
// panjang vs pendek) tetapi membulat ke frame yang sama menghasilkan hash sama.
func TestCSVSetaraMenghasilkanHashSama(t *testing.T) {
	type baris = struct {
		Label        string
		MulaiDetik   float64
		SelesaiDetik float64
	}

	// CSV A: detik "rapi".
	a := []baris{
		{"s1_g1", 0, 1},
		{"s1_g2", 1, 2},
		{"s1_g3", 2, 3},
	}
	// CSV B: detik dengan galat pembulatan di bawah setengah frame. Setelah
	// dikali 30 dan dibulatkan, frame-nya identik dengan CSV A.
	b := []baris{
		{"s1_g1", 0.0001, 1.0001},
		{"s1_g2", 1.0002, 2.0002},
		{"s1_g3", 2.0003, 2.9999},
	}

	h1, _, err := domain.BatasSHA256DariMovements(csvKeGerakan(t, 30, 90, a))
	if err != nil {
		t.Fatalf("hash CSV A: %v", err)
	}
	h2, _, err := domain.BatasSHA256DariMovements(csvKeGerakan(t, 30, 90, b))
	if err != nil {
		t.Fatalf("hash CSV B: %v", err)
	}
	if h1 != h2 {
		t.Fatalf("CSV yang sama secara logis menghasilkan hash berbeda:\n%s\n%s", h1, h2)
	}
}

// TestCSVBerbedaFrameMenghasilkanHashBerbeda: perbedaan yang MELEWATI batas
// pembulatan mengubah hash. Tanpa uji ini, "hash sama untuk input setara" bisa
// dicapai secara salah dengan mengabaikan frame sama sekali.
func TestCSVBerbedaFrameMenghasilkanHashBerbeda(t *testing.T) {
	type baris = struct {
		Label        string
		MulaiDetik   float64
		SelesaiDetik float64
	}
	a := []baris{{"s1_g1", 0, 1}, {"s1_g2", 1, 2}}
	// g2 digeser 2 frame (0,0667 s) -- jelas melewati pembulatan.
	b := []baris{{"s1_g1", 0, 1}, {"s1_g2", 1.0667, 2}}

	h1, _, _ := domain.BatasSHA256DariMovements(csvKeGerakan(t, 30, 90, a))
	h2, _, _ := domain.BatasSHA256DariMovements(csvKeGerakan(t, 30, 90, b))
	if h1 == h2 {
		t.Fatal("pergeseran 2 frame tidak mengubah hash")
	}
}

// TestCSVSamaDuaKaliHashSama: sifat dasar idempotensi.
func TestCSVSamaDuaKaliHashSama(t *testing.T) {
	type baris = struct {
		Label        string
		MulaiDetik   float64
		SelesaiDetik float64
	}
	in := []baris{{"s1_g1", 0, 0.5}, {"s1_g2", 0.5, 1}}
	h1, _, _ := domain.BatasSHA256DariMovements(csvKeGerakan(t, 30, 60, in))
	h2, _, _ := domain.BatasSHA256DariMovements(csvKeGerakan(t, 30, 60, in))
	if h1 != h2 {
		t.Fatalf("input sama menghasilkan hash berbeda: %s vs %s", h1, h2)
	}
}

// TestCSVMentahBukanRepresentasiKanonik: teks CSV itu sendiri tidak boleh
// dianggap identitas batas. Dua CSV berbeda teks yang menghasilkan batas sama
// harus sama hash-nya (sudah diuji di atas); sebaliknya, hash atas teks CSV
// berbeda dengan hash jalur kanonik, dan itu harus disadari pemanggil.
func TestCSVMentahBukanRepresentasiKanonik(t *testing.T) {
	type baris = struct {
		Label        string
		MulaiDetik   float64
		SelesaiDetik float64
	}
	mv := csvKeGerakan(t, 30, 90, []baris{{"s1_g1", 0, 1}})
	h, doc, err := domain.BatasSHA256DariMovements(mv)
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	raw, _ := doc.Bytes()
	if len(raw) == 0 {
		t.Fatal("dokumen kanonik kosong")
	}
	// Dokumen kanonik tidak boleh memuat teks CSV (koma sebagai pemisah field,
	// header, atau satuan detik).
	for _, terlarang := range []string{"mulai_s", "selesai_s", "clip,", "\r\n"} {
		if containsSub(string(raw), terlarang) {
			t.Fatalf("dokumen kanonik memuat sisa CSV %q: %s", terlarang, raw)
		}
	}
	if h == "" {
		t.Fatal("hash kosong")
	}
}

func containsSub(s, sub string) bool {
	if len(sub) == 0 || len(sub) > len(s) {
		return false
	}
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return true
		}
	}
	return false
}
