package seeders

import (
	"time"

	usersdomain "lsp/internal/features/users/domain"
)

// roleSeed adalah satu baris master role yang akan di-seed.
type roleSeed struct {
	Code        usersdomain.Role
	Name        string
	Description *string
}

// Master data role. Idempoten: role dengan code yang sama akan dilewati.
var roleSeeds = []roleSeed{
	{Code: usersdomain.RoleAdmin, Name: "Admin"},
	{Code: usersdomain.RoleAdminLSP, Name: "Admin LSP"},
	{Code: usersdomain.RoleAsesi, Name: "Asesi"},
	{Code: usersdomain.RoleAsesor, Name: "Asesor"},
	{Code: usersdomain.RoleValidator, Name: "Validator"},
	{Code: usersdomain.RoleManagerSertifikasi, Name: "Manager Sertifikasi"},
}

// asesiProfileSeed memuat field WAJIB asesi_profiles (yang NOT NULL / tanpa
// default). Field opsional (domisili beda KTP, berkas) tidak diisi.
type asesiProfileSeed struct {
	FullName       string
	NIK            string
	Phone          string
	IsMale         bool
	BirthPlace     string
	BirthDate      time.Time
	Occupation     string
	EducationLevel string
	KtpAddress     string
	Province       string
	City           string
	District       string
	Village        string
}

// userSeed adalah satu user contoh beserta (opsional) profilnya.
type userSeed struct {
	Name            string
	Email           string
	Password        string
	Role            usersdomain.Role
	Phone           *string
	NomorRegistrasi *string
	// AsesiProfile diisi hanya bila Role == asesi.
	AsesiProfile *asesiProfileSeed
}

// Data user awal untuk pengembangan lokal. Idempoten: user dengan email yang
// sama akan dilewati, sehingga aman dijalankan berulang kali.
var userSeeds = []userSeed{
	{Name: "Admin", Email: "admin@lsp.local", Password: "password", Role: usersdomain.RoleAdmin, Phone: strPtr("081200000001")},
	{Name: "Admin LSP", Email: "admin_lsp@lsp.local", Password: "password", Role: usersdomain.RoleAdminLSP, Phone: strPtr("081200000006")},
	{
		Name: "Asesi Contoh", Email: "asesi@lsp.local", Password: "password", Role: usersdomain.RoleAsesi,
		Phone: strPtr("081200000002"), NomorRegistrasi: strPtr("REG-ASESI-0001"),
		AsesiProfile: &asesiProfileSeed{
			FullName:       "Asesi Contoh",
			NIK:            "3171010101950001",
			Phone:          "081200000002",
			IsMale:         true,
			BirthPlace:     "Jakarta",
			BirthDate:      time.Date(1995, 5, 20, 0, 0, 0, 0, time.UTC),
			Occupation:     "Software Developer",
			EducationLevel: "S1",
			KtpAddress:     "Jl. Merdeka No. 1, RT 01/RW 02",
			Province:       "DKI Jakarta",
			City:           "Jakarta Selatan",
			District:       "Kebayoran Baru",
			Village:        "Senayan",
		},
	},
	{Name: "Asesor Contoh", Email: "asesor@lsp.local", Password: "password", Role: usersdomain.RoleAsesor, Phone: strPtr("081200000003"), NomorRegistrasi: strPtr("REG-ASESOR-0001")},
	{Name: "Validator Contoh", Email: "validator@lsp.local", Password: "password", Role: usersdomain.RoleValidator, Phone: strPtr("081200000004")},
	{Name: "Manager Sertifikasi", Email: "manager@lsp.local", Password: "password", Role: usersdomain.RoleManagerSertifikasi, Phone: strPtr("081200000005")},
}

// documentTypeSeed adalah satu baris master document_types. allowed_mime_types
// memakai default kolom (pdf/jpeg/png) bila tidak diisi.
type documentTypeSeed struct {
	Code  string
	Label string
}

// Master jenis dokumen awal. Idempoten: code yang sama akan dilewati.
var documentTypeSeeds = []documentTypeSeed{
	{Code: "ktp", Label: "KTP"},
	{Code: "npwp", Label: "NPWP"},
	{Code: "ijazah", Label: "Ijazah Pendidikan"},
	{Code: "sertifikat_pelatihan", Label: "Sertifikat Pelatihan"},
	{Code: "cv", Label: "Curriculum Vitae (CV)"},
	{Code: "pas_foto", Label: "Pas Foto"},
}

// assessmentMethodSeed adalah satu baris master metode asesmen (FR.MAPA.01).
type assessmentMethodSeed struct {
	Code string
	Name string
}

// Master metode asesmen baku (BNSP). Idempoten: code yang sama akan dilewati.
var assessmentMethodSeeds = []assessmentMethodSeed{
	{Code: "OBSERVASI_DEMONSTRASI", Name: "Observasi/Demonstrasi"},
	{Code: "PORTOFOLIO", Name: "Portofolio"},
	{Code: "PERTANYAAN_WAWANCARA", Name: "Pertanyaan Wawancara"},
	{Code: "PERTANYAAN_LISAN", Name: "Pertanyaan Lisan"},
	{Code: "PERTANYAAN_TERTULIS", Name: "Pertanyaan Tertulis"},
	{Code: "PROYEK_KERJA", Name: "Proyek Kerja"},
	{Code: "LAINNYA", Name: "Lainnya"},
}

// tukTypeSeed adalah satu baris master jenis TUK (Tempat Uji Kompetensi).
type tukTypeSeed struct {
	Code  string
	Label string
}

// Master jenis TUK baku (BNSP). Idempoten: code yang sama akan dilewati.
var tukTypeSeeds = []tukTypeSeed{
	{Code: "MANDIRI", Label: "Mandiri"},
	{Code: "SEWAKTU", Label: "Sewaktu"},
	{Code: "TEMPAT_KERJA", Label: "Tempat Kerja"},
}

func strPtr(value string) *string {
	return &value
}
