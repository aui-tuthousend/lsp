package domain

// ApplicationInstrument adalah satu baris peta instrumen (FR.MAPA.02) sekaligus
// instance hub: sebuah instrumen (IA.01..IA.11) dipetakan ke unit kompetensi
// (opsional per KUK) untuk sebuah permohonan. Tabel detail per-IA merujuk ke ID
// baris ini (kolom application_instrument_id).
type ApplicationInstrument struct {
	ID                       string
	ApplicationID            string
	InstrumentID             string
	InstrumentCode           string
	InstrumentName           string
	CompetencyUnitID         string
	UnitCode                 string
	UnitTitle                string
	CompetencyUnitCriteriaID *string
	CriteriaContent          *string
	SortOrder                int
}

// ApplicationInstrumentEntry adalah input satu baris peta (tanpa data join).
type ApplicationInstrumentEntry struct {
	InstrumentID             string
	CompetencyUnitID         string
	CompetencyUnitCriteriaID *string
}

// ApplicationInstrumentDetail adalah agregat MAPA.02: konteks permohonan, baris
// peta, master instrumen aktif, dan unit skema (untuk dipilih).
type ApplicationInstrumentDetail struct {
	Application          ApplicationInfo
	Entries              []ApplicationInstrument
	AvailableInstruments []AssessmentInstrument
	Units                []PlanSchemaUnit
}
