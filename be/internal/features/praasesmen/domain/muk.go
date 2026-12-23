package domain

import "time"

// MUK adalah master Materi Uji Kompetensi (versi materi uji kompetensi). Hanya
// memiliki kode & status aktif (tanpa urutan tampil); setiap metode asesmen
// boleh terhubung ke satu MUK.
type MUK struct {
	ID        string
	Code      string
	IsActive  bool
	CreatedAt time.Time
	UpdatedAt time.Time
}

// MUKListParams membatasi daftar master MUK.
type MUKListParams struct {
	ActiveOnly bool
	Limit      int
	Offset     int
}

// MUKListResult adalah hasil daftar master MUK.
type MUKListResult struct {
	Items []MUK
	Total int
}

// MUKPatch adalah perubahan parsial master MUK (PATCH).
type MUKPatch struct {
	ID       string
	Code     *string
	IsActive *bool
}
