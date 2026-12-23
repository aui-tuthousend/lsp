package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	apl02domain "lsp/internal/features/apl02/domain"
	"lsp/internal/platform/database"
)

// --- Port ke modul apl02 (tabel pre_assessments / FR.AK.01) ---
//
// Adapter ini mengimplementasikan apl02domain.PreAssessmentPort sehingga modul
// apl02 dapat memicu/membaca draft pra-asesmen tanpa meng-import modul
// praasesmen; penyambungan dilakukan hanya di internal/bootstrap.

func (r *Repository) UpsertPreAssessment(ctx context.Context, preAssessment apl02domain.PreAssessment) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		INSERT INTO pre_assessments (id, application_id, code, zoom_link, zoom_date, zoom_time, status)
		VALUES ($1, $2, $3, $4, $5, $6, 'DRAFT')
		ON CONFLICT (application_id) DO UPDATE
		SET zoom_link = EXCLUDED.zoom_link,
		    zoom_date = EXCLUDED.zoom_date,
		    zoom_time = EXCLUDED.zoom_time
	`, preAssessment.ID, preAssessment.ApplicationID, preAssessment.Code, preAssessment.ZoomLink, preAssessment.ZoomDate, preAssessment.ZoomTime)
	return mapApl02Error(err)
}

func (r *Repository) FindPreAssessmentByApplicationID(ctx context.Context, applicationID string) (apl02domain.PreAssessment, error) {
	db := database.GetExecutor(ctx, r.pool)
	var pa apl02domain.PreAssessment
	err := db.QueryRow(ctx, `
		SELECT id, application_id, code, zoom_link, zoom_date, zoom_time
		FROM pre_assessments
		WHERE application_id = $1
	`, applicationID).Scan(&pa.ID, &pa.ApplicationID, &pa.Code, &pa.ZoomLink, &pa.ZoomDate, &pa.ZoomTime)
	if err != nil {
		return apl02domain.PreAssessment{}, mapApl02Error(err)
	}
	return pa, nil
}

// UpdatePreAssessmentZoom memperbarui jadwal zoom pra-asesmen (link, tanggal,
// jam) yang dijadwalkan Admin LSP setelah APL-02 disetujui.
func (r *Repository) UpdatePreAssessmentZoom(ctx context.Context, applicationID, zoomLink string, zoomDate *time.Time, zoomTime *string) error {
	db := database.GetExecutor(ctx, r.pool)
	tag, err := db.Exec(ctx, `
		UPDATE pre_assessments SET zoom_link = $2, zoom_date = $3, zoom_time = $4 WHERE application_id = $1
	`, applicationID, zoomLink, zoomDate, zoomTime)
	if err != nil {
		return mapApl02Error(err)
	}
	if tag.RowsAffected() == 0 {
		return apl02domain.ErrNotFound
	}
	return nil
}

// mapApl02Error memetakan error teknis DB ke sentinel error domain apl02 (port).
func mapApl02Error(err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return apl02domain.ErrNotFound
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23505":
			return apl02domain.ErrConflict
		case "23503":
			return apl02domain.ErrNotFound
		case "23502":
			return apl02domain.ErrIncomplete
		}
	}
	return err
}
