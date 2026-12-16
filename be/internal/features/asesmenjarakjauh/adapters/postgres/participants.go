package postgres

import (
	"context"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"
	"lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
)

// participantsCTE mengagregasi job per peserta (akun asesi). Satu baris = satu
// akun, bukan satu video: asesor menilai kandidat, dan satu kandidat boleh
// mengunggah beberapa seri. Permohonan yang dipakai adalah milik unggahan
// terbaru, karena kandidat bisa punya lebih dari satu permohonan.
//
// Scope ditegakkan di dalam CTE: agregasi terjadi pada job yang boleh dilihat
// pemanggil. Tanpa ini satu asesor melihat hitungan video seluruh peserta,
// sedangkan daftar job-nya kosong — data asesi lain bocor lewat angka agregat.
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
		FROM remote_assessment_jobs j
		%SCOPE%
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

// scopeClauseCTE menyisipkan filter wewenang ke dalam agregasi peserta.
// Pemanggil menyediakan nomor placeholder untuk id pemilik; scope kosong
// menghasilkan klausa yang selalu salah (gagal-tertutup).
func scopeClauseCTE(s domain.JobScope, param string) string {
	switch {
	case s.All:
		return ""
	case s.AsesiUserID != "":
		return " WHERE j.user_id = " + param
	case s.AsesorID != "":
		return " WHERE EXISTS (SELECT 1 FROM asesor_assignments aa" +
			" WHERE aa.application_id = j.application_id" +
			" AND aa.status IN ('PENDING', 'ACCEPTED')" +
			" AND aa.asesor_id = " + param + ")"
	}
	return " WHERE FALSE"
}

func (r *Repository) ListParticipants(ctx context.Context, params domain.ParticipantListParams) (domain.ParticipantListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	scopeArgs := []any{}
	if !params.Scope.All {
		if params.Scope.AsesiUserID != "" {
			scopeArgs = append(scopeArgs, params.Scope.AsesiUserID)
		} else if params.Scope.AsesorID != "" {
			scopeArgs = append(scopeArgs, params.Scope.AsesorID)
		}
	}
	scopeParam := ""
	if len(scopeArgs) > 0 {
		scopeParam = "$1"
	}
	searchParam := "$" + itoa(len(scopeArgs)+1)
	limitParam := "$" + itoa(len(scopeArgs)+2)
	offsetParam := "$" + itoa(len(scopeArgs)+3)
	cte := strings.Replace(participantsCTE, "%SCOPE%", scopeClauseCTE(params.Scope, scopeParam), 1)
	args := append(scopeArgs, params.Search, params.Limit, params.Offset)
	rows, err := db.Query(ctx, cte+participantSelect+`, COUNT(*) OVER() AS total_count`+
		participantFrom+`
		WHERE (`+searchParam+`::text = ''
		       OR COALESCE(p.full_name, '') ILIKE `+searchParam+`
		       OR COALESCE(c.code, '') ILIKE `+searchParam+`
		       OR COALESCE(u.nomor_registrasi, '') ILIKE `+searchParam+`)
		ORDER BY a.latest_upload_at DESC
		LIMIT `+limitParam+` OFFSET `+offsetParam,
		args...)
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

// GetParticipant mengambil satu peserta. `scope` membatasi agregasi ke job yang
// boleh dilihat pemanggil: tanpa ini seorang asesor membaca hitungan seluruh
// seri peserta (video_count/done_count) walau hanya satu seri yang ditugaskan.
func (r *Repository) GetParticipant(ctx context.Context, userID string, scope domain.JobScope) (domain.Participant, error) {
	db := database.GetExecutor(ctx, r.pool)
	scopeArgs := []any{}
	if !scope.All {
		if scope.AsesiUserID != "" {
			scopeArgs = append(scopeArgs, scope.AsesiUserID)
		} else if scope.AsesorID != "" {
			scopeArgs = append(scopeArgs, scope.AsesorID)
		}
	}
	scopeParam := ""
	if len(scopeArgs) > 0 {
		scopeParam = "$1"
	}
	cte := strings.Replace(participantsCTE, "%SCOPE%", scopeClauseCTE(scope, scopeParam), 1)
	args := append(scopeArgs, userID)
	var s participantScan
	err := db.QueryRow(ctx, cte+participantSelect+participantFrom+
		` WHERE a.user_id = $`+itoa(len(args)), args...).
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
