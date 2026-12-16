package alumada

// Uji pemetaan segmentasi dan hash batas memakai keluaran analyzer SEBENARNYA.
//
// testdata/serie4-propose-nyata.json adalah keluaran `analyze.py` untuk
// series_04.mp4 (mode propose, 20 gerakan, fps 30). Fixture ini menangkap
// perilaku nyata yang tidak akan muncul di fixture yang ditulis tangan:
// segmen 0,6 detik yang membulat ke 18 frame, segmen pendek 1,6 detik, dan
// label non-seri4 di dua segmen terakhir.
//
// testdata/serie4-kanonik-python.json adalah representasi kanonik yang
// dihitung ULANG secara independen dengan Python dari keluaran yang sama.
// Kalau dua implementasi menghasilkan byte berbeda, salah satu salah.

import (
	"encoding/json"
	"os"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

func muatFixture(t *testing.T, nama string) []byte {
	t.Helper()
	raw, err := os.ReadFile("testdata/" + nama)
	if err != nil {
		t.Fatalf("baca fixture %s: %v", nama, err)
	}
	return raw
}

func uraiSegmentation(t *testing.T) *segmentationBlock {
	t.Helper()
	raw := muatFixture(t, "serie4-propose-nyata.json")
	var resp sidecarResponse
	if err := json.Unmarshal(raw, &resp); err != nil {
		t.Fatalf("urai fixture: %v", err)
	}
	if resp.Segmentation == nil {
		t.Fatal("fixture tidak memuat blok segmentation")
	}
	return resp.Segmentation
}

// TestPetakanSegmentasiNyata memetakan keluaran nyata dan memeriksa
// invariantnya: jumlah gerakan tetap, detik->frame konsisten, dan rentang tidak
// pernah runtuh.
func TestPetakanSegmentasiNyata(t *testing.T) {
	seg := uraiSegmentation(t)
	mv := petakanSegmentasi(seg, 30)

	if len(mv) != len(seg.Movements) {
		t.Fatalf("jumlah gerakan = %d, analyzer melaporkan %d", len(mv), len(seg.Movements))
	}
	for i, m := range mv {
		if m.StartFrame < 0 {
			t.Errorf("gerakan %d: start_frame negatif %d", i, m.StartFrame)
		}
		if m.EndFrame <= m.StartFrame {
			t.Errorf("gerakan %d: rentang runtuh %d..%d", i, m.StartFrame, m.EndFrame)
		}
		if m.MovementID == "" {
			t.Errorf("gerakan %d: label kosong", i)
		}
	}

	// Gerakan pertama fixture: 0.0..0.6 s -> 0..18 frame.
	if mv[0].StartFrame != 0 || mv[0].EndFrame != 18 {
		t.Fatalf("gerakan 0 = %d..%d, mau 0..18", mv[0].StartFrame, mv[0].EndFrame)
	}
	// Gerakan terakhir: 36.367..37.4 s -> 1091..1122 frame.
	akhir := mv[len(mv)-1]
	if akhir.StartFrame != 1091 || akhir.EndFrame != 1122 {
		t.Fatalf("gerakan terakhir = %d..%d, mau 1091..1122",
			akhir.StartFrame, akhir.EndFrame)
	}

	// Semua segmen fixture ditandai proposed.
	for i, m := range mv {
		if m.BoundarySource != domain.BoundaryProposed {
			t.Errorf("gerakan %d: boundary_source = %q, mau PROPOSED", i, m.BoundarySource)
		}
	}
}

// TestKanonikNyataSamaDenganPython: representasi kanonik dari Go harus
// byte-identik dengan yang dihitung Python dari keluaran analyzer yang sama.
func TestKanonikNyataSamaDenganPython(t *testing.T) {
	seg := uraiSegmentation(t)
	mv := petakanSegmentasi(seg, 30)

	doc, err := domain.BatasEfektif(mv)
	if err != nil {
		t.Fatalf("kanonkan: %v", err)
	}
	got, err := doc.Bytes()
	if err != nil {
		t.Fatalf("bytes: %v", err)
	}
	want := muatFixture(t, "serie4-kanonik-python.json")

	if string(got) != string(want) {
		// Tampilkan perbedaan pertama supaya penyebabnya langsung terlihat.
		n := len(got)
		if len(want) < n {
			n = len(want)
		}
		for i := 0; i < n; i++ {
			if got[i] != want[i] {
				lo, hi := i-60, i+60
				if lo < 0 {
					lo = 0
				}
				if hi > n {
					hi = n
				}
				t.Fatalf("byte pertama berbeda di %d:\n Go    : ...%s\n Python: ...%s",
					i, got[lo:hi], want[lo:hi])
			}
		}
		t.Fatalf("panjang berbeda: Go %d, Python %d", len(got), len(want))
	}

	hash, err := doc.SHA256()
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	// Nilai acuan dihitung Python dari byte kanonik yang sama.
	const wantHash = "43d3d996745bcbb072048f5e7474b33f695e80f1f499442a2a3fe31310b4ca0a"
	if hash != wantHash {
		t.Fatalf("hash = %s, mau %s", hash, wantHash)
	}
}

// TestKanonikNyataStabil memastikan hash dari keluaran nyata yang sama stabil
// antar pemanggilan, termasuk setelah gerakan dipetakan ulang.
func TestKanonikNyataStabil(t *testing.T) {
	seg := uraiSegmentation(t)
	h1, _, err := domain.BatasSHA256DariMovements(petakanSegmentasi(seg, 30))
	if err != nil {
		t.Fatalf("hash 1: %v", err)
	}
	// Petakan ulang dari fixture yang baru diurai -- bukan memakai objek yang
	// sama. Ini meniru run kedua atas video yang sama.
	seg2 := uraiSegmentation(t)
	h2, _, err := domain.BatasSHA256DariMovements(petakanSegmentasi(seg2, 30))
	if err != nil {
		t.Fatalf("hash 2: %v", err)
	}
	if h1 != h2 {
		t.Fatalf("hash tidak stabil: %s vs %s", h1, h2)
	}
}

// TestKanonikNyataPekaFPS: FPS berbeda menghasilkan frame berbeda, sehingga
// hash berbeda. Ini bukan cacat: batas yang sama dalam detik menunjuk frame
// berbeda pada FPS berbeda, dan engine bekerja dengan frame.
func TestKanonikNyataPekaFPS(t *testing.T) {
	seg := uraiSegmentation(t)
	h30, _, err := domain.BatasSHA256DariMovements(petakanSegmentasi(seg, 30))
	if err != nil {
		t.Fatalf("hash 30fps: %v", err)
	}
	h60, _, err := domain.BatasSHA256DariMovements(petakanSegmentasi(seg, 60))
	if err != nil {
		t.Fatalf("hash 60fps: %v", err)
	}
	if h30 == h60 {
		t.Fatal("FPS berbeda menghasilkan hash sama; frame seharusnya menentukan")
	}
}
