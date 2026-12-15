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
	}
	return huma.Error500InternalServerError("internal server error")
}
