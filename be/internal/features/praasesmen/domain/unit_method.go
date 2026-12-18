package domain

// --- Pemetaan default unit kompetensi -> metode asesmen (Admin LSP) ---

// CompetencyUnitMethod adalah satu baris pemetaan unit kompetensi -> metode
// asesmen. Dipakai generator FR.MAPA.01: sebuah unit hanya boleh memakai metode
// yang terdaftar di sini.
type CompetencyUnitMethod struct {
	CompetencyUnitID   string
	AssessmentMethodID string
	SortOrder          int
}

// UnitMethodItem adalah satu unit kompetensi skema beserta metode asesmen yang
// dipetakan padanya (untuk halaman admin pemetaan).
type UnitMethodItem struct {
	CompetencyUnitID string
	Code             string
	Title            string
	MethodIDs        []string
}

// UnitMethodDetail adalah agregat pemetaan unit->metode sebuah skema pada
// kombinasi (potensi asesi, jenis TUK) tertentu.
type UnitMethodDetail struct {
	SchemaID         string
	PotentialID      string
	TukTypeID        string
	Units            []UnitMethodItem
	AvailableMethods []AssessmentMethod // master metode aktif (untuk dipilih)
}
