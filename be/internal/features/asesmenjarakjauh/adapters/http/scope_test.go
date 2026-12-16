package http

import (
	"testing"

	"lsp/internal/platform/auth"
)

// TestScopeFor memastikan pemetaan peran -> wewenang tidak pernah menghasilkan
// scope "semua data" untuk asesor atau asesi. Ini pagar utama T13: yang salah
// di sini akan membuka data asesi lain di seluruh endpoint.
func TestScopeFor(t *testing.T) {
	cases := []struct {
		role       string
		wantAll    bool
		wantAsesi  string
		wantAsesor string
	}{
		{role: "asesi", wantAsesi: "u-1"},
		{role: "ASESI", wantAsesi: "u-1"},
		{role: "asesor", wantAsesor: "u-1"},
		{role: "ASESOR", wantAsesor: "u-1"},
		{role: "admin", wantAll: true},
		{role: "admin_lsp", wantAll: true},
		{role: "manager_sertifikasi", wantAll: true},
		{role: "validator", wantAll: true},
		// Peran tak dikenal tidak boleh membuka data: scope kosong.
		{role: "role-baru-tak-dikenal"},
		{role: ""},
	}
	for _, c := range cases {
		got := scopeFor(auth.UserClaims{UserID: "u-1", Role: c.role})
		if got.All != c.wantAll || got.AsesiUserID != c.wantAsesi || got.AsesorID != c.wantAsesor {
			t.Errorf("role %q: scope = %+v, want All=%v Asesi=%q Asesor=%q",
				c.role, got, c.wantAll, c.wantAsesi, c.wantAsesor)
		}
	}
}

// TestScopeFor_AsesorTidakDapatScopeSemua menjaga satu kesalahan spesifik:
// menambahkan "asesor" ke daftar peran staff akan membuat setiap asesor melihat
// seluruh job peserta, persis celah yang ditutup T13.
func TestScopeFor_AsesorTidakDapatScopeSemua(t *testing.T) {
	if got := scopeFor(auth.UserClaims{UserID: "a-1", Role: "asesor"}); got.All {
		t.Fatal("asesor tidak boleh mendapat scope tanpa batas")
	}
}
