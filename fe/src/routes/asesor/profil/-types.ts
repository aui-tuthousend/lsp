// Tipe untuk halaman profil asesor (/asesor/profil).
//
// Field mengikuti DTO backend `ProfileDTO` (modul asesor) beserta body
// `PATCH /asesor-profiles/{user_id}` dan CRUD sertifikasi per-asesor.

/** Profil asesor seperti dikembalikan backend (GET /asesor-profiles/{user_id}). */
export type AsesorProfile = {
  user_id: string
  name?: string
  email?: string
  tuk_id?: string | null
  tuk_name?: string | null
  province?: string | null
  city?: string | null
  daily_assignment_limit: number
  /** URL presigned berkas tanda tangan digital (JPG/PNG). */
  signature_file?: string | null
  created_at?: string
  updated_at?: string
}

/** Body update parsial profil (PATCH /asesor-profiles/{user_id}). */
export type UpdateAsesorProfileBody = {
  province?: string
  city?: string
  daily_assignment_limit?: number
  signature_file?: string
}

/** Satu record sertifikasi asesor (tabel `asesor_certifications`). */
export type AsesorCertification = {
  id: string
  user_id: string
  name: string
  issuer: string
  number?: string | null
  issued_at?: string | null
  expired_at?: string | null
  created_at: string
  updated_at: string
}

/** Body pembuatan sertifikasi (POST /asesor-profiles/{user_id}/certifications). */
export type CreateCertificationBody = {
  name: string
  issuer: string
  number?: string
  issued_at?: string
  expired_at?: string
}

/** Body update parsial sertifikasi — kirim field yang berubah saja. */
export type UpdateCertificationBody = Partial<CreateCertificationBody>
