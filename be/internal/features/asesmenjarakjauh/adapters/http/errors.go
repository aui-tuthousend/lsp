package http

import (
	"errors"

	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/asesmenjarakjauh/domain"
)

// mapError menerjemahkan sentinel error domain ke status HTTP.
func mapError(err error) error {
	if err == nil {
		return nil
	}
	switch {
	case errors.Is(err, domain.ErrJobNotFound):
		return huma.Error404NotFound("remote assessment job not found")
	case errors.Is(err, domain.ErrJobForbidden):
		// 403 eksplisit: aktor sah tetapi tidak ditugaskan ke job ini. Ini yang
		// diminta aturan "asesor tanpa penugasan mendapat 403".
		return huma.Error403Forbidden("you are not assigned to this assessment job")
	case errors.Is(err, domain.ErrParticipantNotFound):
		return huma.Error404NotFound("assessment participant not found")
	case errors.Is(err, domain.ErrMovementNotFound):
		return huma.Error404NotFound("movement not found")
	case errors.Is(err, domain.ErrRubricNotFound):
		return huma.Error404NotFound("rubric not found")
	case errors.Is(err, domain.ErrConflict):
		return huma.Error409Conflict("remote assessment record conflicts with existing data")
	case errors.Is(err, domain.ErrMovementLocked):
		return huma.Error409Conflict("movement boundary is already verified")
	case errors.Is(err, domain.ErrRubricNotSah):
		// Rubrik masih draf: skor teknik belum boleh dihitung.
		return huma.Error422UnprocessableEntity("rubric is not yet ratified")
	case errors.Is(err, domain.ErrCannotScore):
		return huma.Error422UnprocessableEntity("cannot score: boundary not verified or rubric not ratified")
	case errors.Is(err, domain.ErrInvalidScore):
		return huma.Error400BadRequest("indicator score must be between 0 and 5")
	case errors.Is(err, domain.ErrUnknownCriterion):
		return huma.Error400BadRequest("criterion is not part of the ratified rubric")
	case errors.Is(err, domain.ErrNoRubricForMovement):
		return huma.Error422UnprocessableEntity("no active rubric for this movement label")
	case errors.Is(err, domain.ErrInvalidObjectKey):
		return huma.Error400BadRequest("invalid object key")
	case errors.Is(err, domain.ErrObjectKeyNotOwned):
		// Bentuk sah tapi objek milik user lain: IDOR attempt.
		return huma.Error403Forbidden("object does not belong to the caller")
	case errors.Is(err, domain.ErrObjectNotFound):
		return huma.Error404NotFound("object not found in storage")
	case errors.Is(err, domain.ErrCategoryUnavailable):
		// 422, bukan 400: permintaan sah bentuknya, hanya kategorinya belum
		// punya model analisis. UI menampilkan pesan dari katalog kategori.
		return huma.Error422UnprocessableEntity("drill category is not available for upload yet")
	case errors.Is(err, domain.ErrInvalidSegmentation):
		return huma.Error400BadRequest("invalid segmentation data")
	case errors.Is(err, domain.ErrAnalyzerUnavailable):
		return huma.Error503ServiceUnavailable("movement analyzer is unavailable")

	// Hasil analisis AI. Invariant pelaporan dipetakan ke 422: bentuk
	// permintaannya sah, tetapi hasilnya tidak boleh disimpan karena akan
	// menghasilkan laporan yang salah (mis. unobservable yang diberi nilai).
	case errors.Is(err, domain.ErrAIUnobservableHasValue),
		errors.Is(err, domain.ErrAIUnobservableNoReason),
		errors.Is(err, domain.ErrAIObservedNoValue),
		errors.Is(err, domain.ErrAIScoreMissing),
		errors.Is(err, domain.ErrAIScoreOnIncomplete),
		errors.Is(err, domain.ErrAIScoreOnUnverifiedBoundary),
		errors.Is(err, domain.ErrAIInvalidObservability),
		errors.Is(err, domain.ErrAIInvalidFrames),
		errors.Is(err, domain.ErrAIInvalidCoverage):
		return huma.Error422UnprocessableEntity(err.Error())
	case errors.Is(err, domain.ErrAIUnknownStatus):
		return huma.Error400BadRequest("unknown AI indicator status")
	case errors.Is(err, domain.ErrAIScoreOutOfRange):
		return huma.Error400BadRequest("AI score must be between 0 and 100")
	case errors.Is(err, domain.ErrAINoRubricForMovement):
		// Rubrik tidak ada / belum disahkan: penilaian operasional ditolak.
		return huma.Error422UnprocessableEntity("no ratified rubric for this movement; AI assessment refused")

	// Persistensi & riwayat (T04). Bentuk permintaan sah tetapi datanya tidak
	// bisa dipertanggungjawabkan (hash salah format, bukti tanpa rentang frame,
	// koreksi tanpa rujukan) -> 422. Nilai yang jelas salah bentuk -> 400.
	case errors.Is(err, domain.ErrRunNotFound):
		return huma.Error404NotFound("AI run not found")
	case errors.Is(err, domain.ErrInvalidHash):
		return huma.Error400BadRequest("hash must be 64 lowercase hex characters (sha256)")
	case errors.Is(err, domain.ErrHashMismatch):
		return huma.Error409Conflict("stored hash does not match the file content")
	case errors.Is(err, domain.ErrInvalidRunSeq),
		errors.Is(err, domain.ErrInvalidWindowGeometry),
		errors.Is(err, domain.ErrInvalidConfidence),
		errors.Is(err, domain.ErrInvalidFPS),
		errors.Is(err, domain.ErrInvalidReviewSeq),
		errors.Is(err, domain.ErrInvalidDecision),
		errors.Is(err, domain.ErrInvalidAuditAction):
		return huma.Error400BadRequest(err.Error())
	case errors.Is(err, domain.ErrInvalidMovementsJSON),
		errors.Is(err, domain.ErrInvalidAIResult),
		errors.Is(err, domain.ErrInvalidEvidence),
		errors.Is(err, domain.ErrAssessorRequired),
		errors.Is(err, domain.ErrCorrectionReasonRequired),
		errors.Is(err, domain.ErrCorrectionTargetRequired):
		return huma.Error422UnprocessableEntity(err.Error())
	}
	return huma.Error500InternalServerError("internal server error")
}
