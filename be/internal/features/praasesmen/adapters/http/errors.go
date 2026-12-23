package http

import (
	"errors"

	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/praasesmen/domain"
)

func mapError(err error) error {
	if err == nil {
		return nil
	}
	switch {
	case errors.Is(err, domain.ErrNotFound):
		return huma.Error404NotFound("reasonable adjustment not found")
	case errors.Is(err, domain.ErrConflict):
		return huma.Error409Conflict("reasonable adjustment already exists")
	case errors.Is(err, domain.ErrNotDraft):
		return huma.Error409Conflict("reasonable adjustment is not a draft")
	case errors.Is(err, domain.ErrLocked):
		return huma.Error409Conflict("reasonable adjustment is locked after submission")
	case errors.Is(err, domain.ErrNotEligible):
		return huma.Error409Conflict("application is not eligible for reasonable adjustment")
	case errors.Is(err, domain.ErrIncomplete):
		return huma.Error422UnprocessableEntity("reasonable adjustment is incomplete")
	case errors.Is(err, domain.ErrAgreementIncomplete):
		return huma.Error422UnprocessableEntity("bukti, tanggal, dan waktu pelaksanaan wajib diisi")
	case errors.Is(err, domain.ErrScheduleInvalid):
		return huma.Error422UnprocessableEntity("tanggal pelaksanaan harus setelah tanggal pengajuan permohonan")
	case errors.Is(err, domain.ErrPotentialRequired):
		return huma.Error422UnprocessableEntity("potensi asesi wajib dipilih sebelum mengajukan")
	case errors.Is(err, domain.ErrAK07NotSigned):
		return huma.Error409Conflict("FR.AK.07 harus ditandatangani asesor sebelum mengajukan FR.AK.01")
	case errors.Is(err, domain.ErrInvalidToken):
		return huma.Error400BadRequest("invalid or expired verification token")
	case errors.Is(err, domain.ErrTokenUsed):
		return huma.Error409Conflict("verification token already used")
	case errors.Is(err, domain.ErrInUse):
		return huma.Error409Conflict("reasonable adjustment master is still in use")
	case errors.Is(err, domain.ErrNotSubmitted):
		return huma.Error409Conflict("assessment appeal is not submitted")
	case errors.Is(err, domain.ErrNoteRequired):
		return huma.Error422UnprocessableEntity("note is required when rejecting an appeal")
	case errors.Is(err, domain.ErrStepLocked):
		return huma.Error409Conflict("previous step is not completed yet")
	case errors.Is(err, domain.ErrSignerOrder):
		return huma.Error409Conflict("asesor must verify before asesi")
	case errors.Is(err, domain.ErrNotAccepted):
		return huma.Error409Conflict("pre-assessment is not ready for validation")
	case errors.Is(err, domain.ErrPreAssessmentNotValidated):
		return huma.Error409Conflict("pra-asesmen harus divalidasi validator sebelum mengisi rekaman asesmen")
	case errors.Is(err, domain.ErrMUKAlreadyActive):
		return huma.Error409Conflict("sudah ada MUK aktif, nonaktifkan MUK tersebut terlebih dahulu")
	default:
		return err
	}
}
