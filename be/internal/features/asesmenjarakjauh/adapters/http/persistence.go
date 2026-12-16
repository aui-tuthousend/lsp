package http

// Handler riwayat verifikasi & integritas video (T04).
//
// Kedua endpoint memakai scope yang sama dengan endpoint lain di modul ini:
// wewenang dibangun dari klaim (scopeFor) dan diperiksa di service, bukan dari
// parameter klien.

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"

	"lsp/internal/platform/auth"
)

// GetRiwayat mengembalikan riwayat keputusan asesor, audit, bukti, dan potret
// hasil AI terakhir untuk satu job.
func (h *Handler) GetRiwayat(ctx context.Context, input *RiwayatInput) (*RiwayatOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	var idx *int
	if input.Idx >= 0 {
		v := input.Idx
		idx = &v
	}
	r, err := h.service.GetRiwayatVerifikasi(ctx, input.JobID, idx, scopeFor(claims))
	if err != nil {
		return nil, mapError(err)
	}

	body := RiwayatDTO{
		JobID:          r.JobID,
		VideoSHA256:    r.VideoHash,
		VideoBytes:     r.VideoBytes,
		HashAlgo:       "sha256",
		HashTersimpan:  r.VideoHash != "",
		RiwayatAsesor:  make([]AssessorReviewDTO, 0, len(r.Reviews)),
		Audit:          make([]AuditDTO, 0, len(r.Audit)),
		Bukti:          make([]EvidenceDTO, 0, len(r.Evidence)),
		KeputusanAkhir: false,
		CatatanPemisahan: "riwayat_asesor adalah keputusan manusia; hasil_ai adalah analisis mesin " +
			"yang tidak menetapkan kelulusan.",
	}
	if run := r.LatestRun; run != nil {
		body.HasilAi = &AIRunDTO{
			RunID:               run.ID,
			RunSeq:              run.RunSeq,
			ComputedAt:          run.ComputedAt.Format(time.RFC3339),
			MovementsSHA256:     run.MovementsSHA256,
			SourceSHA256:        run.SourceSHA256,
			BatasSHA256:         run.BatasSHA256,
			BatasKanonikVersion: run.BatasKanonikVersion,
			BatasSumber:         run.BatasSumber,
			ModelVersion:        run.ModelVersion,
			ModelSHA256:         run.ModelSHA256,
			SeqLen:              run.SeqLen,
			Stride:              run.Stride,
			BestEpoch:           run.BestEpoch,
			RubricSeries:        run.RubricSeries,
			RubricVersion:       run.RubricVersion,
			RubricSHA256:        run.RubricSHA256,
			RubricStatus:        run.RubricStatus,
			LspRubricID:         run.LSPRubricID,
			LspRubricStatus:     run.LSPRubricStatus,
			IndicatorMapStatus:  run.IndicatorMapStatus,
			FPSUsed:             run.FPSUsed,
			AIConfidence:        run.AIConfidence,
			EngineVersion:       run.EngineVersion,
		}
	}

	for _, v := range r.Reviews {
		dto := AssessorReviewDTO{
			ReviewID:         v.ID,
			Seq:              v.Seq,
			Idx:              v.Idx,
			Decision:         v.Decision,
			AssessorID:       v.AssessorID,
			ReviewedAt:       v.ReviewedAt.Format(time.RFC3339),
			AssessorNotes:    v.AssessorNotes,
			CorrectionReason: v.CorrectionReason,
			SupersedesID:     v.SupersedesID,
			MenunjukHasilAi:  v.AIRunID,
		}
		if len(v.AssessorResult) > 0 {
			dto.HasilAsesor = json.RawMessage(v.AssessorResult)
		}
		body.RiwayatAsesor = append(body.RiwayatAsesor, dto)
	}

	for _, a := range r.Audit {
		dto := AuditDTO{
			AuditID:   a.ID,
			Idx:       a.Idx,
			Action:    a.Action,
			ActorID:   a.ActorID,
			ActorRole: a.ActorRole,
			At:        a.At.Format(time.RFC3339),
			Reason:    a.Reason,
		}
		if len(a.BeforeState) > 0 {
			dto.BeforeState = json.RawMessage(a.BeforeState)
		}
		if len(a.AfterState) > 0 {
			dto.AfterState = json.RawMessage(a.AfterState)
		}
		body.Audit = append(body.Audit, dto)
	}

	for _, e := range r.Evidence {
		body.Bukti = append(body.Bukti, EvidenceDTO{
			EvidenceID:  e.ID,
			Idx:         e.Idx,
			IndicatorID: e.IndicatorID,
			Kind:        e.Kind,
			FrameStart:  e.FrameStart,
			FrameEnd:    e.FrameEnd,
			StartS:      e.StartS,
			EndS:        e.EndS,
			ClipRef:     e.ClipRef,
			RunID:       e.AIRunID,
		})
	}
	return &RiwayatOutput{Body: body}, nil
}

// GetIntegritas menghitung ulang hash video job dan membandingkannya dengan
// hash tersimpan.
//
// Berkas diambil lewat presigned GET (jalur yang sama dengan worker), bukan
// dibaca dari disk secara langsung: produksi memakai R2, dan endpoint yang
// hanya bekerja di dev bukan alat audit.
func (h *Handler) GetIntegritas(ctx context.Context, input *IntegritasInput) (*IntegritasOutput, error) {
	claims, ok := auth.ClaimsFromContext(ctx)
	if !ok {
		return nil, huma.Error401Unauthorized("unauthenticated")
	}
	ctx2, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()

	// Wewenang diperiksa lebih dulu lewat service (yang juga membaca job).
	riwayat, err := h.service.GetRiwayatVerifikasi(ctx2, input.JobID, nil, scopeFor(claims))
	if err != nil {
		return nil, mapError(err)
	}

	// Job object key dibaca lewat service (GetJobScoped sudah dijalankan di
	// atas, jadi pemanggilan ini tidak membuka data baru ke peran lain).
	job, err := h.service.GetJobScoped(ctx2, input.JobID, scopeFor(claims))
	if err != nil {
		return nil, mapError(err)
	}
	url, err := h.files.PresignedGetURL(ctx2, job.ObjectKey, 15*time.Minute)
	if err != nil {
		return nil, mapError(err)
	}
	req, err := http.NewRequestWithContext(ctx2, http.MethodGet, url, nil)
	if err != nil {
		return nil, huma.Error500InternalServerError("cannot build storage request")
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, huma.Error503ServiceUnavailable("cannot read video from storage")
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, huma.Error503ServiceUnavailable("storage returned status " + res.Status)
	}
	// Batas yang sama dengan unggahan: 512 MiB. Berkas lebih besar dari itu
	// tidak mungkin video latihan yang sah, dan membaca seluruhnya ke memori
	// akan menjatuhkan proses API.
	data, err := io.ReadAll(io.LimitReader(res.Body, 512<<20))
	if err != nil {
		return nil, huma.Error503ServiceUnavailable("cannot read video body")
	}

	hash, matches, err := h.service.PeriksaIntegritasVideo(ctx2, input.JobID, data, scopeFor(claims))
	if err != nil {
		return nil, mapError(err)
	}
	baru := riwayat.VideoHash == ""
	catatan := "hash cocok: berkas yang dianalisis sama dengan yang tersimpan"
	if baru {
		catatan = "hash belum pernah tersimpan; hash sekarang dihitung dan disimpan sebagai acuan"
	} else if !matches {
		catatan = "hash BERBEDA: isi berkas berubah sejak analisis; rentang frame pada bukti " +
			"tidak lagi menunjuk adegan yang sama"
	}
	return &IntegritasOutput{Body: IntegritasDTO{
		JobID:         input.JobID,
		HashAlgo:      "sha256",
		HashTersimpan: riwayat.VideoHash,
		HashSekarang:  hash,
		Cocok:         matches,
		HashBaru:      baru,
		Catatan:       catatan,
	}}, nil
}
