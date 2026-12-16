package http

import (
	"github.com/danielgtaylor/huma/v2"
	usersdomain "lsp/internal/features/users/domain"
	"lsp/internal/platform/auth"
	httpplatform "lsp/internal/platform/http"
)

// RegisterRoutes mendaftarkan endpoint modul asesmen jarak jauh.
func RegisterRoutes(api huma.API, handler *Handler) {
	asesiOnly := auth.RequireRoles(string(usersdomain.RoleAsesi))
	asesiOrAsesor := auth.RequireRoles(string(usersdomain.RoleAsesi), string(usersdomain.RoleAsesor))
	listAccess := auth.RequireRoles(
		string(usersdomain.RoleAsesi), string(usersdomain.RoleAsesor),
		string(usersdomain.RoleAdmin), string(usersdomain.RoleAdminLSP),
		string(usersdomain.RoleManagerSertifikasi), string(usersdomain.RoleValidator),
	)
	adminOnly := auth.RequireRoles(string(usersdomain.RoleAdmin))
	asesorOrStaff := auth.RequireRoles(
		string(usersdomain.RoleAsesor),
		string(usersdomain.RoleAdmin), string(usersdomain.RoleAdminLSP),
		string(usersdomain.RoleManagerSertifikasi),
	)

	// --- Job ---
	huma.Get(api, "/asesmen-jarak-jauh/jobs", handler.ListJobs, listAccess,
		httpplatform.WithDoc("raa-jobs-list", "List jobs", "Daftar job asesmen jarak jauh sesuai peran.", "Asesmen Jarak Jauh"),
	)
	huma.Get(api, "/asesmen-jarak-jauh/categories", handler.ListCategories, listAccess,
		httpplatform.WithDoc("raa-categories-list", "List drill categories", "Kategori drill (tongkat/borgol/lalu lintas) beserta seri dan status ketersediaannya.", "Asesmen Jarak Jauh"),
	)
	huma.Get(api, "/asesmen-jarak-jauh/participants", handler.ListParticipants, listAccess,
		httpplatform.WithDoc("raa-participants-list", "List participants", "Daftar peserta pengunggah video (satu baris per akun asesi) beserta seri yang diunggah.", "Asesmen Jarak Jauh"),
	)
	huma.Get(api, "/asesmen-jarak-jauh/participants/{user_id}", handler.GetParticipant, listAccess,
		httpplatform.WithDoc("raa-participants-get", "Get participant", "Detail satu peserta beserta seluruh video (semua seri) miliknya.", "Asesmen Jarak Jauh"),
	)
	huma.Get(api, "/asesmen-jarak-jauh/jobs/{job_id}", handler.GetJob, asesiOrAsesor,
		httpplatform.WithDoc("raa-jobs-get", "Get job", "Detail satu job asesmen jarak jauh.", "Asesmen Jarak Jauh"),
	)
	huma.Post(api, "/asesmen-jarak-jauh/jobs/{application_id}", handler.CreateJob, asesiOnly,
		httpplatform.WithDoc("raa-jobs-create", "Create job", "Membuat job analisis video (object_key dari presigned upload R2).", "Asesmen Jarak Jauh"),
	)

	huma.Get(api, "/asesmen-jarak-jauh/jobs/{job_id}/video-url", handler.GetVideoURL, asesiOrAsesor,
		httpplatform.WithDoc("raa-jobs-video-url", "Presigned video URL", "Mengembalikan presigned GET URL untuk memutar video job.", "Asesmen Jarak Jauh"),
	)
	huma.Get(api, "/asesmen-jarak-jauh/jobs/{job_id}/summary", handler.GetJobSummary, listAccess,
		httpplatform.WithDoc("raa-jobs-summary", "Job score summary", "Ringkasan nilai: total movement, terverifikasi, ternilai, rata-rata.", "Asesmen Jarak Jauh"),
	)

	// Hasil analisis AI, terpisah dari penilaian asesor. Hanya baca: hasil
	// ditulis worker setelah engine selesai, bukan oleh klien.
	//
	// Memakai listAccess (bukan asesiOrAsesor) karena pengawas (admin,
	// admin_lsp, manager_sertifikasi, validator) harus dapat memeriksa hasil AI.
	// Wewenang per-job tetap ditegakkan scopeFor: staff melihat semua job,
	// asesi/asesor hanya yang menjadi haknya.
	huma.Get(api, "/asesmen-jarak-jauh/jobs/{job_id}/hasil-ai", handler.GetHasilAI, listAccess,
		httpplatform.WithDoc("raa-jobs-hasil-ai", "AI assessment result", "Hasil analisis AI per indikator beserta bukti (timestamp, rentang frame, clip_ref). Terpisah dari penilaian asesor; tidak ada keputusan kelulusan.", "Asesmen Jarak Jauh"),
	)

	// Riwayat verifikasi asesor + audit + bukti, dan integritas hash video (T04).
	// listAccess: pengawas boleh memeriksa; wewenang per job tetap scopeFor.
	huma.Get(api, "/asesmen-jarak-jauh/jobs/{job_id}/riwayat", handler.GetRiwayat, listAccess,
		httpplatform.WithDoc("raa-jobs-riwayat", "Assessment verification history", "Riwayat keputusan asesor (append-only), audit perubahan, bukti per gerakan, dan potret hasil AI terakhir. Terpisah antara hasil AI dan keputusan asesor.", "Asesmen Jarak Jauh"),
	)
	huma.Get(api, "/asesmen-jarak-jauh/jobs/{job_id}/integritas", handler.GetIntegritas, listAccess,
		httpplatform.WithDoc("raa-jobs-integritas", "Video integrity check", "Menghitung ulang SHA-256 video dan membandingkannya dengan hash yang tersimpan; perbedaan satu byte terbaca.", "Asesmen Jarak Jauh"),
	)

	// --- Movements ---
	huma.Get(api, "/asesmen-jarak-jauh/jobs/{job_id}/movements", handler.ListMovements, asesiOrAsesor,
		httpplatform.WithDoc("raa-movements-list", "List movements", "Daftar movements (segmen gerakan) untuk satu job.", "Asesmen Jarak Jauh"),
	)
	huma.Put(api, "/asesmen-jarak-jauh/jobs/{job_id}/movements/{idx}/verify", handler.VerifyBoundary, asesorOrStaff,
		httpplatform.WithDoc("raa-movements-verify", "Verify boundary", "Asesor memverifikasi batas satu movement (PROPOSED -> VERIFIED).", "Asesmen Jarak Jauh"),
	)

	huma.Put(api, "/asesmen-jarak-jauh/jobs/{job_id}/movements/{idx}/score", handler.ScoreMovement, asesorOrStaff,
		httpplatform.WithDoc("raa-movements-score", "Score movement", "Asesor menilai satu movement verified terhadap rubrik yang disahkan; skor akhir dihitung dari bobot indikator.", "Asesmen Jarak Jauh"),
	)

	// --- Rubrics (admin) ---
	huma.Get(api, "/asesmen-jarak-jauh/rubrics", handler.ListRubrics, listAccess,
		httpplatform.WithDoc("raa-rubrics-list", "List rubrics", "Daftar rubrik penilaian teknik per seri.", "Asesmen Jarak Jauh"),
	)
	huma.Put(api, "/asesmen-jarak-jauh/rubrics/{rubric_id}/ratify", handler.RatifyRubric, adminOnly,
		httpplatform.WithDoc("raa-rubrics-ratify", "Ratify rubric", "Admin mengesahkan rubrik (draf -> disahkan) untuk membuka gerbang skor.", "Asesmen Jarak Jauh"),
	)
}
