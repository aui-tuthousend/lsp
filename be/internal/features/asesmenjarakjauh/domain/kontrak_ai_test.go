package domain_test

// Uji pemisahan kontrak indikator AI dari kriteria rubrik LSP (T17).
//
// Yang dibuktikan di sini adalah HAL YANG TIDAK BOLEH TERJADI. Uji jalur sukses
// untuk skor tidak ada -- dan itu disengaja: selama pemetaan T19 belum disahkan,
// tidak ada jalur sah yang menerbitkan skor rubrik dari hasil AI. Uji yang
// "berhasil" menerbitkan skor justru akan mengunci perilaku yang dilarang.

import (
	"strings"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// rubrikSah membentuk rubrik dengan status tertentu untuk uji gerbang.
func rubrikSah(status string) *domain.Rubric {
	return &domain.Rubric{
		ID:               "rub-1",
		SeriesCode:       "seri4",
		MovementLabel:    "s4_g1",
		StatusPengesahan: status,
		Indicators: []domain.RubricIndicator{
			{Criterion: "posisi_tangan", Weight: 0.3},
			{Criterion: "sudut_tongkat", Weight: 0.3},
			{Criterion: "keseimbangan", Weight: 0.4},
		},
	}
}

// TestRubrikDrafTidakBolehTerbit: rubrik draf menolak, apa pun status
// pemetaannya. Bahkan bila T19 kelak menyatakan pemetaan ada, rubrik draf tetap
// tidak boleh menerbitkan skor -- pengesahan rubrik dan pemetaan adalah dua
// gerbang terpisah dengan pemilik berbeda.
//
// Alasan yang diharapkan bergantung pada urutan gerbang: saat pemetaan belum
// ada, alasan pertama menyebut pemetaan (sebab yang lebih mendasar), bukan draf.
// Yang diuji adalah penolakannya, bukan urutan kalimatnya -- kecuali pada
// pemetaan yang sudah ada, di mana draf HARUS menjadi sebab yang disebut.
func TestRubrikDrafTidakBolehTerbit(t *testing.T) {
	for _, mapStatus := range []string{domain.MapBelumDipetakan, domain.MapDipetakan} {
		h := domain.PeriksaGerbangRubrikAI(rubrikSah("draf"), "s4_g1", mapStatus)
		if h.BolehMenerbitkanSkor {
			t.Fatalf("pemetaan %q: rubrik draf DIIZINKAN menerbitkan skor", mapStatus)
		}
		if h.Alasan == "" {
			t.Fatalf("pemetaan %q: ditolak tanpa alasan", mapStatus)
		}
		if mapStatus == domain.MapDipetakan && !strings.Contains(h.Alasan, "draf") {
			t.Fatalf("pemetaan ada: alasan tidak menyebut draf: %q", h.Alasan)
		}
	}
}

// TestTanpaPemetaanTidakBolehTerbit: rubrik yang SUDAH disahkan pun tidak
// cukup. Ini inti T17 -- rubrik sah tanpa pemetaan indikator tetap tidak boleh
// menghasilkan skor, karena tidak ada dasar menyatakan indikator AI mengukur
// kriteria rubrik.
func TestTanpaPemetaanTidakBolehTerbit(t *testing.T) {
	h := domain.PeriksaGerbangRubrikAI(rubrikSah("disahkan"), "s4_g1", domain.MapBelumDipetakan)
	if h.BolehMenerbitkanSkor {
		t.Fatal("rubrik disahkan + pemetaan belum ada: skor DIIZINKAN terbit")
	}
	if !strings.Contains(h.Alasan, "T19") {
		t.Fatalf("alasan tidak menunjuk pemilik pekerjaan (T19): %q", h.Alasan)
	}
}

// TestTanpaRubrikTidakBolehTerbit: label gerakan yang tidak punya rubrik LSP
// tidak boleh menghasilkan skor. Nil (bukan galat) adalah kontrak repository,
// jadi gerbang harus menanganinya sebagai penolakan, bukan panik.
func TestTanpaRubrikTidakBolehTerbit(t *testing.T) {
	for _, mapStatus := range []string{domain.MapBelumDipetakan, domain.MapDipetakan} {
		h := domain.PeriksaGerbangRubrikAI(nil, "s4_g9", mapStatus)
		if h.BolehMenerbitkanSkor {
			t.Fatalf("pemetaan %q: tanpa rubrik DIIZINKAN terbit", mapStatus)
		}
	}
}

// TestStatusPemetaanTakDikenalDitolak: nilai status baru yang kelak
// ditambahkan tidak boleh lolos diam-diam sebagai "boleh".
func TestStatusPemetaanTakDikenalDitolak(t *testing.T) {
	for _, s := range []string{"", "dipetakan_sebagian", "DIPETAKAN", "ya"} {
		h := domain.PeriksaGerbangRubrikAI(rubrikSah("disahkan"), "s4_g1", s)
		if h.BolehMenerbitkanSkor {
			t.Fatalf("status pemetaan %q DITERIMA sebagai sah", s)
		}
	}
}

// TestRubrikTanpaKriteriaDitolak: rubrik tanpa indikator tidak punya apa pun
// untuk dinilai. Menerbitkannya akan menghasilkan skor tanpa dasar perhitungan.
func TestRubrikTanpaKriteriaDitolak(t *testing.T) {
	r := rubrikSah("disahkan")
	r.Indicators = nil
	h := domain.PeriksaGerbangRubrikAI(r, "s4_g1", domain.MapDipetakan)
	if h.BolehMenerbitkanSkor {
		t.Fatal("rubrik tanpa kriteria DIIZINKAN terbit")
	}
}

// TestJalurSahHanyaBilaKeduanyaTerpenuhi: satu-satunya kombinasi yang lolos.
// Diuji supaya gerbang tidak menjadi terlalu ketat hingga tidak ada jalur sah
// sama sekali -- gerbang yang selalu menolak juga bug, hanya lebih sunyi.
func TestJalurSahHanyaBilaKeduanyaTerpenuhi(t *testing.T) {
	h := domain.PeriksaGerbangRubrikAI(rubrikSah("disahkan"), "s4_g1", domain.MapDipetakan)
	if !h.BolehMenerbitkanSkor {
		t.Fatalf("rubrik disahkan + pemetaan ada seharusnya boleh; alasan: %q", h.Alasan)
	}
	if h.Alasan != "" {
		t.Fatalf("jalur sah tidak boleh punya alasan penolakan: %q", h.Alasan)
	}
}

// TestKosakataTidakBeririsan: klaim "21 indikator AI dan 7 kriteria LSP tidak
// punya irisan" diuji, bukan diasumsikan. Daftar di sini disalin dari kedua
// sistem; bila kelak ada yang menambahkan nama yang sama di kedua sisi, uji ini
// gagal dan memaksa keputusan sadar.
func TestKosakataTidakBeririsan(t *testing.T) {
	ai := []string{
		"tinggi_loncatan", "postur_torso_tegak", "kelancaran_segmen",
		"orientasi_tongkat", "sudut_siku_pukulan", "keseimbangan_pasca_mendarat",
		"rotasi_torso", "stabilitas_pinggul",
	}
	lsp := []string{
		"posisi_tangan", "sudut_tongkat", "fokus_pandangan",
		"kecepatan", "keseimbangan", "kontrol_tongkat", "lintasan_tongkat",
	}
	if got := domain.KosakataBeririsan(ai, lsp); len(got) != 0 {
		t.Fatalf("kosakata beririsan: %v -- pemetaan otomatis akan menggoda di sini", got)
	}
}

// TestNamaMiripTetapBerbeda: kasus yang paling mungkin memicu konversi otomatis.
// `orientasi_tongkat` (derajat, sumbu tongkat) bukan `sudut_tongkat` (kriteria
// rubrik); `keseimbangan_pasca_mendarat` bukan `keseimbangan`. Keduanya lolos
// dari pencocokan longgar, dan itulah bahayanya.
func TestNamaMiripTetapBerbeda(t *testing.T) {
	pasangan := [][2]string{
		{"orientasi_tongkat", "sudut_tongkat"},
		{"keseimbangan_pasca_mendarat", "keseimbangan"},
		{"stabilitas_jarak_tangan", "posisi_tangan"},
	}
	for _, p := range pasangan {
		if got := domain.KosakataBeririsan([]string{p[0]}, []string{p[1]}); len(got) != 0 {
			t.Fatalf("%q dianggap sama dengan %q", p[0], p[1])
		}
	}
}

// TestKriteriaRubrikTerurut: keluaran dipakai di laporan audit, jadi urutan
// harus stabil. Urutan map Go acak dan akan membuat dua laporan identik tampak
// berbeda.
func TestKriteriaRubrikTerurut(t *testing.T) {
	got := domain.KriteriaRubrik(rubrikSah("draf"))
	want := []string{"keseimbangan", "posisi_tangan", "sudut_tongkat"}
	if len(got) != len(want) {
		t.Fatalf("panjang %d, mau %d", len(got), len(want))
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("kriteria[%d] = %q, mau %q (harus terurut)", i, got[i], want[i])
		}
	}
	if domain.KriteriaRubrik(nil) != nil {
		t.Fatal("rubrik nil seharusnya menghasilkan nil")
	}
}

// TestKosakataTidakDikenalTerurut: daftar indikator tak dikenal dipakai di
// pesan dan audit; urutan acak membuatnya tidak bisa dibandingkan antar-run.
func TestKosakataTidakDikenalTerurut(t *testing.T) {
	k := domain.KosakataDari([]domain.IndikatorAI{
		{IndicatorID: "tinggi_loncatan"},
		{IndicatorID: "rotasi_torso"},
	})
	got := k.TidakDikenal([]string{"zzz", "tinggi_loncatan", "aaa", "rotasi_torso"})
	if len(got) != 2 || got[0] != "aaa" || got[1] != "zzz" {
		t.Fatalf("tidak dikenal = %v, mau [aaa zzz] terurut", got)
	}
	if !k.Dikenal("tinggi_loncatan") {
		t.Fatal("indikator terdaftar tidak dikenali")
	}
	if k.Dikenal("tidak_ada") {
		t.Fatal("indikator tak terdaftar dianggap dikenal")
	}
}

// TestMapStatusSah menutup daftar nilai yang dikenal.
func TestMapStatusSah(t *testing.T) {
	for _, s := range []string{domain.MapBelumDipetakan, domain.MapDipetakan} {
		if !domain.MapStatusSah(s) {
			t.Fatalf("%q seharusnya sah", s)
		}
	}
	for _, s := range []string{"", "DIPETAKAN", "dipetakan_sebagian"} {
		if domain.MapStatusSah(s) {
			t.Fatalf("%q seharusnya tidak sah", s)
		}
	}
}
