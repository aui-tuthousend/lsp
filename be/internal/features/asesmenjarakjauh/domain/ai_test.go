package domain

import (
	"errors"
	"testing"
)

// Uji aturan T01 yang paling mudah dilanggar tanpa terlihat: indikator yang
// tidak dapat diamati harus TANPA nilai dan BERALASAN, dan skor AI tidak boleh
// terbit pada gerakan yang batasnya belum diverifikasi manusia.

func f(v float64) *float64 { return &v }
func s(v string) *string   { return &v }
func i(v int) *int         { return &v }

func TestValidasiAIIndicator_UnobservableTanpaNilai(t *testing.T) {
	// Kasus sah: unobservable, nilai nil, alasan terisi.
	ok := AIIndicator{
		IndicatorID:        "kedalaman_kuda_kuda",
		Status:             AIUnobservable,
		Observability:      0,
		NFramesTotal:       30,
		NFramesObserved:    0,
		AlasanUnobservable: s("landmark left_heel/right_heel tidak diekstrak pipeline pose"),
	}
	if err := ValidasiAIIndicator(ok); err != nil {
		t.Fatalf("unobservable sah ditolak: %v", err)
	}

	// Nilai 0 pada indikator unobservable: inilah kesalahan yang harus tertangkap.
	// 0 bukan "tidak terukur", dan setelah tersimpan tidak bisa dibedakan lagi.
	zeroHiding := ok
	zeroHiding.Nilai = f(0)
	if err := ValidasiAIIndicator(zeroHiding); !errors.Is(err, ErrAIUnobservableHasValue) {
		t.Fatalf("unobservable bernilai 0 harus ditolak, dapat: %v", err)
	}

	// Nilai bukan nol juga harus ditolak.
	realValue := ok
	realValue.Nilai = f(22.5)
	if err := ValidasiAIIndicator(realValue); !errors.Is(err, ErrAIUnobservableHasValue) {
		t.Fatalf("unobservable bernilai harus ditolak, dapat: %v", err)
	}

	// Alasan kosong / spasi saja harus ditolak: "tidak ada data" tanpa sebab
	// tidak bisa diperiksa siapa pun.
	noReason := ok
	noReason.AlasanUnobservable = s("   ")
	if err := ValidasiAIIndicator(noReason); !errors.Is(err, ErrAIUnobservableNoReason) {
		t.Fatalf("alasan kosong harus ditolak, dapat: %v", err)
	}
	noReason2 := ok
	noReason2.AlasanUnobservable = nil
	if err := ValidasiAIIndicator(noReason2); !errors.Is(err, ErrAIUnobservableNoReason) {
		t.Fatalf("alasan nil harus ditolak, dapat: %v", err)
	}
}

func TestValidasiAIIndicator_TerukurWajibPunyaNilai(t *testing.T) {
	for _, status := range []string{AICompliant, AINeedsImprovement, AIObserved} {
		tanpaNilai := AIIndicator{
			IndicatorID:     "postur_torso_tegak",
			Status:          status,
			Observability:   0.9,
			NFramesTotal:    30,
			NFramesObserved: 27,
		}
		if err := ValidasiAIIndicator(tanpaNilai); !errors.Is(err, ErrAIObservedNoValue) {
			t.Fatalf("status %s tanpa nilai harus ditolak, dapat: %v", status, err)
		}

		denganNilai := tanpaNilai
		denganNilai.Nilai = f(12.0)
		if err := ValidasiAIIndicator(denganNilai); err != nil {
			t.Fatalf("status %s dengan nilai harus lolos, dapat: %v", status, err)
		}
	}

	// Status tak dikenal tidak boleh lolos diam-diam: peran/status baru tidak
	// otomatis membuka jalan.
	asing := AIIndicator{IndicatorID: "x", Status: "bagus", Observability: 1}
	if err := ValidasiAIIndicator(asing); !errors.Is(err, ErrAIUnknownStatus) {
		t.Fatalf("status tak dikenal harus ditolak, dapat: %v", err)
	}
}

func TestValidasiAIIndicator_BatasAngka(t *testing.T) {
	base := AIIndicator{
		IndicatorID:     "postur_torso_tegak",
		Status:          AICompliant,
		Nilai:           f(5),
		Observability:   1,
		NFramesTotal:    30,
		NFramesObserved: 30,
	}

	obs := base
	obs.Observability = 1.5
	if err := ValidasiAIIndicator(obs); !errors.Is(err, ErrAIInvalidObservability) {
		t.Fatalf("observability 1.5 harus ditolak, dapat: %v", err)
	}

	frames := base
	frames.NFramesObserved = 31
	if err := ValidasiAIIndicator(frames); !errors.Is(err, ErrAIInvalidFrames) {
		t.Fatalf("n_frames_observed > total harus ditolak, dapat: %v", err)
	}

	neg := base
	neg.NFramesObserved = -1
	if err := ValidasiAIIndicator(neg); !errors.Is(err, ErrAIInvalidFrames) {
		t.Fatalf("n_frames_observed negatif harus ditolak, dapat: %v", err)
	}
}

func TestValidasiAIMovement_SkorHanyaSaatSelesai(t *testing.T) {
	ind := AIIndicator{
		IndicatorID:     "postur_torso_tegak",
		Status:          AICompliant,
		Nilai:           f(3),
		Observability:   0.95,
		NFramesTotal:    30,
		NFramesObserved: 28,
	}

	selesai := AIMovement{
		Idx: 0, AIScore: f(82.0), Coverage: 0.9, Status: AISelesai,
		BoundarySource: BoundaryVerified, Indicators: []AIIndicator{ind},
	}
	if err := ValidasiAIMovement(selesai); err != nil {
		t.Fatalf("gerakan selesai sah ditolak: %v", err)
	}

	// Selesai tapi tanpa skor: laporan akan berbunyi "selesai" tanpa angka.
	noScore := selesai
	noScore.AIScore = nil
	if err := ValidasiAIMovement(noScore); !errors.Is(err, ErrAIScoreMissing) {
		t.Fatalf("completed tanpa skor harus ditolak, dapat: %v", err)
	}

	// Incomplete tapi punya skor: skor yang tidak boleh dipakai tapi tetap
	// terlihat di laporan.
	incompleteScored := selesai
	incompleteScored.Status = AIIncomplete
	if err := ValidasiAIMovement(incompleteScored); !errors.Is(err, ErrAIScoreOnIncomplete) {
		t.Fatalf("incomplete dengan skor harus ditolak, dapat: %v", err)
	}

	// Skor AI pada batas yang belum diverifikasi manusia. Detektor batas hanya
	// F1@14f 0,263; skor darinya tidak boleh terbit.
	unverified := selesai
	unverified.BoundarySource = BoundaryProposed
	if err := ValidasiAIMovement(unverified); !errors.Is(err, ErrAIScoreOnUnverifiedBoundary) {
		t.Fatalf("skor pada batas PROPOSED harus ditolak, dapat: %v", err)
	}

	// Rentang nilai: engine melaporkan 0..100, bukan 0..1.
	outOfRange := selesai
	outOfRange.AIScore = f(150)
	if err := ValidasiAIMovement(outOfRange); !errors.Is(err, ErrAIScoreOutOfRange) {
		t.Fatalf("skor 150 harus ditolak, dapat: %v", err)
	}

	coverage := selesai
	coverage.Coverage = 1.4
	if err := ValidasiAIMovement(coverage); !errors.Is(err, ErrAIInvalidCoverage) {
		t.Fatalf("coverage 1.4 harus ditolak, dapat: %v", err)
	}
}

func TestValidasiAIMovement_MeneruskanKesalahanIndikator(t *testing.T) {
	// Gerakan yang sah secara tingkat gerakan, tetapi indikatornya melanggar
	// aturan: harus ditolak. Kalau tidak, satu indikator buruk bisa lolos karena
	// pemeriksa hanya melihat skor gerakan.
	mv := AIMovement{
		Idx: 0, AIScore: f(70), Coverage: 0.8, Status: AISelesai,
		BoundarySource: BoundaryVerified,
		Indicators: []AIIndicator{{
			IndicatorID:   "kedalaman_kuda_kuda",
			Status:        AIUnobservable,
			Nilai:         f(0), // pelanggaran
			Observability: 0,
		}},
	}
	if err := ValidasiAIMovement(mv); !errors.Is(err, ErrAIUnobservableHasValue) {
		t.Fatalf("pelanggaran indikator harus diteruskan, dapat: %v", err)
	}
}

func TestAISummary_TidakPernahPunyaKeputusanKelulusan(t *testing.T) {
	// Klaim T01: sistem tidak menetapkan kelulusan dari AI. Metode ini ada
	// supaya klien yang menanyakannya mendapat jawaban eksplisit.
	var sum AISummary
	if sum.PunyaKeputusanKelulusan() {
		t.Fatal("AISummary tidak boleh punya keputusan kelulusan")
	}
}
