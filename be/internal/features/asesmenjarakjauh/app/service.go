package app

import (
	"context"
	"time"

	"lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/id"
)

// Service menampung use case modul asesmen jarak jauh.
type Service struct {
	repo     domain.Repository
	analyzer domain.MovementAnalyzer
	tx       TxManager
}

// TxManager adalah port Unit of Work; implementasi nyata di platform/database.
type TxManager interface {
	WithinTransaction(ctx context.Context, fn func(ctx context.Context) error) error
}

// NewService merakit service modul asesmen jarak jauh.
func NewService(repo domain.Repository, analyzer domain.MovementAnalyzer, tx TxManager) *Service {
	return &Service{repo: repo, analyzer: analyzer, tx: tx}
}

// CreateJobCommand adalah input pembuatan job analisis.
type CreateJobCommand struct {
	ApplicationID    string
	UserID           string
	ObjectKey        string
	DeclaredSeries   string
	SegmentationMode string
	BatasObjectKey   *string
}

// CreateJob membuat job PENDING; worker akan memprosesnya.
//
// object_key divalidasi terhadap prefix milik pemanggil (coding standard §3):
// tanpa pagar ini seorang asesi dapat menunjuk objek milik asesi lain, memicu
// analisis video orang lain atas namanya (IDOR / object hijacking).
func (s *Service) CreateJob(ctx context.Context, cmd CreateJobCommand) (domain.Job, error) {
	if cmd.SegmentationMode == "" {
		cmd.SegmentationMode = "propose"
	}
	if cmd.SegmentationMode == "manual" && cmd.BatasObjectKey == nil {
		return domain.Job{}, domain.ErrInvalidSegmentation
	}
	// Kunci unggahan untuk kategori yang model analisisnya belum ada. Tanpa
	// gerbang ini job masuk antrean lalu FAILED di worker, dan asesi hanya
	// melihat "Gagal" tanpa tahu sebabnya.
	if !domain.SeriesAvailable(cmd.DeclaredSeries) {
		return domain.Job{}, domain.ErrCategoryUnavailable
	}
	if err := domain.ValidasiObjectKeyVideo(cmd.ObjectKey, cmd.UserID); err != nil {
		return domain.Job{}, err
	}
	// CSV batas diunggah asesor lewat presign dan dibaca worker dengan
	// kredensial server; prefix-user tidak berlaku, bentuk path tetap dijaga.
	if cmd.BatasObjectKey != nil {
		if err := domain.ValidasiObjectKeyBatas(*cmd.BatasObjectKey); err != nil {
			return domain.Job{}, err
		}
	}
	now := time.Now().UTC()
	return s.repo.CreateJob(ctx, domain.Job{
		ID:               id.New(),
		ApplicationID:    cmd.ApplicationID,
		UserID:           cmd.UserID,
		ObjectKey:        cmd.ObjectKey,
		DeclaredSeries:   cmd.DeclaredSeries,
		SegmentationMode: cmd.SegmentationMode,
		BatasObjectKey:   cmd.BatasObjectKey,
		Status:           domain.JobPending,
		CreatedAt:        now,
		UpdatedAt:        now,
	})
}

// GetJob mengambil detail job.
func (s *Service) GetJob(ctx context.Context, id string) (domain.Job, error) {
	return s.repo.GetJob(ctx, id)
}

// JobListParams adalah parameter daftar job.
type JobListParams struct {
	UserID        string
	ApplicationID string
	Status        string
	Search        string
	Limit         int
	Offset        int
}

// ListJobs mengambil daftar job sesuai peran.
func (s *Service) ListJobs(ctx context.Context, cmd JobListParams) (domain.JobListResult, error) {
	return s.repo.ListJobs(ctx, domain.JobListParams{
		UserID:        cmd.UserID,
		ApplicationID: cmd.ApplicationID,
		Status:        cmd.Status,
		Search:        cmd.Search,
		Limit:         cmd.Limit,
		Offset:        cmd.Offset,
	})
}

// ListParticipants mengambil daftar peserta (satu baris per akun asesi).
func (s *Service) ListParticipants(ctx context.Context, params domain.ParticipantListParams) (domain.ParticipantListResult, error) {
	return s.repo.ListParticipants(ctx, params)
}

// GetParticipant mengambil satu peserta beserta seluruh seri unggahannya.
func (s *Service) GetParticipant(ctx context.Context, userID string) (domain.Participant, error) {
	return s.repo.GetParticipant(ctx, userID)
}

// GetParticipantGrouped mengambil satu peserta beserta job-nya yang sudah
// dikelompokkan per kategori drill, sehingga UI tidak perlu tahu pemetaan seri.
func (s *Service) GetParticipantGrouped(ctx context.Context, userID string) (domain.Participant, []domain.GroupedJobs, error) {
	participant, err := s.repo.GetParticipant(ctx, userID)
	if err != nil {
		return domain.Participant{}, nil, err
	}
	jobs, err := s.repo.ListJobs(ctx, domain.JobListParams{UserID: userID, Limit: 100})
	if err != nil {
		return domain.Participant{}, nil, err
	}
	return participant, domain.GroupJobsByCategory(jobs.Items), nil
}

// ListParticipantJobs mengambil semua job milik satu peserta (semua seri),
// terbaru lebih dulu. Dipakai halaman peserta agar asesor melihat seluruh
// unggahan kandidat dalam satu layar.
func (s *Service) ListParticipantJobs(ctx context.Context, userID string) (domain.JobListResult, error) {
	return s.repo.ListJobs(ctx, domain.JobListParams{UserID: userID, Limit: 100})
}

// GetMovements mengambil daftar movements untuk satu job.
func (s *Service) GetMovements(ctx context.Context, jobID string) (domain.MovementListResult, error) {
	return s.repo.ListMovements(ctx, domain.MovementListParams{JobID: jobID, Limit: 500})
}

// ListMovements mengambil daftar movements dengan filter & pagination.
func (s *Service) ListMovements(ctx context.Context, params domain.MovementListParams) (domain.MovementListResult, error) {
	return s.repo.ListMovements(ctx, params)
}

// VerifyBoundary memverifikasi batas gerakan oleh asesor.
func (s *Service) VerifyBoundary(ctx context.Context, cmd domain.VerifyBoundaryCommand) error {
	m, err := s.repo.GetMovementByJobIdx(ctx, cmd.JobID, cmd.MovementIdx)
	if err != nil {
		return err
	}
	if m.BoundarySource == domain.BoundaryVerified {
		return domain.ErrMovementLocked
	}
	return s.repo.VerifyMovement(ctx, cmd.JobID, cmd.MovementIdx, cmd.VerifierID, cmd.BoundaryConfidence, cmd.Note)
}

// ListRubrics mengambil daftar rubrik per seri.
func (s *Service) ListRubrics(ctx context.Context, seriesCode string, activeOnly bool) ([]domain.Rubric, error) {
	return s.repo.ListRubrics(ctx, seriesCode, activeOnly)
}

// GetRubric mengambil satu rubrik.
func (s *Service) GetRubric(ctx context.Context, id string) (domain.Rubric, error) {
	return s.repo.GetRubric(ctx, id)
}

// RatifyRubric menetapkan status pengesahan rubrik (admin).
func (s *Service) RatifyRubric(ctx context.Context, cmd domain.RatifyRubricCommand, adminID string) error {
	return s.repo.RatifyRubric(ctx, cmd.ID, cmd.Ratify, adminID)
}

// ScoreMovementCommand adalah input penilaian satu movement oleh asesor.
type ScoreMovementCommand struct {
	JobID       string
	MovementIdx int
	ScorerID    string
	Indicators  []domain.IndicatorScore
}

// ScoreMovement menilai satu movement terhadap rubrik seri+gerakan yang sudah
// disahkan. Skor di luar 0..5 atau kriteria yang bukan bagian rubrik ditolak.
// Skor akhir = rata-rata berbobot; indikator yang tidak dinilai dihitung 0.
func (s *Service) ScoreMovement(ctx context.Context, cmd ScoreMovementCommand) (domain.Movement, error) {
	job, err := s.repo.GetJob(ctx, cmd.JobID)
	if err != nil {
		return domain.Movement{}, err
	}
	m, err := s.repo.GetMovementByJobIdx(ctx, cmd.JobID, cmd.MovementIdx)
	if err != nil {
		return domain.Movement{}, err
	}
	if m.Kind != domain.KindGerakan {
		return domain.Movement{}, domain.ErrCannotScore
	}
	if m.MovementID == nil || *m.MovementID == "" {
		return domain.Movement{}, domain.ErrNoRubricForMovement
	}
	// Rubrik dipetakan lewat label gerakan movement. Label model Alumada sudah
	// mengandung seri: s1_g1..s4_g4, jadi seri efektif = prefix label, bukan
	// declared_series (yang bisa berbeda bila asesi salah menyatakan seri).
	seriesCode := domain.SeriesFromMovementLabel(*m.MovementID)
	if seriesCode == "" {
		seriesCode = job.DeclaredSeries
	}
	rubric, err := s.repo.GetRubricBySeriesMovement(ctx, seriesCode, *m.MovementID)
	if err != nil {
		return domain.Movement{}, err
	}
	if !domain.BolehBerskor(m, rubric) {
		return domain.Movement{}, domain.ErrCannotScore
	}
	if err := domain.ValidasiSkor(cmd.Indicators, rubric); err != nil {
		return domain.Movement{}, err
	}
	final := domain.HitungSkorAkhir(cmd.Indicators, rubric)
	if err := s.repo.ScoreMovement(ctx, cmd.JobID, cmd.MovementIdx, cmd.ScorerID, cmd.Indicators, final); err != nil {
		return domain.Movement{}, err
	}
	return s.repo.GetMovementByJobIdx(ctx, cmd.JobID, cmd.MovementIdx)
}

// ClaimPendingJob mengklaim satu job PENDING secara atomik (worker).
// Mengembalikan nil bila tidak ada job yang menunggu.
func (s *Service) ClaimPendingJob(ctx context.Context) (*domain.Job, error) {
	return s.repo.ClaimPendingJob(ctx)
}

// FailJob menandai job FAILED beserta alasannya. Dipakai worker untuk kegagalan
// yang terjadi sebelum analyzer dipanggil (mis. unduh R2 gagal): tanpa ini job
// akan tertahan PROCESSING sampai batas reclaim, dan pengguna tidak tahu sebabnya.
func (s *Service) FailJob(ctx context.Context, jobID string, cause error) error {
	msg := "unknown error"
	if cause != nil {
		msg = cause.Error()
	}
	return s.repo.UpdateJobStatus(ctx, jobID, domain.JobFailed, &msg)
}

// ProcessClaimedJob memproses job yang sudah diklaim. videoBytes adalah isi
// objek R2 (diunduh worker), batasBytes opsional dari CSV batas manual.
// Analyzer dipanggil di luar transaksi (butuh ~90 detik); penyimpanan hasil
// dibungkus satu transaksi agar tidak ada job DONE dengan movements separuh.
func (s *Service) ProcessClaimedJob(ctx context.Context, job domain.Job, videoBytes, batasBytes []byte) error {
	if s.analyzer == nil {
		return domain.ErrAnalyzerUnavailable
	}
	if len(videoBytes) == 0 {
		_ = s.repo.UpdateJobStatus(ctx, job.ID, domain.JobFailed, strPtr("empty video object"))
		return domain.ErrInvalidSegmentation
	}

	result, err := s.analyzer.Analyze(domain.AnalyzeRequest{
		VideoBytes:       videoBytes,
		DeclaredSeries:   job.DeclaredSeries,
		SegmentationMode: job.SegmentationMode,
		BatasBytes:       batasBytes,
	})
	if err != nil {
		_ = s.repo.UpdateJobStatus(ctx, job.ID, domain.JobFailed, strPtr(err.Error()))
		return err
	}

	// Validasi 7 invariant Alumada sebelum menyimpan: data yang tidak lolos
	// gerbang ini tidak boleh masuk DB, karena tampilan akan menyesatkan.
	if err := domain.ValidasiMovements(result.Movements); err != nil {
		_ = s.repo.UpdateJobStatus(ctx, job.ID, domain.JobFailed, strPtr(err.Error()))
		return err
	}

	return s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		if err := s.repo.InsertMovements(txCtx, job.ID, result.Movements); err != nil {
			return err
		}
		decl := result.DeclarationStatus
		dom := result.DominantLabel
		seg := result.SegmentationStatus
		dur := result.VideoDurationS
		fps := result.FPS
		if err := s.repo.UpdateJobResult(txCtx, job.ID, &decl, &dom, &seg, &dur, &fps); err != nil {
			return err
		}
		return s.repo.UpdateJobStatus(txCtx, job.ID, domain.JobDone, nil)
	})
}

func strPtr(s string) *string { return &s }

// GetJobScoreSummary merangkum nilai satu job: total movement, yang sudah
// diverifikasi, yang sudah dinilai, dan rata-rata nilai (hanya dari yang
// dinilai). Rubrik dicari dari label movement pertama yang punya seri.
func (s *Service) GetJobScoreSummary(ctx context.Context, jobID string) (domain.Job, domain.JobScoreSummary, bool, string, error) {
	job, err := s.repo.GetJob(ctx, jobID)
	if err != nil {
		return domain.Job{}, domain.JobScoreSummary{}, false, "", err
	}
	summary, err := s.repo.SummarizeJobScores(ctx, jobID)
	if err != nil {
		return job, domain.JobScoreSummary{}, false, "", err
	}

	// Status rubrik diambil dari gerakan yang benar-benar muncul pada job,
	// bukan dari seri deklarasi: label model sudah membawa seri sendiri.
	hasRubric := false
	rubricStatus := "tidak_ada"
	movements, err := s.repo.ListMovements(ctx, domain.MovementListParams{JobID: jobID, Limit: 500})
	if err == nil {
		for _, m := range movements.Items {
			if m.MovementID == nil {
				continue
			}
			series := domain.SeriesFromMovementLabel(*m.MovementID)
			if series == "" {
				continue
			}
			r, err := s.repo.GetRubricBySeriesMovement(ctx, series, *m.MovementID)
			if err != nil || r == nil {
				continue
			}
			hasRubric = true
			rubricStatus = r.StatusPengesahan
			if rubricStatus == "disahkan" {
				break
			}
		}
	}
	return job, summary, hasRubric, rubricStatus, nil
}
