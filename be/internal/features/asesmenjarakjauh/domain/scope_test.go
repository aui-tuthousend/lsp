package domain_test

import (
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// strPtr membantu membangun AsesorID opsional pada fixture.
func strPtr(s string) *string { return &s }

// TestBolehAksesJob_AsesorHanyaPenugasanSendiri menegakkan aturan utama modul:
// asesor hanya boleh menyentuh job yang ditugaskan kepadanya, bukan sekadar job
// milik siapa pun. Menukar job_id di URL tidak boleh membuka data asesi lain.
func TestBolehAksesJob_AsesorHanyaPenugasanSendiri(t *testing.T) {
	scope := domain.ScopeAsesor("asesor-1")

	ditugaskan := domain.Job{ID: "job-a", UserID: "asesi-1", AsesorID: strPtr("asesor-1")}
	if !scope.BolehAksesJob(ditugaskan) {
		t.Fatal("asesor harus bisa mengakses job yang ditugaskan kepadanya")
	}

	milikAsesorLain := domain.Job{ID: "job-b", UserID: "asesi-2", AsesorID: strPtr("asesor-2")}
	if scope.BolehAksesJob(milikAsesorLain) {
		t.Fatal("asesor tidak boleh mengakses job yang ditugaskan ke asesor lain")
	}

	tanpaPenugasan := domain.Job{ID: "job-c", UserID: "asesi-3"}
	if scope.BolehAksesJob(tanpaPenugasan) {
		t.Fatal("asesor tidak boleh mengakses job yang belum punya penugasan")
	}
}

// TestBolehAksesJob_AsesiHanyaMilikSendiri menutup IDOR baca lintas-asesi.
func TestBolehAksesJob_AsesiHanyaMilikSendiri(t *testing.T) {
	scope := domain.ScopeAsesi("asesi-1")

	if !scope.BolehAksesJob(domain.Job{UserID: "asesi-1"}) {
		t.Fatal("asesi harus bisa mengakses job miliknya")
	}
	if scope.BolehAksesJob(domain.Job{UserID: "asesi-2"}) {
		t.Fatal("asesi tidak boleh mengakses job milik asesi lain")
	}
}

// TestBolehAksesJob_StaffMelihatSemua menjaga agar admin/validator tidak
// kehilangan akses yang memang dibutuhkan untuk pengawasan.
func TestBolehAksesJob_StaffMelihatSemua(t *testing.T) {
	scope := domain.TanpaBatas()
	job := domain.Job{UserID: "asesi-9", AsesorID: strPtr("asesor-9")}
	if !scope.BolehAksesJob(job) {
		t.Fatal("staff harus bisa mengakses semua job")
	}
}

// TestBolehAksesJob_ScopeKosongMenolakSemua memastikan pemanggil yang lupa
// mengisi scope tidak membuka data (gagal-tertutup).
func TestBolehAksesJob_ScopeKosongMenolakSemua(t *testing.T) {
	var kosong domain.JobScope
	if kosong.BolehAksesJob(domain.Job{UserID: "asesi-1"}) {
		t.Fatal("scope kosong harus menolak semua job")
	}
}
