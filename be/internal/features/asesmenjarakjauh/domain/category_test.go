package domain

import "testing"

// Kategori menentukan dua hal yang tidak boleh salah: bagian mana video muncul
// di halaman peserta, dan apakah unggahannya boleh diterima. Uji ini mengunci
// pemetaan seri -> kategori dan gerbang ketersediaannya.
func TestCategoryFromSeries(t *testing.T) {
	cases := []struct {
		series string
		want   Category
	}{
		{"seri1", CategoryTongkat},
		{"seri2", CategoryTongkat},
		{"seri3", CategoryTongkat},
		{"seri4", CategoryTongkat},
		// Seri milik kategori yang modelnya belum ada tetap harus dikenali,
		// supaya job lama (kalau ada) tidak dianggap data rusak.
		{"seri5", ""},
		{"borgol1", ""},
		{"", ""},
	}
	for _, c := range cases {
		if got := CategoryFromSeries(c.series); got != c.want {
			t.Errorf("CategoryFromSeries(%q) = %q, want %q", c.series, got, c.want)
		}
	}
}

func TestSeriesAvailable(t *testing.T) {
	// Hanya drill tongkat yang model analisisnya ada.
	for _, s := range []string{"seri1", "seri2", "seri3", "seri4"} {
		if !SeriesAvailable(s) {
			t.Errorf("SeriesAvailable(%q) = false, want true", s)
		}
	}
	// Seri tak dikenal TIDAK boleh lolos gerbang unggahan.
	for _, s := range []string{"", "seri9", "borgol1", "lalulintas"} {
		if SeriesAvailable(s) {
			t.Errorf("SeriesAvailable(%q) = true, want false", s)
		}
	}
}

func TestCategoriesOrderAndAvailability(t *testing.T) {
	cats := Categories()
	if len(cats) != 3 {
		t.Fatalf("len(Categories()) = %d, want 3", len(cats))
	}
	wantOrder := []Category{CategoryTongkat, CategoryBorgol, CategoryLalulintas}
	for i, want := range wantOrder {
		if cats[i].Code != want {
			t.Errorf("Categories()[%d].Code = %q, want %q", i, cats[i].Code, want)
		}
	}
	// Hanya tongkat yang boleh menerima unggahan sekarang.
	for _, c := range cats {
		wantAvailable := c.Code == CategoryTongkat
		if c.Available != wantAvailable {
			t.Errorf("%s.Available = %v, want %v", c.Code, c.Available, wantAvailable)
		}
		// Kategori terkunci wajib punya alasan; UI menampilkannya apa adanya.
		if !c.Available && c.Note == "" {
			t.Errorf("%s terkunci tapi Note kosong", c.Code)
		}
	}
}

func TestGroupJobsByCategory(t *testing.T) {
	jobs := []Job{
		{ID: "a", DeclaredSeries: "seri1", Category: CategoryTongkat},
		{ID: "b", DeclaredSeries: "seri4", Category: CategoryTongkat},
		{ID: "c", DeclaredSeries: "tidakdikenal"},
	}
	groups := GroupJobsByCategory(jobs)
	if len(groups) != 3 {
		t.Fatalf("len(groups) = %d, want 3 (satu per kategori)", len(groups))
	}
	if groups[0].Category.Code != CategoryTongkat || len(groups[0].Jobs) != 2 {
		t.Errorf("tongkat = %q dengan %d job, want %d job", groups[0].Category.Code, len(groups[0].Jobs), 2)
	}
	// Kategori tanpa job tetap muncul, bukan hilang dari tampilan.
	for _, i := range []int{1, 2} {
		if len(groups[i].Jobs) != 0 {
			t.Errorf("kategori %q punya %d job, want 0", groups[i].Category.Code, len(groups[i].Jobs))
		}
	}
}
