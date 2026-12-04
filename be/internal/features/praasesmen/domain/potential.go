package domain

import "time"

// AssessmentInstrument adalah master instrumen asesmen (IA.01..IA.11).
type AssessmentInstrument struct {
	ID        string
	Code      string
	Name      string
	SortOrder int
	IsActive  bool
	CreatedAt time.Time
	UpdatedAt time.Time
}

// AsesiPotential adalah master potensi asesi beserta instrumen terkait
// (relasi M:N asesi_potential_instrument_assessments).
type AsesiPotential struct {
	ID            string
	Code          string
	Label         string
	SortOrder     int
	IsActive      bool
	InstrumentIDs []string
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// InstrumentListParams membatasi daftar master instrumen asesmen.
type InstrumentListParams struct {
	ActiveOnly bool
	Limit      int
	Offset     int
}

// InstrumentListResult adalah hasil daftar master instrumen asesmen.
type InstrumentListResult struct {
	Items []AssessmentInstrument
	Total int
}

// PotentialListParams membatasi daftar master potensi asesi.
type PotentialListParams struct {
	ActiveOnly bool
	Limit      int
	Offset     int
}

// PotentialListResult adalah hasil daftar master potensi asesi.
type PotentialListResult struct {
	Items []AsesiPotential
	Total int
}

// InstrumentPatch adalah perubahan parsial master instrumen (PATCH).
type InstrumentPatch struct {
	ID        string
	Code      *string
	Name      *string
	SortOrder *int
	IsActive  *bool
}

// PotentialPatch adalah perubahan parsial master potensi (PATCH); InstrumentIDs
// bila tidak nil menggantikan seluruh keterkaitan instrumen.
type PotentialPatch struct {
	ID            string
	Code          *string
	Label         *string
	SortOrder     *int
	IsActive      *bool
	InstrumentIDs *[]string
}

// ApplicationPotentialDetail adalah potensi asesi pada sebuah permohonan:
// daftar yang dipilih asesor + master potensi aktif (untuk dipilih).
type ApplicationPotentialDetail struct {
	Application          ApplicationInfo
	SelectedPotentialIDs []string
	AvailablePotentials  []AsesiPotential
}
