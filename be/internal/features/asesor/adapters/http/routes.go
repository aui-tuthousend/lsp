package http

import (
	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/users/domain"
	"lsp/internal/platform/auth"
	httpplatform "lsp/internal/platform/http"
)

func RegisterRoutes(api huma.API, handler *Handler) {
	// Daftar asesor juga dibaca manager sertifikasi untuk plotting asesor.
	adminOrManager := auth.RequireRoles(string(domain.RoleAdmin), string(domain.RoleManagerSertifikasi))
	// Asesor boleh membaca/mengubah profil & sertifikasinya sendiri; admin tetap
	// dapat mengelola semuanya. Operasi selalu di-scope ke `user_id` pada path.
	selfOrAdmin := auth.RequireSelfOrRoles("user_id", string(domain.RoleAdmin))
	// Baca profil & sertifikasi asesor juga boleh oleh manager sertifikasi
	// (untuk meninjau kelayakan asesor), selain asesor sendiri & admin.
	selfAdminOrManager := auth.RequireSelfOrRoles("user_id", string(domain.RoleAdmin), string(domain.RoleManagerSertifikasi))

	huma.Get(api, "/asesor-profiles", handler.List,
		adminOrManager,
		httpplatform.WithDoc("asesor-profiles-list", "List asesor profiles", "Daftar profil asesor beserta batas penugasan harian.", "Asesor Profiles"),
	)
	huma.Get(api, "/asesor-profiles/{user_id}", handler.Get,
		selfOrAdmin,
		httpplatform.WithDoc("asesor-profiles-get", "Get asesor profile", "Ambil profil asesor (batas penugasan harian).", "Asesor Profiles"),
	)
	huma.Patch(api, "/asesor-profiles/{user_id}", handler.UpdateProfile,
		selfOrAdmin,
		httpplatform.WithDoc("asesor-profiles-update", "Update asesor profile", "Ubah sebagian profil asesor.", "Asesor Profiles"),
	)

	huma.Get(api, "/asesor-profiles/{user_id}/certifications", handler.ListCertifications,
		selfAdminOrManager,
		httpplatform.WithDoc("asesor-certifications-list", "List asesor certifications", "Daftar sertifikasi milik seorang asesor.", "Asesor Certifications"),
	)
	huma.Post(api, "/asesor-profiles/{user_id}/certifications", handler.CreateCertification,
		selfOrAdmin,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("asesor-certifications-create", "Create asesor certification", "Tambah satu sertifikasi untuk asesor.", "Asesor Certifications"),
	)
	huma.Patch(api, "/asesor-profiles/{user_id}/certifications/{cert_id}", handler.UpdateCertification,
		selfOrAdmin,
		httpplatform.WithDoc("asesor-certifications-update", "Update asesor certification", "Ubah sebagian data sertifikasi asesor.", "Asesor Certifications"),
	)
	huma.Delete(api, "/asesor-profiles/{user_id}/certifications/{cert_id}", handler.DeleteCertification,
		selfOrAdmin,
		httpplatform.WithStatus(204),
		httpplatform.WithDoc("asesor-certifications-delete", "Delete asesor certification", "Hapus satu sertifikasi asesor.", "Asesor Certifications"),
	)
}
