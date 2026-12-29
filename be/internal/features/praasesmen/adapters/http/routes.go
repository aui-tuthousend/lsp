package http

import (
	"github.com/danielgtaylor/huma/v2"
	"lsp/internal/features/users/domain"
	"lsp/internal/platform/auth"
	httpplatform "lsp/internal/platform/http"
)

func RegisterRoutes(api huma.API, handler *Handler) {
	listAccess := auth.RequireRoles(string(domain.RoleAsesi), string(domain.RoleAsesor),
		string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi), string(domain.RoleValidator))
	staffOnly := auth.RequireRoles(string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi))
	adminOnly := auth.RequireRoles(string(domain.RoleAdmin))
	// Validator (dan staff) yang menetapkan validitas pra-asesmen.
	validationAccess := auth.RequireRoles(string(domain.RoleValidator),
		string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi))

	// Asesi pemilik, asesor, validator, atau staff boleh membaca.
	readAccess := requireApplicationRead(handler,
		string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi), string(domain.RoleAsesor), string(domain.RoleValidator))
	// Asesor yang di-plotting, atau staff, untuk mutasi.
	writeAccess := requireApplicationAsesor(handler,
		string(domain.RoleAdmin), string(domain.RoleAdminLSP), string(domain.RoleManagerSertifikasi))

	// --- FR.AK.01 (Pra-Asesmen & Persetujuan Asesmen) ---
	huma.Get(api, "/pra-asesmen/pre-assessments", handler.ListPreAssessments, listAccess,
		httpplatform.WithDoc("ak01-list", "List FR.AK.01", "Daftar pra-asesmen (FR.AK.01) sesuai peran pemanggil.", "Pra-Asesmen"),
	)
	huma.Get(api, "/pra-asesmen/pre-assessments/{application_id}", handler.GetPreAssessmentDetail, readAccess,
		httpplatform.WithDoc("ak01-detail", "Get FR.AK.01 detail", "Header pra-asesmen + jejak validasi validator.", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/pre-assessments/{application_id}/validation", handler.ValidatePreAssessment, validationAccess,
		httpplatform.WithDoc("ak01-validate", "Validate FR.AK.01", "Menetapkan validitas pra-asesmen (VALIDATED/REJECTED) oleh validator.", "Pra-Asesmen"),
	)
	huma.Get(api, "/pra-asesmen/agreements/{application_id}", handler.GetAgreement, readAccess,
		httpplatform.WithDoc("ak01-get", "Get FR.AK.01 agreement", "Detail persetujuan asesmen (murni baca); token QR yang sudah terbit disertakan.", "Pra-Asesmen"),
	)
	huma.Put(api, "/pra-asesmen/agreements/{application_id}", handler.SaveAgreement, writeAccess,
		httpplatform.WithDoc("ak01-save", "Save FR.AK.01 agreement draft", "Menyimpan draf persetujuan asesmen (asesor).", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/agreements/{application_id}/submit", handler.SubmitAgreement, writeAccess,
		httpplatform.WithDoc("ak01-submit", "Submit FR.AK.01", "Mengajukan persetujuan asesmen (asesor) & menerbitkan QR asesor.", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/agreements/verify", handler.VerifyAgreement, auth.PublicOperation,
		httpplatform.WithDoc("ak01-verify", "Verify FR.AK.01 QR", "Menandatangani persetujuan asesmen via QR (urutan: asesor dulu, lalu asesi).", "Pra-Asesmen"),
	)
	huma.Get(api, "/pra-asesmen/signatures/status", handler.SignatureStatus, auth.PublicOperation,
		httpplatform.WithDoc("praasesmen-signature-status", "Signature status", "Status token QR pra-asesmen untuk halaman verifikasi hasil scan.", "Pra-Asesmen"),
	)
	// Status ttd QR (kedua peran, tanpa masking) tiap step untuk dokumen export;
	// dapat diakses pihak yang boleh membaca permohonan (asesi pemilik, asesor,
	// validator, admin LSP).
	huma.Get(api, "/pra-asesmen/export-signatures/{application_id}", handler.ExportSignatures, readAccess,
		httpplatform.WithDoc("praasesmen-export-signatures", "Export pra-asesmen signatures", "Status ttd QR (kedua peran) tiap step pra-asesmen sebuah permohonan, untuk dokumen export.", "Pra-Asesmen"),
	)
	// MUK aktif (tunggal) untuk footer dokumen export; dapat diakses semua peran
	// yang boleh membaca pra-asesmen (asesi pemilik, asesor, validator, staff).
	huma.Get(api, "/pra-asesmen/active-muk", handler.ActiveMUK, listAccess,
		httpplatform.WithDoc("praasesmen-active-muk", "Active MUK", "Kode MUK (Materi Uji Kompetensi) yang sedang aktif untuk footer dokumen export.", "Pra-Asesmen"),
	)

	// --- FR.AK.07 ---
	huma.Get(api, "/pra-asesmen/reasonable-adjustments", handler.ListAK07, listAccess,
		httpplatform.WithDoc("ak07-list", "List FR.AK.07", "Daftar ceklis penyesuaian wajar (FR.AK.07) sesuai peran pemanggil.", "Pra-Asesmen"),
	)
	huma.Get(api, "/pra-asesmen/reasonable-adjustments/{application_id}", handler.GetAK07, readAccess,
		httpplatform.WithDoc("ak07-get", "Get FR.AK.07", "Detail ceklis penyesuaian wajar (FR.AK.07) sebuah permohonan.", "Pra-Asesmen"),
	)
	huma.Put(api, "/pra-asesmen/reasonable-adjustments/{application_id}", handler.SaveAK07, writeAccess,
		httpplatform.WithDoc("ak07-save", "Save FR.AK.07 draft", "Menyimpan draf FR.AK.07 (asesor).", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/reasonable-adjustments/{application_id}/submit", handler.SubmitAK07, writeAccess,
		httpplatform.WithDoc("ak07-submit", "Submit FR.AK.07", "Memvalidasi kelengkapan FR.AK.07 (asesor) & menerbitkan QR asesor.", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/reasonable-adjustments/verify", handler.VerifyAK07, auth.PublicOperation,
		httpplatform.WithDoc("ak07-verify", "Verify FR.AK.07 via QR", "Menandatangani ceklis penyesuaian wajar via QR (urutan: asesor dulu, lalu asesi).", "Pra-Asesmen"),
	)

	// --- Master Bagian A (dikelola Admin) ---
	huma.Get(api, "/reasonable-adjustment-masters", handler.ListMasters, staffOnly,
		httpplatform.WithDoc("ak07-master-list", "List AK.07 masters", "Daftar master karakteristik Bagian A beserta opsinya.", "Reasonable Adjustment Masters"),
	)
	huma.Get(api, "/reasonable-adjustment-masters/{id}", handler.GetMaster, staffOnly,
		httpplatform.WithDoc("ak07-master-get", "Get AK.07 master", "Ambil satu baris master Bagian A beserta opsinya.", "Reasonable Adjustment Masters"),
	)
	huma.Post(api, "/reasonable-adjustment-masters", handler.CreateMaster, adminOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("ak07-master-create", "Create AK.07 master", "Membuat baris master Bagian A beserta opsinya.", "Reasonable Adjustment Masters"),
	)
	huma.Patch(api, "/reasonable-adjustment-masters/{id}", handler.UpdateMaster, adminOnly,
		httpplatform.WithDoc("ak07-master-update", "Update AK.07 master", "Mengubah sebagian baris master Bagian A; options menggantikan seluruh opsi.", "Reasonable Adjustment Masters"),
	)
	huma.Delete(api, "/reasonable-adjustment-masters/{id}", handler.DeleteMaster, adminOnly,
		httpplatform.WithStatus(204),
		httpplatform.WithDoc("ak07-master-delete", "Delete AK.07 master", "Menghapus baris master Bagian A.", "Reasonable Adjustment Masters"),
	)

	// --- FR.AK.04 (Banding Asesmen) ---
	appealOwner := requireApplicationOwner(handler)
	huma.Get(api, "/pra-asesmen/assessment-appeals", handler.ListAppeals, listAccess,
		httpplatform.WithDoc("ak04-list", "List FR.AK.04", "Daftar banding asesmen (FR.AK.04) sesuai peran pemanggil.", "Pra-Asesmen"),
	)
	huma.Get(api, "/pra-asesmen/assessment-appeals/{application_id}", handler.GetAppeal, readAccess,
		httpplatform.WithDoc("ak04-get", "Get FR.AK.04", "Detail banding asesmen sebuah permohonan.", "Pra-Asesmen"),
	)
	huma.Put(api, "/pra-asesmen/assessment-appeals/{application_id}", handler.SaveAppeal, appealOwner,
		httpplatform.WithDoc("ak04-save", "Save FR.AK.04 draft", "Menyimpan draf banding asesmen (asesi).", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/assessment-appeals/{application_id}/submit", handler.SubmitAppeal, appealOwner,
		httpplatform.WithDoc("ak04-submit", "Submit FR.AK.04", "Mengajukan banding asesmen (asesi).", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/assessment-appeals/{application_id}/decision", handler.DecideAppeal, staffOnly,
		httpplatform.WithDoc("ak04-decision", "Decide FR.AK.04", "Menetapkan keputusan admin atas banding asesmen.", "Pra-Asesmen"),
	)

	// --- FR.MAPA.01 (Rencana Asesmen) ---
	huma.Get(api, "/pra-asesmen/assessment-plans", handler.ListPlans, listAccess,
		httpplatform.WithDoc("mapa01-list", "List FR.MAPA.01", "Daftar rencana asesmen (FR.MAPA.01) sesuai peran pemanggil.", "Pra-Asesmen"),
	)
	huma.Get(api, "/pra-asesmen/assessment-plans/{application_id}", handler.GetPlan, readAccess,
		httpplatform.WithDoc("mapa01-get", "Get FR.MAPA.01", "Detail rencana asesmen sebuah permohonan + daftar unit skema (murni baca).", "Pra-Asesmen"),
	)
	huma.Put(api, "/pra-asesmen/assessment-plans/{application_id}", handler.SavePlan, writeAccess,
		httpplatform.WithDoc("mapa01-save", "Save FR.MAPA.01 draft", "Menyimpan draf rencana asesmen (asesor).", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/assessment-plans/{application_id}/submit", handler.SubmitPlan, writeAccess,
		httpplatform.WithDoc("mapa01-submit", "Submit FR.MAPA.01", "Mengajukan rencana asesmen (asesor) & menerbitkan QR asesor.", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/assessment-plans/verify", handler.VerifyPlan, auth.PublicOperation,
		httpplatform.WithDoc("mapa01-verify", "Verify FR.MAPA.01 QR", "Menandatangani rencana asesmen via QR (asesi/asesor).", "Pra-Asesmen"),
	)

	// --- FR.MAPA.02 (Peta Instrumen Asesmen / instance hub) ---
	huma.Get(api, "/pra-asesmen/application-instruments/{application_id}", handler.GetApplicationInstruments, readAccess,
		httpplatform.WithDoc("mapa02-get", "Get FR.MAPA.02", "Detail peta instrumen asesmen (FR.MAPA.02) sebuah permohonan.", "Pra-Asesmen"),
	)
	huma.Put(api, "/pra-asesmen/application-instruments/{application_id}", handler.SaveApplicationInstruments, writeAccess,
		httpplatform.WithDoc("mapa02-save", "Save FR.MAPA.02 draft", "Menyimpan peta instrumen asesmen (asesor).", "Pra-Asesmen"),
	)

	// --- Master instrumen asesmen (IA.01..IA.11) ---
	huma.Get(api, "/instruments-assessment", handler.ListInstruments, staffOnly,
		httpplatform.WithDoc("instrument-list", "List instruments", "Daftar master instrumen asesmen (IA.01..IA.11).", "Instruments Assessment"),
	)
	huma.Get(api, "/instruments-assessment/{id}", handler.GetInstrument, staffOnly,
		httpplatform.WithDoc("instrument-get", "Get instrument", "Ambil satu master instrumen asesmen.", "Instruments Assessment"),
	)
	huma.Post(api, "/instruments-assessment", handler.CreateInstrument, adminOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("instrument-create", "Create instrument", "Membuat master instrumen asesmen.", "Instruments Assessment"),
	)
	huma.Patch(api, "/instruments-assessment/{id}", handler.UpdateInstrument, adminOnly,
		httpplatform.WithDoc("instrument-update", "Update instrument", "Mengubah sebagian master instrumen asesmen.", "Instruments Assessment"),
	)
	huma.Delete(api, "/instruments-assessment/{id}", handler.DeleteInstrument, adminOnly,
		httpplatform.WithStatus(204),
		httpplatform.WithDoc("instrument-delete", "Delete instrument", "Menghapus master instrumen asesmen.", "Instruments Assessment"),
	)

	// --- Master metode asesmen (dipakai FR.MAPA.01) ---
	huma.Get(api, "/assessment-methods", handler.ListMethods, staffOnly,
		httpplatform.WithDoc("method-list", "List assessment methods", "Daftar master metode asesmen beserta instrumennya.", "Assessment Methods"),
	)
	huma.Get(api, "/assessment-methods/{id}", handler.GetMethod, staffOnly,
		httpplatform.WithDoc("method-get", "Get assessment method", "Ambil satu master metode asesmen.", "Assessment Methods"),
	)
	huma.Post(api, "/assessment-methods", handler.CreateMethod, adminOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("method-create", "Create assessment method", "Membuat master metode asesmen beserta instrumennya.", "Assessment Methods"),
	)
	huma.Patch(api, "/assessment-methods/{id}", handler.UpdateMethod, adminOnly,
		httpplatform.WithDoc("method-update", "Update assessment method", "Mengubah sebagian master metode asesmen.", "Assessment Methods"),
	)
	huma.Delete(api, "/assessment-methods/{id}", handler.DeleteMethod, adminOnly,
		httpplatform.WithStatus(204),
		httpplatform.WithDoc("method-delete", "Delete assessment method", "Menghapus master metode asesmen.", "Assessment Methods"),
	)

	// --- Master MUK (Materi Uji Kompetensi) ---
	huma.Get(api, "/muk", handler.ListMUKs, staffOnly,
		httpplatform.WithDoc("muk-list", "List MUK", "Daftar master MUK (Materi Uji Kompetensi).", "MUK"),
	)
	huma.Get(api, "/muk/{id}", handler.GetMUK, staffOnly,
		httpplatform.WithDoc("muk-get", "Get MUK", "Ambil satu master MUK.", "MUK"),
	)
	huma.Post(api, "/muk", handler.CreateMUK, adminOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("muk-create", "Create MUK", "Membuat master MUK.", "MUK"),
	)
	huma.Patch(api, "/muk/{id}", handler.UpdateMUK, adminOnly,
		httpplatform.WithDoc("muk-update", "Update MUK", "Mengubah sebagian master MUK.", "MUK"),
	)
	huma.Delete(api, "/muk/{id}", handler.DeleteMUK, adminOnly,
		httpplatform.WithStatus(204),
		httpplatform.WithDoc("muk-delete", "Delete MUK", "Menghapus master MUK.", "MUK"),
	)

	// --- Pemetaan unit kompetensi -> metode asesmen (Admin LSP) ---
	huma.Get(api, "/pra-asesmen/unit-methods/{schema_id}", handler.GetUnitMethods, staffOnly,
		httpplatform.WithDoc("unit-methods-get", "Get unit assessment methods", "Pemetaan default unit kompetensi -> metode asesmen sebuah skema (Admin LSP).", "Assessment Methods"),
	)
	huma.Put(api, "/pra-asesmen/unit-methods/{schema_id}", handler.SaveUnitMethods, staffOnly,
		httpplatform.WithDoc("unit-methods-save", "Save unit assessment methods", "Menggantikan pemetaan unit kompetensi -> metode asesmen sebuah skema (Admin LSP).", "Assessment Methods"),
	)

	// --- Master potensi asesi ---
	huma.Get(api, "/asesi-potentials", handler.ListPotentials, staffOnly,
		httpplatform.WithDoc("potential-list", "List asesi potentials", "Daftar master potensi asesi beserta instrumennya.", "Asesi Potentials"),
	)
	huma.Get(api, "/asesi-potentials/{id}", handler.GetPotential, staffOnly,
		httpplatform.WithDoc("potential-get", "Get asesi potential", "Ambil satu master potensi asesi.", "Asesi Potentials"),
	)
	huma.Post(api, "/asesi-potentials", handler.CreatePotential, adminOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("potential-create", "Create asesi potential", "Membuat master potensi asesi beserta instrumennya.", "Asesi Potentials"),
	)
	huma.Patch(api, "/asesi-potentials/{id}", handler.UpdatePotential, adminOnly,
		httpplatform.WithDoc("potential-update", "Update asesi potential", "Mengubah sebagian master potensi asesi.", "Asesi Potentials"),
	)
	huma.Delete(api, "/asesi-potentials/{id}", handler.DeletePotential, adminOnly,
		httpplatform.WithStatus(204),
		httpplatform.WithDoc("potential-delete", "Delete asesi potential", "Menghapus master potensi asesi.", "Asesi Potentials"),
	)

	// --- Potensi asesi pada permohonan (dipilih asesor) ---
	huma.Get(api, "/pra-asesmen/asesi-potentials/{application_id}", handler.GetApplicationPotentials, readAccess,
		httpplatform.WithDoc("application-potentials-get", "Get application potentials", "Potensi asesi terpilih untuk permohonan + master untuk dipilih.", "Pra-Asesmen"),
	)
	huma.Put(api, "/pra-asesmen/asesi-potentials/{application_id}", handler.SaveApplicationPotentials, writeAccess,
		httpplatform.WithDoc("application-potentials-save", "Save application potentials", "Menyimpan pilihan potensi asesi pada permohonan (asesor).", "Pra-Asesmen"),
	)

	// --- FR.AK.03 (Umpan Balik Asesi) ---
	feedbackOwner := requireApplicationOwner(handler)
	huma.Get(api, "/pra-asesmen/asesi-feedbacks", handler.ListFeedback, listAccess,
		httpplatform.WithDoc("feedback-list", "List FR.AK.03", "Daftar umpan balik asesi (FR.AK.03) sesuai peran pemanggil.", "Pra-Asesmen"),
	)
	huma.Get(api, "/pra-asesmen/asesi-feedbacks/{application_id}", handler.GetFeedback, readAccess,
		httpplatform.WithDoc("feedback-get", "Get FR.AK.03", "Detail umpan balik asesi sebuah permohonan.", "Pra-Asesmen"),
	)
	huma.Put(api, "/pra-asesmen/asesi-feedbacks/{application_id}", handler.SaveFeedback, feedbackOwner,
		httpplatform.WithDoc("feedback-save", "Save FR.AK.03 draft", "Menyimpan draf umpan balik asesi.", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/asesi-feedbacks/{application_id}/submit", handler.SubmitFeedback, feedbackOwner,
		httpplatform.WithDoc("feedback-submit", "Submit FR.AK.03", "Mengajukan umpan balik asesi & menerbitkan QR asesi.", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/asesi-feedbacks/verify", handler.VerifyFeedback, auth.PublicOperation,
		httpplatform.WithDoc("feedback-verify", "Verify FR.AK.03 QR", "Mengonfirmasi umpan balik asesi via QR.", "Pra-Asesmen"),
	)

	// --- Master komponen umpan balik (admin) ---
	huma.Get(api, "/asesi-feedback-components", handler.ListFeedbackComponents, staffOnly,
		httpplatform.WithDoc("feedback-component-list", "List feedback components", "Daftar master komponen umpan balik asesi.", "Asesi Feedback Components"),
	)
	huma.Get(api, "/asesi-feedback-components/{id}", handler.GetFeedbackComponent, staffOnly,
		httpplatform.WithDoc("feedback-component-get", "Get feedback component", "Ambil satu master komponen umpan balik.", "Asesi Feedback Components"),
	)
	huma.Post(api, "/asesi-feedback-components", handler.CreateFeedbackComponent, adminOnly,
		httpplatform.WithStatus(201),
		httpplatform.WithDoc("feedback-component-create", "Create feedback component", "Membuat master komponen umpan balik.", "Asesi Feedback Components"),
	)
	huma.Patch(api, "/asesi-feedback-components/{id}", handler.UpdateFeedbackComponent, adminOnly,
		httpplatform.WithDoc("feedback-component-update", "Update feedback component", "Mengubah sebagian master komponen umpan balik.", "Asesi Feedback Components"),
	)
	huma.Delete(api, "/asesi-feedback-components/{id}", handler.DeleteFeedbackComponent, adminOnly,
		httpplatform.WithStatus(204),
		httpplatform.WithDoc("feedback-component-delete", "Delete feedback component", "Menghapus master komponen umpan balik.", "Asesi Feedback Components"),
	)

	// --- FR.AK.02 (Rekaman Asesmen) ---
	huma.Get(api, "/pra-asesmen/assessment-records", handler.ListRecords, listAccess,
		httpplatform.WithDoc("record-list", "List FR.AK.02", "Daftar rekaman asesmen (FR.AK.02) sesuai peran pemanggil.", "Pra-Asesmen"),
	)
	huma.Get(api, "/pra-asesmen/assessment-records/{application_id}", handler.GetRecord, readAccess,
		httpplatform.WithDoc("record-get", "Get FR.AK.02", "Detail rekaman asesmen sebuah permohonan + unit skema.", "Pra-Asesmen"),
	)
	huma.Put(api, "/pra-asesmen/assessment-records/{application_id}", handler.SaveRecord, writeAccess,
		httpplatform.WithDoc("record-save", "Save FR.AK.02 draft", "Menyimpan draf rekaman asesmen (asesor).", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/assessment-records/{application_id}/submit", handler.SubmitRecord, writeAccess,
		httpplatform.WithDoc("record-submit", "Submit FR.AK.02", "Mengajukan rekaman asesmen (asesor) & menerbitkan QR asesor.", "Pra-Asesmen"),
	)
	huma.Post(api, "/pra-asesmen/assessment-records/verify", handler.VerifyRecord, auth.PublicOperation,
		httpplatform.WithDoc("record-verify", "Verify FR.AK.02 QR", "Menandatangani rekaman asesmen via QR (asesor/asesi).", "Pra-Asesmen"),
	)
}
