package http

import (
	"context"

	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/auth"
)

// applicationOwnerOf memetakan path param `application_id` menjadi id user
// pemilik sesuai `pick` (asesi pemilik permohonan atau asesor yang di-plotting).
func applicationOwnerOf(handler *Handler, pick func(domain.ApplicationContext) string) func(context.Context, string) (string, bool) {
	return func(ctx context.Context, applicationID string) (string, bool) {
		appCtx, err := handler.service.ApplicationContext(ctx, applicationID)
		if err != nil {
			return "", false
		}
		owner := pick(appCtx)
		if owner == "" {
			return "", false
		}
		return owner, true
	}
}

// requireApplicationRead: asesi pemilik, asesor, atau staff boleh membaca.
func requireApplicationRead(handler *Handler, roles ...string) func(*huma.Operation) {
	return auth.RequireOwnerOrRoles("application_id", applicationOwnerOf(handler, func(c domain.ApplicationContext) string {
		return c.UserID
	}), roles...)
}

// requireApplicationAsesor: asesor yang di-plotting, atau staff (untuk mutasi).
func requireApplicationAsesor(handler *Handler, roles ...string) func(*huma.Operation) {
	return auth.RequireOwnerOrRoles("application_id", applicationOwnerOf(handler, func(c domain.ApplicationContext) string {
		if c.AsesorID == nil {
			return ""
		}
		return *c.AsesorID
	}), roles...)
}

// requireApplicationOwner: hanya asesi pemilik permohonan (untuk mutasi asesi).
func requireApplicationOwner(handler *Handler) func(*huma.Operation) {
	return auth.RequireOwnerOrRoles("application_id", applicationOwnerOf(handler, func(c domain.ApplicationContext) string {
		return c.UserID
	}))
}
