package domain

// Pemisahan kontrak indikator AI dari kriteria rubrik LSP (T17).
//
// Dua sistem ini memakai kosakata yang berbeda dan TIDAK punya irisan:
//
//	Alumada (21 indikator teknis):  tinggi_loncatan, postur_torso_tegak,
//	                                kelancaran_segmen, orientasi_tongkat, ...
//	LSP (7 kriteria rubrik):        posisi_tangan, sudut_tongkat,
//	                                fokus_pandangan, kecepatan, ...
//
// Berkas ini tidak memetakan keduanya. Pemetaan substantif adalah tugas T19 dan
// wajib divalidasi instruktur. Yang dikerjakan di sini adalah menjaga agar
// ketiadaan pemetaan itu TIDAK berubah diam-diam menjadi skor: setiap jalur
// yang akan menerbitkan skor rubrik harus melewati gerbang di bawah, dan
// gerbang itu menolak selama pemetaan belum ada.
//
// Kenapa tidak boleh dikonversi otomatis berdasarkan kemiripan nama: beberapa
// nama memang mirip (`sudut_tongkat` vs `orientasi_tongkat`,
// `keseimbangan_pasca_mendarat` vs `keseimbangan`). Kemiripan nama adalah
// alasan paling menggoda dan paling salah untuk menyatakan dua pengukuran
// mengukur hal yang sama -- satu bersatuan derajat, yang lain skor 0..1 hasil
// agregasi pose, dan tidak ada cara memeriksa kesetaraannya tanpa keputusan
// instruktur.

import (
	"fmt"
	"sort"
	"strings"
)

// Status pemetaan indikator AI ke kriteria LSP (kolom
// remote_assessment_ai_runs.indicator_map_status).
const (
	// MapBelumDipetakan berarti TIDAK ADA pemetaan sah. Skor rubrik dari run
	// seperti ini dilarang -- bukan "diizinkan dengan peringatan".
	MapBelumDipetakan = "belum_dipetakan"
	// MapDipetakan berarti pemetaan ada (T19). Skor masih tunduk pada gerbang
	// rubrik: rubrik LSP wajib berstatus "disahkan".
	MapDipetakan = "dipetakan"
)

// MapStatusSah melaporkan apakah status pemetaan termasuk nilai yang dikenal.
// Dipakai sebelum menyimpan agar nilai baru yang kelak ditambahkan tidak lolos
// tanpa disengaja.
func MapStatusSah(s string) bool {
	return s == MapBelumDipetakan || s == MapDipetakan
}

// IndikatorAI adalah satu identitas pengukuran milik engine Alumada.
//
// Ini BUKAN RubricIndicator. Membedakan tipe -- bukan hanya nama kolom --
// membuat kekeliruan "indikator AI = kriteria rubrik" tidak bisa lolos
// kompilasi: mengisi []IndikatorAI ke parameter []RubricIndicator gagal di
// build, bukan baru ketahuan saat skor terbit.
type IndikatorAI struct {
	IndicatorID string
	Nama        string
	Satuan      string
}

// KriteriaLSP adalah satu kriteria penilaian milik rubrik LSP.
//
// Alias tipis di atas RubricIndicator supaya pembaca mendapat nama yang
// menyebut pemiliknya. Sengaja TIDAK punya metode konversi ke/dari
// IndikatorAI: ketiadaan metode itu adalah bagian dari pagarnya.
type KriteriaLSP = RubricIndicator

// KosakataAI adalah daftar tertutup indikator yang dikenali LSP.
//
// "Tertutup" di sini berarti: indikator di luar daftar tetap DISIMPAN sebagai
// observasi (pengukuran tidak boleh hilang), tetapi TIDAK dianggap kriteria.
// Bedanya penting -- menolak menyimpan indikator tak dikenal akan menghapus
// pengukuran hanya karena kosakata berubah, sedangkan menerimanya sebagai
// kriteria akan menerbitkan skor tanpa dasar.
type KosakataAI struct {
	IDs map[string]IndikatorAI
}

// KosakataDari membentuk kosakata dari daftar indikator.
func KosakataDari(items []IndikatorAI) KosakataAI {
	m := make(map[string]IndikatorAI, len(items))
	for _, it := range items {
		m[it.IndicatorID] = it
	}
	return KosakataAI{IDs: m}
}

// Dikenal melaporkan apakah sebuah indikator ada di daftar tertutup.
func (k KosakataAI) Dikenal(indicatorID string) bool {
	_, ok := k.IDs[indicatorID]
	return ok
}

// TidakDikenal mengembalikan id indikator yang tidak ada di daftar, terurut.
//
// Terurut supaya pesan galat dan audit bisa dibandingkan antar-run; urutan map
// Go acak dan akan membuat dua laporan yang sama tampak berbeda.
func (k KosakataAI) TidakDikenal(ids []string) []string {
	var out []string
	for _, id := range ids {
		if !k.Dikenal(id) {
			out = append(out, id)
		}
	}
	sort.Strings(out)
	return out
}

// PenilaianRubrik menentukan apakah hasil AI boleh menjadi skor rubric.
//
// Mengembalikan galat yang MENYEBUT sebabnya. Ini disengaja: "ditolak" tanpa
// alasan memaksa pembaca menebak, dan tebakan pertama biasanya "bug", bukan
// "memang belum ada pemetaan".
type HasilGerbangRubrik struct {
	// BolehMenerbitkanSkor false berarti skor rubrik TIDAK boleh ditulis dari
	// hasil AI. Observasi AI tetap boleh disimpan.
	BolehMenerbitkanSkor bool
	// Alasan diisi bila BolehMenerbitkanSkor false.
	Alasan string
}

// PeriksaGerbangRubrikAI menilai apakah sebuah run AI boleh menghasilkan skor
// rubrik LSP untuk satu gerakan.
//
// Input `rubric` adalah rubrik LSP yang dibaca dari database LSP, BUKAN status
// yang dikirim engine. Perbedaan ini adalah inti T17: payload engine boleh
// mengaku apa saja tentang rubriknya sendiri, dan klaim itu hanya berguna
// sebagai provenance.
//
// Semua pemeriksaan dijalankan sebelum menyimpulkan "boleh", dan yang pertama
// gagal menentukan alasannya -- urutan dipilih dari yang paling mendasar:
// ada-tidaknya rubrik lebih dulu, karena tanpa rubrik tidak ada yang bisa
// diperiksa berikutnya.
func PeriksaGerbangRubrikAI(
	rubric *Rubric,
	movementLabel string,
	mapStatus string,
) HasilGerbangRubrik {
	if !MapStatusSah(mapStatus) {
		return HasilGerbangRubrik{Alasan: fmt.Sprintf(
			"status pemetaan %q tidak dikenal; skor rubrik tidak boleh diterbitkan", mapStatus)}
	}
	if mapStatus == MapBelumDipetakan {
		return HasilGerbangRubrik{Alasan: fmt.Sprintf(
			"pemetaan indikator AI ke kriteria LSP belum ada untuk %q, jadi hasil "+
				"pengukuran tidak boleh menjadi skor rubrik; pemetaan adalah T19 dan "+
				"wajib disahkan instruktur", movementLabel)}
	}
	return PeriksaRubrikLSP(rubric, movementLabel)
}

// PeriksaRubrikLSP memeriksa SYARAT RUBRIK saja, tanpa melihat status pemetaan.
//
// Dipisah supaya pemanggil bisa melaporkan DUA sebab yang berbeda secara
// terpisah: "rubriknya draf" dan "pemetaannya belum ada" adalah dua masalah
// dengan pemilik berbeda -- yang pertama milik instruktur, yang kedua milik
// T19. Menggabungkannya membuat laporan audit menyalahkan pihak yang salah.
func PeriksaRubrikLSP(rubric *Rubric, movementLabel string) HasilGerbangRubrik {
	tolak := func(format string, args ...any) HasilGerbangRubrik {
		return HasilGerbangRubrik{Alasan: fmt.Sprintf(format, args...)}
	}
	if rubric == nil {
		return tolak(
			"tidak ada rubrik LSP aktif untuk gerakan %q; status rubrik yang "+
				"dikirim engine bukan pengganti", movementLabel)
	}
	// Dibandingkan eksplisit, bukan != "draf": status baru yang kelak
	// ditambahkan tidak boleh otomatis lolos gerbang ini.
	if rubric.StatusPengesahan != "disahkan" {
		return tolak(
			"rubrik LSP %s/%s berstatus %q; skor hanya dari rubrik yang disahkan",
			rubric.SeriesCode, rubric.MovementLabel, rubric.StatusPengesahan)
	}
	if len(rubric.Indicators) == 0 {
		return tolak(
			"rubrik LSP %s/%s tidak memuat kriteria; tidak ada yang bisa dinilai",
			rubric.SeriesCode, rubric.MovementLabel)
	}
	return HasilGerbangRubrik{BolehMenerbitkanSkor: true}
}

// KriteriaRubrik mengembalikan kriteria rubrik LSP sebagai himpunan id,
// terurut. Dipakai untuk membandingkan kosakata dan untuk laporan audit.
func KriteriaRubrik(r *Rubric) []string {
	if r == nil {
		return nil
	}
	out := make([]string, 0, len(r.Indicators))
	for _, ind := range r.Indicators {
		out = append(out, ind.Criterion)
	}
	sort.Strings(out)
	return out
}

// KosakataBeririsan melaporkan id yang muncul di kedua kelompok.
//
// Fungsi ini ada untuk membuat klaim "tidak ada irisan" bisa DIUKUR, bukan
// diasumsikan. Saat T19 menambahkan pemetaan, irisan yang tiba-tiba muncul
// adalah sinyal yang harus diperiksa manusia -- bukan otomatis dianggap benar.
func KosakataBeririsan(ai []string, lsp []string) []string {
	set := make(map[string]struct{}, len(lsp))
	for _, s := range lsp {
		set[s] = struct{}{}
	}
	var out []string
	for _, s := range ai {
		if _, ok := set[s]; ok {
			out = append(out, s)
		}
	}
	sort.Strings(out)
	return out
}

// normalisasiID menyamakan bentuk id untuk PERBANDINGAN saja.
//
// Dipakai oleh KosakataBeririsan saat memanggilnya dengan data mentah dari dua
// sistem yang konvensinya bisa berbeda (huruf besar/kecil, spasi). Tidak
// dipakai untuk menyimpulkan kesetaraan kriteria: dua id yang sama setelah
// normalisasi tetap dua entitas berbeda sampai pemetaan T19 menyatakannya.
func normalisasiID(s string) string {
	return strings.ToLower(strings.TrimSpace(s))
}
