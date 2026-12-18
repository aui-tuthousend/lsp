package http

import (
	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/users/domain"
	"lsp/internal/platform/auth"
	httpplatform "lsp/internal/platform/http"
)

func RegisterRoutes(api huma.API, handler *Handler) {
	asesiOnly := auth.RequireRoles(string(domain.RoleAsesi))
	asesorOnly := auth.RequireRoles(string(domain.RoleAsesor))
	staffOnly := auth.RequireRoles(string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi))
	ownerOnly := requireApplicationOwnerOrRoles(handler)
	// Asesor (yang di-plotting) & validator boleh membaca detail permohonan untuk ditinjau.
	ownerOrStaff := requireApplicationOwnerOrRoles(handler,
		string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi),
		string(domain.RoleAsesor), string(domain.RoleValidator))

	// Asesi: buat/lanjutkan draft & daftar milik sendiri.
	huma.Post(api, "/apl01", handler.CreateDraft,
		asesiOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("apl01-create-draft", "Create or resume APL-01 draft", "Membuat draft APL-01 baru atau mengembalikan draft aktif milik asesi.", "APL-01"),
	)
	huma.Get(api, "/apl01/mine", handler.ListMine,
		asesiOnly,
		httpplatform.WithDoc("apl01-list-mine", "List my APL-01 applications", "Daftar permohonan milik asesi yang login (untuk resume draft).", "APL-01"),
	)

	// Admin/staff: daftar seluruh permohonan.
	huma.Get(api, "/apl01", handler.ListAll,
		staffOnly,
		httpplatform.WithDoc("apl01-list", "List APL-01 applications", "Daftar seluruh permohonan APL-01.", "APL-01"),
	)

	// Detail & pengisian step (asesi pemilik; staff boleh membaca).
	huma.Get(api, "/apl01/{id}", handler.Get,
		ownerOrStaff,
		httpplatform.WithDoc("apl01-get", "Get APL-01 application", "Ambil detail permohonan APL-01 beserta seluruh data step.", "APL-01"),
	)
	huma.Patch(api, "/apl01/{id}", handler.UpdateStep,
		ownerOnly,
		httpplatform.WithDoc("apl01-update-step", "Update current step", "Menyimpan step terakhir yang dikerjakan (untuk resume draft).", "APL-01"),
	)
	huma.Put(api, "/apl01/{id}/data", handler.PutData,
		ownerOnly,
		httpplatform.WithDoc("apl01-put-data", "Set certification data", "Menyimpan data sertifikasi (skema + tujuan asesmen).", "APL-01"),
	)
	huma.Put(api, "/apl01/{id}/documents", handler.PutDocuments,
		ownerOnly,
		httpplatform.WithDoc("apl01-put-documents", "Replace evidence documents", "Mengganti seluruh bukti kelengkapan dengan daftar yang dikirim.", "APL-01"),
	)
	huma.Put(api, "/apl01/{id}/schedule", handler.PutSchedule,
		ownerOnly,
		httpplatform.WithDoc("apl01-put-schedule", "Set assessment schedule", "Menyimpan jadwal asesmen yang diajukan asesi.", "APL-01"),
	)
	huma.Post(api, "/apl01/{id}/submit", handler.Submit,
		ownerOnly,
		httpplatform.WithDoc("apl01-submit", "Submit APL-01", "Validasi kelengkapan, submit permohonan, dan terbitkan token QR verifikasi.", "APL-01"),
	)
	huma.Post(api, "/apl01/verify", handler.Verify,
		auth.PublicOperation,
		httpplatform.WithDoc("apl01-verify", "Verify APL-01 via QR", "Konfirmasi hasil scan QR (tandatangan asesi); token menentukan permohonan.", "APL-01"),
	)
	huma.Get(api, "/apl01/verify/{token}", handler.VerifyStatus,
		auth.PublicOperation,
		httpplatform.WithDoc("apl01-verify-status", "Get QR verification status", "Status token verifikasi tanpa memakainya (menunggu/dipakai/...).", "APL-01"),
	)

	// Verifikasi admin (APPROVED/REJECTED + plotting asesor).
	huma.Post(api, "/apl01/{id}/decision", handler.Decide,
		staffOnly,
		httpplatform.WithDoc("apl01-decide", "Decide APL-01 application", "Menetapkan hasil verifikasi admin beserta plotting asesor.", "APL-01"),
	)

	// Plotting asesor (manager sertifikasi / admin).
	managerOnly := auth.RequireRoles(string(domain.RoleManagerSertifikasi), string(domain.RoleAdmin))
	huma.Post(api, "/apl01/{id}/assign-asesor", handler.AssignAsesor,
		managerOnly,
		httpplatform.WithDoc("apl01-assign-asesor", "Assign asesor to application", "Menugaskan asesor untuk permohonan yang sudah disetujui admin LSP.", "APL-01"),
	)
	// Path memakai prefix statis `asesor-candidates` agar tidak bentrok dengan
	// GET /apl01/verify/{token} pada ServeMux Go 1.22.
	huma.Get(api, "/apl01/asesor-candidates/{id}", handler.AsesorCandidates,
		managerOnly,
		httpplatform.WithDoc("apl01-asesor-candidates", "List asesor candidates", "Matriks kandidat asesor dari TUK jadwal beserta jumlah penugasan aktifnya.", "APL-01"),
	)

	// Asesor: terima / ajukan ke asesor lain (tolak) atas penugasan yang diterima.
	huma.Post(api, "/apl01/assignments/{id}/accept", handler.AcceptAssignment,
		asesorOnly,
		httpplatform.WithDoc("apl01-assignment-accept", "Accept asesor assignment", "Asesor menerima penugasan yang diberikan manager.", "APL-01"),
	)
	huma.Post(api, "/apl01/assignments/{id}/reject", handler.RejectAssignment,
		asesorOnly,
		httpplatform.WithDoc("apl01-assignment-reject", "Reject asesor assignment", "Asesor menolak penugasan (diajukan ke asesor lain).", "APL-01"),
	)

	// Zona eksperimental Admin LSP: hapus PERMANEN permohonan + seluruh turunannya.
	adminLspOnly := auth.RequireRoles(string(domain.RoleAdminLSP))
	huma.Delete(api, "/apl01/{id}", handler.Purge,
		adminLspOnly,
		httpplatform.WithStatus(204),
		httpplatform.WithDoc("apl01-purge", "Purge application", "Hapus permanen permohonan beserta seluruh turunannya (zona eksperimental Admin LSP).", "APL-01"),
	)

	// Zona eksperimental Admin LSP: generator permohonan lengkap (dev).
	huma.Post(api, "/apl01/dev/generate", handler.DevGenerate,
		adminLspOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("apl01-dev-generate", "Generate application (dev)", "Membuat permohonan lengkap secara otomatis untuk keperluan development (zona eksperimental Admin LSP).", "APL-01"),
	)
	// Zona eksperimental Admin LSP: opsi dropdown generator dev.
	huma.Get(api, "/apl01/dev/asesi", handler.DevListAsesi,
		adminLspOnly,
		httpplatform.WithDoc("apl01-dev-asesi", "List asesi (dev)", "Daftar user asesi untuk dropdown generator dev.", "APL-01"),
	)
	huma.Get(api, "/apl01/dev/asesor-candidates", handler.DevListAsesor,
		adminLspOnly,
		httpplatform.WithDoc("apl01-dev-asesor-candidates", "List asesor by TUK (dev)", "Daftar asesor terafiliasi sebuah TUK untuk dropdown generator dev.", "APL-01"),
	)
}
