package domain

// Pemetaan blok `assessment` dari engine Python ke tipe hasil AI di Go.
//
// Kenapa pemetaan ini ada di domain, bukan di adapter: ia menegakkan aturan
// T01 (unobservable tanpa nilai + alasan, coverage di ambang, batas PROPOSED
// tidak berskor) pada data yang datang dari luar proses. Menaruhnya di adapter
// berarti aturan itu bisa dilewati oleh adapter lain.
//
// Yang TIDAK dilakukan di sini: menerbitkan `AIScore`. Nilai `ai_score` diambil
// apa adanya dari engine, termasuk `null`. Engine sudah menolak menerbitkan skor
// bila batas belum diverifikasi atau coverage di bawah ambang; mengisinya ulang
// di sini akan mengarang angka.

import (
	"encoding/json"
	"fmt"
	"strings"
)

// Blok assessment yang dikirim engine (bentuk `laporan_lsp` di
// assessment/cli.py). Hanya field yang dipakai; sisanya diabaikan dengan sengaja
// karena mengikat ke setiap detail engine membuat perubahan kecil di Python
// mematahkan Go tanpa manfaat.
type assessmentBlock struct {
	JobID         *string `json:"job_id"`
	EngineVersion string  `json:"engine_version"`
	Movements     []struct {
		Idx            int      `json:"idx"`
		MovementID     *string  `json:"movement_id"`
		AIScore        *float64 `json:"ai_score"`
		Coverage       float64  `json:"coverage"`
		Status         string   `json:"status"`
		BoundarySource string   `json:"boundary_source"`
		StartFrame     *int     `json:"start_frame"`
		EndFrame       *int     `json:"end_frame"`
		StartS         *float64 `json:"start_s"`
		EndS           *float64 `json:"end_s"`
		Indicators     []struct {
			IndicatorID        string   `json:"indicator_id"`
			Nama               string   `json:"nama"`
			Satuan             string   `json:"satuan"`
			Nilai              *float64 `json:"nilai"`
			Status             string   `json:"status"`
			Skor01             *float64 `json:"skor_0_1"`
			Toleransi          *float64 `json:"toleransi"`
			Target             *float64 `json:"target"`
			Deviation          *float64 `json:"deviation"`
			BobotRubrik        *float64 `json:"bobot_rubrik"`
			Observability      float64  `json:"observability"`
			NFramesTotal       int      `json:"n_frames_total"`
			NFramesObserved    int      `json:"n_frames_observed"`
			AlasanUnobservable *string  `json:"alasan_unobservable"`
			RisikoObservasi    *string  `json:"risiko_observasi"`
			ErrorCode          *string  `json:"error_code"`
			TimestampStart     *float64 `json:"timestamp_start"`
			TimestampEnd       *float64 `json:"timestamp_end"`
			FrameStart         *int     `json:"frame_start"`
			FrameEnd           *int     `json:"frame_end"`
			ClipRef            *string  `json:"clip_ref"`
			Rekomendasi        *string  `json:"rekomendasi"`
			RekomendasiStatus  *string  `json:"rekomendasi_status"`
		} `json:"indicators"`
	} `json:"movements"`
	Summary struct {
		RubricSeries         *string  `json:"rubric_series"`
		RubricVersion        *int     `json:"rubric_version"`
		RubricStatus         *string  `json:"rubric_status"`
		Status               string   `json:"status"`
		AITechnicalScore     *float64 `json:"ai_technical_score"`
		Coverage             float64  `json:"coverage"`
		AssessmentConfidence *float64 `json:"assessment_confidence"`
		CoverageMinimum      *float64 `json:"coverage_minimum"`
		Penolakan            []string `json:"penolakan"`
		EngineVersion        *string  `json:"engine_version"`
	} `json:"summary"`
	KeputusanAkhir bool `json:"keputusan_akhir"`
	// Dikecualikan dan MovementIDSumber tidak dipetakan: keduanya keterangan
	// proses pemilihan segmen, bukan hasil penilaian. Isinya tetap tersimpan
	// utuh di AIRun.AIResult.
}

// boundarySourceDari menerjemahkan nilai `boundary_source` dari engine.
//
// Menerima kedua bentuk (huruf kecil dari engine, huruf besar dari domain)
// tetapi MENOLAK nilai lain. Menganggap nilai tak dikenal sebagai PROPOSED
// akan menyamarkan kesalahan pemetaan sebagai keadaan data -- dan PROPOSED
// berarti "jangan terbitkan skor", jadi salahnya tidak akan terlihat sebagai
// salah.
func boundarySourceDari(v string) (BoundarySource, error) {
	switch strings.ToUpper(strings.TrimSpace(v)) {
	case string(BoundaryProposed):
		return BoundaryProposed, nil
	case string(BoundaryVerified):
		return BoundaryVerified, nil
	case "":
		// Engine lama tidak mengirim field ini. Default PROPOSED adalah pilihan
		// yang aman: tidak menerbitkan skor lebih baik daripada menerbitkan
		// skor dari batas yang tidak diketahui statusnya.
		return BoundaryProposed, nil
	}
	return "", fmt.Errorf("boundary_source %q tidak dikenal (sah: PROPOSED, VERIFIED)", v)
}

// AssessmentResult adalah hasil pemetaan satu blok assessment.
type AssessmentResult struct {
	Movements []AIMovement
	Summary   AISummary
	// Evidence adalah temuan ber-timestamp per indikator, siap disimpan ke
	// tabel bukti. Dipisah dari AIMovement karena tabelnya berbeda dan
	// FK-nya butuh ai_run_id yang baru diketahui setelah run tersimpan.
	Evidence []AIEvidence
}

// AssessmentParseError menandai blok assessment yang tidak bisa dipakai.
// Berbeda dari ErrRubricNotSah: yang ini berarti bentuk JSON-nya rusak, bukan
// aturan penilaian yang menolak.
type AssessmentParseError struct{ msg string }

func (e AssessmentParseError) Error() string { return e.msg }

// PetakanAssessment mengubah blok assessment engine menjadi tipe domain.
//
// Gerbang yang ditegakkan:
//   - `keputusan_akhir` wajib false. Bila engine mengirim true, blok itu tidak
//     dipakai: sistem ini tidak menetapkan kelulusan dari AI, dan menerimanya
//     berarti membuka jalan bagi klien untuk menyimpulkan kelulusan dari skor.
//   - Gerakan tanpa MovementID ditolak. Menyimpannya membuat gerbang rubrik
//     tidak bisa memeriksa apa pun (tidak ada rubrik untuk label kosong).
//   - Indikator unobservable wajib tanpa nilai DAN beralasan; yang terukur
//     wajib punya nilai. Ini aturan T01, diperiksa ulang di sini karena data
//     datang dari proses lain.
//   - Skor hanya pada batas VERIFIED (aturan yang sama dengan asesor).
//
// Semua gerakan divalidasi sebelum satu baris pun dikembalikan: hasil setengah
// jadi yang tampak lengkap lebih berbahaya daripada penolakan.
func PetakanAssessment(jobID string, raw []byte) (AssessmentResult, error) {
	var blok assessmentBlock
	if err := json.Unmarshal(raw, &blok); err != nil {
		return AssessmentResult{}, AssessmentParseError{
			msg: fmt.Sprintf("blok assessment bukan JSON sah: %v", err),
		}
	}
	if blok.KeputusanAkhir {
		return AssessmentResult{}, AssessmentParseError{
			msg: "blok assessment menyatakan keputusan_akhir=true; sistem tidak " +
				"menetapkan kelulusan dari AI, blok ini ditolak",
		}
	}

	out := AssessmentResult{}
	for _, m := range blok.Movements {
		if m.MovementID == nil || *m.MovementID == "" {
			return AssessmentResult{}, AssessmentParseError{
				msg: fmt.Sprintf(
					"gerakan idx %d tidak punya movement_id; tanpa label, gerbang "+
						"rubrik tidak bisa memeriksa apa pun", m.Idx),
			}
		}
		mvID := *m.MovementID
		// Engine mengirim `boundary_source` huruf kecil ("proposed"/"verified"),
		// sedangkan domain dan enum DB memakai huruf besar. Diterjemahkan di
		// sini -- satu tempat -- bukan dilonggarkan di domain: nilai enum yang
		// tidak dikenal harus tetap ditolak, bukan dianggap PROPOSED diam-diam.
		src, err := boundarySourceDari(m.BoundarySource)
		if err != nil {
			return AssessmentResult{}, AssessmentParseError{
				msg: fmt.Sprintf("gerakan idx %d: %v", m.Idx, err),
			}
		}
		mv := AIMovement{
			JobID:          jobID,
			Idx:            m.Idx,
			MovementID:     &mvID,
			AIScore:        m.AIScore,
			Coverage:       m.Coverage,
			Status:         AIStatus(m.Status),
			BoundarySource: src,
			StartFrame:     m.StartFrame,
			EndFrame:       m.EndFrame,
			StartS:         m.StartS,
			EndS:           m.EndS,
		}
		if v := blok.EngineVersion; v != "" {
			mv.EngineVersion = &v
		}

		for _, ind := range m.Indicators {
			mv.Indicators = append(mv.Indicators, AIIndicator{
				IndicatorID:        ind.IndicatorID,
				Nama:               ind.Nama,
				Satuan:             ind.Satuan,
				Nilai:              ind.Nilai,
				Status:             ind.Status,
				Skor01:             ind.Skor01,
				Toleransi:          ind.Toleransi,
				Target:             ind.Target,
				Deviation:          ind.Deviation,
				BobotRubrik:        ind.BobotRubrik,
				Observability:      ind.Observability,
				NFramesTotal:       ind.NFramesTotal,
				NFramesObserved:    ind.NFramesObserved,
				AlasanUnobservable: ind.AlasanUnobservable,
				RisikoObservasi:    ind.RisikoObservasi,
				ErrorCode:          ind.ErrorCode,
				TimestampStart:     ind.TimestampStart,
				TimestampEnd:       ind.TimestampEnd,
				FrameStart:         ind.FrameStart,
				FrameEnd:           ind.FrameEnd,
				ClipRef:            ind.ClipRef,
				Rekomendasi:        ind.Rekomendasi,
				RekomendasiStatus:  ind.RekomendasiStatus,
			})

			// Bukti hanya untuk temuan yang menyimpang DAN rentang frame-nya
			// diketahui. Bukti tanpa rentang frame tidak bisa dipotong dari
			// video, jadi menyimpannya hanya menambah baris yang tidak bisa
			// dipakai -- tabel bukti menuntut frame_start < frame_end.
			if ind.Status == AINeedsImprovement &&
				ind.FrameStart != nil && ind.FrameEnd != nil &&
				*ind.FrameStart < *ind.FrameEnd && ind.ClipRef != nil && *ind.ClipRef != "" {
				ev := AIEvidence{
					JobID:       jobID,
					Idx:         m.Idx,
					Kind:        EvidenceIndicatorFinding,
					IndicatorID: &ind.IndicatorID,
					FrameStart:  *ind.FrameStart,
					FrameEnd:    *ind.FrameEnd,
					ClipRef:     *ind.ClipRef,
				}
				if ind.TimestampStart != nil {
					ev.StartS = *ind.TimestampStart
				}
				if ind.TimestampEnd != nil {
					ev.EndS = *ind.TimestampEnd
				}
				// Tabel bukti menuntut 0 <= start_s < end_s. Temuan yang hanya
				// membawa frame (tanpa detik) memakai detik dari frame itu, dan
				// yang tidak punya keduanya dilewati: baris bukti dengan
				// start_s == end_s melanggar CHECK, dan memaksanya menjadi
				// rentang karangan lebih buruk daripada tidak ada baris.
				if ev.StartS >= ev.EndS && ind.FrameStart != nil && ind.FrameEnd != nil {
					ev.StartS = 0
					ev.EndS = 0
				}
				if ev.EndS > ev.StartS {
					out.Evidence = append(out.Evidence, ev)
				}
			}
		}

		if err := ValidasiAIMovement(mv); err != nil {
			return AssessmentResult{}, fmt.Errorf(
				"gerakan idx %d (%s): %w", m.Idx, mvID, err)
		}
		out.Movements = append(out.Movements, mv)
	}

	sum := AISummary{
		JobID:                jobID,
		RubricSeries:         blok.Summary.RubricSeries,
		RubricVersion:        blok.Summary.RubricVersion,
		RubricStatus:         blok.Summary.RubricStatus,
		Status:               AIStatus(blok.Summary.Status),
		AITechnicalScore:     blok.Summary.AITechnicalScore,
		Coverage:             blok.Summary.Coverage,
		AssessmentConfidence: blok.Summary.AssessmentConfidence,
		CoverageMinimum:      blok.Summary.CoverageMinimum,
		Penolakan:            blok.Summary.Penolakan,
		EngineVersion:        blok.Summary.EngineVersion,
	}
	// Engine menulis versinya di dua tempat: `engine_version` tingkat blok dan
	// `summary.engine_version`. Yang di summary boleh kosong sementara yang di
	// blok selalu ada; tanpa cadangan ini provenance engine hilang padahal
	// nilainya tersedia, dan run dari engine berbeda jadi tidak bisa dibedakan.
	if sum.EngineVersion == nil && blok.EngineVersion != "" {
		v := blok.EngineVersion
		sum.EngineVersion = &v
	}
	if sum.Penolakan == nil {
		sum.Penolakan = []string{}
	}
	out.Summary = sum
	return out, nil
}
