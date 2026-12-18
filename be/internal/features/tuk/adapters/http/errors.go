package http

import (
	"errors"

	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/tuk/domain"
)

func mapError(err error) error {
	if err == nil {
		return nil
	}
	switch {
	case errors.Is(err, domain.ErrNotFound):
		return huma.Error404NotFound("tuk not found")
	case errors.Is(err, domain.ErrConflict):
		return huma.Error409Conflict("tuk already exists")
	case errors.Is(err, domain.ErrTukTypeNotFound):
		return huma.Error404NotFound("tuk type not found")
	case errors.Is(err, domain.ErrTukTypeConflict):
		return huma.Error409Conflict("tuk type already exists")
	case errors.Is(err, domain.ErrTukTypeInUse):
		return huma.Error409Conflict("tuk type is in use")
	default:
		return err
	}
}
