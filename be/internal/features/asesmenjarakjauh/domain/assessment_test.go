package domain

// Uji pemetaan blok assessment engine -> tipe domain.
//
// Yang diuji adalah aturan, bukan bentuk JSON: blok yang melanggar aturan T01
// harus DITOLAK, bukan diperbaiki diam-diam. Setiap kasus di bawah adalah
// bentuk kesalahan yang benar-benar mungkin dikirim engine, atau jalan pintas
// yang menggoda untuk membuat uji lulus.

import (
	"encoding/json"
	"strings"
	"testing"
)

func blokAssessment(t *testing.T, movements []map[string]any, extra map[string]any) []byte {
	t.Helper()
	b := map[string]any{
		"job_id":         "job-1",
		"engine_version": "t01.1",
		"movements":      movements,
		"summary": map[string]any{
			"rubric_series":    "seri4",
			"rubric_version":   1,
			"rubric_status":    "disahkan_instruktur",
			"status":           "completed",
			"coverage":         0.8,
			"coverage_minimum": 0.65,
		},
		"keputusan_akhir": false,
	}
	for k, v := range extra {
		b[k] = v
	}
	raw, err := json.Marshal(b)
	if err != nil {
		t.Fatalf("marshal blok uji: %v", err)
	}
	return raw
}

func gerakanSah() map[string]any {
	return map[string]any{
		"idx":         0,
		"movement_id": "s4_g1",
		"ai_score":    nil,
		"coverage":    0.8,
		// "incomplete" karena batas masih proposed: skor teknik belum boleh
		// terbit. Invariant domain menolak "completed" tanpa skor, jadi status
		// ini yang benar untuk keadaan tersebut.
		"status":          "incomplete",
		"boundary_source": "proposed",
		"indicators": []map[string]any{
			{
				"indicator_id":    "tinggi_loncatan",
				"status":          "needs_improvement",
				"nilai":           0.45,
				"observability":   0.9,
				"frame_start":     10,
				"frame_end":       40,
				"timestamp_start": 0.33,
				"timestamp_end":   1.33,
				"clip_ref":        "clip-0-10-40.mp4",
			},
		},
	}
}

func TestPetakanAssessmentSah(t *testing.T) {
	res, err := PetakanAssessment("job-1", blokAssessment(t, []map[string]any{gerakanSah()}, nil))
	if err != nil {
		t.Fatalf("blok sah ditolak: %v", err)
	}
	if len(res.Movements) != 1 {
		t.Fatalf("movements = %d, mau 1", len(res.Movements))
	}
	mv := res.Movements[0]
	if mv.MovementID == nil || *mv.MovementID != "s4_g1" {
		t.Fatalf("movement_id = %v, mau s4_g1", mv.MovementID)
	}
	// Skor TIDAK diterbitkan: engine mengirim null karena batas masih proposed.
	// Mengisinya di sini berarti mengarang angka teknik.
	if mv.AIScore != nil {
		t.Fatalf("ai_score = %v, mau nil (batas proposed)", *mv.AIScore)
	}
	if res.Summary.Status != AISelesai {
		t.Fatalf("status ringkasan = %q, mau %q", res.Summary.Status, AISelesai)
	}
}

func TestPetakanAssessmentKeputusanAkhirDitolak(t *testing.T) {
	// Sistem ini tidak menetapkan kelulusan dari AI. Blok yang mengklaim
	// keputusan akhir harus ditolak, bukan diterima lalu diabaikan.
	raw := blokAssessment(t, []map[string]any{gerakanSah()}, map[string]any{
		"keputusan_akhir": true,
	})
	_, err := PetakanAssessment("job-1", raw)
	if err == nil {
		t.Fatal("keputusan_akhir=true diterima; seharusnya ditolak")
	}
	if !strings.Contains(err.Error(), "keputusan_akhir") {
		t.Fatalf("pesan tidak menyebut keputusan_akhir: %v", err)
	}
}

func TestPetakanAssessmentTanpaMovementIDDitolak(t *testing.T) {
	// Tanpa label, gerbang rubrik tidak bisa memeriksa apa pun: tidak ada
	// rubrik yang bisa dicari untuk seri/gerakan yang tidak diketahui.
	g := gerakanSah()
	delete(g, "movement_id")
	_, err := PetakanAssessment("job-1", blokAssessment(t, []map[string]any{g}, nil))
	if err == nil {
		t.Fatal("gerakan tanpa movement_id diterima; seharusnya ditolak")
	}
	if !strings.Contains(err.Error(), "movement_id") {
		t.Fatalf("pesan tidak menyebut movement_id: %v", err)
	}
}

func TestPetakanAssessmentUnobservableWajibTanpaNilai(t *testing.T) {
	// Invarian T01: unobservable = nilai NULL + alasan. Indikator yang mengaku
	// unobservable tetapi membawa nilai adalah kontradiksi.
	g := gerakanSah()
	g["indicators"] = []map[string]any{{
		"indicator_id":        "orientasi_tongkat",
		"status":              "unobservable",
		"nilai":               1.5,
		"observability":       0.0,
		"alasan_unobservable": "landmark pergelangan tangan tidak terdeteksi pada 100% frame",
	}}
	_, err := PetakanAssessment("job-1", blokAssessment(t, []map[string]any{g}, nil))
	if err == nil {
		t.Fatal("unobservable dengan nilai diterima; seharusnya ditolak")
	}
}

func TestPetakanAssessmentUnobservableWajibBeralasan(t *testing.T) {
	g := gerakanSah()
	g["indicators"] = []map[string]any{{
		"indicator_id":  "orientasi_tongkat",
		"status":        "unobservable",
		"nilai":         nil,
		"observability": 0.0,
	}}
	_, err := PetakanAssessment("job-1", blokAssessment(t, []map[string]any{g}, nil))
	if err == nil {
		t.Fatal("unobservable tanpa alasan diterima; seharusnya ditolak")
	}
}

func TestPetakanAssessmentUnobservableSah(t *testing.T) {
	g := gerakanSah()
	g["indicators"] = []map[string]any{{
		"indicator_id":        "orientasi_tongkat",
		"status":              "unobservable",
		"nilai":               nil,
		"observability":       0.0,
		"alasan_unobservable": "landmark pergelangan tangan tidak terdeteksi pada 100% frame",
	}}
	res, err := PetakanAssessment("job-1", blokAssessment(t, []map[string]any{g}, nil))
	if err != nil {
		t.Fatalf("unobservable yang benar ditolak: %v", err)
	}
	ind := res.Movements[0].Indicators[0]
	if ind.Nilai != nil {
		t.Fatalf("nilai = %v, mau nil", *ind.Nilai)
	}
	if ind.AlasanUnobservable == nil || *ind.AlasanUnobservable == "" {
		t.Fatal("alasan_unobservable hilang")
	}
}

func TestPetakanAssessmentTerukurWajibPunyaNilai(t *testing.T) {
	g := gerakanSah()
	g["indicators"] = []map[string]any{{
		"indicator_id":  "tinggi_loncatan",
		"status":        "observed",
		"nilai":         nil,
		"observability": 0.9,
	}}
	_, err := PetakanAssessment("job-1", blokAssessment(t, []map[string]any{g}, nil))
	if err == nil {
		t.Fatal("status terukur tanpa nilai diterima; seharusnya ditolak")
	}
}

func TestPetakanAssessmentBuktiHanyaUntukTemuanBerFrame(t *testing.T) {
	// Bukti tanpa rentang frame tidak bisa dipotong dari video, jadi tidak
	// boleh menghasilkan baris. Tabel bukti menuntut frame_start < frame_end.
	g := gerakanSah()
	g["indicators"] = []map[string]any{
		{
			"indicator_id":    "tinggi_loncatan",
			"status":          "needs_improvement",
			"nilai":           0.45,
			"observability":   0.9,
			"frame_start":     10,
			"frame_end":       40,
			"timestamp_start": 0.33,
			"timestamp_end":   1.33,
			"clip_ref":        "clip-0-10-40.mp4",
		},
		{
			// Temuan tanpa frame: dipakai untuk menghitung, tidak untuk bukti.
			"indicator_id":  "kelancaran_segmen",
			"status":        "needs_improvement",
			"nilai":         1939.08,
			"observability": 0.93,
		},
	}
	res, err := PetakanAssessment("job-1", blokAssessment(t, []map[string]any{g}, nil))
	if err != nil {
		t.Fatalf("blok sah ditolak: %v", err)
	}
	if len(res.Evidence) != 1 {
		t.Fatalf("evidence = %d, mau 1 (hanya yang punya rentang frame)", len(res.Evidence))
	}
	ev := res.Evidence[0]
	if ev.IndicatorID == nil || *ev.IndicatorID != "tinggi_loncatan" {
		t.Fatalf("indicator_id bukti = %v", ev.IndicatorID)
	}
	if ev.FrameStart != 10 || ev.FrameEnd != 40 {
		t.Fatalf("frame = %d..%d, mau 10..40", ev.FrameStart, ev.FrameEnd)
	}
}

func TestPetakanAssessmentJSONRusakDitolak(t *testing.T) {
	if _, err := PetakanAssessment("job-1", []byte("{bukan json")); err == nil {
		t.Fatal("JSON rusak diterima; seharusnya ditolak")
	}
}
