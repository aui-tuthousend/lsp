package postgres

import (
	"context"
	"encoding/json"

	"lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
	"lsp/internal/platform/id"
)

// --- Movements ---

// InsertMovements menyimpan hasil analisis Alumada untuk satu job.
// Dipanggil dalam transaksi dari service; batas lama dihapus dulu agar job
// yang dijalankan ulang tidak menumpuk movements ganda.
func (r *Repository) InsertMovements(ctx context.Context, jobID string, movements []domain.AnalyzedMovement) error {
	db := database.GetExecutor(ctx, r.pool)
	// Riwayat asesor terikat ke (job_id, idx) dengan ON DELETE RESTRICT.
	// Gerakan yang sudah pernah diputuskan asesor tidak boleh hilang diam-diam:
	// nilai dan alasannya akan menunjuk baris yang tidak ada lagi. Analisis
	// ulang job seperti itu ditolak dengan pesan yang jelas, bukan pelanggaran
	// constraint yang tidak menjelaskan apa pun.
	var adaReview int
	if err := db.QueryRow(ctx,
		`SELECT count(*) FROM remote_assessment_assessor_reviews WHERE job_id = $1`, jobID,
	).Scan(&adaReview); err != nil {
		return mapPgErr(err)
	}
	if adaReview > 0 {
		return domain.ErrMovementLocked
	}
	if _, err := db.Exec(ctx, `DELETE FROM remote_assessment_movements WHERE job_id = $1`, jobID); err != nil {
		return mapPgErr(err)
	}
	for i, m := range movements {
		_, err := db.Exec(ctx, `
			INSERT INTO remote_assessment_movements
				(id, job_id, idx, movement_id, kind, start_frame, end_frame, start_s, end_s,
				 boundary_source, observability, edge_margin_f)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		`, id.New(), jobID, i, m.MovementID, m.Kind, m.StartFrame, m.EndFrame,
			m.StartS, m.EndS, m.BoundarySource, m.Observability, m.EdgeMarginF)
		if err != nil {
			return mapPgErr(err)
		}
	}
	return nil
}

func (r *Repository) ListMovements(ctx context.Context, p domain.MovementListParams) (domain.MovementListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	where := "WHERE job_id = $1"
	args := []any{p.JobID}
	if p.Kind != "" {
		args = append(args, p.Kind)
		where += " AND kind = $" + itoa(len(args))
	}
	args = append(args, p.Limit, p.Offset)
	rows, err := db.Query(ctx, `
		SELECT `+movementColumns+`, COUNT(*) OVER() AS total_count
		FROM remote_assessment_movements `+where+`
		ORDER BY idx ASC
		LIMIT $`+itoa(len(args)-1)+` OFFSET $`+itoa(len(args)),
		args...)
	if err != nil {
		return domain.MovementListResult{}, mapPgErr(err)
	}
	defer rows.Close()

	items := make([]domain.Movement, 0, p.Limit)
	total := 0
	for rows.Next() {
		var m domain.Movement
		var t int
		var indicatorScores []byte
		err := rows.Scan(&m.ID, &m.JobID, &m.Idx, &m.MovementID, &m.Kind, &m.StartFrame, &m.EndFrame,
			&m.StartS, &m.EndS, &m.BoundarySource, &m.BoundaryConfidence, &m.BoundaryNote,
			&m.Observability, &m.EdgeMarginF, &m.VerifiedBy, &m.VerifiedAt, &m.TechnicalScore,
			&indicatorScores, &m.ScoredBy, &m.ScoredAt, &m.CreatedAt, &m.UpdatedAt, &t)
		if err != nil {
			return domain.MovementListResult{}, mapPgErr(err)
		}
		if indicatorScores != nil {
			_ = json.Unmarshal(indicatorScores, &m.IndicatorScores)
		}
		total = t
		items = append(items, m)
	}
	return domain.MovementListResult{Items: items, Total: total}, rows.Err()
}

func (r *Repository) GetMovementByJobIdx(ctx context.Context, jobID string, idx int) (domain.Movement, error) {
	db := database.GetExecutor(ctx, r.pool)
	m, err := scanMovement(db.QueryRow(ctx,
		`SELECT `+movementColumns+` FROM remote_assessment_movements WHERE job_id = $1 AND idx = $2`,
		jobID, idx))
	if err != nil {
		if mapPgErr(err) == domain.ErrJobNotFound {
			return domain.Movement{}, domain.ErrMovementNotFound
		}
		return domain.Movement{}, mapPgErr(err)
	}
	return m, nil
}

// VerifyMovement menandai batas VERIFIED oleh asesor beserta keyakinan & catatan.
// CHECK constraint di DB memaksa verified_by/verified_at terisi pada VERIFIED.
func (r *Repository) VerifyMovement(ctx context.Context, jobID string, idx int, verifierID string, confidence domain.BoundaryConfidence, note *string) error {
	db := database.GetExecutor(ctx, r.pool)
	tag, err := db.Exec(ctx, `
		UPDATE remote_assessment_movements
		SET boundary_source = 'VERIFIED', boundary_confidence = $3::boundary_confidence,
		    boundary_note = $4, verified_by = $5, verified_at = now()
		WHERE job_id = $1 AND idx = $2 AND boundary_source = 'PROPOSED'
	`, jobID, idx, string(confidence), note, verifierID)
	if err != nil {
		return mapPgErr(err)
	}
	if tag.RowsAffected() == 0 {
		// Tidak ada baris yang cocok: movement tidak ada, atau sudah VERIFIED.
		// Cek keberadaannya agar pemanggil dapat 404 vs 409 yang tepat.
		if _, err := r.GetMovementByJobIdx(ctx, jobID, idx); err == nil {
			return domain.ErrMovementLocked
		}
		return domain.ErrMovementNotFound
	}
	return nil
}

// ScoreMovement menyimpan nilai per indikator + skor akhir berbobot.
//
// Gerbang skor ditegakkan di WHERE, bukan hanya di service: baris harus sudah
// VERIFIED dan berjenis GERAKAN. Asesi yang mencoba menilai lewat jalur lain
// tidak akan mengubah apa pun (RowsAffected 0).
func (r *Repository) ScoreMovement(ctx context.Context, jobID string, idx int, scorerID string, indicators []domain.IndicatorScore, finalScore float64) error {
	db := database.GetExecutor(ctx, r.pool)
	payload, err := json.Marshal(indicators)
	if err != nil {
		return err
	}
	tag, err := db.Exec(ctx, `
		UPDATE remote_assessment_movements
		SET indicator_scores = $3::jsonb, technical_score = $4::real,
		    scored_by = $5, scored_at = now()
		WHERE job_id = $1 AND idx = $2
		  AND boundary_source = 'VERIFIED' AND kind = 'GERAKAN'
	`, jobID, idx, string(payload), finalScore, scorerID)
	if err != nil {
		return mapPgErr(err)
	}
	if tag.RowsAffected() == 0 {
		m, getErr := r.GetMovementByJobIdx(ctx, jobID, idx)
		if getErr != nil {
			return getErr
		}
		if m.BoundarySource != domain.BoundaryVerified || m.Kind != domain.KindGerakan {
			return domain.ErrCannotScore
		}
		return domain.ErrMovementNotFound
	}
	return nil
}

// SummarizeJobScores menghitung agregat nilai satu job.
//
// Rata-rata hanya dari baris yang benar-benar sudah dinilai: memasukkan
// movement yang belum dinilai sebagai 0 akan menurunkan nilai asesi secara
// palsu.
func (r *Repository) SummarizeJobScores(ctx context.Context, jobID string) (domain.JobScoreSummary, error) {
	db := database.GetExecutor(ctx, r.pool)
	var s domain.JobScoreSummary
	err := db.QueryRow(ctx, `
		SELECT count(*),
		       count(*) FILTER (WHERE boundary_source = 'VERIFIED'),
		       count(technical_score),
		       avg(technical_score)
		FROM remote_assessment_movements WHERE job_id = $1
	`, jobID).Scan(&s.TotalMovements, &s.VerifiedCount, &s.ScoredCount, &s.AverageScore)
	if err != nil {
		return domain.JobScoreSummary{}, mapPgErr(err)
	}
	return s, nil
}
