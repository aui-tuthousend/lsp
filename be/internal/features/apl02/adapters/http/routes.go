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
	asesiOrAsesor := auth.RequireRoles(string(domain.RoleAsesi), string(domain.RoleAsesor))
	staffOnly := auth.RequireRoles(string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi))
	readAccess := requireAssessmentRead(handler,
		string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi), string(domain.RoleAsesor), string(domain.RoleValidator))
	// Baca asesmen mandiri berdasarkan id permohonan APL-01 (untuk export).
	readAccessByApplication := requireApplicationRead(handler,
		string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi), string(domain.RoleAsesor), string(domain.RoleValidator))
	ownerOnly := requireAssessmentOwner(handler)
	asesorOrStaff := requireAssessmentAsesor(handler,
		string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi))
	// Hanya asesor yang di-plotting (bukan staff) untuk penilaian per unit.
	asesorAssignedOnly := requireAssessmentAsesor(handler)

	// Asesi: buat/ambil asesmen mandiri untuk permohonan SUBMITTED/APPROVED.
	huma.Post(api, "/apl02", handler.Create,
		asesiOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("apl02-create", "Create or resume APL-02", "Membuat atau mengembalikan asesmen mandiri (APL-02) untuk sebuah permohonan.", "APL-02"),
	)
	huma.Get(api, "/apl02/mine", handler.ListMine,
		asesiOnly,
		httpplatform.WithDoc("apl02-list-mine", "List my APL-02", "Daftar asesmen mandiri milik asesi yang login.", "APL-02"),
	)
	// Staff: seluruh asesmen mandiri (antrian verifikasi admin).
	huma.Get(api, "/apl02", handler.ListAll,
		staffOnly,
		httpplatform.WithDoc("apl02-list", "List all APL-02", "Daftar seluruh asesmen mandiri (antrian verifikasi), dapat difilter status.", "APL-02"),
	)
	// Asesor: penugasan yang menunggu tindakan (PENDING) miliknya sendiri.
	huma.Get(api, "/apl02/assigned", handler.ListAssigned,
		asesorOnly,
		httpplatform.WithDoc("apl02-list-assigned", "List my asesor assignments", "Daftar penugasan (PENDING) milik asesor yang login.", "APL-02"),
	)
	huma.Get(api, "/apl02/{id}", handler.Get,
		readAccess,
		httpplatform.WithDoc("apl02-get", "Get APL-02", "Ambil detail asesmen mandiri beserta seluruh jawaban unit.", "APL-02"),
	)
	// Baca asesmen mandiri berdasarkan id permohonan APL-01 (404 bila belum dibuat).
	huma.Get(api, "/apl02/by-application/{application_id}", handler.GetByApplication,
		readAccessByApplication,
		httpplatform.WithDoc("apl02-get-by-application", "Get APL-02 by application", "Ambil asesmen mandiri milik sebuah permohonan APL-01 (404 bila belum dibuat).", "APL-02"),
	)
	huma.Put(api, "/apl02/{id}/units", handler.PutUnits,
		ownerOnly,
		httpplatform.WithDoc("apl02-put-units", "Save APL-02 answers", "Menyimpan jawaban per unit kompetensi beserta berkas bukti.", "APL-02"),
	)
	huma.Post(api, "/apl02/{id}/submit", handler.Submit,
		ownerOnly,
		httpplatform.WithDoc("apl02-submit", "Submit APL-02", "Validasi kelengkapan, submit asesmen mandiri, dan terbitkan token QR.", "APL-02"),
	)
	huma.Post(api, "/apl02/verify", handler.Verify,
		asesiOrAsesor,
		httpplatform.WithDoc("apl02-verify", "Verify APL-02 via QR", "Konfirmasi hasil scan QR (tandatangan asesi/asesor) untuk asesmen mandiri.", "APL-02"),
	)
	huma.Get(api, "/apl02/verify/{token}", handler.VerifyStatus,
		asesiOrAsesor,
		httpplatform.WithDoc("apl02-verify-status", "Get APL-02 QR status", "Status token verifikasi asesmen mandiri tanpa memakainya.", "APL-02"),
	)

	// Asesor (yang di-plotting) atau staff: tinjauan + jadwal zoom.
	huma.Post(api, "/apl02/{id}/review", handler.Review,
		asesorOrStaff,
		httpplatform.WithDoc("apl02-review", "Review APL-02", "Menetapkan rekomendasi asesor, catatan, dan jadwal zoom.", "APL-02"),
	)
	// Asesor (yang di-plotting): penilaian per unit kompetensi.
	huma.Put(api, "/apl02/{id}/asesor-units", handler.SaveAsesorVerdicts,
		asesorAssignedOnly,
		httpplatform.WithDoc("apl02-asesor-units", "Save asesor unit verdicts", "Menyimpan penilaian asesor per unit (kesesuaian jawaban asesi dengan dokumen).", "APL-02"),
	)
	// Asesor (yang di-plotting) atau staff: ubah link zoom pra-asesmen.
	huma.Put(api, "/apl02/{id}/zoom", handler.UpdateZoom,
		asesorOrStaff,
		httpplatform.WithDoc("apl02-update-zoom", "Update pre-assessment zoom link", "Memperbarui link zoom pra-asesmen (tanggal tidak diubah).", "APL-02"),
	)
}
