package app

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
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

// GetJob mengambil detail job tanpa memeriksa wewenang. Hanya untuk pemakaian
// internal (worker, ringkasan skor). Jalur HTTP wajib memakai GetJobScoped.
func (s *Service) GetJob(ctx context.Context, id string) (domain.Job, error) {
	return s.repo.GetJob(ctx, id)
}

// GetJobScoped mengambil job sekaligus menegakkan wewenang pemanggil.
//
// Inilah gerbang utama modul: role guard di HTTP hanya membuktikan "ini asesor",
// bukan "asesor ini berhak atas job ini". Tanpa pemeriksaan ini, menukar job_id
// di URL membuka job milik asesi lain (IDOR baca gerakan, nilai, dan video).
func (s *Service) GetJobScoped(ctx context.Context, id string, scope domain.JobScope) (domain.Job, error) {
	job, err := s.repo.GetJob(ctx, id)
	if err != nil {
		return domain.Job{}, err
	}
	if !scope.BolehAksesJob(job) {
		return domain.Job{}, domain.ErrJobForbidden
	}
	return job, nil
}

// bolehAksesJob menegakkan scope pada jalur mutasi (verifikasi batas, skor).
// Dipisah dari GetJobScoped karena pemanggilnya sudah memuat job sendiri.
func (s *Service) bolehAksesJob(ctx context.Context, jobID string, scope domain.JobScope) (domain.Job, error) {
	return s.GetJobScoped(ctx, jobID, scope)
}

// JobListParams adalah parameter daftar job.
type JobListParams struct {
	Scope         domain.JobScope
	ApplicationID string
	Status        string
	Search        string
	Limit         int
	Offset        int
}

// ListJobs mengambil daftar job sesuai wewenang pemanggil.
func (s *Service) ListJobs(ctx context.Context, cmd JobListParams) (domain.JobListResult, error) {
	return s.repo.ListJobs(ctx, domain.JobListParams{
		Scope:         cmd.Scope,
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
func (s *Service) GetParticipant(ctx context.Context, userID string, scope domain.JobScope) (domain.Participant, error) {
	return s.repo.GetParticipant(ctx, userID, scope)
}

// GetParticipantGrouped mengambil satu peserta beserta job-nya yang sudah
// dikelompokkan per kategori drill, sehingga UI tidak perlu tahu pemetaan seri.
//
// Agregasi peserta dan daftar job sama-sama memakai scope pemanggil: satu
// asesor hanya melihat peserta dan seri yang ada dalam penugasannya. Peserta
// yang seluruh job-nya di luar wewenang dijawab 404, bukan halaman kosong yang
// membocorkan keberadaan akun.
func (s *Service) GetParticipantGrouped(ctx context.Context, userID string, scope domain.JobScope) (domain.Participant, []domain.GroupedJobs, error) {
	participant, err := s.repo.GetParticipant(ctx, userID, scope)
	if err != nil {
		return domain.Participant{}, nil, err
	}
	jobs, err := s.repo.ListJobs(ctx, domain.JobListParams{
		Scope: domain.ScopeAsesi(userID), Limit: 100,
	})
	if err != nil {
		return domain.Participant{}, nil, err
	}
	visible := make([]domain.Job, 0, len(jobs.Items))
	for _, j := range jobs.Items {
		if scope.BolehAksesJob(j) {
			visible = append(visible, j)
		}
	}
	if len(visible) == 0 {
		return domain.Participant{}, nil, domain.ErrParticipantNotFound
	}
	return participant, domain.GroupJobsByCategory(visible), nil
}

// ListParticipantJobs mengambil semua job milik satu peserta (semua seri),
// terbaru lebih dulu. Dipakai halaman peserta agar asesor melihat seluruh
// unggahan kandidat dalam satu layar.
func (s *Service) ListParticipantJobs(ctx context.Context, userID string) (domain.JobListResult, error) {
	return s.repo.ListJobs(ctx, domain.JobListParams{
		Scope: domain.ScopeAsesi(userID), Limit: 100,
	})
}

// GetMovements mengambil daftar movements untuk satu job.
func (s *Service) GetMovements(ctx context.Context, jobID string) (domain.MovementListResult, error) {
	return s.repo.ListMovements(ctx, domain.MovementListParams{JobID: jobID, Limit: 500})
}

// ListMovements mengambil daftar movements dengan filter & pagination, setelah
// menegakkan wewenang atas job-nya.
func (s *Service) ListMovements(ctx context.Context, params domain.MovementListParams, scope domain.JobScope) (domain.MovementListResult, error) {
	if _, err := s.GetJobScoped(ctx, params.JobID, scope); err != nil {
		return domain.MovementListResult{}, err
	}
	return s.repo.ListMovements(ctx, params)
}

// VerifyBoundary memverifikasi batas gerakan oleh asesor. Wewenang atas job
// diperiksa lebih dulu: asesor tanpa penugasan tidak boleh mengubah batas.
func (s *Service) VerifyBoundary(ctx context.Context, cmd domain.VerifyBoundaryCommand, scope domain.JobScope) error {
	if _, err := s.GetJobScoped(ctx, cmd.JobID, scope); err != nil {
		return err
	}
	m, err := s.repo.GetMovementByJobIdx(ctx, cmd.JobID, cmd.MovementIdx)
	if err != nil {
		return err
	}
	if m.BoundarySource == domain.BoundaryVerified {
		return domain.ErrMovementLocked
	}
	if err := s.repo.VerifyMovement(ctx, cmd.JobID, cmd.MovementIdx, cmd.VerifierID, cmd.BoundaryConfidence, cmd.Note); err != nil {
		return err
	}

	// Riwayat verifikasi (T04): verifikasi batas adalah keputusan asesor, jadi
	// harus tercatat dengan identitas dan waktu — bukan hanya mengubah kolom
	// verified_by pada baris kerja.
	run, _ := s.repo.GetLatestAIRun(ctx, cmd.JobID)
	var runID *string
	if run != nil {
		runID = &run.ID
	}
	_, _ = s.repo.AppendAssessorReview(ctx, domain.AssessorReview{
		JobID:            cmd.JobID,
		Idx:              cmd.MovementIdx,
		AIRunID:          runID,
		AssessorID:       cmd.VerifierID,
		Decision:         domain.DecisionVerifiedBoundary,
		AssessorResult:   mustJSON(map[string]any{"confidence": string(cmd.BoundaryConfidence)}),
		AssessorNotes:    cmd.Note,
		CorrectionReason: nil,
	})
	idx := cmd.MovementIdx
	_ = s.catatAudit(ctx, domain.DecisionAudit{
		JobID:       cmd.JobID,
		Idx:         &idx,
		ActorID:     &cmd.VerifierID,
		Action:      "boundary_verified",
		BeforeState: mustJSON(map[string]any{"boundary_source": string(m.BoundarySource)}),
		AfterState: mustJSON(map[string]any{
			"boundary_source": string(domain.BoundaryVerified),
			"confidence":      string(cmd.BoundaryConfidence),
		}),
		Reason: cmd.Note,
	})
	return nil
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
	// CorrectionReason wajib bila menilai ulang gerakan yang sudah punya skor:
	// koreksi tanpa alasan tidak bisa dipertanggungjawabkan saat asesi
	// mempertanyakan nilainya. Dicatat di riwayat, bukan di baris kerja.
	CorrectionReason *string
	// Scope adalah wewenang penilai. Penilaian hanya boleh pada job yang
	// ditugaskan kepadanya; staff tidak menilai (route memakai asesorOrStaff
	// tetapi penilai tetap harus terhubung ke penugasan).
	Scope domain.JobScope
}

// ScoreMovement menilai satu movement terhadap rubrik seri+gerakan yang sudah
// disahkan. Skor di luar 0..5 atau kriteria yang bukan bagian rubrik ditolak.
// Skor akhir = rata-rata berbobot; indikator yang tidak dinilai dihitung 0.
func (s *Service) ScoreMovement(ctx context.Context, cmd ScoreMovementCommand) (domain.Movement, error) {
	// Wewenang diperiksa sebelum aturan lain: tanpa pagar ini seorang asesor
	// dapat memberi nilai pada movement milik peserta yang bukan penugasannya,
	// cukup dengan menukar job_id.
	job, err := s.GetJobScoped(ctx, cmd.JobID, cmd.Scope)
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

	// Riwayat + audit (T04). Penilaian sebelumnya TIDAK dihapus: baris work
	// menyimpan keadaan sekarang, riwayat menyimpan seluruh keputusan.
	koreksi := m.TechnicalScore != nil
	run, _ := s.repo.GetLatestAIRun(ctx, cmd.JobID)
	var runID *string
	if run != nil {
		runID = &run.ID
	}
	decision := domain.DecisionScored
	if koreksi {
		decision = domain.DecisionCorrected
	}
	review := domain.AssessorReview{
		JobID:      cmd.JobID,
		Idx:        cmd.MovementIdx,
		AIRunID:    runID,
		AssessorID: cmd.ScorerID,
		Decision:   decision,
		AssessorResult: mustJSON(map[string]any{
			"indicators":      cmd.Indicators,
			"technical_score": final,
			"rubric_id":       rubric.ID,
		}),
		CorrectionReason: cmd.CorrectionReason,
	}
	if koreksi {
		// Koreksi wajib menunjuk baris yang digantikan. Bila pemanggil tidak
		// mengirim id, ambil baris terakhir gerakan ini.
		prev, lerr := s.repo.ListAssessorReviews(ctx, cmd.JobID, &cmd.MovementIdx)
		if lerr != nil {
			return domain.Movement{}, lerr
		}
		if len(prev) == 0 {
			// Skor lama (sebelum riwayat ada) tidak punya baris untuk ditunjuk.
			// Mencatatnya sebagai `scored` lebih jujur daripada mengarang
			// rujukan: keadaan sebelumnya tetap terekam di before_state audit.
			review.Decision = domain.DecisionScored
		} else {
			id := prev[len(prev)-1].ID
			review.SupersedesID = &id
		}
	}
	if _, err := s.repo.AppendAssessorReview(ctx, review); err != nil {
		// Skor sudah tersimpan dan sah; kegagalan mencatat riwayat dilaporkan
		// sebagai error supaya jejak yang hilang tidak diam-diam dianggap ada.
		return domain.Movement{}, err
	}
	idx := cmd.MovementIdx
	_ = s.catatAudit(ctx, domain.DecisionAudit{
		JobID:   cmd.JobID,
		Idx:     &idx,
		ActorID: &cmd.ScorerID,
		Action:  "movement_scored",
		BeforeState: mustJSON(map[string]any{
			"technical_score": m.TechnicalScore,
			"scored_by":       m.ScoredBy,
		}),
		AfterState: mustJSON(map[string]any{
			"technical_score": final,
			"scored_by":       cmd.ScorerID,
			"indicators":      cmd.Indicators,
		}),
		Reason: cmd.CorrectionReason,
	})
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
		// Worker yang menentukan, bukan asesi: potret penilaian AI adalah
		// catatan sistem. Hanya diminta bila ada segmentasi -- tanpa segmen
		// engine tidak punya rentang untuk diukur dan akan menolak.
		AssessmentMode: assessmentModeFor(job.SegmentationMode),
	})
	if err != nil {
		// Analisis gagal seluruhnya: tidak ada segmentasi, tidak ada observasi.
		// Job tetap FAILED -- ini kegagalan teknis, bukan penolakan rubrik.
		// Status penilaian dicatat terpisah supaya laporan bisa membedakan
		// "engine mati" dari "rubrik ditolak" tanpa membaca teks galat.
		if assessmentModeFor(job.SegmentationMode) != "" {
			_ = s.repo.SetJobAssessment(ctx, job.ID, domain.AssessmentGagalTeknis, strPtr(err.Error()))
		}
		_ = s.repo.UpdateJobStatus(ctx, job.ID, domain.JobFailed, strPtr(err.Error()))
		return err
	}

	// Validasi 7 invariant Alumada sebelum menyimpan: data yang tidak lolos
	// gerbang ini tidak boleh masuk DB, karena tampilan akan menyesatkan.
	if err := domain.ValidasiMovements(result.Movements); err != nil {
		_ = s.repo.UpdateJobStatus(ctx, job.ID, domain.JobFailed, strPtr(err.Error()))
		return err
	}

	// Kanonisasi + hash batas EFEKTIF (T18). Dihitung dari result.Movements
	// -- objek yang SAMA yang akan disimpan sebagai gerakan dan yang dipakai
	// engine. Tidak dari batasBytes: CSV masih melewati validasi/penormalan
	// di analyzer, sehingga hash atas CSV mentah tidak membuktikan batas mana
	// yang benar-benar dipakai.
	//
	// Kegagalan kanonisasi TIDAK dilewati: bila hash tidak bisa dihitung,
	// result.BatasSHA256 dibiarkan nil dan simpanPotretPenilaian menolak
	// menyimpan potret. Run tanpa identitas batas tidak bisa diaudit.
	batasHash, batasDoc, err := domain.BatasSHA256DariMovements(result.Movements)
	if err != nil {
		// Analisis tetap disimpan? Tidak. Tanpa hash batas, hasil AI tidak
		// bisa ditelusuri ke versi batasnya, dan menyimpan gerakan saja akan
		// menciptakan data yang tampak lengkap padahal identitasnya hilang.
		_ = s.repo.UpdateJobStatus(ctx, job.ID, domain.JobFailed, strPtr(err.Error()))
		return err
	}
	kanonJSON, err := batasDoc.Bytes()
	if err != nil {
		_ = s.repo.UpdateJobStatus(ctx, job.ID, domain.JobFailed, strPtr(err.Error()))
		return err
	}
	result.BatasSHA256 = &batasHash
	result.BatasKanonikJSON = kanonJSON

	// Hash video dihitung dari video yang BENAR-BENAR dianalisis, bukan dari
	// isi R2 saat dibaca kemudian. Bila berkas berubah di storage setelah ini,
	// hash tersimpan tidak akan cocok lagi — itu tujuannya. Bila hash sudah
	// tersimpan dari unggahan, nilai itu yang dipakai; mengukurnya ulang di
	// sini hanya bila belum ada.
	sourceSHA := domain.SHA256Hex(videoBytes)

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
		// Potret penilaian AI disimpan SEBELUM job ditandai DONE, di dalam
		// transaksi yang sama dengan gerakan. Alasannya: kalau penyimpanan
		// potret gagal, job tidak boleh terlihat selesai -- pengguna akan
		// mengira penilaian sudah ada padahal tidak.
		//
		// Fungsi ini TIDAK memanggil ScoreMovement dan tidak menyentuh
		// technical_score asesor (ditegakkan di SimpanPotretAI sendiri).
		//
		// Status penilaian dicatat oleh simpanPotretPenilaian sendiri (terbit
		// atau ditolak), karena hanya fungsi itu yang tahu hasil akhirnya.
		// Yang dicatat di sini hanya keadaan yang TIDAK melewati penyimpanan
		// potret sama sekali.
		if mode := assessmentModeFor(job.SegmentationMode); mode == "" {
			if err := s.repo.SetJobAssessment(txCtx, job.ID, domain.AssessmentTidakDiminta, nil); err != nil {
				return err
			}
		} else {
			// Dicatat SEBELUM penyimpanan potret: bila penyimpanan potret gagal di
			// tengah, status penilaian tetap menyatakan apa yang sebenarnya
			// dijawab engine, bukan tertinggal kosong.
			st := statusPenilaian(result)
			if err := s.repo.SetJobAssessment(txCtx, job.ID, st, errPtrOrNil(alasanStatusPenilaian(result))); err != nil {
				return err
			}
		}
		if err := s.simpanPotretPenilaian(txCtx, job, result, sourceSHA); err != nil {
			return err
		}
		// Hash video disimpan sekali. Job yang sudah punya hash tidak diubah:
		// hash yang bisa diganti tidak membuktikan apa pun.
		if err := s.repo.SetJobVideoHash(txCtx, job.ID, sourceSHA, int64(len(videoBytes))); err != nil &&
			!errors.Is(err, domain.ErrConflict) {
			return err
		}
		return s.repo.UpdateJobStatus(txCtx, job.ID, domain.JobDone, nil)
	})
}

// statusPenilaian mengklasifikasikan hasil lapisan penilaian.
//
// Empat keadaan yang HARUS dibedakan, karena tindak lanjutnya berbeda:
//
//   - tidak_diminta: segmentasi off, engine tidak dipanggil. Bukan kegagalan.
//   - ditolak: engine TIDAK menerbitkan skor, dengan alasan yang menyebut
//     definisi penilaian kurang (rubrik draf, indikator `dua_arah` tanpa
//     `target`). Tindak lanjut: perbaiki rubrik. Analisisnya sendiri berhasil.
//   - gagal_teknis: engine tidak bisa dijalankan, atau hasilnya rusak/ambigu.
//     Tindak lanjut: periksa infrastruktur. Ini kegagalan, bukan keputusan.
//   - terbit: engine menerbitkan skor.
//
// PENTING: `AssessmentError` saja TIDAK cukup untuk membedakan ditolak dari
// terbit. Engine yang berjalan normal tetapi menolak menerbitkan skor tetap
// mengirim LAPORAN SAH (movements + summary) dengan `status=incomplete`,
// `ai_technical_score=null`, dan `penolakan[]` berisi sebabnya. Blok
// `{"error":...}` hanya muncul ketika engine berhenti lebih awal (rubrik tidak
// bisa dimuat, pengukuran tidak bisa dipetakan). Membaca hanya
// `AssessmentError` akan menandai penolakan sebagai "terbit" -- persis
// kesalahan yang membuat penolakan rubrik tak terlihat.
func statusPenilaian(res *domain.AnalyzeResult) string {
	if res == nil || len(res.AssessmentJSON) == 0 {
		return domain.AssessmentTidakDiminta
	}
	// Blok `error` eksplisit: engine berhenti sebelum membentuk laporan.
	// Jenisnya menentukan apakah itu keputusan (rubrik/definisi) atau kerusakan.
	if kind, ada := kindBlokError(res.AssessmentJSON); ada {
		switch kind {
		case "rubric_rejected", "measurement_rejected", "no_segments":
			return domain.AssessmentDitolak
		default:
			return domain.AssessmentGagalTeknis
		}
	}
	// Laporan sah. Terbit atau tidak ditentukan oleh ada-tidaknya skor.
	//
	// PENTING: di sini `AssessmentError` TIDAK boleh dipakai sebagai penanda.
	// Laporan tanpa skor tetap mengisi `AssessmentError` (dari `penolakan[]`)
	// supaya alasannya bisa ditampilkan, tetapi itu penolakan rubrik, BUKAN
	// kegagalan teknis. Membedakannya lewat bentuk JSON, bukan lewat string
	// yang kebetulan terisi.
	if _, terbit := skorTerbit(res.AssessmentJSON); !terbit {
		return domain.AssessmentDitolak
	}
	return domain.AssessmentTerbit
}

// kindBlokError membaca `kind` bila blok penilaian berbentuk {"error":{...}}.
// `ada` membedakan "tidak ada blok error" dari "ada blok error tanpa kind".
func kindBlokError(raw []byte) (kind string, ada bool) {
	var b struct {
		Error *struct {
			Kind    string `json:"kind"`
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(raw, &b); err != nil || b.Error == nil {
		return "", false
	}
	return b.Error.Kind, true
}

// skorTerbit melaporkan apakah laporan engine benar-benar menerbitkan skor.
//
// Hanya `ai_technical_score` yang bukan null yang dihitung terbit. Laporan
// `incomplete` dengan penolakan TIDAK dihitung terbit meski strukturnya sah:
// itu jawaban "belum bisa dinilai", bukan penilaian.
func skorTerbit(raw []byte) (float64, bool) {
	var b struct {
		Summary struct {
			AITechnicalScore *float64 `json:"ai_technical_score"`
		} `json:"summary"`
	}
	if err := json.Unmarshal(raw, &b); err != nil {
		return 0, false
	}
	if b.Summary.AITechnicalScore == nil {
		return 0, false
	}
	return *b.Summary.AITechnicalScore, true
}

// alasanStatusPenilaian mengambil sebab yang bisa ditampilkan untuk status
// non-terbit. Menggabungkan sumber yang berbeda sesuai jenisnya:
//
//   - blok error -> pesan engine apa adanya;
//   - laporan tanpa skor -> `penolakan[]`, karena di situlah sebabnya berada.
//
// Tanpa ini, job dengan rubrik draf akan tercatat "ditolak" tanpa alasan, dan
// constraint "ditolak wajib beralasan" akan menolak penyimpanannya.
func alasanStatusPenilaian(res *domain.AnalyzeResult) string {
	if res == nil {
		return ""
	}
	if res.AssessmentError != "" {
		return res.AssessmentError
	}
	var b struct {
		Summary struct {
			Penolakan        []string `json:"penolakan"`
			Status           string   `json:"status"`
			AITechnicalScore *float64 `json:"ai_technical_score"`
		} `json:"summary"`
	}
	if err := json.Unmarshal(res.AssessmentJSON, &b); err != nil {
		return ""
	}
	if b.Summary.AITechnicalScore != nil {
		return ""
	}
	if len(b.Summary.Penolakan) > 0 {
		return strings.Join(b.Summary.Penolakan, "; ")
	}
	if b.Summary.Status != "" {
		return "engine tidak menerbitkan skor (status " + b.Summary.Status + ")"
	}
	return ""
}

// errPtrOrNil mengubah string kosong menjadi nil, supaya constraint
// "ditolak wajib beralasan" tidak dipenuhi oleh string kosong.
func errPtrOrNil(s string) *string {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return &s
}

// assessmentModeFor memutuskan apakah penilaian diminta ke Alumada.
//
// Tanpa segmen tidak ada rentang untuk diukur, jadi engine akan menolak dan
// hanya menghasilkan galat. Memintanya tetap dijalankan berarti membuang waktu
// analisis untuk jawaban yang sudah pasti.
func assessmentModeFor(segmentationMode string) string {
	if segmentationMode == "" || segmentationMode == "off" {
		return ""
	}
	return "technical_quality"
}

func strPtr(s string) *string { return &s }

// GetJobScoreSummary merangkum nilai satu job: total movement, yang sudah
// diverifikasi, yang sudah dinilai, dan rata-rata nilai (hanya dari yang
// dinilai). Rubrik dicari dari label movement pertama yang punya seri.
// Wewenang pemanggil ditegakkan lebih dulu (ringkasan nilai adalah data asesi).
func (s *Service) GetJobScoreSummary(ctx context.Context, jobID string, scope domain.JobScope) (domain.Job, domain.JobScoreSummary, bool, string, error) {
	job, err := s.GetJobScoped(ctx, jobID, scope)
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

// --- Hasil analisis AI (T01) ---------------------------------------------
//
// Metode di bawah ini TIDAK memanggil repo.ScoreMovement dan tidak menyentuh
// remote_assessment_movements. Itulah bentuk pemisahan yang diminta: hasil AI
// dapat disimpan tanpa bergantung pada keputusan asesor, dan tidak bisa
// menimpanya.

// SimpanHasilAICommand adalah input penyimpanan hasil analisis AI satu job.
//
// `Movements` adalah keluaran engine (assessment_engine) yang sudah dipetakan
// ke idx gerakan. Ringkasan (`Summary`) ikut wajib: laporan tanpa ringkasan
// membuat pembaca menyimpulkan sendiri status keseluruhan.
type SimpanHasilAICommand struct {
	JobID     string
	Movements []domain.AIMovement
	Summary   domain.AISummary
	// EngineVersion dicatat agar hasil bisa ditelusuri ke versi engine yang
	// menghasilkannya saat rubrik atau pengukur berubah.
	EngineVersion string
}

// SimpanHasilAI menyimpan hasil analisis AI untuk satu job.
//
// Gerbang rubrik ditegakkan di sini, bukan hanya di engine: rubrik yang belum
// disahkan instruktur tidak boleh dipakai untuk penilaian operasional. Bila
// rubrik gerakan itu masih draf, penyimpanan ditolak — bukan disimpan dengan
// skor null, sebab menyimpannya akan membuat hasil draf bercampur dengan hasil
// sah di tabel yang sama dan tidak bisa dibedakan kemudian.
func (s *Service) SimpanHasilAI(ctx context.Context, cmd SimpanHasilAICommand) error {
	if cmd.JobID == "" {
		return domain.ErrJobNotFound
	}
	if len(cmd.Movements) == 0 {
		return domain.ErrCannotScore
	}

	// Validasi seluruh gerakan lebih dulu: menulis sebagian lalu gagal di tengah
	// meninggalkan hasil yang tampak lengkap padahal tidak.
	for _, mv := range cmd.Movements {
		if mv.JobID == "" {
			mv.JobID = cmd.JobID
		}
		if mv.JobID != cmd.JobID {
			return domain.ErrAIScoreOutOfRange
		}
		if err := domain.ValidasiAIMovement(mv); err != nil {
			return err
		}
	}

	// Gerbang rubrik: rubrik untuk label gerakan ini harus sudah disahkan.
	if err := s.pastikanRubrikDisahkan(ctx, cmd.Movements); err != nil {
		return err
	}

	summary := cmd.Summary
	summary.JobID = cmd.JobID
	if summary.EngineVersion == nil && cmd.EngineVersion != "" {
		summary.EngineVersion = &cmd.EngineVersion
	}
	if summary.Penolakan == nil {
		summary.Penolakan = []string{}
	}

	return s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		for _, mv := range cmd.Movements {
			mv.JobID = cmd.JobID
			if _, err := s.repo.SaveAIResult(txCtx, mv); err != nil {
				return err
			}
		}
		return s.repo.SaveAISummary(txCtx, summary)
	})
}

// pastikanRubrikDisahkan menolak hasil AI bila rubrik gerakannya belum disahkan.
//
// Gerakan tanpa label (movement_id NULL) tidak bisa dipetakan ke rubrik, jadi
// juga ditolak: menilai gerakan tanpa rubrik berarti mengarang kriteria.
func (s *Service) pastikanRubrikDisahkan(ctx context.Context, movements []domain.AIMovement) error {
	for _, mv := range movements {
		if mv.MovementID == nil || *mv.MovementID == "" {
			return domain.ErrAINoRubricForMovement
		}
		series := domain.SeriesFromMovementLabel(*mv.MovementID)
		if series == "" {
			return domain.ErrAINoRubricForMovement
		}
		r, err := s.repo.GetRubricBySeriesMovement(ctx, series, *mv.MovementID)
		if err != nil {
			return err
		}
		if r == nil {
			return domain.ErrAINoRubricForMovement
		}
		// "disahkan" adalah satu-satunya status yang boleh dipakai operasional.
		// Dibandingkan eksplisit (bukan != "draf") supaya status baru yang kelak
		// ditambahkan tidak otomatis lolos.
		if r.StatusPengesahan != "disahkan" {
			return domain.ErrRubricNotSah
		}
	}
	return nil
}

// HasilAIJob adalah paket hasil AI untuk satu job, siap dikirim ke klien.
//
// `Ringkasan` boleh nil (engine belum berjalan), dan `PunyaKeputusanKelulusan`
// selalu false — sistem tidak menetapkan kelulusan dari AI.
type HasilAIJob struct {
	JobID                   string
	Ringkasan               *domain.AISummary
	Movements               []domain.AIMovement
	PunyaKeputusanKelulusan bool
}

// GetHasilAI membaca hasil AI satu job. Wewenang pemanggil ditegakkan lebih
// dulu lewat GetJobScoped: hasil AI adalah data asesi, jadi aturan aksesnya
// sama dengan data penilaian lainnya.
func (s *Service) GetHasilAI(ctx context.Context, jobID string, scope domain.JobScope) (HasilAIJob, error) {
	if _, err := s.GetJobScoped(ctx, jobID, scope); err != nil {
		return HasilAIJob{}, err
	}
	movements, err := s.repo.ListAIMovements(ctx, jobID)
	if err != nil {
		return HasilAIJob{}, err
	}
	summary, err := s.repo.GetAISummary(ctx, jobID)
	if err != nil {
		return HasilAIJob{}, err
	}
	return HasilAIJob{
		JobID:                   jobID,
		Ringkasan:               summary,
		Movements:               movements,
		PunyaKeputusanKelulusan: false,
	}, nil
}
