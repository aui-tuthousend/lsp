package postgres

import (
	"encoding/json"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"lsp/internal/features/asesmenjarakjauh/domain"
)

// Repository adalah implementasi domain.Repository untuk Postgres.
type Repository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// mapPgErr menerjemahkan error teknis Postgres menjadi sentinel error domain,
// sesuai coding standard §5 (jangan bocorkan *pgconn.PgError ke layer atas).
func mapPgErr(err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrJobNotFound
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23505": // unique violation
			return domain.ErrConflict
		case "23503": // foreign key violation
			return domain.ErrConflict
		case "23514": // check violation
			return domain.ErrInvalidSegmentation
		}
	}
	return err
}

// jobColumns adalah kolom kanonik tabel job, dipakai konsisten oleh semua query.
const jobColumns = `id, application_id, user_id, object_key, declared_series,
	segmentation_mode, batas_object_key, status, declaration_status, dominant_label,
	segmentation_status, error_message, assessment_status, assessment_error,
	video_duration_s, fps, created_at, updated_at,
	processing_started_at, completed_at`

// jobReadColumns menambahkan identitas kandidat pada query baca (list/detail).
// Kolom identitas berasal dari join, bukan kolom tabel job; semua LEFT JOIN +
// COALESCE supaya job tanpa profil asesi tetap muncul dengan nama kosong
// ketimbang hilang dari daftar.
//
// Kolom terakhir adalah asesor penugasan aktif (asesor_assignments), dipakai
// untuk menegakkan scope asesor tanpa query kedua per baris.
const jobReadColumns = `j.id, j.application_id, j.user_id, j.object_key, j.declared_series,
	j.segmentation_mode, j.batas_object_key, j.status, j.declaration_status, j.dominant_label,
	j.segmentation_status, j.error_message, j.assessment_status, j.assessment_error,
	j.video_duration_s, j.fps, j.created_at, j.updated_at,
	j.processing_started_at, j.completed_at,
	COALESCE(p.full_name, ''), COALESCE(c.code, ''), COALESCE(cs.name, ''), COALESCE(u.nomor_registrasi, ''),
	aa.asesor_id`

// jobReadFrom adalah FROM yang menyertakan join identitas kandidat. Alias `j`
// dipakai jobReadColumns; jangan ubah salah satu tanpa yang lain.
//
// unique index uq_asesor_assignments_active menjamin paling banyak satu
// penugasan aktif per permohonan, jadi LEFT JOIN ini tidak menggandakan baris.
const jobReadFrom = ` FROM remote_assessment_jobs j
	LEFT JOIN certification_applications c ON c.id = j.application_id
	LEFT JOIN asesi_profiles p ON p.user_id = j.user_id
	LEFT JOIN certification_application_data d ON d.application_id = j.application_id
	LEFT JOIN certification_schemas cs ON cs.id = d.certification_schema_id
	LEFT JOIN users u ON u.id = j.user_id
	LEFT JOIN asesor_assignments aa ON aa.application_id = j.application_id
		AND aa.status IN ('PENDING', 'ACCEPTED') `

// scanJob memindai satu baris job dengan urutan kolom jobColumns.
func scanJob(row pgx.Row) (domain.Job, error) {
	var j domain.Job
	err := row.Scan(&j.ID, &j.ApplicationID, &j.UserID, &j.ObjectKey, &j.DeclaredSeries,
		&j.SegmentationMode, &j.BatasObjectKey, &j.Status, &j.DeclarationStatus, &j.DominantLabel,
		&j.SegmentationStatus, &j.ErrorMessage, &j.AssessmentStatus, &j.AssessmentError,
		&j.VideoDurationS, &j.FPS, &j.CreatedAt,
		&j.UpdatedAt, &j.ProcessingStartedAt, &j.CompletedAt)
	return j, err
}

// scanJobRead memindai job beserta identitas kandidat (urutan jobReadColumns),
// diikuti kolom tambahan apa pun yang diberikan pemanggil (mis. total_count).
func scanJobRead(row pgx.Row, extra ...any) (domain.Job, error) {
	var j domain.Job
	dest := []any{&j.ID, &j.ApplicationID, &j.UserID, &j.ObjectKey, &j.DeclaredSeries,
		&j.SegmentationMode, &j.BatasObjectKey, &j.Status, &j.DeclarationStatus, &j.DominantLabel,
		&j.SegmentationStatus, &j.ErrorMessage, &j.AssessmentStatus, &j.AssessmentError,
		&j.VideoDurationS, &j.FPS, &j.CreatedAt,
		&j.UpdatedAt, &j.ProcessingStartedAt, &j.CompletedAt,
		&j.AsesiName, &j.ApplicationCode, &j.SchemaName, &j.NomorRegistrasi, &j.AsesorID}
	dest = append(dest, extra...)
	err := row.Scan(dest...)
	// Kategori selalu dihitung dari seri saat baca, bukan disimpan: kalau
	// disimpan, baris lama akan tetap berlabel kategori usang setelah pemetaan
	// berubah.
	j.Category = domain.CategoryFromSeries(j.DeclaredSeries)
	return j, err
}

// movementColumns adalah kolom kanonik tabel movement.
const movementColumns = `id, job_id, idx, movement_id, kind, start_frame, end_frame, start_s, end_s,
	boundary_source, boundary_confidence, boundary_note, observability, edge_margin_f,
	verified_by, verified_at, technical_score, indicator_scores, scored_by, scored_at,
	created_at, updated_at`

func scanMovement(row pgx.Row) (domain.Movement, error) {
	var m domain.Movement
	var indicatorScores []byte
	err := row.Scan(&m.ID, &m.JobID, &m.Idx, &m.MovementID, &m.Kind, &m.StartFrame, &m.EndFrame,
		&m.StartS, &m.EndS, &m.BoundarySource, &m.BoundaryConfidence, &m.BoundaryNote,
		&m.Observability, &m.EdgeMarginF, &m.VerifiedBy, &m.VerifiedAt, &m.TechnicalScore,
		&indicatorScores, &m.ScoredBy, &m.ScoredAt, &m.CreatedAt, &m.UpdatedAt)
	if err == nil && indicatorScores != nil {
		_ = json.Unmarshal(indicatorScores, &m.IndicatorScores)
	}
	return m, err
}

// placeholders menghasilkan "$1, $2, ..." untuk n argumen mulai dari offset.
func placeholders(n, offset int) string {
	var b strings.Builder
	for i := 0; i < n; i++ {
		if i > 0 {
			b.WriteString(", ")
		}
		b.WriteString("$")
		b.WriteString(itoa(offset + i))
	}
	return b.String()
}

func itoa(v int) string {
	if v == 0 {
		return "0"
	}
	var buf [8]byte
	i := len(buf)
	for v > 0 {
		i--
		buf[i] = byte('0' + v%10)
		v /= 10
	}
	return string(buf[i:])
}
