package domain

// DevUserOption adalah pilihan user ringkas (id/nama/email) untuk dropdown
// generator permohonan dev (zona eksperimental Admin LSP).
type DevUserOption struct {
	ID    string
	Name  string
	Email string
}
