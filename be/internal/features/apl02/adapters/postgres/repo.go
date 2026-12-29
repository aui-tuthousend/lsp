package postgres

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"lsp/internal/features/apl02/domain"
	"lsp/internal/platform/database"
	"lsp/internal/platform/id"
)

type Repository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

const assessmentColumns = `id, application_id, code, status::text, asesor_note, is_recommended,
	submitted_at, reviewed_by, reviewed_at, created_at, updated_at`

// assessmentColumnsA sama seperti assessmentColumns namun ber-alias `a.`,
// dipakai saat query JOIN agar kolom tidak ambigu.
const assessmentColumnsA = `a.id, a.application_id, a.code, a.status::text, a.asesor_note, a.is_recommended,
	a.submitted_at, a.reviewed_by, a.reviewed_at, a.created_at, a.updated_at`

// elementColumns memilih jawaban per elemen beserta data tampilan (unit & elemen)
// dari hasil join ke master skema.
const elementColumns = `e.id, e.assessment_id, e.competency_unit_element_id, e.competency_unit_id,
	e.is_competent, e.asesor_is_verified, e.created_at, e.updated_at,
	cu.code, cu.title, cu.sort_order, COALESCE(ce.title, ''), ce.sort_order`

const signatureColumns = `id, application_id, entity, role, token_hash, token_plain, status,
	expires_at, used_at, revoked_at, created_at, updated_at`

// --- Konteks permohonan APL-01 ---

func (r *Repository) FindApplicationContext(ctx context.Context, applicationID string) (domain.ApplicationContext, error) {
	db := database.GetExecutor(ctx, r.pool)
	var app domain.ApplicationContext
	err := db.QueryRow(ctx, `
		SELECT a.user_id, a.status::text, d.certification_schema_id, a.asesor_id,
		       cs.name, COALESCE(cs.schema_code, cs.code), d.purpose::text, d.created_at
		FROM certification_applications a
		JOIN certification_application_data d ON d.application_id = a.id
		JOIN certification_schemas cs ON cs.id = d.certification_schema_id
		WHERE a.id = $1 AND a.deleted_at IS NULL
	`, applicationID).Scan(&app.UserID, &app.Status, &app.SchemaID, &app.AsesorID,
		&app.SchemaName, &app.SchemaCode, &app.Purpose, &app.DataCreatedAt)
	if err != nil {
		return domain.ApplicationContext{}, mapError(err)
	}
	return app, nil
}

// --- Header asesmen mandiri ---

func (r *Repository) CreateAssessment(ctx context.Context, assessment domain.Assessment) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		INSERT INTO independent_assessments (id, application_id, code, status)
		VALUES ($1, $2, $3, $4)
	`, assessment.ID, assessment.ApplicationID, assessment.Code, assessment.Status)
	return mapError(err)
}

func (r *Repository) FindAssessmentByID(ctx context.Context, id string) (domain.Assessment, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanAssessment(db.QueryRow(ctx, `
		SELECT `+assessmentColumns+`
		FROM independent_assessments
		WHERE id = $1
	`, id))
}

func (r *Repository) FindAssessmentByApplicationID(ctx context.Context, applicationID string) (domain.Assessment, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanAssessment(db.QueryRow(ctx, `
		SELECT `+assessmentColumns+`
		FROM independent_assessments
		WHERE application_id = $1
	`, applicationID))
}

func (r *Repository) ListAssessments(ctx context.Context, params domain.ListParams) (domain.ListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT `+assessmentColumnsA+`, c.code, c.status::text, c.verification_note, COALESCE(p.full_name, ''),
			COALESCE(cs.name, ''), COALESCE(cs.schema_code, cs.code, ''),
			aa.asesor_id, COALESCE(au.name, ''), aa.status::text,
			pa.zoom_link, pa.zoom_date, pa.zoom_time, COUNT(*) OVER() AS total_count
		FROM independent_assessments a
		JOIN certification_applications c ON c.id = a.application_id
		LEFT JOIN asesi_profiles p ON p.user_id = c.user_id
		LEFT JOIN certification_application_data d ON d.application_id = a.application_id
		LEFT JOIN certification_schemas cs ON cs.id = d.certification_schema_id
		LEFT JOIN asesor_assignments aa ON aa.application_id = a.application_id AND aa.status IN ('PENDING', 'ACCEPTED')
		LEFT JOIN users au ON au.id = aa.asesor_id
		LEFT JOIN pre_assessments pa ON pa.application_id = a.application_id
		WHERE ($1::text = '' OR c.user_id = $1::text)
		  AND ($4::text = '' OR a.status::text = $4::text)
		  AND ($5::text = '' OR c.status::text = $5::text)
		  AND (NOT $6::bool OR a.status <> 'DRAFT')
		  AND ($7::bool IS NULL OR (aa.asesor_id IS NOT NULL) = $7::bool)
		  AND ($8::text = '' OR aa.asesor_id = $8::text)
		  AND ($9::text = '' OR aa.status::text = $9::text)
		  AND ($10::boolean IS NULL OR a.is_recommended = $10::boolean)
		ORDER BY a.created_at DESC
		LIMIT $2 OFFSET $3
	`, params.UserID, params.Limit, params.Offset, params.Status, params.ApplicationStatus, params.ExcludeDraft, params.Assigned, params.AsesorID, params.AssignmentStatus, params.IsRecommended)
	if err != nil {
		return domain.ListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.Assessment, 0)
	total := 0
	for rows.Next() {
		item, rowTotal, err := scanAssessmentWithTotal(rows)
		if err != nil {
			return domain.ListResult{}, err
		}
		total = rowTotal
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return domain.ListResult{}, mapError(err)
	}
	return domain.ListResult{Items: items, Total: total}, nil
}

func (r *Repository) MarkSubmitted(ctx context.Context, id string, submittedAt time.Time) (domain.Assessment, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanAssessment(db.QueryRow(ctx, `
		UPDATE independent_assessments
		SET status = 'SUBMITTED', submitted_at = $2
		WHERE id = $1 AND status = 'DRAFT'
		RETURNING `+assessmentColumns,
		id, submittedAt))
}

func (r *Repository) MarkReviewed(ctx context.Context, review domain.Review) (domain.Assessment, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanAssessment(db.QueryRow(ctx, `
		UPDATE independent_assessments
		SET status = 'REVIEWED',
		    is_recommended = $2,
		    asesor_note = $3,
		    reviewed_by = $4,
		    reviewed_at = $5
		WHERE id = $1 AND status = 'SUBMITTED'
		RETURNING `+assessmentColumns,
		review.AssessmentID, review.IsRecommended, review.Note, review.ReviewedBy, review.ReviewedAt))
}

// MarkApproved menandai asesmen APPROVED (asesor menandatangani QR persetujuan).
func (r *Repository) MarkApproved(ctx context.Context, id string) (domain.Assessment, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanAssessment(db.QueryRow(ctx, `
		UPDATE independent_assessments
		SET status = 'APPROVED'
		WHERE id = $1 AND status = 'REVIEWED'
		RETURNING `+assessmentColumns, id))
}

// UpdateScheduleDate menyelaraskan tanggal jadwal asesmen asesi dengan tanggal
// yang ditetapkan asesor saat menyetujui permohonan. Baris jadwal dibuat pada
// tahap APL-01; bila tidak ada, pembaruan dilewati tanpa error.
func (r *Repository) UpdateScheduleDate(ctx context.Context, applicationID string, scheduledDate time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE assessment_schedules SET scheduled_date = $2 WHERE application_id = $1
	`, applicationID, scheduledDate)
	return mapError(err)
}

// --- Jawaban per elemen kompetensi ---

func (r *Repository) ListElementAnswers(ctx context.Context, assessmentID string) ([]domain.ElementAnswer, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT `+elementColumns+`
		FROM independent_assessment_elements e
		JOIN competency_units cu ON cu.id = e.competency_unit_id
		JOIN competency_unit_elements ce ON ce.id = e.competency_unit_element_id
		WHERE e.assessment_id = $1
		ORDER BY cu.sort_order, cu.code, ce.sort_order, ce.id
	`, assessmentID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.ElementAnswer, 0)
	index := make(map[string]int)
	for rows.Next() {
		var e domain.ElementAnswer
		if err := rows.Scan(&e.ID, &e.AssessmentID, &e.CompetencyUnitElementID, &e.CompetencyUnitID,
			&e.IsCompetent, &e.AsesorIsVerified, &e.CreatedAt, &e.UpdatedAt,
			&e.UnitCode, &e.UnitTitle, &e.UnitSortOrder, &e.ElementTitle, &e.ElementSortOrder); err != nil {
			return nil, mapError(err)
		}
		e.Criteria = make([]domain.Criterion, 0)
		index[e.CompetencyUnitElementID] = len(items)
		items = append(items, e)
	}
	if err := rows.Err(); err != nil {
		return nil, mapError(err)
	}

	// Daftar KUK per elemen (read-only) untuk ditampilkan sebagai konteks,
	// beserta skor asesor (bila sudah dinilai).
	criterionRows, err := db.Query(ctx, `
		SELECT c.id, c.competency_unit_element_id, c.content, c.sort_order, cs.score
		FROM competency_unit_criteria c
		JOIN independent_assessment_elements e ON e.competency_unit_element_id = c.competency_unit_element_id
		LEFT JOIN independent_assessment_criteria_scores cs
			ON cs.competency_unit_criteria_id = c.id AND cs.assessment_id = e.assessment_id
		WHERE e.assessment_id = $1
		ORDER BY c.sort_order, c.id
	`, assessmentID)
	if err != nil {
		return nil, mapError(err)
	}
	defer criterionRows.Close()
	for criterionRows.Next() {
		var c domain.Criterion
		var elementID string
		if err := criterionRows.Scan(&c.ID, &elementID, &c.Content, &c.SortOrder, &c.Score); err != nil {
			return nil, mapError(err)
		}
		if pos, ok := index[elementID]; ok {
			items[pos].Criteria = append(items[pos].Criteria, c)
		}
	}
	if err := criterionRows.Err(); err != nil {
		return nil, mapError(err)
	}
	return items, nil
}

func (r *Repository) CreateElementAnswers(ctx context.Context, answers []domain.ElementAnswer) error {
	db := database.GetExecutor(ctx, r.pool)
	for _, answer := range answers {
		if _, err := db.Exec(ctx, `
			INSERT INTO independent_assessment_elements (id, assessment_id, competency_unit_element_id, competency_unit_id)
			VALUES ($1, $2, $3, $4)
			ON CONFLICT (assessment_id, competency_unit_element_id) DO NOTHING
		`, answer.ID, answer.AssessmentID, answer.CompetencyUnitElementID, answer.CompetencyUnitID); err != nil {
			return mapError(err)
		}
	}
	return nil
}

// ReplaceElementAnswers menyimpan jawaban asesi (set-semantik): memperbarui
// is_competent untuk tiap elemen yang dikirim. Elemen yang bukan milik asesmen
// dianggap tidak ditemukan.
func (r *Repository) ReplaceElementAnswers(ctx context.Context, assessmentID string, answers []domain.ElementAnswer) error {
	db := database.GetExecutor(ctx, r.pool)
	for _, answer := range answers {
		tag, err := db.Exec(ctx, `
			UPDATE independent_assessment_elements
			SET is_competent = $3
			WHERE assessment_id = $1 AND competency_unit_element_id = $2
		`, assessmentID, answer.CompetencyUnitElementID, answer.IsCompetent)
		if err != nil {
			return mapError(err)
		}
		if tag.RowsAffected() == 0 {
			return domain.ErrNotFound
		}
	}
	return nil
}

func (r *Repository) CountUnansweredElements(ctx context.Context, assessmentID string) (int, error) {
	db := database.GetExecutor(ctx, r.pool)
	var count int
	err := db.QueryRow(ctx, `
		SELECT COUNT(*) FROM independent_assessment_elements
		WHERE assessment_id = $1 AND is_competent IS NULL
	`, assessmentID).Scan(&count)
	if err != nil {
		return 0, mapError(err)
	}
	return count, nil
}

// ListSchemaElements mengembalikan pasangan (id elemen, id unit induk) seluruh
// elemen milik unit-unit pada sebuah skema.
func (r *Repository) ListSchemaElements(ctx context.Context, schemaID string) ([]domain.SchemaElement, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT ce.id, ce.competency_unit_id
		FROM competency_units cu
		JOIN competency_unit_elements ce ON ce.competency_unit_id = cu.id
		WHERE cu.certification_schema_id = $1
		ORDER BY cu.sort_order, cu.code, ce.sort_order, ce.id
	`, schemaID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()

	elements := make([]domain.SchemaElement, 0)
	for rows.Next() {
		var element domain.SchemaElement
		if err := rows.Scan(&element.ElementID, &element.UnitID); err != nil {
			return nil, mapError(err)
		}
		elements = append(elements, element)
	}
	if err := rows.Err(); err != nil {
		return nil, mapError(err)
	}
	return elements, nil
}

// SaveAsesorElementVerdicts menyimpan penilaian asesor per elemen (kesesuaian
// jawaban asesi dengan bukti); elemen yang tidak ditemukan pada asesmen dianggap error.
func (r *Repository) SaveAsesorElementVerdicts(ctx context.Context, assessmentID string, verdicts []domain.AsesorElementVerdict) error {
	db := database.GetExecutor(ctx, r.pool)
	for _, verdict := range verdicts {
		tag, err := db.Exec(ctx, `
			UPDATE independent_assessment_elements
			SET asesor_is_verified = $3
			WHERE assessment_id = $1 AND competency_unit_element_id = $2
		`, assessmentID, verdict.CompetencyUnitElementID, verdict.IsVerified)
		if err != nil {
			return mapError(err)
		}
		if tag.RowsAffected() == 0 {
			return domain.ErrNotFound
		}
	}
	return nil
}

// SaveCriteriaScores menyimpan skor asesor per KUK (batch upsert) dalam satu
// perintah INSERT ... ON CONFLICT sehingga hanya satu round-trip ke database.
// Skor nil menyimpan nilai kosong (menghapus penilaian).
func (r *Repository) SaveCriteriaScores(ctx context.Context, assessmentID string, scores []domain.CriteriaScore) error {
	if len(scores) == 0 {
		return nil
	}
	db := database.GetExecutor(ctx, r.pool)
	values := make([]string, 0, len(scores))
	args := make([]any, 0, len(scores)*4)
	for i, item := range scores {
		base := i * 4
		values = append(values, fmt.Sprintf("($%d, $%d, $%d, $%d)", base+1, base+2, base+3, base+4))
		args = append(args, id.New(), assessmentID, item.CompetencyUnitCriteriaID, item.Score)
	}
	_, err := db.Exec(ctx, `
		INSERT INTO independent_assessment_criteria_scores (id, assessment_id, competency_unit_criteria_id, score)
		VALUES `+strings.Join(values, ", ")+`
		ON CONFLICT (assessment_id, competency_unit_criteria_id)
		DO UPDATE SET score = EXCLUDED.score, updated_at = now()
	`, args...)
	return mapError(err)
}

// --- Token verifikasi QR (form_signatures) ---

func (r *Repository) CreateSignature(ctx context.Context, signature domain.Signature) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		INSERT INTO form_signatures (id, application_id, entity, role, token_hash, token_plain, status, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`, signature.ID, signature.ApplicationID, signature.Entity, signature.Role,
		signature.TokenHash, signature.TokenPlain, signature.Status, signature.ExpiresAt)
	return mapError(err)
}

func (r *Repository) RevokeActiveSignatures(ctx context.Context, applicationID, entity, role string, revokedAt time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE form_signatures
		SET status = 'dibatalkan', revoked_at = $4
		WHERE application_id = $1 AND entity = $2 AND role = $3 AND status = 'menunggu'
	`, applicationID, entity, role, revokedAt)
	return mapError(err)
}

// HasPendingSignature melaporkan apakah asesmen mandiri masih punya token QR
// asesi yang menunggu (belum dipakai & belum kedaluwarsa). Selama token ini
// ada, formulir APL-02 terkunci dari perubahan.
func (r *Repository) HasPendingSignature(ctx context.Context, applicationID string) (bool, error) {
	db := database.GetExecutor(ctx, r.pool)
	var exists bool
	err := db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM form_signatures
			WHERE application_id = $1 AND entity = 'asesmen_mandiri' AND role = 'asesi'
			  AND status = 'menunggu' AND expires_at > now()
		)
	`, applicationID).Scan(&exists)
	if err != nil {
		return false, mapError(err)
	}
	return exists, nil
}

func (r *Repository) FindSignatureByTokenHash(ctx context.Context, tokenHash string) (domain.Signature, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanSignature(db.QueryRow(ctx, `
		SELECT `+signatureColumns+`
		FROM form_signatures
		WHERE token_hash = $1
	`, tokenHash))
}

// ListSignaturesByEntity mengambil seluruh token QR (semua status) untuk sebuah
// permohonan & entity, urut created_at (terlama->terbaru).
func (r *Repository) ListSignaturesByEntity(ctx context.Context, applicationID, entity string) ([]domain.Signature, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT `+signatureColumns+`
		FROM form_signatures
		WHERE application_id = $1 AND entity = $2
		ORDER BY created_at
	`, applicationID, entity)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.Signature, 0)
	for rows.Next() {
		sig, err := scanSignature(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, sig)
	}
	if err := rows.Err(); err != nil {
		return nil, mapError(err)
	}
	return items, nil
}

func (r *Repository) MarkSignatureUsed(ctx context.Context, id string, usedAt time.Time, ip, userAgent *string) (domain.Signature, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanSignature(db.QueryRow(ctx, `
		UPDATE form_signatures
		SET status = 'dipakai', used_at = $2, used_ip = $3::inet, used_user_agent = $4
		WHERE id = $1 AND status = 'menunggu'
		RETURNING `+signatureColumns,
		id, usedAt, ip, userAgent))
}

// BackfillSignatureToken mengisi token_hash + token_plain pada tanda tangan yang
// belum punya token_plain (tanda tangan lama yang dibuat sebelum kolom ini
// dipersist). Guard token_plain IS NULL menjaga operasi idempoten: token yang
// sudah ada tidak pernah ditimpa.
func (r *Repository) BackfillSignatureToken(ctx context.Context, signatureID, tokenHash, tokenPlain string) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE form_signatures
		SET token_hash = $2, token_plain = $3, updated_at = now()
		WHERE id = $1 AND token_plain IS NULL
	`, signatureID, tokenHash, tokenPlain)
	return mapError(err)
}

// --- scan helpers ---

func scanAssessment(row pgx.Row) (domain.Assessment, error) {
	var a domain.Assessment
	var status string
	var isRecommended *bool
	if err := row.Scan(&a.ID, &a.ApplicationID, &a.Code, &status, &a.AsesorNote, &isRecommended,
		&a.SubmittedAt, &a.ReviewedBy, &a.ReviewedAt,
		&a.CreatedAt, &a.UpdatedAt); err != nil {
		return domain.Assessment{}, mapError(err)
	}
	a.Status = domain.Status(status)
	a.IsRecommended = isRecommended
	return a, nil
}

func scanAssessmentWithTotal(rows pgx.Rows) (domain.Assessment, int, error) {
	var a domain.Assessment
	var status string
	var isRecommended *bool
	var total int
	if err := rows.Scan(&a.ID, &a.ApplicationID, &a.Code, &status, &a.AsesorNote, &isRecommended,
		&a.SubmittedAt, &a.ReviewedBy, &a.ReviewedAt,
		&a.CreatedAt, &a.UpdatedAt, &a.ApplicationCode, &a.ApplicationStatus, &a.ApplicationNote,
		&a.AsesiName, &a.SchemaName, &a.SchemaCode,
		&a.AsesorID, &a.AsesorName, &a.AsesorAssignmentStatus,
		&a.ZoomLink, &a.ZoomDate, &a.ZoomTime, &total); err != nil {
		return domain.Assessment{}, 0, mapError(err)
	}
	a.Status = domain.Status(status)
	a.IsRecommended = isRecommended
	return a, total, nil
}

func scanSignature(row pgx.Row) (domain.Signature, error) {
	var s domain.Signature
	if err := row.Scan(&s.ID, &s.ApplicationID, &s.Entity, &s.Role, &s.TokenHash, &s.TokenPlain, &s.Status,
		&s.ExpiresAt, &s.UsedAt, &s.RevokedAt, &s.CreatedAt, &s.UpdatedAt); err != nil {
		return domain.Signature{}, mapError(err)
	}
	return s, nil
}

func mapError(err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrNotFound
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23505":
			return domain.ErrConflict
		case "23503":
			return domain.ErrNotFound
		case "23502":
			return domain.ErrIncomplete
		}
	}
	return err
}
