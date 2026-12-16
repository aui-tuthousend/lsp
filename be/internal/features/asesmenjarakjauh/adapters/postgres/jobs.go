package postgres

import (
	"context"

	"lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/database"
	"lsp/internal/platform/id"
)

// --- Job ---

func (r *Repository) CreateJob(ctx context.Context, job domain.Job) (domain.Job, error) {
	db := database.GetExecutor(ctx, r.pool)
	if job.ID == "" {
		job.ID = id.New()
	}
	_, err := db.Exec(ctx, `
		INSERT INTO remote_assessment_jobs
			(id, application_id, user_id, object_key, declared_series,
			 segmentation_mode, batas_object_key, status, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
	`, job.ID, job.ApplicationID, job.UserID, job.ObjectKey, job.DeclaredSeries,
		job.SegmentationMode, job.BatasObjectKey, job.Status, job.CreatedAt, job.UpdatedAt)
	if err != nil {
		return domain.Job{}, mapPgErr(err)
	}
	return job, nil
}

func (r *Repository) GetJob(ctx context.Context, jobID string) (domain.Job, error) {
	db := database.GetExecutor(ctx, r.pool)
	job, err := scanJobRead(db.QueryRow(ctx, `SELECT `+jobReadColumns+jobReadFrom+` WHERE j.id = $1`, jobID))
	if err != nil {
		return domain.Job{}, mapPgErr(err)
	}
	return job, nil
}

func (r *Repository) ListJobs(ctx context.Context, p domain.JobListParams) (domain.JobListResult, error) {
	db := database.GetExecutor(ctx, r.pool)
	where := "WHERE 1=1"
	args := []any{}
	// Scope ditegakkan di WHERE, bukan hanya di handler: daftar job adalah pintu
	// masuk IDOR paling lebar (seluruh peserta dalam satu halaman).
	switch {
	case p.Scope.All:
		// staff: tanpa pembatasan
	case p.Scope.AsesiUserID != "":
		args = append(args, p.Scope.AsesiUserID)
		where += " AND j.user_id = $" + itoa(len(args))
	case p.Scope.AsesorID != "":
		args = append(args, p.Scope.AsesorID)
		where += " AND aa.asesor_id = $" + itoa(len(args))
	default:
		// Scope kosong: gagal-tertutup, jangan pernah mengembalikan seluruh tabel.
		return domain.JobListResult{Items: []domain.Job{}}, nil
	}
	if p.ApplicationID != "" {
		args = append(args, p.ApplicationID)
		where += " AND j.application_id = $" + itoa(len(args))
	}
	if p.Status != "" {
		args = append(args, p.Status)
		where += " AND j.status = $" + itoa(len(args))
	}
	if p.Search != "" {
		args = append(args, "%"+p.Search+"%")
		where += " AND (COALESCE(p.full_name,'') ILIKE $" + itoa(len(args)) +
			" OR COALESCE(c.code,'') ILIKE $" + itoa(len(args)) + ")"
	}
	args = append(args, p.Limit, p.Offset)
	rows, err := db.Query(ctx, `
		SELECT `+jobReadColumns+`, COUNT(*) OVER() AS total_count`+
		jobReadFrom+where+`
		ORDER BY j.created_at DESC
		LIMIT $`+itoa(len(args)-1)+` OFFSET $`+itoa(len(args)),
		args...)
	if err != nil {
		return domain.JobListResult{}, mapPgErr(err)
	}
	defer rows.Close()

	items := make([]domain.Job, 0, p.Limit)
	total := 0
	for rows.Next() {
		var t int
		j, err := scanJobRead(rows, &t)
		if err != nil {
			return domain.JobListResult{}, mapPgErr(err)
		}
		total = t
		items = append(items, j)
	}
	return domain.JobListResult{Items: items, Total: total}, rows.Err()
}

func (r *Repository) UpdateJobStatus(ctx context.Context, jobID string, status domain.JobStatus, errorMsg *string) error {
	db := database.GetExecutor(ctx, r.pool)
	// $2 di-cast eksplisit: nilainya dipakai sebagai enum status dan sebagai
	// pembanding teks di CASE, sehingga Postgres tidak bisa menyimpulkan satu
	// tipe untuk parameter yang sama (SQLSTATE 42P08).
	_, err := db.Exec(ctx, `
		UPDATE remote_assessment_jobs
		SET status = $2::remote_job_status, error_message = $3,
		    processing_started_at = CASE WHEN $2::text = 'PROCESSING' THEN now() ELSE processing_started_at END,
		    completed_at = CASE WHEN $2::text IN ('DONE', 'FAILED') THEN now() ELSE completed_at END
		WHERE id = $1
	`, jobID, string(status), errorMsg)
	return mapPgErr(err)
}

func (r *Repository) UpdateJobResult(ctx context.Context, jobID string, declarationStatus, dominantLabel, segmentationStatus *string, durationS, fps *float64) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE remote_assessment_jobs
		SET declaration_status = $2, dominant_label = $3, segmentation_status = $4,
		    video_duration_s = $5, fps = $6
		WHERE id = $1
	`, jobID, declarationStatus, dominantLabel, segmentationStatus, durationS, fps)
	return mapPgErr(err)
}

// SetJobAssessment mencatat hasil lapisan PENILAIAN secara terpisah dari status
// job dan dari hasil analisis.
//
// Kenapa metode sendiri, bukan menumpang UpdateJobStatus: penolakan penilaian
// bukan kegagalan analisis. Menyimpannya lewat jalur status akan mengundang
// pemanggil berikutnya menulis status=FAILED untuk penolakan rubrik -- bug
// yang justru diperbaiki di sini.
//
// `errMsg` wajib terisi bila status=ditolak (dijaga constraint DB): penolakan
// tanpa alasan tidak bisa ditindaklanjuti.
func (r *Repository) SetJobAssessment(ctx context.Context, jobID, status string, errMsg *string) error {
	db := database.GetExecutor(ctx, r.pool)
	_, err := db.Exec(ctx, `
		UPDATE remote_assessment_jobs
		SET assessment_status = $2, assessment_error = $3, updated_at = now()
		WHERE id = $1
	`, jobID, status, errMsg)
	return mapPgErr(err)
}

// ClaimPendingJob mengklaim satu job untuk diproses: UPDATE ... WHERE id IN
// (SELECT ... FOR UPDATE SKIP LOCKED) memastikan dua worker tidak mengambil job
// yang sama. Job gagal klaim mengembalikan nil, bukan error.
//
// Job PROCESSING yang tidak tersentuh >30 menit juga diambil ulang: tanpa ini,
// worker yang mati di tengah analisis membuat job menggantung selamanya.
// Batas 30 menit > durasi pipeline terpanjang (~90 detik) + margin besar.
func (r *Repository) ClaimPendingJob(ctx context.Context) (*domain.Job, error) {
	db := database.GetExecutor(ctx, r.pool)
	job, err := scanJob(db.QueryRow(ctx, `
		UPDATE remote_assessment_jobs SET status = 'PROCESSING', updated_at = now()
		WHERE id = (
			SELECT id FROM remote_assessment_jobs
			WHERE status = 'PENDING'
			   OR (status = 'PROCESSING' AND updated_at < now() - interval '30 minutes')
			ORDER BY created_at ASC
			FOR UPDATE SKIP LOCKED
			LIMIT 1
		)
		RETURNING `+jobColumns,
	))
	if err != nil {
		if mapPgErr(err) == domain.ErrJobNotFound {
			return nil, nil // antrean kosong
		}
		return nil, mapPgErr(err)
	}
	return &job, nil
}
