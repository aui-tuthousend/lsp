package http

import (
	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/users/domain"
	"lsp/internal/platform/auth"
	httpplatform "lsp/internal/platform/http"
)

func RegisterRoutes(api huma.API, handler *Handler) {
	adminOnly := auth.RequireRoles(string(domain.RoleAdmin))
	// Daftar TUK boleh dibaca asesi (dipakai saat memilih lokasi asesmen pada
	// APL-01) dan staff (verifikasi admin LSP/manager); mutasi tetap khusus admin.
	tukReaders := auth.RequireRoles(string(domain.RoleAdmin), string(domain.RoleAsesi),
		string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi), string(domain.RoleAsesor), string(domain.RoleValidator))

	huma.Post(api, "/tuks", handler.Create,
		adminOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("tuks-create", "Create TUK", "Membuat master data Tempat Uji Kompetensi.", "TUK"),
	)
	huma.Get(api, "/tuks", handler.List,
		tukReaders,
		httpplatform.WithDoc("tuks-list", "List TUK", "Daftar master data Tempat Uji Kompetensi.", "TUK"),
	)
	huma.Get(api, "/tuks/{id}", handler.Get,
		adminOnly,
		httpplatform.WithDoc("tuks-get", "Get TUK", "Ambil detail Tempat Uji Kompetensi.", "TUK"),
	)
	huma.Patch(api, "/tuks/{id}", handler.Update,
		adminOnly,
		httpplatform.WithDoc("tuks-update", "Update TUK", "Ubah sebagian master data Tempat Uji Kompetensi.", "TUK"),
	)
	huma.Delete(api, "/tuks/{id}", handler.Delete,
		adminOnly,
		httpplatform.WithStatus(204),
		httpplatform.WithDoc("tuks-delete", "Delete TUK", "Soft-delete master data Tempat Uji Kompetensi.", "TUK"),
	)

	// Master jenis TUK (Mandiri / Sewaktu / Tempat Kerja). Dibaca asesi (dipakai
	// saat memilih jenis TUK pada APL-01) dan staff; mutasi khusus admin.
	huma.Post(api, "/tuk-types", handler.CreateTukType,
		adminOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("tuk-types-create", "Create TUK type", "Membuat master jenis TUK.", "TUK"),
	)
	huma.Get(api, "/tuk-types", handler.ListTukTypes,
		tukReaders,
		httpplatform.WithDoc("tuk-types-list", "List TUK types", "Daftar master jenis TUK.", "TUK"),
	)
	huma.Get(api, "/tuk-types/{id}", handler.GetTukType,
		tukReaders,
		httpplatform.WithDoc("tuk-types-get", "Get TUK type", "Ambil detail jenis TUK.", "TUK"),
	)
	huma.Patch(api, "/tuk-types/{id}", handler.UpdateTukType,
		adminOnly,
		httpplatform.WithDoc("tuk-types-update", "Update TUK type", "Ubah sebagian master jenis TUK.", "TUK"),
	)
	huma.Delete(api, "/tuk-types/{id}", handler.DeleteTukType,
		adminOnly,
		httpplatform.WithStatus(204),
		httpplatform.WithDoc("tuk-types-delete", "Delete TUK type", "Hapus master jenis TUK.", "TUK"),
	)
}
