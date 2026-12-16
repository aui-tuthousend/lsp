package app

// T20: klasifikasi status penilaian.
//
// Uji ini ada karena kesalahan klasifikasi TIDAK terlihat sebagai kegagalan:
// penolakan yang salah ditandai "terbit" membuat asesor mengira ada penilaian
// padahal skornya tidak pernah diterbitkan. Kasus yang paling mudah terlewat
// adalah laporan SAH yang berisi penolakan -- strukturnya benar, jumlah
// indikatornya benar, tetapi `ai_technical_score` null.

import (
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

func TestStatusPenilaian(t *testing.T) {
	kasus := []struct {
		nama    string
		res     *domain.AnalyzeResult
		mau     string
		alasan  bool
		catatan string
	}{
		{
			nama: "penilaian tidak diminta",
			res:  &domain.AnalyzeResult{},
			mau:  domain.AssessmentTidakDiminta,
		},
		{
			nama: "laporan terbit dengan skor",
			res: &domain.AnalyzeResult{AssessmentJSON: []byte(`{
				"summary": {"status":"completed","ai_technical_score":72.5,"penolakan":[]}
			}`)},
			mau: domain.AssessmentTerbit,
		},
		{
			// Kasus yang dulu salah: laporan sah, tapi skor null. Ini
			// "belum bisa dinilai", bukan "terbit".
			nama: "laporan incomplete tanpa skor",
			res: &domain.AnalyzeResult{AssessmentJSON: []byte(`{
				"summary": {"status":"incomplete","ai_technical_score":null,
					"penolakan":["rubrik seri2 v1 berstatus 'draf', bukan 'disahkan_instruktur'."]}
			}`)},
			mau:    domain.AssessmentDitolak,
			alasan: true,
		},
		{
			nama: "skor nol tetap terbit",
			res: &domain.AnalyzeResult{AssessmentJSON: []byte(`{
				"summary": {"status":"completed","ai_technical_score":0,"penolakan":[]}
			}`)},
			// 0 adalah nilai yang SAH. Membacanya sebagai "tidak terbit" akan
			// menyembunyikan gerakan yang benar-benar buruk.
			mau: domain.AssessmentTerbit,
		},
		{
			nama: "blok penolakan rubrik",
			res: &domain.AnalyzeResult{
				AssessmentJSON:  []byte(`{"error":{"kind":"rubric_rejected","message":"rubrik draf"}}`),
				AssessmentError: "rubric_rejected: rubrik draf",
			},
			mau:    domain.AssessmentDitolak,
			alasan: true,
		},
		{
			nama: "blok penolakan pengukuran",
			res: &domain.AnalyzeResult{
				AssessmentJSON:  []byte(`{"error":{"kind":"measurement_rejected","message":"segmen di luar video"}}`),
				AssessmentError: "measurement_rejected: segmen di luar video",
			},
			mau:    domain.AssessmentDitolak,
			alasan: true,
		},
		{
			// Engine tidak bisa dimuat: ini kegagalan, bukan keputusan rubrik.
			nama: "engine tidak tersedia",
			res: &domain.AnalyzeResult{
				AssessmentJSON:  []byte(`{"error":{"kind":"engine_unavailable","message":"torch hilang"}}`),
				AssessmentError: "engine_unavailable: torch hilang",
			},
			mau:    domain.AssessmentGagalTeknis,
			alasan: true,
		},
		{
			nama: "engine gagal tak terduga",
			res: &domain.AnalyzeResult{
				AssessmentJSON:  []byte(`{"error":{"kind":"engine_failed","message":"KeyError"}}`),
				AssessmentError: "engine_failed: KeyError",
			},
			mau:    domain.AssessmentGagalTeknis,
			alasan: true,
		},
		{
			// Jenis tak dikenal -> gagal_teknis. Menganggapnya "ditolak" akan
			// menyamarkan kerusakan sebagai keputusan rubrik.
			nama: "jenis penolakan tak dikenal",
			res: &domain.AnalyzeResult{
				AssessmentJSON:  []byte(`{"error":{"kind":"sesuatu_yang_baru","message":"?"}}`),
				AssessmentError: "sesuatu_yang_baru: ?",
			},
			mau:    domain.AssessmentGagalTeknis,
			alasan: true,
		},
	}

	for _, k := range kasus {
		t.Run(k.nama, func(t *testing.T) {
			if got := statusPenilaian(k.res); got != k.mau {
				t.Errorf("status = %q, mau %q", got, k.mau)
			}
			alasan := alasanStatusPenilaian(k.res)
			if k.alasan && alasan == "" {
				t.Error("status non-terbit wajib punya alasan")
			}
			if !k.alasan && alasan != "" {
				t.Errorf("status terbit tidak boleh punya alasan, dapat %q", alasan)
			}
		})
	}
}

// TestAlasanPenolakanTerbacaDariLaporan memastikan sebab penolakan diambil dari
// `penolakan[]` ketika engine mengirim laporan sah tanpa skor.
//
// Tanpa ini, constraint DB "ditolak wajib beralasan" akan menolak penyimpanan
// status, sehingga job dengan rubrik draf gagal disimpan alih-alih tercatat
// sebagai ditolak.
func TestAlasanPenolakanTerbacaDariLaporan(t *testing.T) {
	res := &domain.AnalyzeResult{AssessmentJSON: []byte(`{
		"summary": {"status":"incomplete","ai_technical_score":null,
			"penolakan":["indikator 'tinggi_loncatan': arah 'dua_arah' wajib punya 'target'",
			             "coverage 0.25 < ambang 0.75"]}
	}`)}
	alasan := alasanStatusPenilaian(res)
	if alasan == "" {
		t.Fatal("alasan kosong padahal penolakan ada")
	}
	// Dua sebab digabung: pembaca harus melihat keduanya, bukan hanya yang
	// pertama kebetulan muncul.
	for _, mau := range []string{"tinggi_loncatan", "coverage"} {
		if !contains(alasan, mau) {
			t.Errorf("alasan %q tidak menyebut %q", alasan, mau)
		}
	}
	if got := statusPenilaian(res); got != domain.AssessmentDitolak {
		t.Errorf("status = %q, mau ditolak", got)
	}
}

func contains(s, sub string) bool {
	return len(sub) == 0 || (len(s) >= len(sub) && indexOf(s, sub) >= 0)
}

func indexOf(s, sub string) int {
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return i
		}
	}
	return -1
}
