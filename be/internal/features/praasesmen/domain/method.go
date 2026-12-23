package domain

import "time"

// AssessmentMethod adalah master metode asesmen (menggantikan enum evidence_option
// khusus FR.MAPA.01) beserta instrumen asesmen (IA) terkait.
type AssessmentMethod struct {
	ID        string
	Code      string
	Name      string
	SortOrder int
	IsActive  bool
	// MukID menghubungkan metode ke master MUK (Materi Uji Kompetensi); nil
	// bila metode belum dipetakan ke MUK mana pun.
	MukID         *string
	InstrumentIDs []string
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// MethodListParams membatasi daftar master metode asesmen.
type MethodListParams struct {
	ActiveOnly bool
	// MukID memfilter metode per MUK (kosong = semua MUK).
	MukID  string
	Limit  int
	Offset int
}

// MethodListResult adalah hasil daftar master metode asesmen.
type MethodListResult struct {
	Items []AssessmentMethod
	Total int
}

// MethodPatch adalah perubahan parsial master metode (PATCH); InstrumentIDs
// bila tidak nil menggantikan seluruh keterkaitan instrumen. MukID nil berarti
// tidak diubah; pointer ke string kosong mengosongkan keterkaitan MUK.
type MethodPatch struct {
	ID            string
	Code          *string
	Name          *string
	SortOrder     *int
	IsActive      *bool
	MukID         *string
	InstrumentIDs *[]string
}
