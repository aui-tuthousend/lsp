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
	huma.Put(api, "/apl02/{id}/elements", handler.PutElements,
		ownerOnly,
		httpplatform.WithDoc("apl02-put-elements", "Save APL-02 answers", "Menyimpan jawaban mandiri asesi per elemen kompetensi.", "APL-02"),
	)
	huma.Post(api, "/apl02/{id}/submit", handler.Submit,
		ownerOnly,
		httpplatform.WithDoc("apl02-submit", "Submit APL-02", "Validasi kelengkapan, submit asesmen mandiri, dan terbitkan token QR.", "APL-02"),
	)
	huma.Post(api, "/apl02/verify", handler.Verify,
		auth.PublicOperation,
		httpplatform.WithDoc("apl02-verify", "Verify APL-02 via QR", "Konfirmasi hasil scan QR (tandatangan asesi/asesor) untuk asesmen mandiri.", "APL-02"),
	)
	huma.Get(api, "/apl02/verify/{token}", handler.VerifyStatus,
		auth.PublicOperation,
		httpplatform.WithDoc("apl02-verify-status", "Get APL-02 QR status", "Status token verifikasi asesmen mandiri tanpa memakainya.", "APL-02"),
	)

	// Asesor (yang di-plotting) atau staff: tinjauan keputusan asesor.
	huma.Post(api, "/apl02/{id}/review", handler.Review,
		asesorOrStaff,
		httpplatform.WithDoc("apl02-review", "Review APL-02", "Menetapkan rekomendasi dan catatan tinjauan asesor.", "APL-02"),
	)
	// Asesor (yang di-plotting): penilaian per elemen kompetensi.
	huma.Put(api, "/apl02/{id}/asesor-elements", handler.SaveAsesorElementVerdicts,
		asesorAssignedOnly,
		httpplatform.WithDoc("apl02-asesor-elements", "Save asesor element verdicts", "Menyimpan penilaian asesor per elemen (kesesuaian jawaban asesi dengan bukti).", "APL-02"),
	)
	// Asesor (yang di-plotting): penilaian skor per KUK (Kriteria Unjuk Kerja).
	huma.Put(api, "/apl02/{id}/criteria-scores", handler.SaveCriteriaScores,
		asesorAssignedOnly,
		httpplatform.WithDoc("apl02-criteria-scores", "Save asesor criteria scores", "Menyimpan skor asesor per KUK (batch, skor 1..5).", "APL-02"),
	)
	// Staff (Admin LSP): jadwalkan zoom pra-asesmen setelah APL-02 disetujui.
	huma.Put(api, "/apl02/{id}/zoom", handler.UpdateZoom,
		staffOnly,
		httpplatform.WithDoc("apl02-update-zoom", "Schedule pre-assessment zoom", "Menjadwalkan zoom pra-asesmen (link, tanggal, jam) oleh Admin LSP setelah APL-02 disetujui.", "APL-02"),
	)
}
