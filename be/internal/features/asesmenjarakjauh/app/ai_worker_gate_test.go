package app

// Uji gerbang rubrik jalur worker (T17).
//
// Yang dibuktikan: jalur worker TIDAK BISA menyimpan skor rubrik tanpa rubrik
// LSP yang sah DAN pemetaan yang disahkan. Uji ini menegaskan penolakan, bukan
// jalur sukses skor -- selama T19 belum ada, jalur sukses itu memang tidak
// boleh ada.

import (
	"context"
	"errors"
	"strings"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

func rubrikUji(id string, status string) *domain.Rubric {
	return &domain.Rubric{
		ID:               id,
		SeriesCode:       "seri4",
		MovementLabel:    "s4_g1",
		StatusPengesahan: status,
		Indicators: []domain.RubricIndicator{
			{Criterion: "posisi_tangan", Weight: 0.5},
			{Criterion: "sudut_tongkat", Weight: 0.5},
		},
	}
}

// blokBerskor membentuk blok assessment yang MEMBAWA skor, supaya bisa
// dibuktikan bahwa skornya dicabut.
func blokBerskor(mvID string) []byte {
	return []byte(`{
		"job_id": null,
		"engine_version": "t01.1",
		"movements": [{
			"idx": 0,
			"movement_id": "` + mvID + `",
			"ai_score": 3.5,
			"coverage": 0.9,
			"status": "completed",
			"boundary_source": "verified",
			"indicators": [{
				"indicator_id": "tinggi_loncatan",
				"status": "compliant",
				"nilai": 0.45,
				"skor_0_1": 0.92,
				"bobot_rubrik": 0.25,
				"observability": 0.95,
				"frame_start": 10,
				"frame_end": 40,
				"timestamp_start": 0.33,
				"timestamp_end": 1.33,
				"clip_ref": "clip-0-10-40.mp4"
			}]
		}],
		"summary": {
			"rubric_series": "seri4",
			"rubric_version": 1,
			"rubric_status": "disahkan_instruktur",
			"status": "completed",
			"ai_technical_score": 3.5,
			"coverage": 0.9,
			"coverage_minimum": 0.65,
			"penolakan": []
		},
		"keputusan_akhir": false
	}`)
}

// batasHashTetap memberi hash batas yang sah untuk fixture tanpa *testing.T.
//
// Nilai hash dihitung dari gerakan default lewat jalur kanonis yang sama
// dengan produksi, bukan ditulis sebagai literal: literal akan lolos uji
// format tetapi tidak membuktikan apa pun tentang kanonisasinya.
var batasHashTetap = func() func() *string {
	h, _, err := domain.BatasSHA256DariMovements([]domain.AnalyzedMovement{{
		MovementID: "s4_g1", StartFrame: 0, EndFrame: 30,
		BoundarySource: domain.BoundaryProposed,
	}})
	if err != nil {
		panic("kanonkan batas fixture: " + err.Error())
	}
	return func() *string { v := h; return &v }
}()

func hasilBerskor(assessment []byte) *domain.AnalyzeResult {
	return &domain.AnalyzeResult{
		MovementsJSON:  []byte(`{"movements":[{"movement_id":"s4_g1"}]}`),
		ModelVersion:   "lstm_body-t17",
		SeqLen:         128,
		Stride:         16,
		FPS:            30,
		AssessmentJSON: assessment,
		BatasSHA256:    batasHashTetap(),
	}
}

// TestGerbangWorker_MencabutSkorTanpaPemetaan adalah uji inti T17.
//
// Engine mengirim skor lengkap (ai_score 3.5, skor_0_1 0.92, technical 3.5)
// dan bahkan mengaku "rubric_status: disahkan_instruktur". Rubrik LSP untuk
// label itu juga sudah disahkan. Semua itu TIDAK CUKUP: pemetaan T19 belum
// ada, jadi skor wajib dicabut.
func TestGerbangWorker_MencabutSkorTanpaPemetaan(t *testing.T) {
	repo := &workerRepo{
		nextID: "run-1",
		rubrics: map[string]*domain.Rubric{
			"seri4/s4_g1": rubrikUji("rub-1", "disahkan"),
		},
	}
	svc := NewService(repo, nil, noTx{})

	err := svc.simpanPotretPenilaian(context.Background(), jobUji(),
		hasilBerskor(blokBerskor("s4_g1")), strings.Repeat("ab", 32))
	if err != nil {
		t.Fatalf("simpan potret gagal: %v", err)
	}
	if len(repo.runs) != 1 {
		t.Fatalf("run tersimpan = %d, mau 1", len(repo.runs))
	}
	run := repo.runs[0]

	// Status pemetaan dan rubrik LSP tercatat dari DB LSP, bukan dari payload.
	if run.IndicatorMapStatus != domain.MapBelumDipetakan {
		t.Fatalf("indicator_map_status = %q, mau %q",
			run.IndicatorMapStatus, domain.MapBelumDipetakan)
	}
	if run.LSPRubricStatus == nil || *run.LSPRubricStatus != "disahkan" {
		t.Fatalf("lsp_rubric_status = %v, mau disahkan (dari DB LSP)", run.LSPRubricStatus)
	}
	if run.LSPRubricID == nil || *run.LSPRubricID != "rub-1" {
		t.Fatalf("lsp_rubric_id = %v, mau rub-1", run.LSPRubricID)
	}

	// SKOR DICABUT. Inilah klaim yang paling penting.
	if len(repo.aiMovements) != 1 {
		t.Fatalf("gerakan AI tersimpan = %d, mau 1", len(repo.aiMovements))
	}
	mv := repo.aiMovements[0]
	if mv.AIScore != nil {
		t.Fatalf("ai_score = %v, mau NULL (pemetaan belum ada)", *mv.AIScore)
	}
	for _, ind := range mv.Indicators {
		// Observasi TIDAK dicabut: ini yang membuat hasil masih bisa diperiksa.
		if ind.Nilai == nil {
			t.Fatalf("nilai indikator %s ikut hilang; observasi harus tetap", ind.IndicatorID)
		}
		// skor_0_1 juga tetap: itu skor pengukuran terhadap definisi ukur
		// Alumada (0..1), bukan skor kriteria LSP. Constraint T01 mewajibkannya
		// ada untuk indikator teramati.
		if ind.Skor01 == nil {
			t.Fatalf("skor_0_1 indikator %s hilang; itu pengukuran, bukan skor rubrik",
				ind.IndicatorID)
		}
	}
	if len(repo.aiSummaries) != 1 {
		t.Fatalf("ringkasan tersimpan = %d, mau 1", len(repo.aiSummaries))
	}
	if repo.aiSummaries[0].AITechnicalScore != nil {
		t.Fatalf("ai_technical_score = %v, mau NULL", *repo.aiSummaries[0].AITechnicalScore)
	}
	// Alasan penolakan terlihat di ringkasan, bukan hanya di audit.
	adaAlasan := false
	for _, p := range repo.aiSummaries[0].Penolakan {
		if strings.Contains(p, "T19") {
			adaAlasan = true
		}
	}
	if !adaAlasan {
		t.Fatalf("penolakan tidak menyebut pemetaan T19: %v", repo.aiSummaries[0].Penolakan)
	}
	if repo.scoreCalled {
		t.Fatal("ScoreMovement terpanggil oleh jalur worker")
	}
}

// TestGerbangWorker_RubrikDrafDicatatDariDB: status rubrik datang dari
// database LSP. Engine boleh mengaku apa saja; yang tersimpan adalah fakta.
func TestGerbangWorker_RubrikDrafDicatatDariDB(t *testing.T) {
	repo := &workerRepo{
		nextID: "run-1",
		rubrics: map[string]*domain.Rubric{
			"seri4/s4_g1": rubrikUji("rub-1", "draf"),
		},
	}
	svc := NewService(repo, nil, noTx{})

	if err := svc.simpanPotretPenilaian(context.Background(), jobUji(),
		hasilBerskor(blokBerskor("s4_g1")), strings.Repeat("ab", 32)); err != nil {
		t.Fatalf("simpan potret gagal: %v", err)
	}
	run := repo.runs[0]
	if run.LSPRubricStatus == nil || *run.LSPRubricStatus != "draf" {
		t.Fatalf("lsp_rubric_status = %v, mau draf", run.LSPRubricStatus)
	}
	// Klaim engine tetap disimpan sebagai provenance, terpisah.
	if run.RubricStatus == nil || *run.RubricStatus != "disahkan_instruktur" {
		t.Fatalf("provenance engine hilang: %v", run.RubricStatus)
	}
	// Dua kolom harus BERBEDA -- inilah pemisahan yang ditegakkan.
	if *run.RubricStatus == *run.LSPRubricStatus {
		t.Fatalf("status engine dan status LSP sama (%q): pemisahan tidak terjadi",
			*run.RubricStatus)
	}
	if repo.aiMovements[0].AIScore != nil {
		t.Fatal("skor terbit pada rubrik draf")
	}
}

// TestGerbangWorker_PayloadTidakBisaMemalsukanStatusRubrik: engine mengirim
// "rubric_status": "disahkan_instruktur" tetapi rubrik LSP draf. Yang menang
// adalah database, bukan payload.
func TestGerbangWorker_PayloadTidakBisaMemalsukanStatusRubrik(t *testing.T) {
	repo := &workerRepo{
		nextID: "run-1",
		rubrics: map[string]*domain.Rubric{
			"seri4/s4_g1": rubrikUji("rub-1", "draf"),
		},
	}
	svc := NewService(repo, nil, noTx{})

	// Blok dengan klaim status lebih keras lagi.
	palsu := strings.Replace(string(blokBerskor("s4_g1")),
		`"rubric_status": "disahkan_instruktur"`,
		`"rubric_status": "disahkan"`, 1)
	if err := svc.simpanPotretPenilaian(context.Background(), jobUji(),
		hasilBerskor([]byte(palsu)), strings.Repeat("ab", 32)); err != nil {
		t.Fatalf("simpan potret gagal: %v", err)
	}
	run := repo.runs[0]
	if run.LSPRubricStatus == nil || *run.LSPRubricStatus != "draf" {
		t.Fatalf("lsp_rubric_status = %v, mau draf (payload tidak boleh menang)",
			run.LSPRubricStatus)
	}
	if repo.aiMovements[0].AIScore != nil {
		t.Fatal("payload berhasil memalsukan pengesahan: skor terbit")
	}
}

// TestGerbangWorker_TanpaRubrikLSP: label gerakan yang tidak punya rubrik LSP
// tetap disimpan sebagai observasi, tanpa skor, dan statusnya NULL (tidak
// diketahui) -- bukan "draf" yang berarti sesuatu yang lain.
func TestGerbangWorker_TanpaRubrikLSP(t *testing.T) {
	repo := &workerRepo{nextID: "run-1"} // rubrics nil = tidak ada rubrik
	svc := NewService(repo, nil, noTx{})

	if err := svc.simpanPotretPenilaian(context.Background(), jobUji(),
		hasilBerskor(blokBerskor("s4_g1")), strings.Repeat("ab", 32)); err != nil {
		t.Fatalf("simpan potret gagal: %v", err)
	}
	run := repo.runs[0]
	if run.LSPRubricStatus != nil {
		t.Fatalf("lsp_rubric_status = %v, mau NULL (tidak diketahui != draf)", *run.LSPRubricStatus)
	}
	if len(repo.aiMovements) != 1 {
		t.Fatal("observasi tidak tersimpan saat rubrik tidak ada")
	}
	if repo.aiMovements[0].AIScore != nil {
		t.Fatal("skor terbit tanpa rubrik LSP")
	}
}

// TestGerbangWorker_GalatBacaRubrikMenggagalkanSimpan: kegagalan database
// BUKAN penolakan. Menyimpannya sebagai "tidak ada rubrik" akan mencatat fakta
// palsu ke potret immutable yang tidak bisa dikoreksi.
func TestGerbangWorker_GalatBacaRubrikMenggagalkanSimpan(t *testing.T) {
	repo := &workerRepo{nextID: "run-1", rubricErr: errors.New("koneksi putus")}
	svc := NewService(repo, nil, noTx{})

	err := svc.simpanPotretPenilaian(context.Background(), jobUji(),
		hasilBerskor(blokBerskor("s4_g1")), strings.Repeat("ab", 32))
	if err == nil {
		t.Fatal("kegagalan baca rubrik tidak menggagalkan penyimpanan")
	}
	if !strings.Contains(err.Error(), "rubrik LSP") {
		t.Fatalf("galat tidak menyebut rubrik LSP: %v", err)
	}
	if len(repo.runs) != 0 {
		t.Fatalf("run tersimpan (%d) padahal rubrik tidak terbaca", len(repo.runs))
	}
}

// TestGerbangWorker_MencabutSemuaBentukSkor memastikan pencabutan mengenai
// TEPAT tempat yang benar: skor rubrik (0..100), bukan skor pengukuran
// indikator (0..1).
//
// Batas ini ditemukan lewat uji integrasi: constraint T01
// `ck_raa_ai_indicators_observed` menolak indikator teramati tanpa
// `skor_0_1`, karena kolom itu adalah hasil pengukuran terhadap definisi ukur
// Alumada -- bukan skor kriteria LSP. Mencabutnya akan menghapus pengukuran.
func TestGerbangWorker_MencabutSemuaBentukSkor(t *testing.T) {
	peta := domain.AssessmentResult{
		Movements: []domain.AIMovement{{
			Idx:     0,
			AIScore: ptrF(3.5),
			Indicators: []domain.AIIndicator{
				{IndicatorID: "a", Nilai: ptrF(0.45), Skor01: ptrF(0.9)},
				{IndicatorID: "b", Nilai: nil, Skor01: ptrF(0.1)},
			},
		}, {
			Idx:     1,
			AIScore: nil,
			Indicators: []domain.AIIndicator{
				{IndicatorID: "c", Nilai: ptrF(1.0), Skor01: ptrF(0.3)},
			},
		}},
		Summary: domain.AISummary{AITechnicalScore: ptrF(3.5)},
	}
	n := cabutSkorRubrik(&peta)

	if n != 2 {
		t.Fatalf("skor dicabut = %d, mau 2 (1 summary + 1 mv); skor_0_1 bukan skor rubrik", n)
	}
	if peta.Summary.AITechnicalScore != nil {
		t.Fatal("summary masih berskor")
	}
	for _, mv := range peta.Movements {
		if mv.AIScore != nil {
			t.Fatalf("idx %d masih berskor", mv.Idx)
		}
		for _, ind := range mv.Indicators {
			if ind.Nilai != nil && ind.Skor01 == nil {
				t.Fatalf("indikator %s kehilangan skor_0_1 meski terukur: "+
					"itu pengukuran, bukan skor rubrik", ind.IndicatorID)
			}
		}
	}
	// Nilai observasi tidak boleh ikut tercabut.
	if peta.Movements[0].Indicators[0].Nilai == nil {
		t.Fatal("nilai observasi ikut tercabut")
	}
}

func ptrF(v float64) *float64 { return &v }
