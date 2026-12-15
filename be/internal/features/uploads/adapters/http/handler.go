package http

import (
	"context"

	"lsp/internal/features/uploads/app"
	"lsp/internal/platform/auth"
)

type Handler struct {
	service *app.Service
}

func NewHandler(service *app.Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) Presign(ctx context.Context, input *PresignInput) (*PresignOutput, error) {
	// Purpose ber-prefix user (video) butuh identitas pemilik. Operasi ini
	// publik karena dipakai saat pendaftaran; klaim dibaca bila ada.
	var userID string
	if claims, ok := auth.ClaimsFromContext(ctx); ok {
		userID = claims.UserID
	}
	result, err := h.service.Presign(ctx, app.PresignCommand{
		Purpose:        input.Body.Purpose,
		ContentType:    input.Body.ContentType,
		DocumentTypeID: input.Body.DocumentTypeID,
		UserID:         userID,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return &PresignOutput{Body: PresignResponse{
		ObjectKey: result.ObjectKey,
		UploadURL: result.UploadURL,
		ExpiresIn: result.ExpiresIn,
	}}, nil
}
