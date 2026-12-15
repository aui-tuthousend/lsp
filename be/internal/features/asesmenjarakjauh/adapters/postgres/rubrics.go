package postgres

import (
	"context"
	"encoding/json"

	"lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
)

// --- Rubrics ---

const rubricColumns = `id, series_code, movement_label, title, description, indicators,
	status_pengesahan, disahkan_by, disahkan_at, sort_order, is_active`

func scanRubric(row interface {
	Scan(dest ...any) error
}) (domain.Rubric, error) {
	var r domain.Rubric
	var indicators []byte
	err := row.Scan(&r.ID, &r.SeriesCode, &r.MovementLabel, &r.Title, &r.Description,
		&indicators, &r.StatusPengesahan, &r.DisahkanBy, &r.DisahkanAt, &r.SortOrder, &r.IsActive)
	if err != nil {
		return domain.Rubric{}, mapPgErr(err)
	}
	if len(indicators) > 0 {
		if err := json.Unmarshal(indicators, &r.Indicators); err != nil {
			return domain.Rubric{}, err
		}
	}
	return r, nil
}

func (r *Repository) ListRubrics(ctx context.Context, seriesCode string, activeOnly bool) ([]domain.Rubric, error) {
	db := database.GetExecutor(ctx, r.pool)
	where := "WHERE 1=1"
	args := []any{}
	if seriesCode != "" {
		args = append(args, seriesCode)
		where += " AND series_code = $" + itoa(len(args))
	}
	if activeOnly {
		where += " AND is_active = true"
	}
	rows, err := db.Query(ctx, `SELECT `+rubricColumns+` FROM remote_assessment_rubrics `+where+` ORDER BY series_code, sort_order`, args...)
	if err != nil {
		return nil, mapPgErr(err)
	}
	defer rows.Close()

	items := []domain.Rubric{}
	for rows.Next() {
		rub, err := scanRubric(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, rub)
	}
	return items, rows.Err()
}

func (r *Repository) GetRubric(ctx context.Context, rubricID string) (domain.Rubric, error) {
	db := database.GetExecutor(ctx, r.pool)
	rub, err := scanRubric(db.QueryRow(ctx, `SELECT `+rubricColumns+` FROM remote_assessment_rubrics WHERE id = $1`, rubricID))
	if err != nil {
		if mapPgErr(err) == domain.ErrJobNotFound {
			return domain.Rubric{}, domain.ErrRubricNotFound
		}
		return domain.Rubric{}, err
	}
	return rub, nil
}

// GetRubricBySeriesMovement mencari rubrik aktif untuk satu seri + label gerakan.
// Mengembalikan nil bila tidak ada (belum dibuat admin) — pemanggil wajib
// memperlakukan nil sebagai "tidak boleh berskor", bukan error sistem.
func (r *Repository) GetRubricBySeriesMovement(ctx context.Context, seriesCode, movementLabel string) (*domain.Rubric, error) {
	db := database.GetExecutor(ctx, r.pool)
	rub, err := scanRubric(db.QueryRow(ctx, `
		SELECT `+rubricColumns+` FROM remote_assessment_rubrics
		WHERE series_code = $1 AND movement_label = $2 AND is_active = true
	`, seriesCode, movementLabel))
	if err != nil {
		if mapPgErr(err) == domain.ErrJobNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &rub, nil
}

func (r *Repository) RatifyRubric(ctx context.Context, rubricID string, ratify bool, adminID string) error {
	db := database.GetExecutor(ctx, r.pool)
	status := "draf"
	if ratify {
		status = "disahkan"
	}
	tag, err := db.Exec(ctx, `
		UPDATE remote_assessment_rubrics
		SET status_pengesahan = $2::varchar,
		    disahkan_by = CASE WHEN $2::varchar = 'disahkan' THEN $3 ELSE NULL END,
		    disahkan_at = CASE WHEN $2::varchar = 'disahkan' THEN now() ELSE NULL END
		WHERE id = $1
	`, rubricID, status, adminID)
	if err != nil {
		return mapPgErr(err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrRubricNotFound
	}
	return nil
}
