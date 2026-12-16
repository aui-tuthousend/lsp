package app

// Penyambung worker -> SimpanPotretAI (T05).
//
// Berkas ini menjawab satu pertanyaan: setelah engine penilaian berjalan,
// bagaimana hasilnya masuk ke tabel hasil AI tanpa (a) menyentuh penilaian
// asesor, (b) membuat baris duplikat saat job diproses ulang, dan (c) menelan
// kegagalan diam-diam?
//
// Tiga keputusan yang mahal kalau salah:
//
//  1. **Idempoten lewat isi, bukan lewat penanda.** Diproses ulang terjadi
//     nyata: worker bisa mati setelah menulis gerakan tetapi sebelum menandai
//     DONE, lalu job diklaim lagi. Penanda "sudah pernah jalan" di tabel job
//     akan hilang bersama transaksi yang gagal, jadi yang dipakai adalah
//     pemeriksaan isi: run terakhir dengan movements_sha256, source_sha256, dan
//     engine_version yang sama TIDAK ditulis ulang. Isi berbeda -> run baru
//     dengan run_seq berikutnya, karena run lama adalah bukti dan tidak boleh
//     ditimpa (trigger DB menolak UPDATE apa pun pada tabel run).
//
//  2. **Kegagalan menaikkan galat, bukan dicatat lalu dilanjutkan.** Pemanggil
//     berada di dalam transaksi; mengembalikan nil berarti job ditandai DONE
//     padahal potretnya tidak ada. Kegagalan dibiarkan membatalkan transaksi
//     supaya job kembali ke keadaan yang bisa dicoba ulang.
//
//  3. **Penolakan engine bukan kegagalan simpan.** Blok berisi {"error": ...}
//     berarti engine menjawab dengan sadar (mis. rubrik masih draf). Itu tidak
//     disimpan sebagai run -- tidak ada hasil untuk disimpan -- tetapi juga
//     tidak menggagalkan job: klasifikasi sudah sah. Alasannya dicatat di audit
//     supaya bisa diperiksa, dan job selesai tanpa potret penilaian.

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// SimpanPotretPenilaianDariWorker adalah pintu masuk untuk worker.
//
// Diekspor supaya jalur yang dipakai produksi bisa diuji integrasi tanpa
// memalsukan bagian lain dari pipeline (analisis video, storage). Menyimpan
// salinan logika di uji akan menguji salinan itu, bukan yang berjalan.
//
// Membuka transaksinya SENDIRI. Ini bukan kemewahan: tanpa transaksi, satu
// kegagalan di tengah (mis. enum boundary_source ditolak DB) meninggalkan run
// dan bukti yang sudah tersimpan tetapi tanpa hasil AI -- potret yang tampak
// lengkap padahal kosong. Terbukti saat uji integrasi: run seq 3 tersimpan
// dengan 3 baris bukti dan 0 baris hasil. Pemanggil yang sudah berada di dalam
// transaksi (ProcessClaimedJob) memakai metode internalnya, jadi tidak ada
// transaksi bersarang.
func (s *Service) SimpanPotretPenilaianDariWorker(
	ctx context.Context, job domain.Job, res *domain.AnalyzeResult, sourceSHA string,
) error {
	if res == nil {
		return fmt.Errorf("hasil analisis nil untuk job %s", job.ID)
	}
	return s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		return s.simpanPotretPenilaian(txCtx, job, res, sourceSHA)
	})
}

// GetLatestAIRunPublik mengembalikan run AI terakhir satu job, atau nil bila
// belum ada potret.
//
// Ada supaya pembaca di luar paket (uji integrasi, kelak handler hasil-ai)
// tidak perlu tahu nama metode repository -- bedanya penting: repository bisa
// diubah tanpa mengubah pemanggil.
func (s *Service) GetLatestAIRunPublik(ctx context.Context, jobID string) (*domain.AIRun, error) {
	return s.repo.GetLatestAIRun(ctx, jobID)
}

// simpanPotretPenilaian menyimpan hasil engine penilaian untuk satu job.
//
// Mengembalikan nil bila (a) penilaian tidak diminta, (b) engine menolak dengan
// alasan yang tercatat, atau (c) run yang identik sudah ada. Mengembalikan
// galat hanya bila penyimpanan benar-benar gagal.
func (s *Service) simpanPotretPenilaian(
	ctx context.Context, job domain.Job, res *domain.AnalyzeResult, sourceSHA string,
) error {
	if len(res.AssessmentJSON) == 0 {
		return nil // penilaian tidak diminta
	}

	// Identitas batas wajib ada (T18). Run tanpa hash batas tidak bisa
	// ditelusuri ke versi batas yang dipakai. Lebih baik gagal dan terlihat
	// daripada tersimpan sebagai potret yang tampak lengkap.
	if err := PeriksaIdentitasBatas(res); err != nil {
		return fmt.Errorf("job %s: %w", job.ID, err)
	}

	// Bentuk penolakan engine: {"error":{...}}. Diperiksa sebelum pemetaan
	// supaya pesannya bisa diteruskan apa adanya; pemetaan akan menolaknya
	// sebagai JSON tanpa movements dan kehilangan sebab aslinya.
	if alasan, ditolak := alasanPenolakanEngine(res.AssessmentJSON); ditolak {
		return s.catatPenolakanPenilaian(ctx, job.ID, alasan)
	}

	peta, err := domain.PetakanAssessment(job.ID, res.AssessmentJSON)
	if err != nil {
		// Blok ada, bukan penolakan engine, tetapi tidak bisa dipetakan.
		//
		// Dulu ini menghentikan penyimpanan. Alasannya saat itu: menandai job
		// selesai tanpa potret berarti kehilangan hasil yang sudah dihitung.
		// Alasan itu tidak lagi cukup, karena segmentasi yang sudah lolos
		// ValidasiMovements dan sudah di-hash TIDAK ikut rusak ketika blok
		// penilaian tidak terbaca -- membuangnya menghukum analisis yang sah.
		//
		// Jadi: kegagalan dicatat sebagai gagal_teknis (terlihat di status dan
		// audit, bukan ditelan), tidak ada satu pun baris penilaian yang
		// ditulis, dan segmentasi tetap disimpan oleh pemanggil.
		return s.catatKegagalanPenilaian(ctx, job.ID, domain.AssessmentGagalTeknis,
			fmt.Sprintf("blok penilaian tidak bisa dipetakan: %v", err))
	}

	// Rubrik dari deklarasi job dipakai sebagai rujukan provenance; nilai yang
	// dilaporkan engine diutamakan karena itulah yang BENAR-BENAR dipakai.
	series := job.DeclaredSeries
	if peta.Summary.RubricSeries != nil && *peta.Summary.RubricSeries != "" {
		series = *peta.Summary.RubricSeries
	}

	// Gerbang rubrik LSP (T17). Dijalankan SEBELUM run ditulis supaya status
	// rubrik yang tersimpan adalah fakta database LSP, bukan klaim engine.
	//
	// `peta.Summary.RubricStatus` TIDAK dipakai sebagai status rubrik LSP: itu
	// klaim engine tentang rubrik Alumada. Ia tetap disimpan di
	// `RubricStatus` sebagai provenance, dan dipisahkan dari
	// `LSPRubricStatus`.
	gerbang, err := s.gerbangRubrikWorker(ctx, job, series, peta)
	if err != nil {
		return err
	}

	// Skor rubrik dicabut bila gerbang menolak. Observasi (nilai indikator,
	// coverage, status observabilitas, alasan unobservable, bukti) TIDAK
	// disentuh: itulah yang membuat hasil AI masih bisa diperiksa asesor.
	if !gerbang.BolehTerbit() {
		gerbang.SkorDihapus = cabutSkorRubrik(&peta)
	}
	if gerbang.Alasan != "" {
		peta.Summary.Penolakan = append(peta.Summary.Penolakan, gerbang.Alasan)
	}
	// Ringkasan membawa fakta gerbang yang sama dengan run, supaya klien yang
	// membaca /hasil-ai tidak perlu menggabungkan dua sumber untuk tahu apakah
	// skor boleh terbit dan siapa pemilik status rubriknya.
	peta.Summary.LSPRubricID = gerbang.RubricID
	peta.Summary.LSPRubricStatus = gerbang.RubricStatus
	peta.Summary.IndicatorMapStatus = gerbang.MapStatus

	run := domain.AIRun{
		JobID:               job.ID,
		MovementsJSON:       res.MovementsJSON,
		MovementsSHA256:     domain.HashMovements(res.MovementsJSON),
		SourceSHA256:        strOrNil(sourceSHA),
		BatasSHA256:         res.BatasSHA256,
		BatasKanonik:        res.BatasKanonikJSON,
		BatasSumber:         batasSumberDari(job.SegmentationMode),
		BatasKanonikVersion: kanonVersionOrNil(res.BatasKanonikJSON),
		ModelVersion:        strOrNil(res.ModelVersion),
		SeqLen:              intOrNil(res.SeqLen),
		Stride:              intOrNil(res.Stride),
		BestEpoch:           intOrNil(res.BestEpoch),
		RubricSeries:        strOrNil(series),
		RubricVersion:       peta.Summary.RubricVersion,
		RubricStatus:        peta.Summary.RubricStatus,
		LSPRubricID:         gerbang.RubricID,
		LSPRubricStatus:     gerbang.RubricStatus,
		IndicatorMapStatus:  gerbang.MapStatus,
		FPSUsed:             floatOrNil(res.FPS),
		AIResult:            res.AssessmentJSON,
		AIConfidence:        peta.Summary.AssessmentConfidence,
		EngineVersion:       peta.Summary.EngineVersion,
	}

	// Idempotensi: run yang isinya sama persis tidak ditulis ulang. Yang
	// dibandingkan adalah tiga hal yang menentukan ARTINYA -- gerakan yang
	// dianalisis, video yang dianalisis, dan engine yang menghitung -- bukan
	// seluruh baris. computed_at selalu berbeda, jadi membandingkannya akan
	// membuat setiap percobaan ulang tampak sebagai run baru.
	lama, err := s.repo.GetLatestAIRun(ctx, job.ID)
	if err != nil {
		return fmt.Errorf("baca run terakhir job %s: %w", job.ID, err)
	}
	if lama != nil && runSama(*lama, run) {
		return nil // sudah tersimpan; tidak ada yang perlu ditulis
	}

	// Bukti dipetakan lebih dulu supaya bentuknya bisa ditolak SEBELUM run
	// ditulis: run tanpa bukti yang seharusnya ada adalah potret yang tampak
	// lengkap padahal tidak.
	//
	// Yang diperiksa di sini adalah bentuk bukti (rentang frame, detik, clip).
	// Keterkaitan ke run belum bisa diperiksa: ai_run_id baru ada setelah run
	// tersimpan. Validasi lengkap dilakukan setelah id didapat, di bawah.
	bukti := make([]domain.AIEvidence, 0, len(peta.Evidence))
	for _, e := range peta.Evidence {
		e.JobID = job.ID
		if e.Kind == "" {
			e.Kind = domain.EvidenceIndicatorFinding
		}
		if e.FrameStart < 0 || e.FrameEnd <= e.FrameStart {
			return fmt.Errorf(
				"bukti gerakan %d: rentang frame %d..%d tidak sah (wajib 0 <= mulai < selesai)",
				e.Idx, e.FrameStart, e.FrameEnd)
		}
		if e.StartS < 0 || e.EndS <= e.StartS {
			return fmt.Errorf(
				"bukti gerakan %d: rentang waktu %.2f..%.2f tidak sah (wajib 0 <= mulai < selesai)",
				e.Idx, e.StartS, e.EndS)
		}
		if e.ClipRef == "" {
			return fmt.Errorf("bukti gerakan %d: clip_ref kosong, bukti tidak bisa dipotong dari video", e.Idx)
		}
		bukti = append(bukti, e)
	}

	saved, err := s.repo.SaveAIRun(ctx, run)
	if err != nil {
		if isDuplicateRun(err) {
			// Dua worker menyimpan run_seq yang sama secara bersamaan.
			// Bukan kegagalan: yang lain menang, dan hasilnya identik karena
			// kuncinya isi. Dianggap berhasil supaya job tidak ditandai
			// gagal hanya karena balapan.
			return nil
		}
		return fmt.Errorf("simpan run AI job %s: %w", job.ID, err)
	}

	if len(bukti) > 0 {
		for i := range bukti {
			bukti[i].AIRunID = saved.ID
			// Validasi lengkap sekarang: ai_run_id sudah ada, jadi gerbang
			// "bukti wajib menunjuk run" bisa diperiksa. Dilakukan sebelum
			// menulis supaya satu baris bukti yang cacat membatalkan
			// seluruh bukti, bukan menyisakan setengah.
			if err := domain.ValidasiAIEvidence(bukti[i]); err != nil {
				return fmt.Errorf("bukti gerakan %d: %w", bukti[i].Idx, err)
			}
		}
		if err := s.repo.SaveEvidence(ctx, bukti); err != nil {
			return fmt.Errorf("simpan bukti AI job %s: %w", job.ID, err)
		}
	}

	// Per gerakan: hasil AI ditulis ke jalur hasil AI, BUKAN ke jalur asesor.
	// `SaveAIResult` menulis ai_indicators/ai_score; `ScoreMovement` menulis
	// technical_score/scored_by. Memanggil yang kedua di sini akan membuat
	// nilai asesi terlihat sudah dinilai padahal belum disentuh siapa pun.
	for _, mv := range peta.Movements {
		if _, err := s.repo.SaveAIResult(ctx, mv); err != nil {
			return fmt.Errorf("simpan hasil AI gerakan %d job %s: %w", mv.Idx, job.ID, err)
		}
	}
	if err := s.repo.SaveAISummary(ctx, peta.Summary); err != nil {
		return fmt.Errorf("simpan ringkasan AI job %s: %w", job.ID, err)
	}

	// Potret tersimpan: lapisan penilaian BERHASIL berjalan dan menghasilkan
	// laporan yang bisa dipetakan.
	//
	// Statusnya ditentukan oleh APA YANG DITERBITKAN engine, bukan oleh fakta
	// bahwa bloknya bisa dipetakan: laporan `incomplete` dengan `penolakan[]`
	// tetap tersimpan sah, tetapi statusnya "ditolak" -- bukan "terbit".
	// Status sudah dicatat pemanggil sebelum penyimpanan; di sini hanya
	// dipastikan tidak tertinggal kosong untuk jalur pemanggilan langsung.
	if err := s.repo.SetJobAssessment(ctx, job.ID, statusPenilaian(res), errPtrOrNil(alasanStatusPenilaian(res))); err != nil {
		return fmt.Errorf("catat status penilaian job %s: %w", job.ID, err)
	}

	// Audit mencatat fakta gerbang, bukan hanya "tersimpan". Tanpa ini,
	// pertanyaan "kenapa run ini tanpa skor" hanya bisa dijawab dengan
	// membaca ulang database LSP pada waktu yang sudah lewat.
	return s.catatAudit(ctx, domain.DecisionAudit{
		JobID:     job.ID,
		ActorRole: strPtr("sistem"),
		Action:    "ai_run_stored_from_worker",
		Reason:    strOrNil(gerbang.Alasan),
		AfterState: mustJSON(map[string]any{
			"ai_run_id":              saved.ID,
			"run_seq":                saved.RunSeq,
			"movement_count":         len(peta.Movements),
			"summary_status":         string(peta.Summary.Status),
			"coverage":               peta.Summary.Coverage,
			"engine_version":         derefA(peta.Summary.EngineVersion),
			"evidence_count":         len(bukti),
			"rubric_series":          derefA(peta.Summary.RubricSeries),
			"lsp_rubric_id":          derefA(gerbang.RubricID),
			"lsp_rubric_status":      derefA(gerbang.RubricStatus),
			"indicator_map_status":   gerbang.MapStatus,
			"skor_rubrik_dicabut":    gerbang.SkorDihapus,
			"batas_sha256":           res.BatasSHA256,
			"batas_gerakan_count":    len(peta.Movements),
			"label_tanpa_rubrik":     gerbang.LabelTanpaRubrik,
			"label_rubrik_tidak_sah": gerbang.LabelTidakSah,
		}),
	})
}

// alasanPenolakanEngine memeriksa apakah blok assessment adalah penolakan.
//
// Engine mengirim {"error":{"kind":...,"message":...}} ketika ia menolak
// menghitung (rubrik draf, definisi ukur kosong, segmen tidak bisa dipetakan).
// Itu jawaban yang sah, bukan kerusakan -- tetapi tidak ada hasil untuk
// disimpan, jadi jalurnya berbeda dari blok yang berisi movements.
func alasanPenolakanEngine(raw []byte) (string, bool) {
	var b struct {
		Error *struct {
			Kind     string          `json:"kind"`
			Message  string          `json:"message"`
			Lainnya  map[string]any  `json:"-"`
			ExtraRaw json.RawMessage `json:"-"`
		} `json:"error"`
	}
	if err := json.Unmarshal(raw, &b); err != nil {
		return "", false // bukan JSON sah: biarkan pemetaan yang melaporkan
	}
	if b.Error == nil {
		return "", false
	}
	kind := strings.TrimSpace(b.Error.Kind)
	msg := strings.TrimSpace(b.Error.Message)
	switch {
	case kind == "" && msg == "":
		return "engine menolak tanpa menyebut jenis atau alasan", true
	case kind == "":
		return msg, true
	case msg == "":
		return "engine menolak dengan jenis " + kind, true
	default:
		return kind + ": " + msg, true
	}
}

// catatPenolakanPenilaian menulis penolakan engine ke audit.
//
// Kegagalan menulis audit TIDAK menggagalkan job: penolakan penilaian tidak
// menghalangi hasil klasifikasi yang sudah sah, dan menggagalkan job karena
// audit gagal berarti menghukum pengguna atas masalah pencatatan. Galatnya
// dikembalikan hanya bila audit memang tidak bisa ditulis, supaya terlihat.
func (s *Service) catatPenolakanPenilaian(ctx context.Context, jobID, alasan string) error {
	// Status penilaian dicatat di sini, bukan hanya di audit: audit menjawab
	// "apa yang terjadi", kolom menjawab "keadaan sekarang". Tanpa kolom,
	// setiap pembaca harus menelusuri audit untuk tahu penilaian tidak terbit.
	if err := s.repo.SetJobAssessment(ctx, jobID, domain.AssessmentDitolak, errPtrOrNil(alasan)); err != nil {
		return fmt.Errorf("catat status penolakan penilaian job %s: %w", jobID, err)
	}
	err := s.catatAudit(ctx, domain.DecisionAudit{
		JobID:     jobID,
		ActorRole: strPtr("sistem"),
		Action:    "ai_run_rejected_by_engine",
		Reason:    strPtr(alasan),
	})
	if err != nil {
		return fmt.Errorf("catat penolakan penilaian job %s: %w", jobID, err)
	}
	return nil
}

// catatKegagalanPenilaian mencatat kegagalan TEKNIS lapisan penilaian.
//
// Dibedakan dari catatPenolakanPenilaian karena tindak lanjutnya berbeda:
// penolakan berarti rubrik/definisi yang harus diperbaiki, kegagalan teknis
// berarti infrastruktur atau kontrak data yang rusak. Menyamakan keduanya
// membuat bug mesin terbaca sebagai "rubrik belum disahkan".
//
// Mengembalikan nil bila pencatatannya berhasil: pemanggil BOLEH melanjutkan
// menyimpan segmentasi. Penilaian yang gagal tidak membatalkan analisis yang
// sudah sah.
func (s *Service) catatKegagalanPenilaian(ctx context.Context, jobID, status, alasan string) error {
	if err := s.repo.SetJobAssessment(ctx, jobID, status, errPtrOrNil(alasan)); err != nil {
		return fmt.Errorf("catat status penilaian job %s: %w", jobID, err)
	}
	if err := s.catatAudit(ctx, domain.DecisionAudit{
		JobID:     jobID,
		ActorRole: strPtr("sistem"),
		Action:    "ai_assessment_technical_failure",
		Reason:    strPtr(alasan),
		AfterState: mustJSON(map[string]any{
			"assessment_status": status,
			"segmentation_kept": true,
		}),
	}); err != nil {
		return fmt.Errorf("catat kegagalan penilaian job %s: %w", jobID, err)
	}
	return nil
}

// runSama melaporkan apakah dua run punya arti yang sama.
//
// Yang dibandingkan hanya isi yang menentukan hasil: movements_sha256 (gerakan
// yang sama), source_sha256 (video yang sama), dan engine_version (perhitungan
// yang sama). computed_at, id, dan run_seq sengaja tidak ikut: ketiganya selalu
// berbeda pada setiap percobaan dan tidak mengubah arti hasil.
func runSama(a, b domain.AIRun) bool {
	if a.MovementsSHA256 != b.MovementsSHA256 {
		return false
	}
	if derefStr(a.SourceSHA256) != derefStr(b.SourceSHA256) {
		return false
	}
	return derefStr(a.EngineVersion) == derefStr(b.EngineVersion)
}

// batasSumberDari memetakan mode segmentasi menjadi nilai kolom batas_sumber.
//
// Hanya dua nilai yang sah di DB. Mode lain (mis. "off") tidak punya batas,
// jadi nil -- bukan tebakan "manual".
func batasSumberDari(mode string) *string {
	switch mode {
	case "manual":
		return strPtr("manual")
	case "propose":
		return strPtr("propose")
	default:
		return nil
	}
}

// kanonVersionOrNil membaca field version dari dokumen kanonik.
//
// Versi dibaca DARI dokumen, bukan dari konstanta: yang harus tercatat adalah
// aturan yang benar-benar dipakai menghasilkan dokumen itu. Kalau kelak
// konstanta naik tetapi dokumen lama disimpan ulang, keduanya bisa berbeda.
func kanonVersionOrNil(raw []byte) *int {
	if len(raw) == 0 {
		return nil
	}
	var d struct {
		Version int `json:"version"`
	}
	if err := json.Unmarshal(raw, &d); err != nil || d.Version <= 0 {
		return nil
	}
	return &d.Version
}

func strOrNil(s string) *string {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return &s
}

func intOrNil(v int) *int {
	if v == 0 {
		return nil
	}
	return &v
}

func floatOrNil(v float64) *float64 {
	if v == 0 {
		return nil
	}
	return &v
}

func derefStr(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// isDuplicateRun menandai galat unique-constraint pada (job_id, run_seq).
//
// Diperiksa lewat teks galat karena adapter postgres tidak menerjemahkannya
// menjadi sentinel domain, dan menambah sentinel khusus untuk satu kasus
// balapan lebih banyak mengubah kontrak daripada nilainya. Bila adapter kelak
// menerjemahkannya, cabang ini tetap aman: teksnya tetap memuat nama constraint.
func isDuplicateRun(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	return strings.Contains(msg, "uq_raa_ai_runs_seq") ||
		(strings.Contains(msg, "duplicate key") && strings.Contains(msg, "run_seq"))
}
