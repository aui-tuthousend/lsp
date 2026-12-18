// Tipe untuk master Jenis TUK (/admin/tuk-types).
//
// Field mengikuti DTO backend modul tuk (`TukTypeDTO`) dan body POST/PATCH
// `/tuk-types`.

/** Master jenis TUK (Mandiri / Sewaktu / Tempat Kerja). */
export type TukType = {
  id: string
  code: string
  label: string
  is_active: boolean
  created_at: string
  updated_at: string
}

/** Body pembuatan master jenis TUK (POST /tuk-types). */
export type CreateTukTypeBody = {
  code: string
  label: string
  is_active?: boolean
}

/** Body update parsial (PATCH /tuk-types/{id}). */
export type UpdateTukTypeBody = Partial<CreateTukTypeBody>

export type ListTukTypeParams = {
  page?: number
  limit?: number
  /** false = tampilkan juga master non-aktif (default backend true). */
  active_only?: boolean
}
