package domain

import "time"

// ApplicationData adalah data sertifikasi yang dipilih asesi: skema sertifikasi
// beserta tujuan asesmen (relasi 1:1 ke permohonan).
type ApplicationData struct {
	ID                    string
	ApplicationID         string
	CertificationSchemaID string
	Purpose               Purpose
	// TukTypeID adalah jenis TUK yang dipilih asesi (opsional).
	TukTypeID *string
	CreatedAt time.Time
	UpdatedAt time.Time
}
