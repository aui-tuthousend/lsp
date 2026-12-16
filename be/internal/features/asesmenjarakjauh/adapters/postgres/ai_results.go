package postgres

// Persistence hasil analisis AI (T01).
//
// Aturan yang ditegakkan berkas ini:
//
// 1. **Tidak pernah menyentuh penilaian asesor.** Tidak ada UPDATE ke
//    remote_assessment_movements di sini. Hasil AI hidup di tabelnya sendiri,
//    jadi menyimpan atau menghitung ulang hasil AI tidak bisa menimpa
//    technical_score/indicator_scores/scored_by milik asesor.
// 2. **Validasi domain dijalankan sebelum menulis.** Bila lapisan atas lalai,
//    adapter ini tetap menolak nilai yang tidak masuk akal (unobservable
//    bernilai, skor tanpa batas terverifikasi).
// 3. **Penulisan atomik per gerakan.** Indikator lama dihapus dan diganti dalam
//    satu transaksi, supaya tidak pernah ada keadaan setengah: gerakan dengan
//    separuh indikator versi lama dan separuh versi baru.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"

	"lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
	"lsp/internal/platform/id"
)

// SaveAIResult menyimpan satu gerakan hasil AI beserta indikatornya.
// Mengembalikan id baris hasil AI.
func (r *Repository) SaveAIResult(ctx context.Context, mv domain.AIMovement) (string, error) {
	if err := domain.ValidasiAIMovement(mv); err != nil {
		return "", err
	}

	var resultID string
	err := database.NewTxManager(r.pool).WithinTransaction(ctx, func(ctx context.Context) error {
		db := database.GetExecutor(ctx, r.pool)

		resultID = id.New()
		var returned string
		err := db.QueryRow(ctx, `
			INSERT INTO remote_assessment_ai_results
				(id, job_id, idx, movement_id, ai_score, coverage, status,
				 boundary_source, start_frame, end_frame, start_s, end_s, engine_version)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
			ON CONFLICT (job_id, idx) DO UPDATE SET
				movement_id     = EXCLUDED.movement_id,
				ai_score        = EXCLUDED.ai_score,
				coverage        = EXCLUDED.coverage,
				status          = EXCLUDED.status,
				boundary_source = EXCLUDED.boundary_source,
				start_frame     = EXCLUDED.start_frame,
				end_frame       = EXCLUDED.end_frame,
				start_s         = EXCLUDED.start_s,
				end_s           = EXCLUDED.end_s,
				engine_version  = EXCLUDED.engine_version,
				updated_at      = now()
			RETURNING id`,
			resultID, mv.JobID, mv.Idx, mv.MovementID, mv.AIScore, mv.Coverage,
			string(mv.Status), string(mv.BoundarySource), mv.StartFrame, mv.EndFrame,
			mv.StartS, mv.EndS, mv.EngineVersion,
		).Scan(&returned)
		if err != nil {
			return fmt.Errorf("upsert ai result: %w", err)
		}
		// Pada konflik, id yang dikembalikan adalah id baris lama.
		resultID = returned

		// Indikator diganti utuh: hasil AI adalah potret satu perhitungan, bukan
		// akumulasi. Menyisakan baris lama membuat indikator yang sudah tidak ada
		// di rubrik tetap tampil di laporan.
		if _, err = db.Exec(ctx,
			`DELETE FROM remote_assessment_ai_indicators WHERE ai_result_id = $1`,
			resultID,
		); err != nil {
			return fmt.Errorf("clear ai indicators: %w", err)
		}

		for _, ind := range mv.Indicators {
			if err := domain.ValidasiAIIndicator(ind); err != nil {
				return fmt.Errorf("indikator %s: %w", ind.IndicatorID, err)
			}
			_, err = db.Exec(ctx, `
				INSERT INTO remote_assessment_ai_indicators
					(id, ai_result_id, indicator_id, nama, satuan, nilai, status,
					 skor_0_1, toleransi, target, deviation, bobot_rubrik,
					 observability, n_frames_total, n_frames_observed,
					 alasan_unobservable, risiko_observasi,
					 error_code, timestamp_start, timestamp_end, frame_start, frame_end,
					 clip_ref, rekomendasi, rekomendasi_status)
				VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,
				        $18,$19,$20,$21,$22,$23,$24,$25)`,
				id.New(), resultID, ind.IndicatorID, nullStr(ind.Nama), nullStr(ind.Satuan),
				ind.Nilai, ind.Status, ind.Skor01, ind.Toleransi, ind.Target,
				ind.Deviation, ind.BobotRubrik, ind.Observability,
				ind.NFramesTotal, ind.NFramesObserved,
				ind.AlasanUnobservable, ind.RisikoObservasi,
				ind.ErrorCode, ind.TimestampStart, ind.TimestampEnd,
				ind.FrameStart, ind.FrameEnd, ind.ClipRef,
				ind.Rekomendasi, ind.RekomendasiStatus,
			)
			if err != nil {
				return fmt.Errorf("insert ai indicator %s: %w", ind.IndicatorID, err)
			}
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	return resultID, nil
}

// SaveAISummary menyimpan ringkasan AI tingkat job.
func (r *Repository) SaveAISummary(ctx context.Context, s domain.AISummary) error {
	penolakan := s.Penolakan
	if penolakan == nil {
		penolakan = []string{}
	}
	raw, err := json.Marshal(penolakan)
	if err != nil {
		return fmt.Errorf("marshal penolakan: %w", err)
	}

	db := database.GetExecutor(ctx, r.pool)
	mapStatus := s.IndicatorMapStatus
	if mapStatus == "" {
		mapStatus = domain.MapBelumDipetakan
	}
	_, err = db.Exec(ctx, `
		INSERT INTO remote_assessment_ai_summaries
			(job_id, rubric_series, rubric_version, rubric_status, status,
			 ai_technical_score, coverage, assessment_confidence, coverage_minimum,
			 penolakan, engine_version, computed_at,
			 lsp_rubric_id, lsp_rubric_status, indicator_map_status)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now(),$12,$13,$14)
		ON CONFLICT (job_id) DO UPDATE SET
			rubric_series         = EXCLUDED.rubric_series,
			rubric_version        = EXCLUDED.rubric_version,
			rubric_status         = EXCLUDED.rubric_status,
			status                = EXCLUDED.status,
			ai_technical_score    = EXCLUDED.ai_technical_score,
			coverage              = EXCLUDED.coverage,
			assessment_confidence = EXCLUDED.assessment_confidence,
			coverage_minimum      = EXCLUDED.coverage_minimum,
			penolakan             = EXCLUDED.penolakan,
			engine_version        = EXCLUDED.engine_version,
			lsp_rubric_id         = EXCLUDED.lsp_rubric_id,
			lsp_rubric_status     = EXCLUDED.lsp_rubric_status,
			indicator_map_status  = EXCLUDED.indicator_map_status,
			computed_at           = now()`,
		s.JobID, s.RubricSeries, s.RubricVersion, s.RubricStatus, string(s.Status),
		s.AITechnicalScore, s.Coverage, s.AssessmentConfidence, s.CoverageMinimum,
		raw, s.EngineVersion,
		s.LSPRubricID, s.LSPRubricStatus, mapStatus,
	)
	if err != nil {
		return fmt.Errorf("upsert ai summary: %w", err)
	}
	return nil
}

// ListAIMovements membaca seluruh hasil AI satu job, terurut per gerakan.
func (r *Repository) ListAIMovements(ctx context.Context, jobID string) ([]domain.AIMovement, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT id, job_id, idx, movement_id, ai_score, coverage, status,
		       boundary_source, start_frame, end_frame, start_s, end_s, engine_version
		FROM remote_assessment_ai_results
		WHERE job_id = $1
		ORDER BY idx`, jobID)
	if err != nil {
		return nil, fmt.Errorf("list ai movements: %w", err)
	}
	defer rows.Close()

	var out []domain.AIMovement
	byIdx := map[int]int{}
	for rows.Next() {
		var (
			mv   domain.AIMovement
			stat string
			bsrc string
		)
		if err := rows.Scan(
			&mv.ID, &mv.JobID, &mv.Idx, &mv.MovementID, &mv.AIScore, &mv.Coverage,
			&stat, &bsrc, &mv.StartFrame, &mv.EndFrame, &mv.StartS, &mv.EndS,
			&mv.EngineVersion,
		); err != nil {
			return nil, fmt.Errorf("scan ai movement: %w", err)
		}
		mv.Status = domain.AIStatus(stat)
		mv.BoundarySource = domain.BoundarySource(bsrc)
		byIdx[mv.Idx] = len(out)
		out = append(out, mv)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate ai movements: %w", err)
	}
	if len(out) == 0 {
		return out, nil
	}

	// Indikator diambil dalam satu query, lalu ditempelkan ke gerakannya.
	indRows, err := db.Query(ctx, `
		SELECT ai_result_id, indicator_id, nama, satuan, nilai, status, skor_0_1,
		       toleransi, target, deviation, bobot_rubrik, observability,
		       n_frames_total, n_frames_observed, alasan_unobservable,
		       risiko_observasi, error_code, timestamp_start, timestamp_end,
		       frame_start, frame_end, clip_ref, rekomendasi, rekomendasi_status
		FROM remote_assessment_ai_indicators
		WHERE ai_result_id = ANY($1)
		ORDER BY indicator_id`,
		aiResultIDs(out),
	)
	if err != nil {
		return nil, fmt.Errorf("list ai indicators: %w", err)
	}
	defer indRows.Close()

	pos := map[string]int{}
	for i := range out {
		pos[out[i].ID] = i
	}
	for indRows.Next() {
		var (
			resultID string
			ind      domain.AIIndicator
			// nama dan satuan ditulis sebagai NULL bila kosong (lihat nullStr),
			// jadi keduanya WAJIB dipindai lewat pointer. Memindai langsung ke
			// string membuat SETIAP indikator tanpa satuan menggagalkan seluruh
			// bacaan -- terbukti sebagai HTTP 500 pada endpoint hasil-ai, bukan
			// sekadar field kosong.
			nama   *string
			satuan *string
		)
		if err := indRows.Scan(
			&resultID, &ind.IndicatorID, &nama, &satuan, &ind.Nilai,
			&ind.Status, &ind.Skor01, &ind.Toleransi, &ind.Target, &ind.Deviation,
			&ind.BobotRubrik, &ind.Observability, &ind.NFramesTotal,
			&ind.NFramesObserved, &ind.AlasanUnobservable, &ind.RisikoObservasi,
			&ind.ErrorCode, &ind.TimestampStart, &ind.TimestampEnd,
			&ind.FrameStart, &ind.FrameEnd, &ind.ClipRef, &ind.Rekomendasi,
			&ind.RekomendasiStatus,
		); err != nil {
			return nil, fmt.Errorf("scan ai indicator: %w", err)
		}
		ind.Nama = derefPg(nama)
		ind.Satuan = derefPg(satuan)
		if i, ok := pos[resultID]; ok {
			out[i].Indicators = append(out[i].Indicators, ind)
		}
	}
	if err := indRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate ai indicators: %w", err)
	}
	return out, nil
}

// GetAISummary membaca ringkasan AI satu job. (nil, nil) bila belum ada.
func (r *Repository) GetAISummary(ctx context.Context, jobID string) (*domain.AISummary, error) {
	var (
		s            domain.AISummary
		stat         string
		penolakanRaw []byte
	)
	db := database.GetExecutor(ctx, r.pool)
	err := db.QueryRow(ctx, `
		SELECT job_id, rubric_series, rubric_version, rubric_status, status,
		       ai_technical_score, coverage, assessment_confidence, coverage_minimum,
		       penolakan, engine_version, computed_at,
		       lsp_rubric_id, lsp_rubric_status, indicator_map_status
		FROM remote_assessment_ai_summaries
		WHERE job_id = $1`, jobID).Scan(
		&s.JobID, &s.RubricSeries, &s.RubricVersion, &s.RubricStatus, &stat,
		&s.AITechnicalScore, &s.Coverage, &s.AssessmentConfidence,
		&s.CoverageMinimum, &penolakanRaw, &s.EngineVersion, &s.ComputedAt,
		&s.LSPRubricID, &s.LSPRubricStatus, &s.IndicatorMapStatus,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get ai summary: %w", err)
	}
	s.Status = domain.AIStatus(stat)
	if len(penolakanRaw) > 0 {
		if err := json.Unmarshal(penolakanRaw, &s.Penolakan); err != nil {
			return nil, fmt.Errorf("unmarshal penolakan: %w", err)
		}
	}
	if s.Penolakan == nil {
		s.Penolakan = []string{}
	}
	return &s, nil
}

// aiResultIDs mengambil id hasil AI untuk query indikator batch.
func aiResultIDs(mvs []domain.AIMovement) []string {
	ids := make([]string, 0, len(mvs))
	for _, m := range mvs {
		if m.ID != "" {
			ids = append(ids, m.ID)
		}
	}
	return ids
}

// nullStr mengubah string kosong menjadi NULL: kolom nama/satuan tidak boleh
// berisi "" karena laporan membedakan "tidak ada nama" dari "nama kosong".
func nullStr(s string) any {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return s
}

// derefPg membaca kolom teks nullable menjadi string kosong.
//
// Pasangan dari nullStr: yang menulis mengubah "" menjadi NULL, jadi yang
// membaca WAJIB menerima NULL. Tanpa ini, indikator tanpa satuan (keadaan
// normal, bukan kasus tepi) menggagalkan seluruh pembacaan.
func derefPg(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}
