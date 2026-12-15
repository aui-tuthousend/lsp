package postgres

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
)

// participantsCTE mengagregasi job per peserta (akun asesi). Satu baris = satu
// akun, bukan satu video: asesor menilai kandidat, dan satu kandidat boleh
// mengunggah beberapa seri. Permohonan yang dipakai adalah milik unggahan
// terbaru, karena kandidat bisa punya lebih dari satu permohonan.
const participantsCTE = `
	WITH agg AS (
		SELECT user_id,
		       MAX(created_at) AS latest_upload_at,
		       COUNT(*) AS video_count,
		       COUNT(*) FILTER (WHERE status = 'DONE') AS done_count,
		       COUNT(*) FILTER (WHERE status = 'PROCESSING') AS processing_count,
		       COUNT(*) FILTER (WHERE status = 'PENDING') AS pending_count,
		       COUNT(*) FILTER (WHERE status = 'FAILED') AS failed_count,
		       array_agg(DISTINCT declared_series ORDER BY declared_series) AS series,
		       (array_agg(application_id ORDER BY created_at DESC))[1] AS application_id
		FROM remote_assessment_jobs
		GROUP BY user_id
	)`

// participantSelect adalah proyeksi kanonik satu peserta, dipakai list maupun
// detail agar keduanya tidak pernah berbeda bentuk.
const participantSelect = `
	SELECT a.user_id, COALESCE(p.full_name, ''), COALESCE(u.nomor_registrasi, ''),
	       a.application_id, COALESCE(c.code, ''), COALESCE(cs.name, ''),
	       a.series, a.video_count, a.done_count, a.processing_count, a.pending_count,
	       a.failed_count, a.latest_upload_at`

const participantFrom = `
	FROM agg a
	LEFT JOIN users u ON u.id = a.user_id
	LEFT JOIN asesi_profiles p ON p.user_id = a.user_id
	LEFT JOIN certification_applications c ON c.id = a.application_id
	LEFT JOIN certification_application_data d ON d.application_id = a.application_id
	LEFT JOIN certification_schemas cs ON cs.id = d.certification_schema_id `

type participantScan struct {
	p       domain.Participant
	pending int
}

func (s *participantScan) dest() []any {
	return []any{&s.p.UserID, &s.p.AsesiName, &s.p.NomorRegistrasi,
		&s.p.ApplicationID, &s.p.ApplicationCode, &s.p.SchemaName,
		&s.p.Series, &s.p.VideoCount, &s.p.DoneCount, &s.p.ProcessingCount,
		&s.pending, &s.p.FailedCount, &s.p.LatestUploadAt}
}

func (r *Repository) ListParticipants(ctx context.Context, params domain.ParticipantListParams) (domain.ParticipantListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	rows, err := db.Query(ctx, participantsCTE+participantSelect+`, COUNT(*) OVER() AS total_count`+
		participantFrom+`
		WHERE ($1::text = ''
		       OR COALESCE(p.full_name, '') ILIKE $1
		       OR COALESCE(c.code, '') ILIKE $1
		       OR COALESCE(u.nomor_registrasi, '') ILIKE $1)
		ORDER BY a.latest_upload_at DESC
		LIMIT $2 OFFSET $3`,
		params.Search, params.Limit, params.Offset)
	if err != nil {
		return domain.ParticipantListResult{}, mapPgErr(err)
	}
	defer rows.Close()

	items := make([]domain.Participant, 0, params.Limit)
	total := 0
	for rows.Next() {
		var s participantScan
		var t int
		dest := append(s.dest(), &t)
		if err := rows.Scan(dest...); err != nil {
			return domain.ParticipantListResult{}, mapPgErr(err)
		}
		total = t
		items = append(items, s.p)
	}
	if err := rows.Err(); err != nil {
		return domain.ParticipantListResult{}, mapPgErr(err)
	}
	return domain.ParticipantListResult{Items: items, Total: total}, nil
}

func (r *Repository) GetParticipant(ctx context.Context, userID string) (domain.Participant, error) {
	db := database.GetExecutor(ctx, r.pool)
	var s participantScan
	err := db.QueryRow(ctx, participantsCTE+participantSelect+participantFrom+` WHERE a.user_id = $1`, userID).
		Scan(s.dest()...)
	if err != nil {
		// mapPgErr memetakan ErrNoRows ke ErrJobNotFound; untuk peserta itu
		// menyesatkan (404 job vs 404 peserta berbeda arti di UI).
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.Participant{}, domain.ErrParticipantNotFound
		}
		return domain.Participant{}, mapPgErr(err)
	}
	return s.p, nil
}
