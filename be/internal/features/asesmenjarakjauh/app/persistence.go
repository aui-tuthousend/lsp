package app

// Persistensi permanen & riwayat keputusan (T04).
//
// Prinsip yang dipegang berkas ini:
//
// 1. **Hasil AI dan keputusan asesor hidup di jalur yang berbeda.** Menyimpan
//    potret hasil AI tidak memanggil repo.ScoreMovement dan tidak menulis
//    remote_assessment_movements. Sebaliknya, keputusan asesor tidak pernah
//    menyentuh tabel hasil AI.
// 2. **Koreksi tidak menghapus apa pun.** Riwayat asesor bersifat append-only:
//    koreksi menambah baris baru dengan `supersedes_id` menunjuk yang diganti.
// 3. **Setiap perubahan keputusan meninggalkan jejak audit** dengan aktor,
//    waktu, keadaan sebelum/sesudah, dan alasan bila ada.
// 4. **Integritas berkas bisa diperiksa ulang.** Hash disimpan sekali dan
//    dibandingkan terhadap isi berkas; perbedaan satu byte terbaca.

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// SimpanPotretAICommand adalah input penyimpanan potret hasil AI satu run.
//
// Semua field provenance opsional: nilai yang tidak diketahui dikirim nil dan
// tersimpan NULL. Mengirim angka karangan lebih buruk daripada NULL, karena
// pembaca tidak bisa membedakan tebakan dari pengukuran.
type SimpanPotretAICommand struct {
	JobID         string
	MovementsJSON []byte
	SourceSHA256  *string
	BatasSHA256   *string
	// BatasKanonik adalah dokumen kanonik yang di-hash (T18). Disimpan supaya
	// hash bisa diverifikasi ulang tanpa menebak aturan kanonisasi.
	BatasKanonik        []byte
	BatasKanonikVersion *int
	// BatasSumber: "manual" atau "propose".
	BatasSumber   *string
	ModelVersion  *string
	ModelSHA256   *string
	SeqLen        *int
	Stride        *int
	BestEpoch     *int
	RubricSeries  *string
	RubricVersion *int
	RubricSHA256  *string
	RubricStatus  *string
	FPSUsed       *float64
	AIResult      []byte
	AIEvidence    []domain.AIEvidence
	AIConfidence  *float64
	EngineVersion *string
	// ActorID adalah pemanggil yang memicu run (nil = proses sistem).
	ActorID   *string
	ActorRole *string
}

// SimpanPotretAI menyimpan potret hasil AI satu run beserta buktinya, lalu
// mencatat audit.
//
// Potret ditulis SEBELUM bukti: bukti punya FK ke run, jadi urutan terbalik
// akan gagal. Bukti yang gagal disimpan membatalkan seluruh operasi? Tidak —
// run sudah tersimpan sebagai potret yang sah, dan kegagalan bukti dilaporkan
// sebagai error supaya pemanggil tahu buktinya tidak lengkap. Menghapus run
// yang sah demi atomik semu justru menghilangkan hasil yang sudah dihitung.
func (s *Service) SimpanPotretAI(ctx context.Context, cmd SimpanPotretAICommand) (domain.AIRun, error) {
	if cmd.JobID == "" {
		return domain.AIRun{}, domain.ErrJobNotFound
	}
	if _, err := s.repo.GetJob(ctx, cmd.JobID); err != nil {
		return domain.AIRun{}, err
	}

	movements := cmd.MovementsJSON
	if len(movements) == 0 {
		movements = []byte("null")
	}
	run := domain.AIRun{
		JobID:               cmd.JobID,
		MovementsJSON:       movements,
		MovementsSHA256:     domain.HashMovements(movements),
		SourceSHA256:        cmd.SourceSHA256,
		BatasSHA256:         cmd.BatasSHA256,
		BatasKanonik:        cmd.BatasKanonik,
		BatasKanonikVersion: cmd.BatasKanonikVersion,
		BatasSumber:         cmd.BatasSumber,
		ModelVersion:        cmd.ModelVersion,
		ModelSHA256:         cmd.ModelSHA256,
		SeqLen:              cmd.SeqLen,
		Stride:              cmd.Stride,
		BestEpoch:           cmd.BestEpoch,
		RubricSeries:        cmd.RubricSeries,
		RubricVersion:       cmd.RubricVersion,
		RubricSHA256:        cmd.RubricSHA256,
		RubricStatus:        cmd.RubricStatus,
		FPSUsed:             cmd.FPSUsed,
		AIResult:            cmd.AIResult,
		AIConfidence:        cmd.AIConfidence,
		EngineVersion:       cmd.EngineVersion,
	}
	if len(cmd.AIEvidence) > 0 {
		raw, err := json.Marshal(cmd.AIEvidence)
		if err != nil {
			return domain.AIRun{}, fmt.Errorf("marshal evidence: %w", err)
		}
		run.AIEvidence = raw
	}

	saved, err := s.repo.SaveAIRun(ctx, run)
	if err != nil {
		return domain.AIRun{}, err
	}

	// Bukti: setiap baris wajib menunjuk run ini, dan seluruh bukti divalidasi
	// sebelum satu baris pun ditulis.
	if len(cmd.AIEvidence) > 0 {
		items := make([]domain.AIEvidence, 0, len(cmd.AIEvidence))
		for _, e := range cmd.AIEvidence {
			e.AIRunID = saved.ID
			e.JobID = cmd.JobID
			if e.Kind == "" {
				e.Kind = domain.EvidenceIndicatorFinding
			}
			// Divalidasi di sini, bukan hanya di adapter: aturan bukti adalah
			// aturan domain, dan adapter yang lupa memanggilnya tidak boleh
			// membuat bukti tanpa rentang frame bisa masuk.
			if err := domain.ValidasiAIEvidence(e); err != nil {
				_ = s.catatAudit(ctx, domain.DecisionAudit{
					JobID:      cmd.JobID,
					ActorID:    cmd.ActorID,
					ActorRole:  cmd.ActorRole,
					Action:     "ai_evidence_rejected",
					AfterState: mustJSON(map[string]any{"ai_run_id": saved.ID, "idx": e.Idx, "error": err.Error()}),
				})
				return saved, err
			}
			items = append(items, e)
		}
		if err := s.repo.SaveEvidence(ctx, items); err != nil {
			// Audit kegagalan supaya bukti yang tidak lengkap terlihat, bukan
			// diam-diam dianggap lengkap.
			_ = s.catatAudit(ctx, domain.DecisionAudit{
				JobID:      cmd.JobID,
				ActorID:    cmd.ActorID,
				ActorRole:  cmd.ActorRole,
				Action:     "ai_evidence_failed",
				AfterState: mustJSON(map[string]any{"ai_run_id": saved.ID, "error": err.Error()}),
				Reason:     strPtrA("bukti gagal disimpan; hasil AI tetap tersimpan"),
			})
			return saved, fmt.Errorf("simpan bukti: %w", err)
		}
	}

	_ = s.catatAudit(ctx, domain.DecisionAudit{
		JobID:     cmd.JobID,
		ActorID:   cmd.ActorID,
		ActorRole: cmd.ActorRole,
		Action:    "ai_run_stored",
		AfterState: mustJSON(map[string]any{
			"ai_run_id":        saved.ID,
			"run_seq":          saved.RunSeq,
			"movements_sha256": saved.MovementsSHA256,
			"model_version":    derefA(saved.ModelVersion),
			"engine_version":   derefA(saved.EngineVersion),
			"evidence_count":   len(cmd.AIEvidence),
		}),
	})
	return saved, nil
}

// CatatKeputusanAsesorCommand adalah input pencatatan keputusan asesor.
type CatatKeputusanAsesorCommand struct {
	JobID            string
	MovementIdx      int
	AssessorID       string
	Decision         string
	AssessorResult   []byte
	AssessorNotes    *string
	CorrectionReason *string
	// AIRunID: hasil AI yang diverifikasi/dikoreksi (opsional).
	AIRunID   *string
	Scope     domain.JobScope
	ActorRole string
}

// CatatKeputusanAsesor menambahkan satu baris riwayat keputusan asesor.
//
// Wewenang diperiksa lebih dulu (scope), lalu gerakan harus ada. Ini mencatat
// keputusan, bukan menerapkannya: penerapan nilai tetap lewat ScoreMovement,
// yang punya gerbangnya sendiri (batas VERIFIED + rubrik disahkan).
func (s *Service) CatatKeputusanAsesor(ctx context.Context, cmd CatatKeputusanAsesorCommand) (domain.AssessorReview, error) {
	if _, err := s.GetJobScoped(ctx, cmd.JobID, cmd.Scope); err != nil {
		return domain.AssessorReview{}, err
	}
	if _, err := s.repo.GetMovementByJobIdx(ctx, cmd.JobID, cmd.MovementIdx); err != nil {
		return domain.AssessorReview{}, err
	}

	review := domain.AssessorReview{
		JobID:            cmd.JobID,
		Idx:              cmd.MovementIdx,
		AIRunID:          cmd.AIRunID,
		AssessorID:       cmd.AssessorID,
		Decision:         cmd.Decision,
		AssessorResult:   cmd.AssessorResult,
		AssessorNotes:    cmd.AssessorNotes,
		CorrectionReason: cmd.CorrectionReason,
	}
	// Koreksi tanpa rujukan eksplisit disambungkan ke keputusan terakhir
	// gerakan itu. Tanpa langkah ini pemanggil harus tahu id internal hanya
	// untuk menyatakan "saya mengoreksi yang terakhir", dan rujukan yang salah
	// lebih buruk daripada rujukan yang diisi sistem.
	if review.Decision == domain.DecisionCorrected && review.SupersedesID == nil {
		prev, lerr := s.repo.ListAssessorReviews(ctx, cmd.JobID, &cmd.MovementIdx)
		if lerr != nil {
			return domain.AssessorReview{}, lerr
		}
		if len(prev) == 0 {
			return domain.AssessorReview{}, domain.ErrCorrectionTargetRequired
		}
		id := prev[len(prev)-1].ID
		review.SupersedesID = &id
	}

	// Divalidasi sebelum menulis. Aturan "koreksi harus menunjuk apa yang
	// dikoreksi" adalah aturan domain; mengandalkan adapter berarti repo lain
	// (atau fake di uji) bisa menyimpannya.
	if err := domain.ValidasiAssessorReview(review); err != nil {
		return domain.AssessorReview{}, err
	}
	saved, err := s.repo.AppendAssessorReview(ctx, review)
	if err != nil {
		return domain.AssessorReview{}, err
	}

	idx := cmd.MovementIdx
	_ = s.catatAudit(ctx, domain.DecisionAudit{
		JobID:     cmd.JobID,
		Idx:       &idx,
		ActorID:   &cmd.AssessorID,
		ActorRole: strPtrAOrNil(cmd.ActorRole),
		Action:    "assessor_decision:" + cmd.Decision,
		AfterState: mustJSON(map[string]any{
			"review_id":         saved.ID,
			"seq":               saved.Seq,
			"decision":          saved.Decision,
			"supersedes_id":     derefA(saved.SupersedesID),
			"correction_reason": derefA(saved.CorrectionReason),
		}),
		Reason: cmd.CorrectionReason,
	})
	return saved, nil
}

// RiwayatVerifikasi adalah paket riwayat satu job untuk klien.
type RiwayatVerifikasi struct {
	JobID       string
	Reviews     []domain.AssessorReview
	Audit       []domain.DecisionAudit
	Evidence    []domain.AIEvidence
	LatestRun   *domain.AIRun
	VideoHash   string
	VideoBytes  int64
	HashMatches *bool // nil = tidak diperiksa (tidak ada hash tersimpan)
}

// GetRiwayatVerifikasi membaca riwayat keputusan asesor, audit, bukti, dan run
// terakhir satu job. Wewenang diperiksa lebih dulu.
//
// `idx` opsional: bila diisi, reviews dan evidence dibatasi ke gerakan itu.
func (s *Service) GetRiwayatVerifikasi(ctx context.Context, jobID string, idx *int, scope domain.JobScope) (RiwayatVerifikasi, error) {
	if _, err := s.GetJobScoped(ctx, jobID, scope); err != nil {
		return RiwayatVerifikasi{}, err
	}
	reviews, err := s.repo.ListAssessorReviews(ctx, jobID, idx)
	if err != nil {
		return RiwayatVerifikasi{}, err
	}
	audit, err := s.repo.ListAudit(ctx, jobID)
	if err != nil {
		return RiwayatVerifikasi{}, err
	}
	evidence, err := s.repo.ListEvidence(ctx, jobID, idx)
	if err != nil {
		return RiwayatVerifikasi{}, err
	}
	run, err := s.repo.GetLatestAIRun(ctx, jobID)
	if err != nil {
		return RiwayatVerifikasi{}, err
	}
	hash, size, err := s.repo.GetJobVideoHash(ctx, jobID)
	if err != nil {
		return RiwayatVerifikasi{}, err
	}
	return RiwayatVerifikasi{
		JobID:      jobID,
		Reviews:    reviews,
		Audit:      audit,
		Evidence:   evidence,
		LatestRun:  run,
		VideoHash:  hash,
		VideoBytes: size,
	}, nil
}

// PeriksaIntegritasVideo menghitung ulang hash isi berkas dan membandingkannya
// dengan hash tersimpan.
//
// Inilah pembuktian "satu byte berubah terdeteksi": perbandingan dilakukan
// terhadap isi yang benar-benar dibaca sekarang, bukan terhadap hash yang
// disimpan di tempat lain. Bila job belum punya hash, hash dihitung dan
// disimpan (sekali), bukan ditebak.
func (s *Service) PeriksaIntegritasVideo(ctx context.Context, jobID string, videoBytes []byte, scope domain.JobScope) (string, bool, error) {
	if _, err := s.GetJobScoped(ctx, jobID, scope); err != nil {
		return "", false, err
	}
	if len(videoBytes) == 0 {
		return "", false, domain.ErrObjectNotFound
	}
	actual := domain.SHA256Hex(videoBytes)
	stored, _, err := s.repo.GetJobVideoHash(ctx, jobID)
	if err != nil {
		return "", false, err
	}
	if stored == "" {
		if err := s.repo.SetJobVideoHash(ctx, jobID, actual, int64(len(videoBytes))); err != nil {
			return "", false, err
		}
		return actual, true, nil
	}
	return actual, stored == actual, nil
}

// catatAudit menulis satu catatan audit. Kegagalan audit tidak membatalkan
// operasi yang sudah sah, tetapi tidak boleh hilang tanpa jejak: galat
// dikembalikan ke pemanggil yang memutuskan (dipakai `_ =` pada jalur yang
// sudah selesai, dan diperiksa pada jalur yang auditnya bagian dari hasil).
func (s *Service) catatAudit(ctx context.Context, a domain.DecisionAudit) error {
	return s.repo.AppendAudit(ctx, a)
}

// strPtrA mengembalikan pointer ke string; nama berakhiran A menghindari
// bentrok dengan helper lain di paket ini.
func strPtrA(s string) *string { return &s }

func strPtrAOrNil(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func derefA(s *string) any {
	if s == nil {
		return nil
	}
	return *s
}

func mustJSON(v any) []byte {
	raw, err := json.Marshal(v)
	if err != nil {
		return nil
	}
	return raw
}

// hashAlgoNow adalah nilai yang dilaporkan pada respons integritas. Konstan
// supaya klien tidak menyimpulkan algoritma dari panjang hash.
const hashAlgoNow = domain.HashAlgoSHA256

// waktuSekarang dipakai uji untuk memastikan waktu keputusan berasal dari
// sistem, bukan dari klien.
func waktuSekarang() time.Time { return time.Now().UTC() }

var _ = waktuSekarang
var _ = hashAlgoNow
