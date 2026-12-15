// Tipe untuk master Potensi Asesi (/admin/asesi-potentials).
//
// Field mengikuti DTO backend modul praasesmen (`PotentialDTO`, `MethodDTO`)
// dan body POST/PATCH `/asesi-potentials`.

/** Master potensi asesi beserta id metode asesmen terkait. */
export type AsesiPotential = {
  id: string
  code: string
  label: string
  sort_order: number
  is_active: boolean
  method_ids: string[]
  created_at: string
  updated_at: string
}

/** Master metode asesmen untuk opsi pilihan. */
export type AssessmentMethod = {
  id: string
  code: string
  name: string
  sort_order: number
  is_active: boolean
}

/** Body pembuatan master potensi (POST /asesi-potentials). */
export type CreatePotentialBody = {
  code: string
  label: string
  sort_order?: number
  is_active?: boolean
  method_ids: string[]
}

/** Body update parsial (PATCH /asesi-potentials/{id}). */
export type UpdatePotentialBody = Partial<CreatePotentialBody>

export type ListPotentialParams = {
  page?: number
  limit?: number
  /** false = tampilkan juga master non-aktif (default backend true). */
  active_only?: boolean
}
