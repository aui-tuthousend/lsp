package postgres

// Persistensi permanen (T04): potret hasil AI, bukti, riwayat asesor, audit.
//
// Yang ditegakkan berkas ini:
//
// 1. **Tidak ada UPDATE/DELETE pada tabel bukti.** Trigger DB menolak mutasi,
//    dan adapter ini tidak pernah mencoba. Hasil AI yang disimpan lewat sini
//    tetap terbaca sesudah run berikutnya atau koreksi asesor.
// 2. **Nomor urut dialokasikan di dalam transaksi** (`max+1`), bukan di Go:
//    dua permintaan bersamaan yang sama-sama menghitung `max+1` akan
//    menghasilkan duplikat yang ditolak unique constraint, dan pengguna melihat
//    error 409 alih-alih tindakannya tercatat.
// 3. **Hash video tidak pernah ditimpa.** `SetJobVideoHash` memakai
//    `WHERE source_sha256 IS NULL`; mengubahnya sesudah terisi akan membuat
//    hash kehilangan perannya sebagai pembanding.

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
	"lsp/internal/platform/id"
)

// SaveAIRun menyimpan satu potret hasil AI. RunSeq dialokasikan di dalam
// transaksi: max(run_seq)+1 per job. Mengembalikan run dengan id dan seq yang
// benar-benar tersimpan.
func (r *Repository) SaveAIRun(ctx context.Context, run domain.AIRun) (domain.AIRun, error) {
	if err := domain.ValidasiAIRun(run); err != nil {
		return domain.AIRun{}, err
	}

	out := run
	err := database.NewTxManager(r.pool).WithinTransaction(ctx, func(ctx context.Context) error {
		db := database.GetExecutor(ctx, r.pool)

		// Kunci baris job supaya dua penulisan bersamaan untuk job yang sama
		// berurutan. Tanpa ini dua transaksi bisa membaca max yang sama dan
		// salah satunya gagal unique constraint.
		var jobID string
		if err := db.QueryRow(ctx,
			`SELECT id FROM remote_assessment_jobs WHERE id = $1 FOR UPDATE`, run.JobID,
		).Scan(&jobID); err != nil {
			return mapPgErr(err)
		}

		seq := run.RunSeq
		if seq <= 0 {
			if err := db.QueryRow(ctx, `
				SELECT COALESCE(MAX(run_seq), 0) + 1
				FROM remote_assessment_ai_runs WHERE job_id = $1`, run.JobID,
			).Scan(&seq); err != nil {
				return fmt.Errorf("allocate ai run seq: %w", err)
			}
		}

		out = run
		out.ID = id.New()
		out.RunSeq = seq

		movements := run.MovementsJSON
		if len(movements) == 0 {
			movements = []byte("null")
		}
		aiResult := run.AIResult
		if len(aiResult) == 0 {
			aiResult = []byte("{}")
		}
		aiEvidence := run.AIEvidence
		if len(aiEvidence) == 0 {
			aiEvidence = []byte("[]")
		}

		// indicator_map_status ikut ditulis dan tidak boleh kosong: kolom itu
		// menentukan apakah run ini boleh menghasilkan skor rubrik. Nilai kosong
		// akan ditolak constraint, bukan diam-diam menjadi default yang permisif.
		mapStatus := out.IndicatorMapStatus
		if mapStatus == "" {
			mapStatus = domain.MapBelumDipetakan
			out.IndicatorMapStatus = mapStatus
		}

		// Dokumen kanonik batas disimpan sebagai jsonb. Kosong -> NULL, dan
		// constraint ck_raa_ai_runs_batas_kanonik menolak hash tanpa dokumen.
		var batasKanonik any
		if len(out.BatasKanonik) > 0 {
			batasKanonik = string(out.BatasKanonik)
		}

		_, err := db.Exec(ctx, `
			INSERT INTO remote_assessment_ai_runs
				(id, job_id, run_seq, movements_json, movements_sha256,
				 source_sha256, batas_sha256,
				 model_version, model_sha256, seq_len, stride, best_epoch,
				 rubric_series, rubric_version, rubric_sha256, rubric_status,
				 lsp_rubric_id, lsp_rubric_status, indicator_map_status,
				 batas_kanonik, batas_kanonik_version, batas_sumber,
				 fps_used, ai_result, ai_evidence, ai_confidence, engine_version)
			VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,
			        $17,$18,$19,$20,$21,$22::jsonb,$23::jsonb,$24,$25,$26::jsonb,$27)`,
			out.ID, out.JobID, out.RunSeq, string(movements), out.MovementsSHA256,
			out.SourceSHA256, out.BatasSHA256,
			out.ModelVersion, out.ModelSHA256, out.SeqLen, out.Stride, out.BestEpoch,
			out.RubricSeries, out.RubricVersion, out.RubricSHA256, out.RubricStatus,
			out.LSPRubricID, out.LSPRubricStatus, mapStatus,
			batasKanonik, out.BatasKanonikVersion, out.BatasSumber,
			out.FPSUsed, string(aiResult), string(aiEvidence), out.AIConfidence,
			out.EngineVersion,
		)
		if err != nil {
			if pgErr := asPgError(err); pgErr != nil && pgErr.Code == "23505" {
				return domain.ErrConflict
			}
			return fmt.Errorf("insert ai run: %w", err)
		}
		return nil
	})
	if err != nil {
		return domain.AIRun{}, err
	}
	return out, nil
}

const aiRunColumns = `id, job_id, run_seq, movements_json, movements_sha256,
	source_sha256, batas_sha256,
	model_version, model_sha256, seq_len, stride, best_epoch,
	rubric_series, rubric_version, rubric_sha256, rubric_status,
	lsp_rubric_id, lsp_rubric_status, indicator_map_status,
	batas_kanonik, batas_kanonik_version, batas_sumber,
	fps_used, ai_result, ai_evidence, ai_confidence, engine_version, computed_at`

func scanAIRun(row pgx.Row) (domain.AIRun, error) {
	var (
		r            domain.AIRun
		movements    []byte
		aiResult     []byte
		aiEvidence   []byte
		batasKanonik []byte
	)
	if err := row.Scan(
		&r.ID, &r.JobID, &r.RunSeq, &movements, &r.MovementsSHA256,
		&r.SourceSHA256, &r.BatasSHA256,
		&r.ModelVersion, &r.ModelSHA256, &r.SeqLen, &r.Stride, &r.BestEpoch,
		&r.RubricSeries, &r.RubricVersion, &r.RubricSHA256, &r.RubricStatus,
		&r.LSPRubricID, &r.LSPRubricStatus, &r.IndicatorMapStatus,
		&batasKanonik, &r.BatasKanonikVersion, &r.BatasSumber,
		&r.FPSUsed, &aiResult, &aiEvidence, &r.AIConfidence, &r.EngineVersion,
		&r.ComputedAt,
	); err != nil {
		return domain.AIRun{}, err
	}
	r.BatasKanonik = batasKanonik
	r.MovementsJSON = movements
	r.AIResult = aiResult
	r.AIEvidence = aiEvidence
	return r, nil
}

// GetAIRun membaca satu run beserta seluruh isinya.
func (r *Repository) GetAIRun(ctx context.Context, runID string) (domain.AIRun, error) {
	db := database.GetExecutor(ctx, r.pool)
	run, err := scanAIRun(db.QueryRow(ctx,
		`SELECT `+aiRunColumns+` FROM remote_assessment_ai_runs WHERE id = $1`, runID))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.AIRun{}, domain.ErrRunNotFound
		}
		return domain.AIRun{}, fmt.Errorf("get ai run: %w", err)
	}
	return run, nil
}

// GetLatestAIRun membaca run terakhir satu job. (nil, nil) bila belum ada.
func (r *Repository) GetLatestAIRun(ctx context.Context, jobID string) (*domain.AIRun, error) {
	db := database.GetExecutor(ctx, r.pool)
	run, err := scanAIRun(db.QueryRow(ctx, `
		SELECT `+aiRunColumns+` FROM remote_assessment_ai_runs
		WHERE job_id = $1 ORDER BY run_seq DESC LIMIT 1`, jobID))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("get latest ai run: %w", err)
	}
	return &run, nil
}

// ListAIRuns mendaftar run satu job, terlama dulu.
func (r *Repository) ListAIRuns(ctx context.Context, jobID string) ([]domain.AIRun, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT `+aiRunColumns+` FROM remote_assessment_ai_runs
		WHERE job_id = $1 ORDER BY run_seq ASC`, jobID)
	if err != nil {
		return nil, fmt.Errorf("list ai runs: %w", err)
	}
	defer rows.Close()

	out := make([]domain.AIRun, 0)
	for rows.Next() {
		run, err := scanAIRun(rows)
		if err != nil {
			return nil, fmt.Errorf("scan ai run: %w", err)
		}
		out = append(out, run)
	}
	return out, rows.Err()
}

// SaveEvidence menyimpan sekumpulan bukti dalam satu transaksi. Validasi
// seluruh bukti dilakukan sebelum satu baris pun ditulis.
func (r *Repository) SaveEvidence(ctx context.Context, items []domain.AIEvidence) error {
	if len(items) == 0 {
		return nil
	}
	for _, e := range items {
		if err := domain.ValidasiAIEvidence(e); err != nil {
			return err
		}
	}
	return database.NewTxManager(r.pool).WithinTransaction(ctx, func(ctx context.Context) error {
		db := database.GetExecutor(ctx, r.pool)
		for _, e := range items {
			eid := e.ID
			if eid == "" {
				eid = id.New()
			}
			_, err := db.Exec(ctx, `
				INSERT INTO remote_assessment_ai_evidence
					(id, ai_run_id, job_id, idx, indicator_id, kind,
					 frame_start, frame_end, start_s, end_s, clip_ref)
				VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
				eid, e.AIRunID, e.JobID, e.Idx, e.IndicatorID, e.Kind,
				e.FrameStart, e.FrameEnd, e.StartS, e.EndS, e.ClipRef,
			)
			if err != nil {
				return mapPgErr(err)
			}
		}
		return nil
	})
}

// ListEvidence membaca bukti satu job, opsional dibatasi satu gerakan.
func (r *Repository) ListEvidence(ctx context.Context, jobID string, idx *int) ([]domain.AIEvidence, error) {
	db := database.GetExecutor(ctx, r.pool)
	q := `SELECT id, ai_run_id, job_id, idx, indicator_id, kind,
	             frame_start, frame_end, start_s, end_s, clip_ref
	      FROM remote_assessment_ai_evidence WHERE job_id = $1`
	args := []any{jobID}
	if idx != nil {
		q += ` AND idx = $2`
		args = append(args, *idx)
	}
	q += ` ORDER BY idx ASC, frame_start ASC, indicator_id NULLS FIRST`

	rows, err := db.Query(ctx, q, args...)
	if err != nil {
		return nil, fmt.Errorf("list evidence: %w", err)
	}
	defer rows.Close()

	out := make([]domain.AIEvidence, 0)
	for rows.Next() {
		var e domain.AIEvidence
		if err := rows.Scan(&e.ID, &e.AIRunID, &e.JobID, &e.Idx, &e.IndicatorID,
			&e.Kind, &e.FrameStart, &e.FrameEnd, &e.StartS, &e.EndS, &e.ClipRef); err != nil {
			return nil, fmt.Errorf("scan evidence: %w", err)
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

// AppendAssessorReview menambahkan satu baris riwayat keputusan asesor.
//
// `Seq` diabaikan bila 0 dan dialokasikan sebagai max+1 di dalam transaksi;
// idem `SupersedesID` diisi review terakhir gerakan itu bila kosong, sehingga
// rangkaian keputusan tersambung tanpa pemanggil harus membacanya dulu.
func (r *Repository) AppendAssessorReview(ctx context.Context, v domain.AssessorReview) (domain.AssessorReview, error) {
	if err := domain.ValidasiAssessorReview(v); err != nil {
		return domain.AssessorReview{}, err
	}
	out := v
	err := database.NewTxManager(r.pool).WithinTransaction(ctx, func(ctx context.Context) error {
		db := database.GetExecutor(ctx, r.pool)

		var prevID *string
		var prevSeq int
		if err := db.QueryRow(ctx, `
			SELECT id, seq FROM remote_assessment_assessor_reviews
			WHERE job_id = $1 AND idx = $2 ORDER BY seq DESC LIMIT 1`,
			v.JobID, v.Idx,
		).Scan(&prevID, &prevSeq); err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return fmt.Errorf("read previous review: %w", err)
		}

		out = v
		out.ID = id.New()
		out.Seq = prevSeq + 1
		if out.SupersedesID == nil {
			out.SupersedesID = prevID
		}
		if v.Seq > 0 {
			// Seq eksplisit dari pemanggil: hormati bila belum terpakai, itu
			// memudahkan uji dan pemulihan. Konflik tetap ditolak unique.
			out.Seq = v.Seq
		}

		result := v.AssessorResult
		if len(result) == 0 {
			result = []byte("{}")
		}
		_, err := db.Exec(ctx, `
			INSERT INTO remote_assessment_assessor_reviews
				(id, job_id, idx, seq, ai_run_id, assessor_id, decision,
				 assessor_result, assessor_notes, correction_reason,
				 supersedes_id, reviewed_at)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11, now())`,
			out.ID, out.JobID, out.Idx, out.Seq, out.AIRunID, out.AssessorID,
			out.Decision, string(result), out.AssessorNotes, out.CorrectionReason,
			out.SupersedesID,
		)
		if err != nil {
			if pgErr := asPgError(err); pgErr != nil && pgErr.Code == "23505" {
				return domain.ErrConflict
			}
			return mapPgErr(err)
		}
		return nil
	})
	if err != nil {
		return domain.AssessorReview{}, err
	}
	return out, nil
}

// ListAssessorReviews membaca riwayat keputusan asesor satu job, terlama dulu.
func (r *Repository) ListAssessorReviews(ctx context.Context, jobID string, idx *int) ([]domain.AssessorReview, error) {
	db := database.GetExecutor(ctx, r.pool)
	q := `SELECT id, job_id, idx, seq, ai_run_id, assessor_id, decision,
	             assessor_result, assessor_notes, correction_reason,
	             supersedes_id, reviewed_at
	      FROM remote_assessment_assessor_reviews WHERE job_id = $1`
	args := []any{jobID}
	if idx != nil {
		q += ` AND idx = $2`
		args = append(args, *idx)
	}
	q += ` ORDER BY idx ASC, seq ASC`

	rows, err := db.Query(ctx, q, args...)
	if err != nil {
		return nil, fmt.Errorf("list assessor reviews: %w", err)
	}
	defer rows.Close()

	out := make([]domain.AssessorReview, 0)
	for rows.Next() {
		var (
			v      domain.AssessorReview
			result []byte
		)
		if err := rows.Scan(&v.ID, &v.JobID, &v.Idx, &v.Seq, &v.AIRunID,
			&v.AssessorID, &v.Decision, &result, &v.AssessorNotes,
			&v.CorrectionReason, &v.SupersedesID, &v.ReviewedAt); err != nil {
			return nil, fmt.Errorf("scan assessor review: %w", err)
		}
		v.AssessorResult = result
		out = append(out, v)
	}
	return out, rows.Err()
}

// AppendAudit menambah satu catatan audit perubahan keputusan.
func (r *Repository) AppendAudit(ctx context.Context, a domain.DecisionAudit) error {
	if err := domain.ValidasiDecisionAudit(a); err != nil {
		return err
	}
	db := database.GetExecutor(ctx, r.pool)

	var before, after any
	if len(a.BeforeState) > 0 {
		before = string(a.BeforeState)
	}
	if len(a.AfterState) > 0 {
		after = string(a.AfterState)
	}
	auditID := a.ID
	if auditID == "" {
		auditID = id.New()
	}
	_, err := db.Exec(ctx, `
		INSERT INTO remote_assessment_decision_audit
			(id, job_id, idx, actor_id, actor_role, action,
			 before_state, after_state, reason)
		VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9)`,
		auditID, a.JobID, a.Idx, a.ActorID, a.ActorRole, a.Action,
		nullableJSON(before), nullableJSON(after), a.Reason,
	)
	if err != nil {
		return mapPgErr(err)
	}
	return nil
}

func nullableJSON(v any) any {
	if v == nil {
		return nil
	}
	return v
}

// ListAudit membaca audit satu job, terlama dulu.
func (r *Repository) ListAudit(ctx context.Context, jobID string) ([]domain.DecisionAudit, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT id, job_id, idx, actor_id, actor_role, action,
		       before_state, after_state, reason, at
		FROM remote_assessment_decision_audit
		WHERE job_id = $1 ORDER BY at ASC, id ASC`, jobID)
	if err != nil {
		return nil, fmt.Errorf("list audit: %w", err)
	}
	defer rows.Close()

	out := make([]domain.DecisionAudit, 0)
	for rows.Next() {
		var (
			a      domain.DecisionAudit
			before []byte
			after  []byte
		)
		if err := rows.Scan(&a.ID, &a.JobID, &a.Idx, &a.ActorID, &a.ActorRole,
			&a.Action, &before, &after, &a.Reason, &a.At); err != nil {
			return nil, fmt.Errorf("scan audit: %w", err)
		}
		a.BeforeState = before
		a.AfterState = after
		out = append(out, a)
	}
	return out, rows.Err()
}

// SetJobVideoHash menyimpan hash video job. Hanya berlaku bila belum terisi:
// hash yang bisa diganti tidak membuktikan apa pun, dan penggantinya akan
// menyamarkan perubahan berkas sebagai "memang begini dari awal".
func (r *Repository) SetJobVideoHash(ctx context.Context, jobID, sha256Hex string, sizeBytes int64) error {
	if !domain.HexSHA256Valid(sha256Hex) {
		return domain.ErrInvalidHash
	}
	if sizeBytes <= 0 {
		return domain.ErrInvalidHash
	}
	db := database.GetExecutor(ctx, r.pool)
	tag, err := db.Exec(ctx, `
		UPDATE remote_assessment_jobs
		SET source_sha256 = $2, source_bytes = $3, hash_algo = 'sha256'
		WHERE id = $1 AND source_sha256 IS NULL`, jobID, sha256Hex, sizeBytes)
	if err != nil {
		return mapPgErr(err)
	}
	if tag.RowsAffected() == 0 {
		// Job tidak ada, atau hash sudah terisi (dengan nilai lain atau sama).
		existing, _, gerr := r.GetJobVideoHash(ctx, jobID)
		if gerr != nil {
			return gerr
		}
		if existing == "" {
			return domain.ErrJobNotFound
		}
		return domain.ErrConflict
	}
	return nil
}

// GetJobVideoHash membaca hash video job. (\"\", 0, nil) bila belum ada.
func (r *Repository) GetJobVideoHash(ctx context.Context, jobID string) (string, int64, error) {
	db := database.GetExecutor(ctx, r.pool)
	var (
		hash *string
		size *int64
	)
	err := db.QueryRow(ctx,
		`SELECT source_sha256, source_bytes FROM remote_assessment_jobs WHERE id = $1`, jobID,
	).Scan(&hash, &size)
	if err != nil {
		return "", 0, mapPgErr(err)
	}
	var h string
	if hash != nil {
		h = *hash
	}
	var s int64
	if size != nil {
		s = *size
	}
	return h, s, nil
}

// asPgError mengambil *pgconn.PgError dari rantai error.
func asPgError(err error) *pgconn.PgError {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr
	}
	return nil
}
