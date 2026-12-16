package domain

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"time"
)

// Persistensi permanen (T04): potret hasil AI, bukti, riwayat verifikasi
// asesor, dan audit perubahan keputusan.
//
// Aturan yang dipegang tipe-tipe ini:
//
// 1. **Hasil AI adalah potret, bukan keadaan.** `AIRun` adalah satu kali engine
//    berjalan. Ia tidak pernah diubah sesudah ditulis (trigger DB menolak
//    UPDATE/DELETE), jadi koreksi asesor atau run berikutnya tidak bisa
//    menghapus hasil awal.
// 2. **Provenance adalah bagian dari hasil.** `model_version`, `seq_len`,
//    `stride`, `best_epoch`, `fps_used`, dan hash berkas masukan menentukan
//    angka yang keluar. Tanpa nilai ini, dua laporan dengan angka berbeda tidak
//    bisa dipertanggungjawabkan. Nilai yang tidak diketahui tetap nil (NULL) —
//    mengarang angka adalah kebohongan yang tidak bisa dilacak.
// 3. **Bukti menunjuk gerakan yang nyata.** `Idx` terikat FK ke
//    remote_assessment_movements(job_id, idx), dan rentang frame wajib, karena
//    detik saja tidak cukup untuk memotong klip.
// 4. **Keputusan asesor punya alasan bila mengoreksi.** "Koreksi tanpa alasan"
//    adalah persis yang tidak bisa dipertanggungjawabkan saat asesi
//    mempertanyakan nilainya.

// Jenis bukti yang disimpan.
const (
	EvidenceIndicatorFinding = "indicator_finding"
	EvidenceMovementBoundary = "movement_boundary"
)

// Keputusan asesor yang dicatat di riwayat.
const (
	DecisionVerifiedBoundary = "verified_boundary"
	DecisionScored           = "scored"
	DecisionCorrected        = "corrected"
	DecisionRejected         = "rejected"
)

// HashAlgoSHA256 adalah satu-satunya algoritma yang didukung saat ini. Disebut
// eksplisit supaya dua hash dari algoritma berbeda tidak pernah dibandingkan.
const HashAlgoSHA256 = "sha256"

// AIRun adalah satu potret hasil analisis AI untuk satu job.
type AIRun struct {
	ID              string
	JobID           string
	RunSeq          int
	MovementsJSON   []byte // movements.json apa adanya
	MovementsSHA256 string
	SourceSHA256    *string // hash video yang dianalisis
	// BatasSHA256 adalah hash dokumen batas EFEKTIF (T18), bukan CSV mentah.
	BatasSHA256 *string
	// BatasKanonik adalah dokumen kanonik yang di-hash; nil bila belum diisi
	// (run lama). Pembaca wajib memperlakukan nil sebagai "tidak dapat
	// diverifikasi", bukan "tidak ada batas".
	BatasKanonik        []byte
	BatasKanonikVersion *int
	// BatasSumber: "manual" (CSV reviewer) atau "propose" (detektor).
	BatasSumber   *string
	ModelVersion  *string
	ModelSHA256   *string
	SeqLen        *int
	Stride        *int
	BestEpoch     *int
	RubricSeries  *string
	RubricVersion *int
	RubricSHA256  *string
	// RubricStatus adalah KLAIM ENGINE tentang rubrik Alumada (provenance).
	// Bukan status rubrik LSP -- lihat LSPRubricStatus.
	RubricStatus *string
	// LSPRubricID dan LSPRubricStatus dibaca dari database LSP saat run
	// disimpan (T17). Nil berarti tidak diketahui: run lama, atau rubrik LSP
	// untuk gerakan itu tidak ada. Bukan "draf" dan bukan "disahkan".
	LSPRubricID     *string
	LSPRubricStatus *string
	// IndicatorMapStatus menandai apakah run ini punya pemetaan indikator AI
	// ke kriteria LSP (T19). Selama "belum_dipetakan", tidak ada skor rubrik
	// yang boleh berasal dari run ini.
	IndicatorMapStatus string
	FPSUsed            *float64
	AIResult           []byte // per gerakan + per indikator
	AIEvidence         []byte
	AIConfidence       *float64
	EngineVersion      *string
	ComputedAt         time.Time
}

// AIEvidence adalah satu potongan bukti: rujukan ke gerakan dan segmen video.
type AIEvidence struct {
	ID          string
	AIRunID     string
	JobID       string
	Idx         int
	IndicatorID *string // nil = bukti tingkat gerakan
	Kind        string
	FrameStart  int
	FrameEnd    int
	StartS      float64
	EndS        float64
	ClipRef     string
}

// AssessorReview adalah satu tindakan asesor pada satu gerakan (append-only).
type AssessorReview struct {
	ID               string
	JobID            string
	Idx              int
	Seq              int
	AIRunID          *string // hasil AI yang diverifikasi/dikoreksi, bila ada
	AssessorID       string
	Decision         string
	AssessorResult   []byte
	AssessorNotes    *string
	CorrectionReason *string
	SupersedesID     *string
	ReviewedAt       time.Time
}

// DecisionAudit adalah satu catatan perubahan keadaan keputusan.
type DecisionAudit struct {
	ID          string
	JobID       string
	Idx         *int // nil = tingkat job
	ActorID     *string
	ActorRole   *string
	Action      string
	BeforeState []byte
	AfterState  []byte
	Reason      *string
	At          time.Time
}

// SHA256Hex menghitung hash hex huruf kecil dari data.
func SHA256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// HexSHA256Valid memeriksa format hash: 64 karakter heksadesimal huruf kecil.
// Hash yang ditulis kapital atau terpotong akan membuat perbandingan dengan
// hasil hitung ulang selalu gagal dan menyamarkan sebabnya sebagai "video
// berubah".
func HexSHA256Valid(h string) bool {
	if len(h) != 64 {
		return false
	}
	for _, c := range h {
		if !((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f')) {
			return false
		}
	}
	return true
}

// ValidasiAIRun menegakkan invarian potret hasil AI sebelum ditulis.
func ValidasiAIRun(r AIRun) error {
	if r.JobID == "" {
		return ErrJobNotFound
	}
	// RunSeq 0 berarti "repo yang mengalokasikan" (max+1 di dalam transaksi).
	// Nomor urut tidak boleh dipilih klien: dua permintaan bersamaan akan
	// bertabrakan.
	if r.RunSeq < 0 {
		return ErrInvalidRunSeq
	}
	if !HexSHA256Valid(r.MovementsSHA256) {
		return ErrInvalidHash
	}
	if r.SourceSHA256 != nil && !HexSHA256Valid(*r.SourceSHA256) {
		return ErrInvalidHash
	}
	if r.BatasSHA256 != nil && !HexSHA256Valid(*r.BatasSHA256) {
		return ErrInvalidHash
	}
	// movements_json wajib JSON yang sah: potret yang tidak bisa di-parse
	// adalah bukti yang tidak bisa diperiksa, tetapi tampak ada.
	if len(r.MovementsJSON) == 0 || !json.Valid(r.MovementsJSON) {
		return ErrInvalidMovementsJSON
	}
	if len(r.AIResult) == 0 || !json.Valid(r.AIResult) {
		return ErrInvalidAIResult
	}
	if len(r.AIEvidence) > 0 && !json.Valid(r.AIEvidence) {
		return ErrInvalidAIResult
	}
	if r.SeqLen != nil && *r.SeqLen <= 0 {
		return ErrInvalidWindowGeometry
	}
	if r.Stride != nil && *r.Stride <= 0 {
		return ErrInvalidWindowGeometry
	}
	if r.AIConfidence != nil && (*r.AIConfidence < 0 || *r.AIConfidence > 1) {
		return ErrInvalidConfidence
	}
	if r.FPSUsed != nil && *r.FPSUsed <= 0 {
		return ErrInvalidFPS
	}
	return nil
}

// ValidasiAIEvidence menegakkan invarian bukti.
//
// Rentang frame wajib dan terurut: tanpa itu bukti hanya menunjuk "sekitar
// detik ini" dan tidak bisa dipotong menjadi klip yang sama dua kali.
func ValidasiAIEvidence(e AIEvidence) error {
	if e.JobID == "" {
		return ErrJobNotFound
	}
	if e.AIRunID == "" {
		return ErrRunNotFound
	}
	if e.Idx < 0 {
		return ErrInvalidEvidence
	}
	if e.Kind != EvidenceIndicatorFinding && e.Kind != EvidenceMovementBoundary {
		return ErrInvalidEvidence
	}
	if e.FrameStart < 0 || e.FrameEnd <= e.FrameStart {
		return ErrInvalidEvidence
	}
	if e.StartS < 0 || e.EndS <= e.StartS {
		return ErrInvalidEvidence
	}
	if e.ClipRef == "" {
		return ErrInvalidEvidence
	}
	return nil
}

// ValidasiAssessorReview menegakkan bahwa setiap keputusan asesor punya
// identitas, dan koreksi/penolakan punya alasan tertulis.
func ValidasiAssessorReview(v AssessorReview) error {
	if v.JobID == "" {
		return ErrJobNotFound
	}
	if v.Idx < 0 {
		return ErrMovementNotFound
	}
	// Seq 0 berarti "alokasikan di repo" (max+1 di dalam transaksi): nomor
	// urut tidak boleh dipilih klien, karena dua permintaan bersamaan akan
	// bertabrakan.
	if v.Seq < 0 {
		return ErrInvalidReviewSeq
	}
	if v.AssessorID == "" {
		return ErrAssessorRequired
	}
	switch v.Decision {
	case DecisionVerifiedBoundary, DecisionScored:
		// Tidak wajib beralasan: keputusan yang mengikuti hasil yang ada.
	case DecisionCorrected:
		// Koreksi WAJIB menunjuk apa yang dikoreksi. Tanpa rujukan itu,
		// "koreksi" tidak bisa dibandingkan dengan aslinya dan riwayat berhenti
		// menjelaskan apa pun.
		if v.SupersedesID == nil || trimSpace(*v.SupersedesID) == "" {
			return ErrCorrectionTargetRequired
		}
	case DecisionRejected:
		if v.CorrectionReason == nil || trimSpace(*v.CorrectionReason) == "" {
			return ErrCorrectionReasonRequired
		}
	default:
		return ErrInvalidDecision
	}
	// Alasan tidak wajib ("jika ada"), tetapi string kosong ditolak: kolom
	// berisi spasi tampak terisi di UI dan kosong saat dicari.
	if v.CorrectionReason != nil && trimSpace(*v.CorrectionReason) == "" {
		return ErrCorrectionReasonRequired
	}
	if len(v.AssessorResult) > 0 && !json.Valid(v.AssessorResult) {
		return ErrInvalidAIResult
	}
	return nil
}

// ValidasiDecisionAudit menegakkan catatan audit yang bisa ditelusuri: harus
// ada aksi dan waktu. Keadaan sebelum boleh nil (keputusan pertama).
func ValidasiDecisionAudit(a DecisionAudit) error {
	if a.JobID == "" {
		return ErrJobNotFound
	}
	if trimSpace(a.Action) == "" {
		return ErrInvalidAuditAction
	}
	if len(a.BeforeState) > 0 && !json.Valid(a.BeforeState) {
		return ErrInvalidAIResult
	}
	if len(a.AfterState) > 0 && !json.Valid(a.AfterState) {
		return ErrInvalidAIResult
	}
	return nil
}

// HashMovements menghitung hash untuk movements.json. Dibungkus di domain agar
// perhitungannya satu definisi, bukan disalin di beberapa adapter.
func HashMovements(raw []byte) string { return SHA256Hex(raw) }

// trimSpace lokal: domain tidak perlu mengimpor strings hanya untuk ini, tetapi
// pemakaian strings di paket ini sudah ada — tetap memakai fungsi sendiri agar
// perilaku "kosong" konsisten (termasuk spasi tak terlihat yang umum di tempelan).
func trimSpace(s string) string {
	start, end := 0, len(s)
	for start < end && isSpace(s[start]) {
		start++
	}
	for end > start && isSpace(s[end-1]) {
		end--
	}
	return s[start:end]
}

func isSpace(b byte) bool {
	return b == ' ' || b == '\t' || b == '\n' || b == '\r' || b == '\v' || b == '\f'
}
