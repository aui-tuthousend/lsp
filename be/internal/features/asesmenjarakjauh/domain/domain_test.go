package domain_test

import (
	"testing"
	"time"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

func ptr[T any](v T) *T { return &v }

// baseMovement adalah movement yang LOLOS semua gerbang; setiap test
// merusak satu aspek saja agar kegagalan jelas penyebabnya.
func baseMovement() domain.Movement {
	now := time.Now()
	return domain.Movement{
		Kind:               domain.KindGerakan,
		BoundarySource:     domain.BoundaryVerified,
		BoundaryConfidence: ptr(domain.ConfidenceTinggi),
		VerifiedBy:         ptr("asesor-1"),
		VerifiedAt:         &now,
	}
}

func ratifiedRubric() *domain.Rubric {
	return &domain.Rubric{StatusPengesahan: "disahkan"}
}

func TestBolehBerskor(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(*domain.Movement, **domain.Rubric)
		want   bool
	}{
		{"semua gerbang lolos", func(*domain.Movement, **domain.Rubric) {}, true},

		// Gerbang 1: batas harus VERIFIED, bukan PROPOSED.
		{"batas masih proposed", func(m *domain.Movement, _ **domain.Rubric) {
			m.BoundarySource = domain.BoundaryProposed
		}, false},

		// Gerbang 2: non-gerakan tidak boleh berskor.
		{"segmen non-gerakan", func(m *domain.Movement, _ **domain.Rubric) {
			m.Kind = domain.KindNonGerakan
		}, false},

		// Gerbang 3: rubrik harus disahkan.
		{"rubrik masih draf", func(_ *domain.Movement, r **domain.Rubric) {
			*r = &domain.Rubric{StatusPengesahan: "draf"}
		}, false},
		{"rubrik tidak ada", func(_ *domain.Movement, r **domain.Rubric) {
			*r = nil
		}, false},

		// Gerbang 4: jejak verifikasi harus lengkap.
		{"tanpa verified_by", func(m *domain.Movement, _ **domain.Rubric) {
			m.VerifiedBy = nil
		}, false},
		{"tanpa verified_at", func(m *domain.Movement, _ **domain.Rubric) {
			m.VerifiedAt = nil
		}, false},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			m := baseMovement()
			r := ratifiedRubric()
			tc.mutate(&m, &r)
			if got := domain.BolehBerskor(m, r); got != tc.want {
				t.Errorf("BolehBerskor = %v, want %v", got, tc.want)
			}
		})
	}
}

// Keyakinan RENDAH tetap boleh berskor bila batas sudah diverifikasi; yang
// membedakan adalah bobot/penyajian, bukan hak berskor. Test ini mengunci
// keputusan itu agar tidak berubah tanpa sadar.
func TestBolehBerskor_KeyakinanRendahTetapBoleh(t *testing.T) {
	m := baseMovement()
	m.BoundaryConfidence = ptr(domain.ConfidenceRendah)
	if !domain.BolehBerskor(m, ratifiedRubric()) {
		t.Error("verified movement with RENDAH confidence should still be scoreable")
	}
}

func TestValidasiMovements(t *testing.T) {
	ok := func() []domain.AnalyzedMovement {
		return []domain.AnalyzedMovement{
			{StartFrame: 0, EndFrame: 30, StartS: 0, EndS: 1},
			{StartFrame: 30, EndFrame: 60, StartS: 1, EndS: 2},
		}
	}

	tests := []struct {
		name    string
		mutate  func([]domain.AnalyzedMovement) []domain.AnalyzedMovement
		wantErr bool
	}{
		{"valid contiguous", func(m []domain.AnalyzedMovement) []domain.AnalyzedMovement { return m }, false},
		{"start >= end", func(m []domain.AnalyzedMovement) []domain.AnalyzedMovement {
			m[0].EndFrame = 0
			return m
		}, true},
		{"tumpang tindih", func(m []domain.AnalyzedMovement) []domain.AnalyzedMovement {
			m[1].StartFrame = 10
			return m
		}, true},
		{"observability di luar [0,1]", func(m []domain.AnalyzedMovement) []domain.AnalyzedMovement {
			m[0].Observability = ptr(1.5)
			return m
		}, true},
		{"observability null sah", func(m []domain.AnalyzedMovement) []domain.AnalyzedMovement {
			m[0].Observability = nil
			return m
		}, false},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			err := domain.ValidasiMovements(tc.mutate(ok()))
			if (err != nil) != tc.wantErr {
				t.Errorf("ValidasiMovements error = %v, wantErr %v", err, tc.wantErr)
			}
		})
	}
}

func TestSeriesFromMovementLabel(t *testing.T) {
	cases := []struct{ label, want string }{
		{"s1_g1", "seri1"}, {"s4_g4", "seri4"}, {"s2_g3", "seri2"},
		{"s10_g1", "seri10"}, {"g1", ""}, {"", ""}, {"_g1", ""}, {"s_g1", ""},
		{"x1_g1", ""}, {"s1g1", ""},
	}
	for _, c := range cases {
		if got := domain.SeriesFromMovementLabel(c.label); got != c.want {
			t.Errorf("domain.SeriesFromMovementLabel(%q) = %q, want %q", c.label, got, c.want)
		}
	}
}

func TestValidasiSkor(t *testing.T) {
	rubric := &domain.Rubric{
		StatusPengesahan: "disahkan",
		Indicators: []domain.RubricIndicator{
			{Criterion: "keseimbangan", Weight: 0.5},
			{Criterion: "kontrol_tongkat", Weight: 0.5},
		},
	}
	if err := domain.ValidasiSkor([]domain.IndicatorScore{{"keseimbangan", 3}}, rubric); err != nil {
		t.Errorf("skor sah ditolak: %v", err)
	}
	if err := domain.ValidasiSkor([]domain.IndicatorScore{{"keseimbangan", 6}}, rubric); err != domain.ErrInvalidScore {
		t.Errorf("skor 6 harus domain.ErrInvalidScore, dapat %v", err)
	}
	if err := domain.ValidasiSkor([]domain.IndicatorScore{{"ngawur", 3}}, rubric); err != domain.ErrUnknownCriterion {
		t.Errorf("kriteria asing harus domain.ErrUnknownCriterion, dapat %v", err)
	}
	draf := &domain.Rubric{StatusPengesahan: "draf"}
	if err := domain.ValidasiSkor([]domain.IndicatorScore{{"keseimbangan", 3}}, draf); err != domain.ErrRubricNotSah {
		t.Errorf("rubrik draf harus domain.ErrRubricNotSah, dapat %v", err)
	}
}

func TestHitungSkorAkhir(t *testing.T) {
	rubric := &domain.Rubric{Indicators: []domain.RubricIndicator{
		{Criterion: "a", Weight: 0.75},
		{Criterion: "b", Weight: 0.25},
	}}
	// 4*0.75 + 2*0.25 = 3.5
	if got := domain.HitungSkorAkhir([]domain.IndicatorScore{{"a", 4}, {"b", 2}}, rubric); got != 3.5 {
		t.Errorf("skor akhir = %v, want 3.5", got)
	}
	// Indikator tidak dinilai = 0, bukan diabaikan: 4*0.75/1.0 = 3.0
	if got := domain.HitungSkorAkhir([]domain.IndicatorScore{{"a", 4}}, rubric); got != 3.0 {
		t.Errorf("indikator hilang harus dihitung 0, dapat %v", got)
	}
}
