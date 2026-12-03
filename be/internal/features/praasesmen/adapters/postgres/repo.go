// Package postgres adalah adapter tabel pre_assessments (FR.AK.01) milik modul
// pra-asesmen. Adapter ini mengimplementasikan port yang didefinisikan modul
// apl02 (domain.PreAssessmentPort) sehingga apl02 dapat memicu/membaca draft
// pra-asesmen tanpa meng-import modul pra-asesmen secara langsung; penyambungan
// dilakukan hanya di internal/bootstrap.
package postgres

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	apl02domain "lsp/internal/features/apl02/domain"
	"lsp/internal/platform/database"
)

type Repository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// UpsertPreAssessment membuat atau memperbarui draft pra-asesmen (FR.AK.01)
// untuk sebuah permohonan. Status selalu DRAFT pada tahap ini.
func (r *Repository) UpsertPreAssessment(ctx context.Context, preAssessment apl02domain.PreAssessment) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		INSERT INTO pre_assessments (id, application_id, code, zoom_link, zoom_date, status)
		VALUES ($1, $2, $3, $4, $5, 'DRAFT')
		ON CONFLICT (application_id) DO UPDATE
		SET zoom_link = EXCLUDED.zoom_link,
		    zoom_date = EXCLUDED.zoom_date
	`, preAssessment.ID, preAssessment.ApplicationID, preAssessment.Code, preAssessment.ZoomLink, preAssessment.ZoomDate)
	return mapError(err)
}

// FindPreAssessmentByApplicationID mengambil pra-asesmen milik sebuah permohonan.
func (r *Repository) FindPreAssessmentByApplicationID(ctx context.Context, applicationID string) (apl02domain.PreAssessment, error) {
	db := database.GetExecutor(ctx, r.pool)
	var pa apl02domain.PreAssessment
	err := db.QueryRow(ctx, `
		SELECT id, application_id, code, zoom_link, zoom_date
		FROM pre_assessments
		WHERE application_id = $1
	`, applicationID).Scan(&pa.ID, &pa.ApplicationID, &pa.Code, &pa.ZoomLink, &pa.ZoomDate)
	if err != nil {
		return apl02domain.PreAssessment{}, mapError(err)
	}
	return pa, nil
}

// UpdatePreAssessmentZoomLink memperbarui link zoom pra-asesmen saja.
func (r *Repository) UpdatePreAssessmentZoomLink(ctx context.Context, applicationID, zoomLink string) error {
	db := database.GetExecutor(ctx, r.pool)
	tag, err := db.Exec(ctx, `
		UPDATE pre_assessments SET zoom_link = $2 WHERE application_id = $1
	`, applicationID, zoomLink)
	if err != nil {
		return mapError(err)
	}
	if tag.RowsAffected() == 0 {
		return apl02domain.ErrNotFound
	}
	return nil
}

func mapError(err error) error {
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
