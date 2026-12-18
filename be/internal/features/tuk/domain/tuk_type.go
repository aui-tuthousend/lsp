package domain

import "time"

// TukType adalah master jenis TUK (Mandiri / Sewaktu / Tempat Kerja).
type TukType struct {
	ID        string
	Code      string
	Label     string
	IsActive  bool
	CreatedAt time.Time
	UpdatedAt time.Time
}

// TukTypePatch menerapkan perubahan parsial; field nil berarti dibiarkan.
type TukTypePatch struct {
	ID       string
	Code     *string
	Label    *string
	IsActive *bool
}

type TukTypeListParams struct {
	ActiveOnly bool
	Limit      int
	Offset     int
}

type TukTypeListResult struct {
	Items []TukType
	Total int
}
