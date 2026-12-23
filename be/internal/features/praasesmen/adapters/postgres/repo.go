// Package postgres adalah adapter penyimpanan modul pra-asesmen: tabel
// pre_assessments (FR.AK.01, via port apl02 di pre_assessment_port.go) dan
// tabel-tabel FR.AK.07 (reasonable_adjustment*).
package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/database"
	"lsp/internal/platform/id"
)

type Repository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

const applicationColumns = `id, application_id, code, has_limitation, note,
	COALESCE(answers, '{}'::boolean[]), industry_standard_reference, sop_reference,
	technical_regulation_reference, status::text, submitted_at, processed_by, processed_at,
	created_at, updated_at`

const signatureColumns = `id, application_id, entity, role, token_hash, token_plain, status,
	expires_at, used_at, revoked_at, created_at, updated_at`

// --- Konteks permohonan APL-01 ---

func (r *Repository) FindApplicationContext(ctx context.Context, applicationID string) (domain.ApplicationContext, error) {
	db := database.GetExecutor(ctx, r.pool)
	var app domain.ApplicationContext
	err := db.QueryRow(ctx, `
		SELECT c.user_id, c.status::text, d.certification_schema_id, c.asesor_id,
		       cs.name, COALESCE(cs.schema_code, cs.code, ''), COALESCE(p.full_name, ''), d.created_at,
		       c.submitted_at, d.tuk_type_id
		FROM certification_applications c
		JOIN certification_application_data d ON d.application_id = c.id
		JOIN certification_schemas cs ON cs.id = d.certification_schema_id
		LEFT JOIN asesi_profiles p ON p.user_id = c.user_id
		WHERE c.id = $1 AND c.deleted_at IS NULL
	`, applicationID).Scan(&app.UserID, &app.Status, &app.SchemaID, &app.AsesorID,
		&app.SchemaName, &app.SchemaCode, &app.AsesiName, &app.DataCreatedAt, &app.SubmittedAt, &app.TukTypeID)
	if err != nil {
		return domain.ApplicationContext{}, mapError(err)
	}
	return app, nil
}

// --- Daftar pra-asesmen (FR.AK.01) ---

func (r *Repository) ListPreAssessments(ctx context.Context, params domain.PreAssessmentListParams) (domain.PreAssessmentListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT f.application_id, f.code, f.status::text, COALESCE(p.full_name, ''),
		       COALESCE(cs.name, ''), COALESCE(cs.schema_code, cs.code, ''),
		       COALESCE(au.name, ''),
		       f.created_at, f.updated_at, COUNT(*) OVER() AS total_count
		FROM pre_assessments f
		JOIN certification_applications c ON c.id = f.application_id
		LEFT JOIN asesi_profiles p ON p.user_id = c.user_id
		LEFT JOIN certification_application_data d ON d.application_id = f.application_id
		LEFT JOIN certification_schemas cs ON cs.id = d.certification_schema_id
		LEFT JOIN asesor_assignments aa ON aa.application_id = f.application_id AND aa.status IN ('PENDING', 'ACCEPTED')
		LEFT JOIN users au ON au.id = aa.asesor_id
		WHERE c.deleted_at IS NULL
		  AND ($1::text = '' OR c.user_id = $1::text)
		  AND ($2::text = '' OR f.status::text = $2::text)
		  AND ($3::text = '' OR EXISTS (
		      SELECT 1 FROM asesor_assignments aa
		      WHERE aa.application_id = f.application_id AND aa.asesor_id = $3::text
		        AND aa.status IN ('PENDING', 'ACCEPTED')))
		ORDER BY f.updated_at DESC
		LIMIT $4 OFFSET $5
	`, params.UserID, params.Status, params.AsesorID, params.Limit, params.Offset)
	if err != nil {
		return domain.PreAssessmentListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.PreAssessmentListItem, 0)
	total := 0
	for rows.Next() {
		var item domain.PreAssessmentListItem
		var status string
		if err := rows.Scan(&item.ApplicationID, &item.Code, &status, &item.AsesiName,
			&item.SchemaName, &item.SchemaCode, &item.AsesorName, &item.CreatedAt, &item.UpdatedAt, &total); err != nil {
			return domain.PreAssessmentListResult{}, mapError(err)
		}
		item.Status = domain.FormStatus(status)
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return domain.PreAssessmentListResult{}, mapError(err)
	}
	return domain.PreAssessmentListResult{Items: items, Total: total}, nil
}

// --- Header & validasi pra-asesmen (FR.AK.01) ---

const preAssessmentDetailColumns = `application_id, code, status::text,
	validated_by, validated_at, validation_note, created_at, updated_at`

func (r *Repository) FindPreAssessmentDetail(ctx context.Context, applicationID string) (domain.PreAssessmentDetail, error) {
	db := database.GetExecutor(ctx, r.pool)
	var d domain.PreAssessmentDetail
	var status string
	err := db.QueryRow(ctx, `
		SELECT `+preAssessmentDetailColumns+`
		FROM pre_assessments
		WHERE application_id = $1
	`, applicationID).Scan(&d.ApplicationID, &d.Code, &status,
		&d.ValidatedBy, &d.ValidatedAt, &d.ValidationNote, &d.CreatedAt, &d.UpdatedAt)
	if err != nil {
		return domain.PreAssessmentDetail{}, mapError(err)
	}
	d.Status = domain.FormStatus(status)
	return d, nil
}

func (r *Repository) ValidatePreAssessment(ctx context.Context, applicationID, validatorID string, valid bool, note *string, at time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	status := string(domain.StatusRejected)
	if valid {
		status = string(domain.StatusValidated)
	}
	tag, err := db.Exec(ctx, `
		UPDATE pre_assessments
		SET status = $2::text::form_status,
		    validated_by = $3,
		    validated_at = $4,
		    validation_note = $5
		WHERE application_id = $1
	`, applicationID, status, validatorID, at, note)
	if err != nil {
		return mapError(err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

// ResetStepsForRevision mengembalikan FR.AK.07 & FR.MAPA.01 (asesor) ke draf saat
// pra-asesmen ditolak validator: header AK.07 & MAPA menjadi DRAFT, dan HANYA
// tanda tangan asesor pada AK.07 & MAPA yang dibatalkan. Tanda tangan asesi pada
// keduanya, serta FR.AK.01 (beserta ttd-nya), dibiarkan utuh — asesor cukup
// menyesuaikan potensi asesi (AK.07) & instrumen (MAPA), lalu mengajukan &
// menandatangani ulang AK.07 & MAPA saja. Baris unit MAPA tidak dihapus agar
// instrumen/bukti asesor tetap bisa disesuaikan. Idempoten.
func (r *Repository) ResetStepsForRevision(ctx context.Context, applicationID string, revokedAt time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `
		UPDATE reasonable_adjustments_application
		SET status = 'DRAFT', submitted_at = NULL,
		    processed_by = NULL, processed_at = NULL
		WHERE application_id = $1
	`, applicationID); err != nil {
		return mapError(err)
	}
	if _, err := db.Exec(ctx, `
		UPDATE assessment_plans
		SET status = 'DRAFT', submitted_at = NULL,
		    processed_by = NULL, processed_at = NULL
		WHERE application_id = $1
	`, applicationID); err != nil {
		return mapError(err)
	}
	if _, err := db.Exec(ctx, `
		UPDATE form_signatures
		SET status = 'dibatalkan', revoked_at = $2
		WHERE application_id = $1
		  AND status IN ('menunggu', 'dipakai')
		  AND entity::text = ANY($3::text[])
		  AND role::text = $4
	`, applicationID, revokedAt,
		[]string{domain.SignatureEntityAK07, domain.SignatureEntityPlan},
		domain.SignatureRoleAsesor); err != nil {
		return mapError(err)
	}
	return nil
}

// --- Persetujuan asesmen (FR.AK.01) ---

const agreementColumns = `id, application_id, code,
	implementation_date, implementation_time::text,
	COALESCE(statements, '{}'),
	status::text, submitted_at, processed_by, processed_at, created_at, updated_at`

func (r *Repository) UpsertAgreement(ctx context.Context, agreement domain.AssessmentAgreement) (domain.AssessmentAgreement, error) {
	db := database.GetExecutor(ctx, r.pool)
	var id string
	if err := db.QueryRow(ctx, `
		INSERT INTO assessment_agreements
			(id, application_id, code, implementation_date, implementation_time,
			 statements, status)
		VALUES ($1, $2, $3, $4, $5::text::time, $6, 'DRAFT')
		ON CONFLICT (application_id) DO UPDATE
		SET implementation_date = EXCLUDED.implementation_date,
		    implementation_time = EXCLUDED.implementation_time,
		    statements = EXCLUDED.statements
		RETURNING id
	`, agreement.ID, agreement.ApplicationID, agreement.Code,
		agreement.ImplementationDate, agreement.ImplementationTime,
		agreement.Statements).Scan(&id); err != nil {
		return domain.AssessmentAgreement{}, mapError(err)
	}
	if err := r.syncAgreementMethods(ctx, db, id, agreement.MethodIDs); err != nil {
		return domain.AssessmentAgreement{}, err
	}
	return r.FindAgreementByApplicationID(ctx, agreement.ApplicationID)
}

func (r *Repository) FindAgreementByApplicationID(ctx context.Context, applicationID string) (domain.AssessmentAgreement, error) {
	db := database.GetExecutor(ctx, r.pool)
	agreement, err := scanAgreement(db.QueryRow(ctx, `
		SELECT `+agreementColumns+`
		FROM assessment_agreements
		WHERE application_id = $1
	`, applicationID))
	if err != nil {
		return domain.AssessmentAgreement{}, err
	}
	methods, err := r.loadAgreementMethodIDs(ctx, db, []string{agreement.ID})
	if err != nil {
		return domain.AssessmentAgreement{}, err
	}
	agreement.MethodIDs = methods[agreement.ID]
	if agreement.MethodIDs == nil {
		agreement.MethodIDs = []string{}
	}
	return agreement, nil
}

// syncAgreementMethods menggantikan keterkaitan metode asesmen sebuah FR.AK.01.
func (r *Repository) syncAgreementMethods(ctx context.Context, db database.DBTX, agreementID string, methodIDs []string) error {
	if _, err := db.Exec(ctx, `
		DELETE FROM assessment_agreement_methods WHERE agreement_id = $1
	`, agreementID); err != nil {
		return mapError(err)
	}
	for i, methodID := range methodIDs {
		if _, err := db.Exec(ctx, `
			INSERT INTO assessment_agreement_methods (agreement_id, assessment_method_id, sort_order, method_code, method_name)
			VALUES ($1, $2, $3,
				COALESCE((SELECT code FROM assessment_methods WHERE id = $2::varchar), ''),
				COALESCE((SELECT name FROM assessment_methods WHERE id = $2::varchar), ''))
		`, agreementID, methodID, i); err != nil {
			return mapError(err)
		}
	}
	return nil
}

// ListAgreementMethods mengambil metode asesmen sebuah FR.AK.01 beserta snapshot
// kode/nama (dibekukan saat baris dibuat); fallback ke master live bila snapshot
// belum ada (baris lama).
func (r *Repository) ListAgreementMethods(ctx context.Context, agreementID string) ([]domain.AgreementMethodRef, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT a.assessment_method_id, COALESCE(a.method_code, m.code, ''), COALESCE(a.method_name, m.name, '')
		FROM assessment_agreement_methods a
		LEFT JOIN assessment_methods m ON m.id = a.assessment_method_id
		WHERE a.agreement_id = $1
		ORDER BY a.sort_order, a.assessment_method_id
	`, agreementID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	items := make([]domain.AgreementMethodRef, 0)
	for rows.Next() {
		var ref domain.AgreementMethodRef
		if err := rows.Scan(&ref.ID, &ref.Code, &ref.Name); err != nil {
			return nil, mapError(err)
		}
		items = append(items, ref)
	}
	return items, mapError(rows.Err())
}

// ReplaceAgreementMethods mengganti snapshot metode (bukti) sebuah FR.AK.01 tanpa
// mengubah status/ttd — dipakai saat potensi asesi berubah.
func (r *Repository) ReplaceAgreementMethods(ctx context.Context, agreementID string, methodIDs []string) error {
	db := database.GetExecutor(ctx, r.pool)
	return r.syncAgreementMethods(ctx, db, agreementID, methodIDs)
}

// FindPreAssessmentZoom membaca jadwal zoom pra-asesmen (sumber tunggal di
// pre_assessments) untuk sebuah permohonan. Nilai nol dikembalikan bila belum
// ada jadwal (bukan error).
func (r *Repository) FindPreAssessmentZoom(ctx context.Context, applicationID string) (domain.PreAssessmentZoom, error) {
	db := database.GetExecutor(ctx, r.pool)
	var zoom domain.PreAssessmentZoom
	err := db.QueryRow(ctx, `
		SELECT zoom_link, zoom_date, zoom_time
		FROM pre_assessments
		WHERE application_id = $1
	`, applicationID).Scan(&zoom.Link, &zoom.Date, &zoom.Time)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.PreAssessmentZoom{}, nil
	}
	if err != nil {
		return domain.PreAssessmentZoom{}, mapError(err)
	}
	return zoom, nil
}

func (r *Repository) loadAgreementMethodIDs(ctx context.Context, db database.DBTX, ids []string) (map[string][]string, error) {
	result := make(map[string][]string, len(ids))
	if len(ids) == 0 {
		return result, nil
	}
	rows, err := db.Query(ctx, `
		SELECT agreement_id, assessment_method_id
		FROM assessment_agreement_methods
		WHERE agreement_id = ANY($1::varchar[])
		ORDER BY sort_order, assessment_method_id
	`, ids)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	for rows.Next() {
		var agreementID, methodID string
		if err := rows.Scan(&agreementID, &methodID); err != nil {
			return nil, mapError(err)
		}
		result[agreementID] = append(result[agreementID], methodID)
	}
	return result, mapError(rows.Err())
}

func (r *Repository) MarkAgreementSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE assessment_agreements SET submitted_at = $2
		WHERE application_id = $1 AND status = 'DRAFT'
	`, applicationID, submittedAt)
	return mapError(err)
}

func (r *Repository) MarkAgreementAccepted(ctx context.Context, applicationID, processedBy string) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE assessment_agreements
		SET status = 'ACCEPTED', processed_by = NULLIF($2, ''), processed_at = now()
		WHERE application_id = $1
	`, applicationID, processedBy)
	return mapError(err)
}

// --- Header FR.AK.07 ---

func (r *Repository) UpsertApplication(ctx context.Context, app domain.ReasonableAdjustmentApplication) (domain.ReasonableAdjustmentApplication, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanApplication(db.QueryRow(ctx, `
		INSERT INTO reasonable_adjustments_application
			(id, application_id, code, has_limitation, note, answers,
			 industry_standard_reference, sop_reference, technical_regulation_reference, status)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'DRAFT')
		ON CONFLICT (application_id) DO UPDATE
		SET has_limitation = EXCLUDED.has_limitation,
		    note = EXCLUDED.note,
		    answers = EXCLUDED.answers,
		    industry_standard_reference = EXCLUDED.industry_standard_reference,
		    sop_reference = EXCLUDED.sop_reference,
		    technical_regulation_reference = EXCLUDED.technical_regulation_reference
		RETURNING `+applicationColumns,
		app.ID, app.ApplicationID, app.Code, app.HasLimitation, app.Note, app.Answers,
		app.IndustryStandardReference, app.SOPReference, app.TechnicalRegulationReference))
}

func (r *Repository) FindApplicationByApplicationID(ctx context.Context, applicationID string) (domain.ReasonableAdjustmentApplication, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanApplication(db.QueryRow(ctx, `
		SELECT `+applicationColumns+`
		FROM reasonable_adjustments_application
		WHERE application_id = $1
	`, applicationID))
}

func (r *Repository) ListApplications(ctx context.Context, params domain.AK07ListParams) (domain.AK07ListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT f.application_id, f.code, f.status::text, COALESCE(p.full_name, ''),
		       COALESCE(cs.name, ''), COALESCE(cs.schema_code, cs.code, ''),
		       f.created_at, f.updated_at, COUNT(*) OVER() AS total_count
		FROM reasonable_adjustments_application f
		JOIN certification_applications c ON c.id = f.application_id
		LEFT JOIN asesi_profiles p ON p.user_id = c.user_id
		LEFT JOIN certification_application_data d ON d.application_id = f.application_id
		LEFT JOIN certification_schemas cs ON cs.id = d.certification_schema_id
		WHERE c.deleted_at IS NULL
		  AND ($1::text = '' OR c.user_id = $1::text)
		  AND ($2::text = '' OR f.status::text = $2::text)
		  AND (NOT $3::bool OR f.status <> 'DRAFT')
		  AND ($4::text = '' OR EXISTS (
		      SELECT 1 FROM asesor_assignments aa
		      WHERE aa.application_id = f.application_id AND aa.asesor_id = $4::text
		        AND aa.status IN ('PENDING', 'ACCEPTED')))
		ORDER BY f.updated_at DESC
		LIMIT $5 OFFSET $6
	`, params.UserID, params.Status, params.ExcludeDraft, params.AsesorID, params.Limit, params.Offset)
	if err != nil {
		return domain.AK07ListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.AK07ListItem, 0)
	total := 0
	for rows.Next() {
		var item domain.AK07ListItem
		var status string
		if err := rows.Scan(&item.ApplicationID, &item.Code, &status, &item.AsesiName,
			&item.SchemaName, &item.SchemaCode, &item.CreatedAt, &item.UpdatedAt, &total); err != nil {
			return domain.AK07ListResult{}, mapError(err)
		}
		item.Status = domain.FormStatus(status)
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return domain.AK07ListResult{}, mapError(err)
	}
	return domain.AK07ListResult{Items: items, Total: total}, nil
}

func (r *Repository) MarkSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE reasonable_adjustments_application
		SET submitted_at = $2
		WHERE application_id = $1 AND status = 'DRAFT'
	`, applicationID, submittedAt)
	return mapError(err)
}

func (r *Repository) MarkAccepted(ctx context.Context, applicationID, processedBy string) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE reasonable_adjustments_application
		SET status = 'ACCEPTED', processed_by = NULLIF($2, ''), processed_at = now()
		WHERE application_id = $1 AND status = 'DRAFT'
	`, applicationID, processedBy)
	return mapError(err)
}

// --- Jawaban per baris Bagian A ---

// ReplaceAnswers menyimpan jawaban (set-semantik): menghapus seluruh jawaban form
// lalu menyisipkan ulang beserta opsi terpilih.
func (r *Repository) ReplaceAnswers(ctx context.Context, formID string, answers []domain.ReasonableAdjustmentAnswer) error {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `
		DELETE FROM reasonable_adjustment_answers WHERE reasonable_adjustments_application_id = $1
	`, formID); err != nil {
		return mapError(err)
	}
	for _, answer := range answers {
		if _, err := db.Exec(ctx, `
			INSERT INTO reasonable_adjustment_answers
				(id, reasonable_adjustments_application_id, reasonable_adjustment_id, is_required, description)
			VALUES ($1, $2, $3, $4, $5)
		`, answer.ID, formID, answer.ReasonableAdjustmentID, answer.IsRequired, answer.Description); err != nil {
			return mapError(err)
		}
		for _, optionID := range answer.OptionIDs {
			if _, err := db.Exec(ctx, `
				INSERT INTO reasonable_adjustment_answer_options
					(id, reasonable_adjustment_answer_id, reasonable_adjustment_option_id)
				VALUES ($1, $2, $3)
				ON CONFLICT (reasonable_adjustment_answer_id, reasonable_adjustment_option_id) DO NOTHING
			`, id.New(), answer.ID, optionID); err != nil {
				return mapError(err)
			}
		}
	}
	return nil
}

func (r *Repository) ListAnswers(ctx context.Context, formID string) ([]domain.ReasonableAdjustmentAnswer, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT id, reasonable_adjustments_application_id, reasonable_adjustment_id, is_required, description
		FROM reasonable_adjustment_answers
		WHERE reasonable_adjustments_application_id = $1
	`, formID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.ReasonableAdjustmentAnswer, 0)
	index := make(map[string]int)
	for rows.Next() {
		var a domain.ReasonableAdjustmentAnswer
		if err := rows.Scan(&a.ID, &a.ReasonableAdjustmentsApplicationID, &a.ReasonableAdjustmentID,
			&a.IsRequired, &a.Description); err != nil {
			return nil, mapError(err)
		}
		a.OptionIDs = make([]string, 0)
		index[a.ID] = len(items)
		items = append(items, a)
	}
	if err := rows.Err(); err != nil {
		return nil, mapError(err)
	}

	optRows, err := db.Query(ctx, `
		SELECT ao.reasonable_adjustment_answer_id, ao.reasonable_adjustment_option_id
		FROM reasonable_adjustment_answer_options ao
		JOIN reasonable_adjustment_answers a ON a.id = ao.reasonable_adjustment_answer_id
		WHERE a.reasonable_adjustments_application_id = $1
	`, formID)
	if err != nil {
		return nil, mapError(err)
	}
	defer optRows.Close()
	for optRows.Next() {
		var answerID, optionID string
		if err := optRows.Scan(&answerID, &optionID); err != nil {
			return nil, mapError(err)
		}
		if pos, ok := index[answerID]; ok {
			items[pos].OptionIDs = append(items[pos].OptionIDs, optionID)
		}
	}
	if err := optRows.Err(); err != nil {
		return nil, mapError(err)
	}
	return items, nil
}

// --- Master Bagian A (dikelola Admin) ---

func (r *Repository) ListMasters(ctx context.Context, params domain.MasterListParams) (domain.MasterListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT id, code, characteristic, sort_order, is_active, COUNT(*) OVER() AS total_count
		FROM reasonable_adjustments
		WHERE (NOT $1::bool OR is_active)
		ORDER BY created_at
		LIMIT NULLIF($2, 0) OFFSET $3
	`, params.ActiveOnly, params.Limit, params.Offset)
	if err != nil {
		return domain.MasterListResult{}, mapError(err)
	}
	defer rows.Close()

	masters := make([]domain.ReasonableAdjustment, 0)
	ids := make([]string, 0)
	total := 0
	for rows.Next() {
		var m domain.ReasonableAdjustment
		if err := rows.Scan(&m.ID, &m.Code, &m.Characteristic, &m.SortOrder, &m.IsActive, &total); err != nil {
			return domain.MasterListResult{}, mapError(err)
		}
		m.Options = make([]domain.ReasonableAdjustmentOption, 0)
		masters = append(masters, m)
		ids = append(ids, m.ID)
	}
	if err := rows.Err(); err != nil {
		return domain.MasterListResult{}, mapError(err)
	}
	if len(masters) == 0 && params.Offset > 0 {
		if err := db.QueryRow(ctx, `
			SELECT COUNT(*) FROM reasonable_adjustments WHERE (NOT $1::bool OR is_active)
		`, params.ActiveOnly).Scan(&total); err != nil {
			return domain.MasterListResult{}, mapError(err)
		}
	}
	if err := r.attachOptions(ctx, db, masters, ids, params.ActiveOnly); err != nil {
		return domain.MasterListResult{}, err
	}
	return domain.MasterListResult{Items: masters, Total: total}, nil
}

func (r *Repository) FindMasterByID(ctx context.Context, id string) (domain.ReasonableAdjustment, error) {
	db := database.GetExecutor(ctx, r.pool)
	var m domain.ReasonableAdjustment
	err := db.QueryRow(ctx, `
		SELECT id, code, characteristic, sort_order, is_active
		FROM reasonable_adjustments WHERE id = $1
	`, id).Scan(&m.ID, &m.Code, &m.Characteristic, &m.SortOrder, &m.IsActive)
	if err != nil {
		return domain.ReasonableAdjustment{}, mapError(err)
	}
	m.Options = make([]domain.ReasonableAdjustmentOption, 0)
	optRows, err := db.Query(ctx, `
		SELECT id, reasonable_adjustment_id, option, sort_order, is_active
		FROM reasonable_adjustment_options
		WHERE reasonable_adjustment_id = $1
		ORDER BY created_at
	`, id)
	if err != nil {
		return domain.ReasonableAdjustment{}, mapError(err)
	}
	defer optRows.Close()
	for optRows.Next() {
		var o domain.ReasonableAdjustmentOption
		if err := optRows.Scan(&o.ID, &o.ReasonableAdjustmentID, &o.Option, &o.SortOrder, &o.IsActive); err != nil {
			return domain.ReasonableAdjustment{}, mapError(err)
		}
		m.Options = append(m.Options, o)
	}
	if err := optRows.Err(); err != nil {
		return domain.ReasonableAdjustment{}, mapError(err)
	}
	return m, nil
}

func (r *Repository) CreateMaster(ctx context.Context, master domain.ReasonableAdjustment) (domain.ReasonableAdjustment, error) {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `
		INSERT INTO reasonable_adjustments (id, code, characteristic, sort_order, is_active)
		VALUES ($1, $2, $3, $4, $5)
	`, master.ID, master.Code, master.Characteristic, master.SortOrder, master.IsActive); err != nil {
		return domain.ReasonableAdjustment{}, mapError(err)
	}
	if err := r.syncOptions(ctx, db, master.ID, master.Options); err != nil {
		return domain.ReasonableAdjustment{}, err
	}
	return master, nil
}

// PatchMaster mengubah sebagian baris master (COALESCE) dan, bila patch.Options
// tidak nil, menggantikan seluruh opsinya (upsert by id, hapus yang tak dikirim).
func (r *Repository) PatchMaster(ctx context.Context, patch domain.MasterPatch) (domain.ReasonableAdjustment, error) {
	db := database.GetExecutor(ctx, r.pool)
	var id string
	if err := db.QueryRow(ctx, `
		UPDATE reasonable_adjustments
		SET code = COALESCE($2::varchar, code),
		    characteristic = COALESCE($3::text, characteristic),
		    sort_order = COALESCE($4::smallint, sort_order),
		    is_active = COALESCE($5::bool, is_active)
		WHERE id = $1
		RETURNING id
	`, patch.ID, patch.Code, patch.Characteristic, patch.SortOrder, patch.IsActive).Scan(&id); err != nil {
		return domain.ReasonableAdjustment{}, mapError(err)
	}
	if patch.Options != nil {
		if err := r.syncOptions(ctx, db, patch.ID, *patch.Options); err != nil {
			return domain.ReasonableAdjustment{}, err
		}
	}
	return r.FindMasterByID(ctx, patch.ID)
}

// syncOptions menyelaraskan opsi sebuah master: upsert berdasarkan id lalu hapus
// opsi yang tidak lagi dikirim.
func (r *Repository) syncOptions(ctx context.Context, db database.DBTX, masterID string, options []domain.ReasonableAdjustmentOption) error {
	keptIDs := make([]string, 0, len(options))
	for _, opt := range options {
		keptIDs = append(keptIDs, opt.ID)
		if _, err := db.Exec(ctx, `
			INSERT INTO reasonable_adjustment_options (id, reasonable_adjustment_id, option, sort_order, is_active)
			VALUES ($1, $2, $3, $4, $5)
			ON CONFLICT (id) DO UPDATE
			SET option = EXCLUDED.option, sort_order = EXCLUDED.sort_order, is_active = EXCLUDED.is_active
		`, opt.ID, masterID, opt.Option, opt.SortOrder, opt.IsActive); err != nil {
			return mapError(err)
		}
	}
	if _, err := db.Exec(ctx, `
		DELETE FROM reasonable_adjustment_options
		WHERE reasonable_adjustment_id = $1 AND id <> ALL($2::text[])
	`, masterID, keptIDs); err != nil {
		return mapError(err)
	}
	return nil
}

func (r *Repository) DeleteMaster(ctx context.Context, id string) error {
	db := database.GetExecutor(ctx, r.pool)
	tag, err := db.Exec(ctx, `DELETE FROM reasonable_adjustments WHERE id = $1`, id)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return domain.ErrInUse
		}
		return mapError(err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

// attachOptions mengisi opsi untuk sekumpulan master berdasarkan id-nya.
func (r *Repository) attachOptions(ctx context.Context, db database.DBTX, masters []domain.ReasonableAdjustment, ids []string, activeOnly bool) error {
	if len(ids) == 0 {
		return nil
	}
	index := make(map[string]int, len(ids))
	for i, id := range ids {
		index[id] = i
	}
	rows, err := db.Query(ctx, `
		SELECT id, reasonable_adjustment_id, option, sort_order, is_active
		FROM reasonable_adjustment_options
		WHERE reasonable_adjustment_id = ANY($1::varchar[])
		  AND (NOT $2::bool OR is_active)
		ORDER BY created_at
	`, ids, activeOnly)
	if err != nil {
		return mapError(err)
	}
	defer rows.Close()
	for rows.Next() {
		var o domain.ReasonableAdjustmentOption
		if err := rows.Scan(&o.ID, &o.ReasonableAdjustmentID, &o.Option, &o.SortOrder, &o.IsActive); err != nil {
			return mapError(err)
		}
		if pos, ok := index[o.ReasonableAdjustmentID]; ok {
			masters[pos].Options = append(masters[pos].Options, o)
		}
	}
	return mapError(rows.Err())
}

// --- Rencana asesmen (FR.MAPA.01) ---

const planColumns = `id, application_id, code, prepared_by, note, status::text,
	submitted_at, processed_by, processed_at, created_at, updated_at`

func (r *Repository) UpsertPlan(ctx context.Context, plan domain.AssessmentPlan) (domain.AssessmentPlan, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanPlan(db.QueryRow(ctx, `
		INSERT INTO assessment_plans (id, application_id, code, prepared_by, note, status)
		VALUES ($1, $2, $3, $4, $5, 'DRAFT')
		ON CONFLICT (application_id) DO UPDATE SET note = EXCLUDED.note
		RETURNING `+planColumns,
		plan.ID, plan.ApplicationID, plan.Code, plan.PreparedBy, plan.Note))
}

func (r *Repository) FindPlanByApplicationID(ctx context.Context, applicationID string) (domain.AssessmentPlan, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanPlan(db.QueryRow(ctx, `
		SELECT `+planColumns+` FROM assessment_plans WHERE application_id = $1
	`, applicationID))
}

func (r *Repository) ListPlans(ctx context.Context, params domain.PlanListParams) (domain.PlanListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT f.application_id, f.code, f.status::text, COALESCE(p.full_name, ''),
		       COALESCE(cs.name, ''), COALESCE(cs.schema_code, cs.code, ''),
		       (SELECT COUNT(DISTINCT u.competency_unit_id) FROM assessment_plan_units u WHERE u.assessment_plan_id = f.id),
		       f.created_at, f.updated_at, COUNT(*) OVER() AS total_count
		FROM assessment_plans f
		JOIN certification_applications c ON c.id = f.application_id
		LEFT JOIN asesi_profiles p ON p.user_id = c.user_id
		LEFT JOIN certification_application_data d ON d.application_id = f.application_id
		LEFT JOIN certification_schemas cs ON cs.id = d.certification_schema_id
		WHERE c.deleted_at IS NULL
		  AND ($1::text = '' OR c.user_id = $1::text)
		  AND ($2::text = '' OR f.status::text = $2::text)
		  AND (NOT $3::bool OR f.status <> 'DRAFT')
		  AND ($4::text = '' OR EXISTS (
		      SELECT 1 FROM asesor_assignments aa
		      WHERE aa.application_id = f.application_id AND aa.asesor_id = $4::text
		        AND aa.status IN ('PENDING', 'ACCEPTED')))
		ORDER BY f.updated_at DESC
		LIMIT $5 OFFSET $6
	`, params.UserID, params.Status, params.ExcludeDraft, params.AsesorID, params.Limit, params.Offset)
	if err != nil {
		return domain.PlanListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.PlanListItem, 0)
	total := 0
	for rows.Next() {
		var item domain.PlanListItem
		var status string
		if err := rows.Scan(&item.ApplicationID, &item.Code, &status, &item.AsesiName,
			&item.SchemaName, &item.SchemaCode, &item.UnitCount,
			&item.CreatedAt, &item.UpdatedAt, &total); err != nil {
			return domain.PlanListResult{}, mapError(err)
		}
		item.Status = domain.FormStatus(status)
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return domain.PlanListResult{}, mapError(err)
	}
	return domain.PlanListResult{Items: items, Total: total}, nil
}

// ReplacePlanUnits menyimpan baris unit rencana (set-semantik).
func (r *Repository) ReplacePlanUnits(ctx context.Context, planID string, units []domain.AssessmentPlanUnit) error {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `DELETE FROM assessment_plan_units WHERE assessment_plan_id = $1`, planID); err != nil {
		return mapError(err)
	}
	for _, u := range units {
		if _, err := db.Exec(ctx, `
			INSERT INTO assessment_plan_units
				(id, assessment_plan_id, competency_unit_id, assessment_method_id, instrument_id, evidence, sort_order,
				 unit_code, unit_title, method_code, method_name)
			VALUES ($1, $2, $3, $4, $5, $6, $7,
				COALESCE((SELECT code  FROM competency_units    WHERE id = $3::varchar), ''),
				COALESCE((SELECT title FROM competency_units    WHERE id = $3::varchar), ''),
				COALESCE((SELECT code  FROM assessment_methods  WHERE id = $4::varchar), ''),
				COALESCE((SELECT name  FROM assessment_methods  WHERE id = $4::varchar), ''))
		`, u.ID, planID, u.CompetencyUnitID, u.AssessmentMethodID, u.InstrumentID, u.Evidence, u.SortOrder); err != nil {
			return mapError(err)
		}
	}
	return nil
}

func (r *Repository) ListPlanUnits(ctx context.Context, planID string) ([]domain.AssessmentPlanUnit, error) {
	db := database.GetExecutor(ctx, r.pool)
	// Utamakan snapshot teks (dibekukan saat baris dibuat); fallback ke master
	// live untuk baris lama yang belum punya snapshot.
	rows, err := db.Query(ctx, `
		SELECT u.id, u.assessment_plan_id, u.competency_unit_id,
		       COALESCE(u.unit_code, cu.code, ''), COALESCE(u.unit_title, cu.title, ''),
		       COALESCE(u.assessment_method_id, ''), COALESCE(u.method_code, m.code, ''), COALESCE(u.method_name, m.name, ''),
		       u.instrument_id, u.evidence, u.sort_order
		FROM assessment_plan_units u
		LEFT JOIN competency_units cu ON cu.id = u.competency_unit_id
		LEFT JOIN assessment_methods m ON m.id = u.assessment_method_id
		WHERE u.assessment_plan_id = $1
		ORDER BY u.sort_order, u.id
	`, planID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	items := make([]domain.AssessmentPlanUnit, 0)
	for rows.Next() {
		var u domain.AssessmentPlanUnit
		if err := rows.Scan(&u.ID, &u.AssessmentPlanID, &u.CompetencyUnitID,
			&u.UnitCode, &u.UnitTitle,
			&u.AssessmentMethodID, &u.MethodCode, &u.MethodName,
			&u.InstrumentID, &u.Evidence, &u.SortOrder); err != nil {
			return nil, mapError(err)
		}
		items = append(items, u)
	}
	return items, mapError(rows.Err())
}

func (r *Repository) ListSchemaUnits(ctx context.Context, schemaID string) ([]domain.PlanSchemaUnit, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT id, code, title FROM competency_units
		WHERE certification_schema_id = $1
		ORDER BY sort_order, code
	`, schemaID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	items := make([]domain.PlanSchemaUnit, 0)
	for rows.Next() {
		var u domain.PlanSchemaUnit
		if err := rows.Scan(&u.ID, &u.Code, &u.Title); err != nil {
			return nil, mapError(err)
		}
		items = append(items, u)
	}
	return items, mapError(rows.Err())
}

func (r *Repository) MarkPlanSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE assessment_plans SET submitted_at = $2
		WHERE application_id = $1 AND status = 'DRAFT'
	`, applicationID, submittedAt)
	return mapError(err)
}

func (r *Repository) MarkPlanAccepted(ctx context.Context, applicationID, processedBy string) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE assessment_plans
		SET status = 'ACCEPTED', processed_by = NULLIF($2, ''), processed_at = now()
		WHERE application_id = $1 AND status = 'DRAFT'
	`, applicationID, processedBy)
	return mapError(err)
}

func scanPlan(row pgx.Row) (domain.AssessmentPlan, error) {
	var p domain.AssessmentPlan
	var status string
	if err := row.Scan(&p.ID, &p.ApplicationID, &p.Code, &p.PreparedBy, &p.Note,
		&status, &p.SubmittedAt, &p.ProcessedBy, &p.ProcessedAt, &p.CreatedAt, &p.UpdatedAt); err != nil {
		return domain.AssessmentPlan{}, mapError(err)
	}
	p.Status = domain.FormStatus(status)
	return p, nil
}

// --- Peta instrumen (FR.MAPA.02 / instance hub) ---

func (r *Repository) ListApplicationInstruments(ctx context.Context, applicationID string) ([]domain.ApplicationInstrument, error) {
	db := database.GetExecutor(ctx, r.pool)
	// Utamakan snapshot teks (dibekukan saat baris dibuat); fallback ke master
	// live untuk baris lama yang belum punya snapshot.
	rows, err := db.Query(ctx, `
		SELECT m.id, m.application_id, m.instrument_id, COALESCE(m.instrument_code, ia.code, ''), COALESCE(m.instrument_name, ia.name, ''),
		       m.competency_unit_id, COALESCE(m.unit_code, cu.code, ''), COALESCE(m.unit_title, cu.title, ''),
		       m.competency_unit_criteria_id, COALESCE(m.criteria_content, k.content), m.sort_order
		FROM application_instruments m
		LEFT JOIN instruments_assessment ia ON ia.id = m.instrument_id
		LEFT JOIN competency_units cu ON cu.id = m.competency_unit_id
		LEFT JOIN competency_unit_criteria k ON k.id = m.competency_unit_criteria_id
		WHERE m.application_id = $1
		ORDER BY m.sort_order, ia.created_at, cu.sort_order, cu.code
	`, applicationID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	items := make([]domain.ApplicationInstrument, 0)
	for rows.Next() {
		var m domain.ApplicationInstrument
		if err := rows.Scan(&m.ID, &m.ApplicationID, &m.InstrumentID, &m.InstrumentCode, &m.InstrumentName,
			&m.CompetencyUnitID, &m.UnitCode, &m.UnitTitle,
			&m.CompetencyUnitCriteriaID, &m.CriteriaContent, &m.SortOrder); err != nil {
			return nil, mapError(err)
		}
		items = append(items, m)
	}
	return items, mapError(rows.Err())
}

func (r *Repository) ReplaceApplicationInstruments(ctx context.Context, applicationID string, entries []domain.ApplicationInstrumentEntry) error {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `DELETE FROM application_instruments WHERE application_id = $1`, applicationID); err != nil {
		return mapError(err)
	}
	for i, e := range entries {
		if _, err := db.Exec(ctx, `
			INSERT INTO application_instruments
				(id, application_id, instrument_id, competency_unit_id, competency_unit_criteria_id, sort_order,
				 instrument_code, instrument_name, unit_code, unit_title, criteria_content)
			VALUES ($1, $2, $3, $4, $5, $6,
				COALESCE((SELECT code    FROM instruments_assessment   WHERE id = $3::varchar), ''),
				COALESCE((SELECT name    FROM instruments_assessment   WHERE id = $3::varchar), ''),
				COALESCE((SELECT code    FROM competency_units         WHERE id = $4::varchar), ''),
				COALESCE((SELECT title   FROM competency_units         WHERE id = $4::varchar), ''),
				(SELECT content FROM competency_unit_criteria WHERE id = $5::varchar))
		`, id.New(), applicationID, e.InstrumentID, e.CompetencyUnitID, e.CompetencyUnitCriteriaID, i); err != nil {
			return mapError(err)
		}
	}
	return nil
}

// --- Banding asesmen (FR.AK.04) ---

const appealColumns = `id, application_id, code, process_explained, discussed_with_asesor,
	involves_third_party, appeal_reason, submitted_at, is_accepted, admin_note,
	processed_by, processed_at, created_at, updated_at`

func (r *Repository) UpsertAppeal(ctx context.Context, appeal domain.AssessmentAppeal) (domain.AssessmentAppeal, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanAppeal(db.QueryRow(ctx, `
		INSERT INTO assessment_appeals
			(id, application_id, code, process_explained, discussed_with_asesor,
			 involves_third_party, appeal_reason)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		ON CONFLICT (application_id) DO UPDATE
		SET process_explained = EXCLUDED.process_explained,
		    discussed_with_asesor = EXCLUDED.discussed_with_asesor,
		    involves_third_party = EXCLUDED.involves_third_party,
		    appeal_reason = EXCLUDED.appeal_reason
		RETURNING `+appealColumns,
		appeal.ID, appeal.ApplicationID, appeal.Code, appeal.ProcessExplained,
		appeal.DiscussedWithAsesor, appeal.InvolvesThirdParty, appeal.AppealReason))
}

func (r *Repository) FindAppealByApplicationID(ctx context.Context, applicationID string) (domain.AssessmentAppeal, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanAppeal(db.QueryRow(ctx, `
		SELECT `+appealColumns+`
		FROM assessment_appeals
		WHERE application_id = $1
	`, applicationID))
}

// ListAppeals mendaftar banding; status diturunkan (tidak ada kolom status).
func (r *Repository) ListAppeals(ctx context.Context, params domain.AppealListParams) (domain.AppealListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	const statusExpr = `(CASE WHEN a.is_accepted IS NOT NULL THEN
		(CASE WHEN a.is_accepted THEN 'ACCEPTED' ELSE 'REJECTED' END)
		WHEN a.submitted_at IS NOT NULL THEN 'SUBMITTED' ELSE 'DRAFT' END)`
	rows, err := db.Query(ctx, `
		SELECT a.application_id, a.code, `+statusExpr+`, COALESCE(p.full_name, ''),
		       COALESCE(cs.name, ''), COALESCE(cs.schema_code, cs.code, ''),
		       a.submitted_at, a.is_accepted, a.created_at, a.updated_at, COUNT(*) OVER() AS total_count
		FROM assessment_appeals a
		JOIN certification_applications c ON c.id = a.application_id
		LEFT JOIN asesi_profiles p ON p.user_id = c.user_id
		LEFT JOIN certification_application_data d ON d.application_id = a.application_id
		LEFT JOIN certification_schemas cs ON cs.id = d.certification_schema_id
		WHERE c.deleted_at IS NULL
		  AND ($1::text = '' OR c.user_id = $1::text)
		  AND ($2::text = '' OR `+statusExpr+` = $2::text)
		  AND (NOT $3::bool OR a.submitted_at IS NOT NULL)
		  AND ($4::text = '' OR EXISTS (
		      SELECT 1 FROM asesor_assignments aa
		      WHERE aa.application_id = a.application_id AND aa.asesor_id = $4::text
		        AND aa.status IN ('PENDING', 'ACCEPTED')))
		ORDER BY a.updated_at DESC
		LIMIT $5 OFFSET $6
	`, params.UserID, params.Status, params.ExcludeDraft, params.AsesorID, params.Limit, params.Offset)
	if err != nil {
		return domain.AppealListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.AppealListItem, 0)
	total := 0
	for rows.Next() {
		var item domain.AppealListItem
		var status string
		var isAccepted *bool
		if err := rows.Scan(&item.ApplicationID, &item.Code, &status, &item.AsesiName,
			&item.SchemaName, &item.SchemaCode, &item.SubmittedAt, &isAccepted,
			&item.CreatedAt, &item.UpdatedAt, &total); err != nil {
			return domain.AppealListResult{}, mapError(err)
		}
		item.Status = domain.AppealStatus(status)
		item.IsAccepted = isAccepted
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return domain.AppealListResult{}, mapError(err)
	}
	return domain.AppealListResult{Items: items, Total: total}, nil
}

func (r *Repository) MarkAppealSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE assessment_appeals SET submitted_at = $2
		WHERE application_id = $1 AND submitted_at IS NULL
	`, applicationID, submittedAt)
	return mapError(err)
}

func (r *Repository) MarkAppealDecided(ctx context.Context, applicationID string, isAccepted bool, adminNote *string, processedBy string, processedAt time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE assessment_appeals
		SET is_accepted = $2, admin_note = $3, processed_by = $4, processed_at = $5
		WHERE application_id = $1 AND submitted_at IS NOT NULL AND is_accepted IS NULL
	`, applicationID, isAccepted, adminNote, processedBy, processedAt)
	return mapError(err)
}

func scanAppeal(row pgx.Row) (domain.AssessmentAppeal, error) {
	var a domain.AssessmentAppeal
	var isAccepted *bool
	if err := row.Scan(&a.ID, &a.ApplicationID, &a.Code, &a.ProcessExplained, &a.DiscussedWithAsesor,
		&a.InvolvesThirdParty, &a.AppealReason, &a.SubmittedAt, &isAccepted, &a.AdminNote,
		&a.ProcessedBy, &a.ProcessedAt, &a.CreatedAt, &a.UpdatedAt); err != nil {
		return domain.AssessmentAppeal{}, mapError(err)
	}
	a.IsAccepted = isAccepted
	return a, nil
}

// --- Master instrumen asesmen (IA.01..IA.11) ---

const instrumentColumns = `id, code, name, sort_order, is_active, created_at, updated_at`

func (r *Repository) ListInstruments(ctx context.Context, params domain.InstrumentListParams) (domain.InstrumentListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT `+instrumentColumns+`, COUNT(*) OVER() AS total_count
		FROM instruments_assessment
		WHERE (NOT $1::bool OR is_active)
		ORDER BY created_at
		LIMIT NULLIF($2, 0) OFFSET $3
	`, params.ActiveOnly, params.Limit, params.Offset)
	if err != nil {
		return domain.InstrumentListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.AssessmentInstrument, 0)
	total := 0
	for rows.Next() {
		var m domain.AssessmentInstrument
		if err := rows.Scan(&m.ID, &m.Code, &m.Name, &m.SortOrder, &m.IsActive,
			&m.CreatedAt, &m.UpdatedAt, &total); err != nil {
			return domain.InstrumentListResult{}, mapError(err)
		}
		items = append(items, m)
	}
	if err := rows.Err(); err != nil {
		return domain.InstrumentListResult{}, mapError(err)
	}
	if len(items) == 0 && params.Offset > 0 {
		if err := db.QueryRow(ctx, `
			SELECT COUNT(*) FROM instruments_assessment WHERE (NOT $1::bool OR is_active)
		`, params.ActiveOnly).Scan(&total); err != nil {
			return domain.InstrumentListResult{}, mapError(err)
		}
	}
	return domain.InstrumentListResult{Items: items, Total: total}, nil
}

func (r *Repository) FindInstrumentByID(ctx context.Context, id string) (domain.AssessmentInstrument, error) {
	db := database.GetExecutor(ctx, r.pool)
	var m domain.AssessmentInstrument
	err := db.QueryRow(ctx, `
		SELECT `+instrumentColumns+` FROM instruments_assessment WHERE id = $1
	`, id).Scan(&m.ID, &m.Code, &m.Name, &m.SortOrder, &m.IsActive, &m.CreatedAt, &m.UpdatedAt)
	if err != nil {
		return domain.AssessmentInstrument{}, mapError(err)
	}
	return m, nil
}

func (r *Repository) CreateInstrument(ctx context.Context, instrument domain.AssessmentInstrument) (domain.AssessmentInstrument, error) {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `
		INSERT INTO instruments_assessment (id, code, name, sort_order, is_active)
		VALUES ($1, $2, $3, $4, $5)
	`, instrument.ID, instrument.Code, instrument.Name, instrument.SortOrder, instrument.IsActive); err != nil {
		return domain.AssessmentInstrument{}, mapError(err)
	}
	return r.FindInstrumentByID(ctx, instrument.ID)
}

func (r *Repository) PatchInstrument(ctx context.Context, patch domain.InstrumentPatch) (domain.AssessmentInstrument, error) {
	db := database.GetExecutor(ctx, r.pool)
	var id string
	if err := db.QueryRow(ctx, `
		UPDATE instruments_assessment
		SET code = COALESCE($2::varchar, code),
		    name = COALESCE($3::text, name),
		    sort_order = COALESCE($4::smallint, sort_order),
		    is_active = COALESCE($5::bool, is_active)
		WHERE id = $1
		RETURNING id
	`, patch.ID, patch.Code, patch.Name, patch.SortOrder, patch.IsActive).Scan(&id); err != nil {
		return domain.AssessmentInstrument{}, mapError(err)
	}
	return r.FindInstrumentByID(ctx, patch.ID)
}

func (r *Repository) DeleteInstrument(ctx context.Context, id string) error {
	db := database.GetExecutor(ctx, r.pool)
	tag, err := db.Exec(ctx, `DELETE FROM instruments_assessment WHERE id = $1`, id)
	if err != nil {
		return mapError(err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

// --- Master potensi asesi ---

const potentialColumns = `id, code, label, sort_order, is_active, created_at, updated_at`

func (r *Repository) ListPotentials(ctx context.Context, params domain.PotentialListParams) (domain.PotentialListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT `+potentialColumns+`, COUNT(*) OVER() AS total_count
		FROM asesi_potentials
		WHERE (NOT $1::bool OR is_active)
		ORDER BY created_at
		LIMIT NULLIF($2, 0) OFFSET $3
	`, params.ActiveOnly, params.Limit, params.Offset)
	if err != nil {
		return domain.PotentialListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.AsesiPotential, 0)
	total := 0
	for rows.Next() {
		var m domain.AsesiPotential
		if err := rows.Scan(&m.ID, &m.Code, &m.Label, &m.SortOrder, &m.IsActive,
			&m.CreatedAt, &m.UpdatedAt, &total); err != nil {
			return domain.PotentialListResult{}, mapError(err)
		}
		items = append(items, m)
	}
	if err := rows.Err(); err != nil {
		return domain.PotentialListResult{}, mapError(err)
	}
	if len(items) == 0 && params.Offset > 0 {
		if err := db.QueryRow(ctx, `
			SELECT COUNT(*) FROM asesi_potentials WHERE (NOT $1::bool OR is_active)
		`, params.ActiveOnly).Scan(&total); err != nil {
			return domain.PotentialListResult{}, mapError(err)
		}
	}
	return domain.PotentialListResult{Items: items, Total: total}, nil
}

func (r *Repository) FindPotentialByID(ctx context.Context, id string) (domain.AsesiPotential, error) {
	db := database.GetExecutor(ctx, r.pool)
	var m domain.AsesiPotential
	err := db.QueryRow(ctx, `
		SELECT `+potentialColumns+` FROM asesi_potentials WHERE id = $1
	`, id).Scan(&m.ID, &m.Code, &m.Label, &m.SortOrder, &m.IsActive, &m.CreatedAt, &m.UpdatedAt)
	if err != nil {
		return domain.AsesiPotential{}, mapError(err)
	}
	return m, nil
}

func (r *Repository) CreatePotential(ctx context.Context, potential domain.AsesiPotential) (domain.AsesiPotential, error) {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `
		INSERT INTO asesi_potentials (id, code, label, sort_order, is_active)
		VALUES ($1, $2, $3, $4, $5)
	`, potential.ID, potential.Code, potential.Label, potential.SortOrder, potential.IsActive); err != nil {
		return domain.AsesiPotential{}, mapError(err)
	}
	return r.FindPotentialByID(ctx, potential.ID)
}

func (r *Repository) PatchPotential(ctx context.Context, patch domain.PotentialPatch) (domain.AsesiPotential, error) {
	db := database.GetExecutor(ctx, r.pool)
	var id string
	if err := db.QueryRow(ctx, `
		UPDATE asesi_potentials
		SET code = COALESCE($2::varchar, code),
		    label = COALESCE($3::text, label),
		    sort_order = COALESCE($4::smallint, sort_order),
		    is_active = COALESCE($5::bool, is_active)
		WHERE id = $1
		RETURNING id
	`, patch.ID, patch.Code, patch.Label, patch.SortOrder, patch.IsActive).Scan(&id); err != nil {
		return domain.AsesiPotential{}, mapError(err)
	}
	return r.FindPotentialByID(ctx, patch.ID)
}

func (r *Repository) DeletePotential(ctx context.Context, id string) error {
	db := database.GetExecutor(ctx, r.pool)
	tag, err := db.Exec(ctx, `DELETE FROM asesi_potentials WHERE id = $1`, id)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return domain.ErrInUse
		}
		return mapError(err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

// --- Potensi asesi pada permohonan (dipilih asesor) ---

func (r *Repository) ListApplicationPotentialIDs(ctx context.Context, applicationID string) ([]string, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT asesi_potential_id FROM application_asesi_potentials WHERE application_id = $1
	`, applicationID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	ids := make([]string, 0)
	for rows.Next() {
		var potentialID string
		if err := rows.Scan(&potentialID); err != nil {
			return nil, mapError(err)
		}
		ids = append(ids, potentialID)
	}
	return ids, mapError(rows.Err())
}

func (r *Repository) ReplaceApplicationPotentials(ctx context.Context, applicationID string, potentialIDs []string) error {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `
		DELETE FROM application_asesi_potentials WHERE application_id = $1
	`, applicationID); err != nil {
		return mapError(err)
	}
	for _, potentialID := range potentialIDs {
		if _, err := db.Exec(ctx, `
			INSERT INTO application_asesi_potentials (id, application_id, asesi_potential_id)
			VALUES ($1, $2, $3)
			ON CONFLICT (application_id, asesi_potential_id) DO NOTHING
		`, id.New(), applicationID, potentialID); err != nil {
			return mapError(err)
		}
	}
	return nil
}

// --- Master metode asesmen (FR.MAPA.01) ---

const methodColumns = `id, code, name, sort_order, is_active, muk_id, created_at, updated_at`

func (r *Repository) ListMethods(ctx context.Context, params domain.MethodListParams) (domain.MethodListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT `+methodColumns+`, COUNT(*) OVER() AS total_count
		FROM assessment_methods
		WHERE (NOT $1::bool OR is_active)
		ORDER BY created_at
		LIMIT NULLIF($2, 0) OFFSET $3
	`, params.ActiveOnly, params.Limit, params.Offset)
	if err != nil {
		return domain.MethodListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.AssessmentMethod, 0)
	ids := make([]string, 0)
	total := 0
	for rows.Next() {
		var m domain.AssessmentMethod
		if err := rows.Scan(&m.ID, &m.Code, &m.Name, &m.SortOrder, &m.IsActive, &m.MukID,
			&m.CreatedAt, &m.UpdatedAt, &total); err != nil {
			return domain.MethodListResult{}, mapError(err)
		}
		m.InstrumentIDs = make([]string, 0)
		items = append(items, m)
		ids = append(ids, m.ID)
	}
	if err := rows.Err(); err != nil {
		return domain.MethodListResult{}, mapError(err)
	}
	if len(items) == 0 && params.Offset > 0 {
		if err := db.QueryRow(ctx, `
			SELECT COUNT(*) FROM assessment_methods WHERE (NOT $1::bool OR is_active)
		`, params.ActiveOnly).Scan(&total); err != nil {
			return domain.MethodListResult{}, mapError(err)
		}
	}
	links, err := r.loadMethodInstrumentIDs(ctx, db, ids)
	if err != nil {
		return domain.MethodListResult{}, err
	}
	for i := range items {
		if linked, ok := links[items[i].ID]; ok {
			items[i].InstrumentIDs = linked
		}
	}
	return domain.MethodListResult{Items: items, Total: total}, nil
}

func (r *Repository) FindMethodByID(ctx context.Context, id string) (domain.AssessmentMethod, error) {
	db := database.GetExecutor(ctx, r.pool)
	var m domain.AssessmentMethod
	err := db.QueryRow(ctx, `
		SELECT `+methodColumns+` FROM assessment_methods WHERE id = $1
	`, id).Scan(&m.ID, &m.Code, &m.Name, &m.SortOrder, &m.IsActive, &m.MukID, &m.CreatedAt, &m.UpdatedAt)
	if err != nil {
		return domain.AssessmentMethod{}, mapError(err)
	}
	m.InstrumentIDs = make([]string, 0)
	links, err := r.loadMethodInstrumentIDs(ctx, db, []string{id})
	if err != nil {
		return domain.AssessmentMethod{}, err
	}
	if linked, ok := links[id]; ok {
		m.InstrumentIDs = linked
	}
	return m, nil
}

func (r *Repository) CreateMethod(ctx context.Context, method domain.AssessmentMethod) (domain.AssessmentMethod, error) {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `
		INSERT INTO assessment_methods (id, code, name, sort_order, is_active, muk_id)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, method.ID, method.Code, method.Name, method.SortOrder, method.IsActive, method.MukID); err != nil {
		return domain.AssessmentMethod{}, mapError(err)
	}
	if err := r.syncMethodInstruments(ctx, db, method.ID, method.InstrumentIDs); err != nil {
		return domain.AssessmentMethod{}, err
	}
	return r.FindMethodByID(ctx, method.ID)
}

func (r *Repository) PatchMethod(ctx context.Context, patch domain.MethodPatch) (domain.AssessmentMethod, error) {
	db := database.GetExecutor(ctx, r.pool)
	var id string
	if err := db.QueryRow(ctx, `
		UPDATE assessment_methods
		SET code = COALESCE($2::varchar, code),
		    name = COALESCE($3::text, name),
		    sort_order = COALESCE($4::smallint, sort_order),
		    is_active = COALESCE($5::bool, is_active),
		    muk_id = CASE WHEN $6::text IS NULL THEN muk_id ELSE NULLIF($6::text, '') END
		WHERE id = $1
		RETURNING id
	`, patch.ID, patch.Code, patch.Name, patch.SortOrder, patch.IsActive, patch.MukID).Scan(&id); err != nil {
		return domain.AssessmentMethod{}, mapError(err)
	}
	if patch.InstrumentIDs != nil {
		if err := r.syncMethodInstruments(ctx, db, patch.ID, *patch.InstrumentIDs); err != nil {
			return domain.AssessmentMethod{}, err
		}
	}
	return r.FindMethodByID(ctx, patch.ID)
}

func (r *Repository) DeleteMethod(ctx context.Context, id string) error {
	db := database.GetExecutor(ctx, r.pool)
	tag, err := db.Exec(ctx, `DELETE FROM assessment_methods WHERE id = $1`, id)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return domain.ErrInUse
		}
		return mapError(err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

// syncMethodInstruments menggantikan keterkaitan instrumen sebuah metode.
func (r *Repository) syncMethodInstruments(ctx context.Context, db database.DBTX, methodID string, instrumentIDs []string) error {
	if _, err := db.Exec(ctx, `
		DELETE FROM assessment_method_instruments WHERE assessment_method_id = $1
	`, methodID); err != nil {
		return mapError(err)
	}
	for i, instrumentID := range instrumentIDs {
		if _, err := db.Exec(ctx, `
			INSERT INTO assessment_method_instruments (assessment_method_id, instrument_id, sort_order)
			VALUES ($1, $2, $3)
		`, methodID, instrumentID, i); err != nil {
			return mapError(err)
		}
	}
	return nil
}

func (r *Repository) loadMethodInstrumentIDs(ctx context.Context, db database.DBTX, ids []string) (map[string][]string, error) {
	result := make(map[string][]string, len(ids))
	if len(ids) == 0 {
		return result, nil
	}
	rows, err := db.Query(ctx, `
		SELECT assessment_method_id, instrument_id
		FROM assessment_method_instruments
		WHERE assessment_method_id = ANY($1::varchar[])
		ORDER BY sort_order, instrument_id
	`, ids)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	for rows.Next() {
		var methodID, instrumentID string
		if err := rows.Scan(&methodID, &instrumentID); err != nil {
			return nil, mapError(err)
		}
		result[methodID] = append(result[methodID], instrumentID)
	}
	return result, mapError(rows.Err())
}

// --- Master MUK (Materi Uji Kompetensi) ---

const mukColumns = `id, code, is_active, created_at, updated_at`

func (r *Repository) ListMUKs(ctx context.Context, params domain.MUKListParams) (domain.MUKListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT `+mukColumns+`, COUNT(*) OVER() AS total_count
		FROM muk
		WHERE (NOT $1::bool OR is_active)
		ORDER BY code
		LIMIT NULLIF($2, 0) OFFSET $3
	`, params.ActiveOnly, params.Limit, params.Offset)
	if err != nil {
		return domain.MUKListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.MUK, 0)
	total := 0
	for rows.Next() {
		var m domain.MUK
		if err := rows.Scan(&m.ID, &m.Code, &m.IsActive, &m.CreatedAt, &m.UpdatedAt, &total); err != nil {
			return domain.MUKListResult{}, mapError(err)
		}
		items = append(items, m)
	}
	if err := rows.Err(); err != nil {
		return domain.MUKListResult{}, mapError(err)
	}
	if len(items) == 0 && params.Offset > 0 {
		if err := db.QueryRow(ctx, `
			SELECT COUNT(*) FROM muk WHERE (NOT $1::bool OR is_active)
		`, params.ActiveOnly).Scan(&total); err != nil {
			return domain.MUKListResult{}, mapError(err)
		}
	}
	return domain.MUKListResult{Items: items, Total: total}, nil
}

func (r *Repository) FindMUKByID(ctx context.Context, id string) (domain.MUK, error) {
	db := database.GetExecutor(ctx, r.pool)
	var m domain.MUK
	err := db.QueryRow(ctx, `
		SELECT `+mukColumns+` FROM muk WHERE id = $1
	`, id).Scan(&m.ID, &m.Code, &m.IsActive, &m.CreatedAt, &m.UpdatedAt)
	if err != nil {
		return domain.MUK{}, mapError(err)
	}
	return m, nil
}

func (r *Repository) CreateMUK(ctx context.Context, muk domain.MUK) (domain.MUK, error) {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `
		INSERT INTO muk (id, code, is_active)
		VALUES ($1, $2, $3)
	`, muk.ID, muk.Code, muk.IsActive); err != nil {
		return domain.MUK{}, mapMUKError(err)
	}
	return r.FindMUKByID(ctx, muk.ID)
}

func (r *Repository) PatchMUK(ctx context.Context, patch domain.MUKPatch) (domain.MUK, error) {
	db := database.GetExecutor(ctx, r.pool)
	var id string
	if err := db.QueryRow(ctx, `
		UPDATE muk
		SET code = COALESCE($2::varchar, code),
		    is_active = COALESCE($3::bool, is_active)
		WHERE id = $1
		RETURNING id
	`, patch.ID, patch.Code, patch.IsActive).Scan(&id); err != nil {
		return domain.MUK{}, mapMUKError(err)
	}
	return r.FindMUKByID(ctx, patch.ID)
}

func (r *Repository) DeleteMUK(ctx context.Context, id string) error {
	db := database.GetExecutor(ctx, r.pool)
	tag, err := db.Exec(ctx, `DELETE FROM muk WHERE id = $1`, id)
	if err != nil {
		return mapError(err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

// mapMUKError memetakan pelanggaran unique index parsial uq_muk_single_active
// (mengaktifkan MUK saat sudah ada MUK aktif lain) ke ErrMUKAlreadyActive;
// sisanya jatuh ke mapError (mis. kode MUK duplikat -> ErrConflict).
func mapMUKError(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.ConstraintName == "uq_muk_single_active" {
		return domain.ErrMUKAlreadyActive
	}
	return mapError(err)
}

// --- Pemetaan default unit kompetensi -> metode asesmen (Admin LSP) ---

func (r *Repository) ListUnitMethods(ctx context.Context, schemaID, potentialID, tukTypeID string) ([]domain.CompetencyUnitMethod, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT m.competency_unit_id, m.assessment_method_id, m.sort_order
		FROM competency_unit_assessment_methods m
		JOIN competency_units u ON u.id = m.competency_unit_id
		WHERE u.certification_schema_id = $1
		  AND m.asesi_potential_id = $2
		  AND m.tuk_type_id = $3
		ORDER BY u.sort_order, u.code, m.sort_order, m.assessment_method_id
	`, schemaID, potentialID, tukTypeID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	items := make([]domain.CompetencyUnitMethod, 0)
	for rows.Next() {
		var m domain.CompetencyUnitMethod
		if err := rows.Scan(&m.CompetencyUnitID, &m.AssessmentMethodID, &m.SortOrder); err != nil {
			return nil, mapError(err)
		}
		items = append(items, m)
	}
	return items, mapError(rows.Err())
}

func (r *Repository) ReplaceUnitMethods(ctx context.Context, schemaID, potentialID, tukTypeID string, mappings []domain.CompetencyUnitMethod) error {
	db := database.GetExecutor(ctx, r.pool)
	// Hapus pemetaan unit pada skema + kombinasi (potensi, jenis TUK) ini, lalu
	// tulis ulang (set-semantik).
	if _, err := db.Exec(ctx, `
		DELETE FROM competency_unit_assessment_methods
		WHERE asesi_potential_id = $2 AND tuk_type_id = $3
		  AND competency_unit_id IN (SELECT id FROM competency_units WHERE certification_schema_id = $1)
	`, schemaID, potentialID, tukTypeID); err != nil {
		return mapError(err)
	}
	for _, m := range mappings {
		if _, err := db.Exec(ctx, `
			INSERT INTO competency_unit_assessment_methods (competency_unit_id, assessment_method_id, asesi_potential_id, tuk_type_id, sort_order)
			VALUES ($1, $2, $3, $4, $5)
			ON CONFLICT (competency_unit_id, assessment_method_id, asesi_potential_id, tuk_type_id) DO NOTHING
		`, m.CompetencyUnitID, m.AssessmentMethodID, potentialID, tukTypeID, m.SortOrder); err != nil {
			return mapError(err)
		}
	}
	return nil
}

// --- Master komponen umpan balik asesi (FR.AK.03) ---

const feedbackComponentColumns = `id, code, component, sort_order, is_active, created_at, updated_at`

func (r *Repository) ListFeedbackComponents(ctx context.Context, params domain.FeedbackComponentListParams) (domain.FeedbackComponentListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT `+feedbackComponentColumns+`, COUNT(*) OVER() AS total_count
		FROM asesi_feedbacks
		WHERE (NOT $1::bool OR is_active)
		ORDER BY created_at
		LIMIT NULLIF($2, 0) OFFSET $3
	`, params.ActiveOnly, params.Limit, params.Offset)
	if err != nil {
		return domain.FeedbackComponentListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.FeedbackComponent, 0)
	total := 0
	for rows.Next() {
		var m domain.FeedbackComponent
		if err := rows.Scan(&m.ID, &m.Code, &m.Component, &m.SortOrder, &m.IsActive,
			&m.CreatedAt, &m.UpdatedAt, &total); err != nil {
			return domain.FeedbackComponentListResult{}, mapError(err)
		}
		items = append(items, m)
	}
	if err := rows.Err(); err != nil {
		return domain.FeedbackComponentListResult{}, mapError(err)
	}
	if len(items) == 0 && params.Offset > 0 {
		if err := db.QueryRow(ctx, `
			SELECT COUNT(*) FROM asesi_feedbacks WHERE (NOT $1::bool OR is_active)
		`, params.ActiveOnly).Scan(&total); err != nil {
			return domain.FeedbackComponentListResult{}, mapError(err)
		}
	}
	return domain.FeedbackComponentListResult{Items: items, Total: total}, nil
}

func (r *Repository) FindFeedbackComponentByID(ctx context.Context, id string) (domain.FeedbackComponent, error) {
	db := database.GetExecutor(ctx, r.pool)
	var m domain.FeedbackComponent
	err := db.QueryRow(ctx, `
		SELECT `+feedbackComponentColumns+` FROM asesi_feedbacks WHERE id = $1
	`, id).Scan(&m.ID, &m.Code, &m.Component, &m.SortOrder, &m.IsActive, &m.CreatedAt, &m.UpdatedAt)
	if err != nil {
		return domain.FeedbackComponent{}, mapError(err)
	}
	return m, nil
}

func (r *Repository) CreateFeedbackComponent(ctx context.Context, component domain.FeedbackComponent) (domain.FeedbackComponent, error) {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `
		INSERT INTO asesi_feedbacks (id, code, component, sort_order, is_active)
		VALUES ($1, $2, $3, $4, $5)
	`, component.ID, component.Code, component.Component, component.SortOrder, component.IsActive); err != nil {
		return domain.FeedbackComponent{}, mapError(err)
	}
	return r.FindFeedbackComponentByID(ctx, component.ID)
}

func (r *Repository) PatchFeedbackComponent(ctx context.Context, patch domain.FeedbackComponentPatch) (domain.FeedbackComponent, error) {
	db := database.GetExecutor(ctx, r.pool)
	var id string
	if err := db.QueryRow(ctx, `
		UPDATE asesi_feedbacks
		SET code = COALESCE($2::varchar, code),
		    component = COALESCE($3::text, component),
		    sort_order = COALESCE($4::smallint, sort_order),
		    is_active = COALESCE($5::bool, is_active)
		WHERE id = $1
		RETURNING id
	`, patch.ID, patch.Code, patch.Component, patch.SortOrder, patch.IsActive).Scan(&id); err != nil {
		return domain.FeedbackComponent{}, mapError(err)
	}
	return r.FindFeedbackComponentByID(ctx, patch.ID)
}

func (r *Repository) DeleteFeedbackComponent(ctx context.Context, id string) error {
	db := database.GetExecutor(ctx, r.pool)
	tag, err := db.Exec(ctx, `DELETE FROM asesi_feedbacks WHERE id = $1`, id)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return domain.ErrInUse
		}
		return mapError(err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

// --- Form umpan balik asesi (FR.AK.03) ---

const feedbackApplicationColumns = `id, application_id, other_notes, submitted_at, created_at, updated_at`

func (r *Repository) UpsertFeedbackApplication(ctx context.Context, form domain.AsesiFeedbackApplication) (domain.AsesiFeedbackApplication, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanFeedbackApplication(db.QueryRow(ctx, `
		INSERT INTO asesi_feedbacks_application (id, application_id, other_notes)
		VALUES ($1, $2, $3)
		ON CONFLICT (application_id) DO UPDATE SET other_notes = EXCLUDED.other_notes
		RETURNING `+feedbackApplicationColumns,
		form.ID, form.ApplicationID, form.OtherNotes))
}

func (r *Repository) FindFeedbackApplicationByApplicationID(ctx context.Context, applicationID string) (domain.AsesiFeedbackApplication, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanFeedbackApplication(db.QueryRow(ctx, `
		SELECT `+feedbackApplicationColumns+`
		FROM asesi_feedbacks_application
		WHERE application_id = $1
	`, applicationID))
}

func (r *Repository) ListFeedbackApplications(ctx context.Context, params domain.AsesiFeedbackListParams) (domain.AsesiFeedbackListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	const statusExpr = `(CASE WHEN f.submitted_at IS NOT NULL THEN 'SUBMITTED' ELSE 'DRAFT' END)`
	rows, err := db.Query(ctx, `
		SELECT f.application_id, `+statusExpr+`, COALESCE(p.full_name, ''),
		       COALESCE(cs.name, ''), COALESCE(cs.schema_code, cs.code, ''),
		       f.submitted_at, f.created_at, f.updated_at, COUNT(*) OVER() AS total_count
		FROM asesi_feedbacks_application f
		JOIN certification_applications c ON c.id = f.application_id
		LEFT JOIN asesi_profiles p ON p.user_id = c.user_id
		LEFT JOIN certification_application_data d ON d.application_id = f.application_id
		LEFT JOIN certification_schemas cs ON cs.id = d.certification_schema_id
		WHERE c.deleted_at IS NULL
		  AND ($1::text = '' OR c.user_id = $1::text)
		  AND ($2::text = '' OR `+statusExpr+` = $2::text)
		  AND (NOT $3::bool OR f.submitted_at IS NOT NULL)
		  AND ($4::text = '' OR EXISTS (
		      SELECT 1 FROM asesor_assignments aa
		      WHERE aa.application_id = f.application_id AND aa.asesor_id = $4::text
		        AND aa.status IN ('PENDING', 'ACCEPTED')))
		ORDER BY f.updated_at DESC
		LIMIT $5 OFFSET $6
	`, params.UserID, params.Status, params.ExcludeDraft, params.AsesorID, params.Limit, params.Offset)
	if err != nil {
		return domain.AsesiFeedbackListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.AsesiFeedbackListItem, 0)
	total := 0
	for rows.Next() {
		var item domain.AsesiFeedbackListItem
		if err := rows.Scan(&item.ApplicationID, &item.Status, &item.AsesiName,
			&item.SchemaName, &item.SchemaCode, &item.SubmittedAt,
			&item.CreatedAt, &item.UpdatedAt, &total); err != nil {
			return domain.AsesiFeedbackListResult{}, mapError(err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return domain.AsesiFeedbackListResult{}, mapError(err)
	}
	return domain.AsesiFeedbackListResult{Items: items, Total: total}, nil
}

// ReplaceFeedbackAnswers menyimpan jawaban (set-semantik).
func (r *Repository) ReplaceFeedbackAnswers(ctx context.Context, formID string, answers []domain.AsesiFeedbackAnswer) error {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `
		DELETE FROM asesi_feedback_answers WHERE asesi_feedbacks_application_id = $1
	`, formID); err != nil {
		return mapError(err)
	}
	for _, answer := range answers {
		if _, err := db.Exec(ctx, `
			INSERT INTO asesi_feedback_answers
				(id, asesi_feedbacks_application_id, asesi_feedback_id, result, note)
			VALUES ($1, $2, $3, $4, $5)
		`, answer.ID, formID, answer.ComponentID, answer.Result, answer.Note); err != nil {
			return mapError(err)
		}
	}
	return nil
}

func (r *Repository) ListFeedbackAnswers(ctx context.Context, formID string) ([]domain.AsesiFeedbackAnswer, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT id, asesi_feedbacks_application_id, asesi_feedback_id, result, note
		FROM asesi_feedback_answers
		WHERE asesi_feedbacks_application_id = $1
	`, formID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	items := make([]domain.AsesiFeedbackAnswer, 0)
	for rows.Next() {
		var a domain.AsesiFeedbackAnswer
		if err := rows.Scan(&a.ID, &a.FeedbackApplicationID, &a.ComponentID, &a.Result, &a.Note); err != nil {
			return nil, mapError(err)
		}
		items = append(items, a)
	}
	return items, mapError(rows.Err())
}

func (r *Repository) MarkFeedbackSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE asesi_feedbacks_application SET submitted_at = $2
		WHERE application_id = $1 AND submitted_at IS NULL
	`, applicationID, submittedAt)
	return mapError(err)
}

func scanFeedbackApplication(row pgx.Row) (domain.AsesiFeedbackApplication, error) {
	var f domain.AsesiFeedbackApplication
	if err := row.Scan(&f.ID, &f.ApplicationID, &f.OtherNotes, &f.SubmittedAt, &f.CreatedAt, &f.UpdatedAt); err != nil {
		return domain.AsesiFeedbackApplication{}, mapError(err)
	}
	return f, nil
}

// --- Rekaman asesmen (FR.AK.02) ---

const recordColumns = `id, application_id, is_recommended, follow_up, comment,
	status::text, submitted_at, processed_by, processed_at, created_at, updated_at`

func (r *Repository) UpsertRecord(ctx context.Context, record domain.AssessmentRecord) (domain.AssessmentRecord, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanRecord(db.QueryRow(ctx, `
		INSERT INTO assessment_records (id, application_id, is_recommended, follow_up, comment, status)
		VALUES ($1, $2, $3::boolean, $4, $5, 'DRAFT')
		ON CONFLICT (application_id) DO UPDATE
		SET is_recommended = EXCLUDED.is_recommended,
		    follow_up = EXCLUDED.follow_up,
		    comment = EXCLUDED.comment
		RETURNING `+recordColumns,
		record.ID, record.ApplicationID, record.IsRecommended, record.FollowUp, record.Comment))
}

func (r *Repository) FindRecordByApplicationID(ctx context.Context, applicationID string) (domain.AssessmentRecord, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanRecord(db.QueryRow(ctx, `
		SELECT `+recordColumns+` FROM assessment_records WHERE application_id = $1
	`, applicationID))
}

func (r *Repository) ListRecords(ctx context.Context, params domain.AssessmentRecordListParams) (domain.AssessmentRecordListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	// Sumber daftar adalah permohonan yang sudah masuk pra-asesmen (punya baris
	// pre_assessments), LEFT JOIN rekaman AK.02. Dengan begitu permohonan yang
	// rekamannya belum dibuat tetap tampil (status kosong = "belum diisi").
	rows, err := db.Query(ctx, `
		SELECT pa.application_id, f.is_recommended, COALESCE(f.status::text, ''),
		       COALESCE(p.full_name, ''), COALESCE(cs.name, ''), COALESCE(cs.schema_code, cs.code, ''),
		       f.submitted_at, COALESCE(f.created_at, pa.created_at), COALESCE(f.updated_at, pa.updated_at),
		       COUNT(*) OVER() AS total_count
		FROM pre_assessments pa
		JOIN certification_applications c ON c.id = pa.application_id
		LEFT JOIN assessment_records f ON f.application_id = pa.application_id
		LEFT JOIN asesi_profiles p ON p.user_id = c.user_id
		LEFT JOIN certification_application_data d ON d.application_id = pa.application_id
		LEFT JOIN certification_schemas cs ON cs.id = d.certification_schema_id
		WHERE c.deleted_at IS NULL
		  AND pa.status::text = 'VALIDATED'
		  AND ($1::text = '' OR c.user_id = $1::text)
		  AND ($2::text = '' OR f.status::text = $2::text)
		  AND (NOT $3::bool OR f.status IS NOT NULL)
		  AND ($4::text = '' OR EXISTS (
		      SELECT 1 FROM asesor_assignments aa
		      WHERE aa.application_id = pa.application_id AND aa.asesor_id = $4::text
		        AND aa.status IN ('PENDING', 'ACCEPTED')))
		ORDER BY COALESCE(f.updated_at, pa.updated_at) DESC
		LIMIT $5 OFFSET $6
	`, params.UserID, params.Status, params.ExcludeDraft, params.AsesorID, params.Limit, params.Offset)
	if err != nil {
		return domain.AssessmentRecordListResult{}, mapError(err)
	}
	defer rows.Close()

	items := make([]domain.AssessmentRecordListItem, 0)
	total := 0
	for rows.Next() {
		var item domain.AssessmentRecordListItem
		var status string
		var isRecommended *bool
		if err := rows.Scan(&item.ApplicationID, &isRecommended, &status, &item.AsesiName,
			&item.SchemaName, &item.SchemaCode, &item.SubmittedAt,
			&item.CreatedAt, &item.UpdatedAt, &total); err != nil {
			return domain.AssessmentRecordListResult{}, mapError(err)
		}
		item.Status = domain.FormStatus(status)
		item.IsRecommended = isRecommended
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return domain.AssessmentRecordListResult{}, mapError(err)
	}
	return domain.AssessmentRecordListResult{Items: items, Total: total}, nil
}

func (r *Repository) ReplaceRecordEvidences(ctx context.Context, recordID string, evidences []domain.AssessmentRecordEvidence) error {
	db := database.GetExecutor(ctx, r.pool)
	if _, err := db.Exec(ctx, `DELETE FROM assessment_record_evidences WHERE assessment_record_id = $1`, recordID); err != nil {
		return mapError(err)
	}
	for _, e := range evidences {
		if _, err := db.Exec(ctx, `
			INSERT INTO assessment_record_evidences
				(id, assessment_record_id, competency_unit_id, assessment_method_id)
			VALUES ($1, $2, $3, $4)
			ON CONFLICT (assessment_record_id, competency_unit_id, assessment_method_id) DO NOTHING
		`, e.ID, recordID, e.CompetencyUnitID, e.AssessmentMethodID); err != nil {
			return mapError(err)
		}
	}
	return nil
}

func (r *Repository) ListRecordEvidences(ctx context.Context, recordID string) ([]domain.AssessmentRecordEvidence, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, `
		SELECT id, assessment_record_id, competency_unit_id, assessment_method_id
		FROM assessment_record_evidences
		WHERE assessment_record_id = $1
	`, recordID)
	if err != nil {
		return nil, mapError(err)
	}
	defer rows.Close()
	items := make([]domain.AssessmentRecordEvidence, 0)
	for rows.Next() {
		var e domain.AssessmentRecordEvidence
		if err := rows.Scan(&e.ID, &e.AssessmentRecordID, &e.CompetencyUnitID, &e.AssessmentMethodID); err != nil {
			return nil, mapError(err)
		}
		items = append(items, e)
	}
	return items, mapError(rows.Err())
}

func (r *Repository) MarkRecordSubmitted(ctx context.Context, applicationID string, submittedAt time.Time) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE assessment_records SET submitted_at = $2
		WHERE application_id = $1 AND status = 'DRAFT'
	`, applicationID, submittedAt)
	return mapError(err)
}

func (r *Repository) MarkRecordAccepted(ctx context.Context, applicationID, processedBy string) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE assessment_records
		SET status = 'ACCEPTED', processed_by = NULLIF($2, ''), processed_at = now()
		WHERE application_id = $1 AND status = 'DRAFT'
	`, applicationID, processedBy)
	return mapError(err)
}

func (r *Repository) EnsureFeedbackApplication(ctx context.Context, id, applicationID string) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		INSERT INTO asesi_feedbacks_application (id, application_id)
		VALUES ($1, $2)
		ON CONFLICT (application_id) DO NOTHING
	`, id, applicationID)
	return mapError(err)
}

func (r *Repository) EnsureAppeal(ctx context.Context, id, applicationID, code string) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		INSERT INTO assessment_appeals (id, application_id, code)
		VALUES ($1, $2, $3)
		ON CONFLICT (application_id) DO NOTHING
	`, id, applicationID, code)
	return mapError(err)
}

func scanRecord(row pgx.Row) (domain.AssessmentRecord, error) {
	var rec domain.AssessmentRecord
	var status string
	var isRecommended *bool
	if err := row.Scan(&rec.ID, &rec.ApplicationID, &isRecommended, &rec.FollowUp, &rec.Comment,
		&status, &rec.SubmittedAt, &rec.ProcessedBy, &rec.ProcessedAt, &rec.CreatedAt, &rec.UpdatedAt); err != nil {
		return domain.AssessmentRecord{}, mapError(err)
	}
	rec.Status = domain.FormStatus(status)
	rec.IsRecommended = isRecommended
	return rec, nil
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

func (r *Repository) FindSignatureByTokenHash(ctx context.Context, tokenHash string) (domain.Signature, error) {
	db := database.GetExecutor(ctx, r.pool)
	return scanSignature(db.QueryRow(ctx, `
		SELECT `+signatureColumns+`
		FROM form_signatures
		WHERE token_hash = $1
	`, tokenHash))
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

func (r *Repository) HasPendingSignature(ctx context.Context, applicationID, entity string) (bool, error) {
	db := database.GetExecutor(ctx, r.pool)
	var exists bool
	err := db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM form_signatures
			WHERE application_id = $1 AND entity = $2 AND status = 'menunggu' AND expires_at > now()
		)
	`, applicationID, entity).Scan(&exists)
	if err != nil {
		return false, mapError(err)
	}
	return exists, nil
}

func (r *Repository) CountUsedSignatures(ctx context.Context, applicationID, entity string) (int, error) {
	db := database.GetExecutor(ctx, r.pool)
	var count int
	err := db.QueryRow(ctx, `
		SELECT COUNT(*) FROM form_signatures
		WHERE application_id = $1 AND entity = $2 AND status = 'dipakai'
	`, applicationID, entity).Scan(&count)
	if err != nil {
		return 0, mapError(err)
	}
	return count, nil
}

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

// SyncPreAssessmentAccepted menandai pre_assessments ACCEPTED bila setiap step
// approval (PreAssessmentApprovalEntities) sudah ditandatangani kedua pihak
// (asesi & asesor). Keputusan validasi sebelumnya dibersihkan agar peninjauan
// ulang (mis. setelah ditolak & direvisi) dimulai dari keadaan bersih. Idempoten.
func (r *Repository) SyncPreAssessmentAccepted(ctx context.Context, applicationID string) (bool, error) {
	db := database.GetExecutor(ctx, r.pool)
	entities := domain.PreAssessmentApprovalEntities
	if _, err := db.Exec(ctx, `
		UPDATE pre_assessments
		SET status = 'ACCEPTED',
		    validated_by = NULL,
		    validated_at = NULL,
		    validation_note = NULL
		WHERE application_id = $1
		  AND status <> 'ACCEPTED'
		  AND (
		      SELECT COUNT(*) FROM (
		          SELECT 1 FROM form_signatures
		          WHERE application_id = $1
		            AND status = 'dipakai'
		            AND entity::text = ANY($2::text[])
		            AND role IN ('asesi', 'asesor')
		          GROUP BY entity, role
		      ) pairs
		  ) = $3
	`, applicationID, entities, len(entities)*2); err != nil {
		return false, mapError(err)
	}

	var status string
	err := db.QueryRow(ctx, `SELECT status::text FROM pre_assessments WHERE application_id = $1`, applicationID).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, mapError(err)
	}
	return status == string(domain.StatusAccepted), nil
}

// --- scan helpers ---

func scanAgreement(row pgx.Row) (domain.AssessmentAgreement, error) {
	var a domain.AssessmentAgreement
	var status string
	if err := row.Scan(&a.ID, &a.ApplicationID, &a.Code,
		&a.ImplementationDate, &a.ImplementationTime,
		&a.Statements, &status, &a.SubmittedAt, &a.ProcessedBy, &a.ProcessedAt,
		&a.CreatedAt, &a.UpdatedAt); err != nil {
		return domain.AssessmentAgreement{}, mapError(err)
	}
	a.Status = domain.FormStatus(status)
	return a, nil
}

func scanApplication(row pgx.Row) (domain.ReasonableAdjustmentApplication, error) {
	var a domain.ReasonableAdjustmentApplication
	var status string
	if err := row.Scan(&a.ID, &a.ApplicationID, &a.Code, &a.HasLimitation, &a.Note, &a.Answers,
		&a.IndustryStandardReference, &a.SOPReference, &a.TechnicalRegulationReference,
		&status, &a.SubmittedAt, &a.ProcessedBy, &a.ProcessedAt, &a.CreatedAt, &a.UpdatedAt); err != nil {
		return domain.ReasonableAdjustmentApplication{}, mapError(err)
	}
	a.Status = domain.FormStatus(status)
	return a, nil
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
