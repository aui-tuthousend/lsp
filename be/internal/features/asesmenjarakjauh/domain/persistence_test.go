package domain

// Uji validasi persistensi (T04).
//
// Yang dibuktikan: aturan yang mencegah data bukti kehilangan maknanya. Bukan
// "fungsi mengembalikan error", melainkan kesalahan spesifik yang tanpa aturan
// ini akan tersimpan dan baru ketahuan saat diaudit.

import (
	"testing"
	"time"
)

func sha64(c byte) string {
	b := make([]byte, 64)
	for i := range b {
		b[i] = c
	}
	return string(b)
}

func validRun() AIRun {
	return AIRun{
		JobID:           "job-1",
		RunSeq:          1,
		MovementsJSON:   []byte(`{"movements":[]}`),
		MovementsSHA256: sha64('a'),
		AIResult:        []byte(`{"movements":[]}`),
	}
}

func TestValidasiAIRun_MenolakHashSalahFormat(t *testing.T) {
	cases := map[string]string{
		"kapital":   "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
		"terpotong": "abc123",
		"bukan hex": "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz",
		"ada spasi": " aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
	}
	for name, bad := range cases {
		run := validRun()
		run.MovementsSHA256 = bad
		if err := ValidasiAIRun(run); err != ErrInvalidHash {
			t.Fatalf("%s: MovementsSHA256 %q harus ditolak dengan ErrInvalidHash, dapat %v", name, bad, err)
		}
	}
}

func TestValidasiAIRun_MenolakJSONRusak(t *testing.T) {
	run := validRun()
	run.MovementsJSON = []byte(`{"movements": [`)
	if err := ValidasiAIRun(run); err != ErrInvalidMovementsJSON {
		t.Fatalf("movements JSON rusak harus ditolak, dapat %v", err)
	}
	run = validRun()
	run.AIResult = nil
	if err := ValidasiAIRun(run); err != ErrInvalidAIResult {
		t.Fatalf("ai_result kosong harus ditolak, dapat %v", err)
	}
}

func TestValidasiAIRun_MenolakGeometriWindowNol(t *testing.T) {
	for _, n := range []int{0, -1} {
		run := validRun()
		v := n
		run.SeqLen = &v
		if err := ValidasiAIRun(run); err != ErrInvalidWindowGeometry {
			t.Fatalf("seq_len %d harus ditolak, dapat %v", n, err)
		}
		run = validRun()
		run.Stride = &v
		if err := ValidasiAIRun(run); err != ErrInvalidWindowGeometry {
			t.Fatalf("stride %d harus ditolak, dapat %v", n, err)
		}
	}
}

func TestValidasiAIRun_MenerimaProvenanceKosong(t *testing.T) {
	// Artefak lama boleh tidak melaporkan best_epoch/seq_len. Nilai yang tidak
	// diketahui adalah NULL, bukan angka karangan — dan run tetap sah.
	run := validRun()
	if err := ValidasiAIRun(run); err != nil {
		t.Fatalf("run tanpa provenance harus diterima, dapat %v", err)
	}
}

func TestValidasiAIRun_MenerimaRunSeqNolUntukDialokasikan(t *testing.T) {
	// 0 = "repo yang mengalokasikan". Negatif = salah bentuk.
	run := validRun()
	run.RunSeq = 0
	if err := ValidasiAIRun(run); err != nil {
		t.Fatalf("run_seq 0 (alokasi repo) harus diterima, dapat %v", err)
	}
	run.RunSeq = -1
	if err := ValidasiAIRun(run); err != ErrInvalidRunSeq {
		t.Fatalf("run_seq negatif harus ditolak, dapat %v", err)
	}
}

func TestValidasiAIEvidence_MenolakRentangFrameKosong(t *testing.T) {
	base := AIEvidence{
		AIRunID: "run-1", JobID: "job-1", Idx: 2, Kind: EvidenceIndicatorFinding,
		FrameStart: 30, FrameEnd: 60, StartS: 1.0, EndS: 2.0, ClipRef: "job-1:2",
	}
	if err := ValidasiAIEvidence(base); err != nil {
		t.Fatalf("bukti sah ditolak: %v", err)
	}
	for name, mut := range map[string]func(*AIEvidence){
		"frame terbalik": func(e *AIEvidence) { e.FrameStart, e.FrameEnd = 60, 30 },
		"frame sama":     func(e *AIEvidence) { e.FrameEnd = e.FrameStart },
		"tanpa clip_ref": func(e *AIEvidence) { e.ClipRef = "" },
		"kind asing":     func(e *AIEvidence) { e.Kind = "bebas" },
		"detik terbalik": func(e *AIEvidence) { e.StartS, e.EndS = 2.0, 1.0 },
	} {
		e := base
		mut(&e)
		if err := ValidasiAIEvidence(e); err != ErrInvalidEvidence {
			t.Fatalf("%s: harus ErrInvalidEvidence, dapat %v", name, err)
		}
	}
}

func TestValidasiAssessorReview_KoreksiWajibMenunjuk(t *testing.T) {
	v := AssessorReview{
		JobID: "job-1", Idx: 1, Seq: 1, AssessorID: "asesor-1",
		Decision: DecisionCorrected,
	}
	if err := ValidasiAssessorReview(v); err != ErrCorrectionTargetRequired {
		t.Fatalf("koreksi tanpa supersedes harus ditolak, dapat %v", err)
	}
	prev := "review-1"
	v.SupersedesID = &prev
	if err := ValidasiAssessorReview(v); err != nil {
		t.Fatalf("koreksi yang menunjuk review sebelumnya harus diterima, dapat %v", err)
	}
}

func TestValidasiAssessorReview_PenolakanWajibAlasan(t *testing.T) {
	v := AssessorReview{
		JobID: "job-1", Idx: 1, Seq: 1, AssessorID: "asesor-1",
		Decision: DecisionRejected,
	}
	if err := ValidasiAssessorReview(v); err != ErrCorrectionReasonRequired {
		t.Fatalf("penolakan tanpa alasan harus ditolak, dapat %v", err)
	}
	spasi := "   "
	v.CorrectionReason = &spasi
	if err := ValidasiAssessorReview(v); err != ErrCorrectionReasonRequired {
		t.Fatalf("alasan berisi spasi saja harus ditolak, dapat %v", err)
	}
	alasan := "posisi kaki tidak sesuai SOP"
	v.CorrectionReason = &alasan
	if err := ValidasiAssessorReview(v); err != nil {
		t.Fatalf("penolakan beralasan harus diterima, dapat %v", err)
	}
}

func TestValidasiAssessorReview_WajibIdentitasAsesor(t *testing.T) {
	v := AssessorReview{JobID: "job-1", Idx: 0, Seq: 1, Decision: DecisionScored}
	if err := ValidasiAssessorReview(v); err != ErrAssessorRequired {
		t.Fatalf("keputusan tanpa assessor_id harus ditolak, dapat %v", err)
	}
}

func TestValidasiAssessorReview_MenerimaSeqNolUntukDialokasikan(t *testing.T) {
	// Seq 0 = "repo yang mengalokasikan". Nomor urut tidak boleh dipilih klien.
	v := AssessorReview{
		JobID: "job-1", Idx: 0, AssessorID: "a", Decision: DecisionScored,
	}
	if err := ValidasiAssessorReview(v); err != nil {
		t.Fatalf("seq 0 (alokasi repo) harus diterima, dapat %v", err)
	}
	v.Seq = -1
	if err := ValidasiAssessorReview(v); err != ErrInvalidReviewSeq {
		t.Fatalf("seq negatif harus ditolak, dapat %v", err)
	}
}

func TestValidasiAssessorReview_MenolakDecisionAsing(t *testing.T) {
	v := AssessorReview{
		JobID: "job-1", Idx: 0, Seq: 1, AssessorID: "a", Decision: "lulus",
	}
	if err := ValidasiAssessorReview(v); err != ErrInvalidDecision {
		t.Fatalf("decision asing harus ditolak, dapat %v", err)
	}
}

func TestHashSHA256_SatuByteBerubahMenghasilkanHashBeda(t *testing.T) {
	a := SHA256Hex([]byte("video-bytes-awal"))
	b := SHA256Hex([]byte("video-bytes-awaL")) // satu karakter berbeda
	if a == b {
		t.Fatal("dua isi berbeda menghasilkan hash yang sama")
	}
	if !HexSHA256Valid(a) {
		t.Fatalf("hash yang dihasilkan tidak lolos validasi format: %q", a)
	}
}

func TestValidasiDecisionAudit_WajibAksi(t *testing.T) {
	a := DecisionAudit{JobID: "job-1", Action: "  "}
	if err := ValidasiDecisionAudit(a); err != ErrInvalidAuditAction {
		t.Fatalf("aksi kosong harus ditolak, dapat %v", err)
	}
	a.Action = "assessor_decision:corrected"
	a.At = time.Now()
	if err := ValidasiDecisionAudit(a); err != nil {
		t.Fatalf("audit sah ditolak: %v", err)
	}
}
