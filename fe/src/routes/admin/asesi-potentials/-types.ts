// Tipe untuk master Potensi Asesi (/admin/asesi-potentials).
//
// Field mengikuti DTO backend modul praasesmen (`PotentialDTO`, `InstrumentDTO`)
// dan body POST/PATCH `/asesi-potentials`.

/** Master potensi asesi beserta id instrumen (IA) terkait. */
export type AsesiPotential = {
  id: string
  code: string
  label: string
  sort_order: number
  is_active: boolean
  instrument_ids: string[]
  created_at: string
  updated_at: string
}

/** Master instrumen asesmen (IA.01..IA.11) untuk opsi pilihan. */
export type Instrument = {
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
  instrument_ids: string[]
}

/** Body update parsial (PATCH /asesi-potentials/{id}). */
export type UpdatePotentialBody = Partial<CreatePotentialBody>

export type ListPotentialParams = {
  page?: number
  limit?: number
  /** false = tampilkan juga master non-aktif (default backend true). */
  active_only?: boolean
}
