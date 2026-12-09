// Tipe untuk master Instrumen Asesmen / IA (/admin/instruments-assessment).
//
// Field mengikuti DTO backend modul praasesmen (`InstrumentDTO`) dan body
// POST/PATCH `/instruments-assessment`.

/** Master instrumen asesmen (IA.01..IA.11). */
export type Instrument = {
  id: string
  code: string
  name: string
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

/** Body pembuatan master instrumen (POST /instruments-assessment). */
export type CreateInstrumentBody = {
  code: string
  name: string
  sort_order?: number
  is_active?: boolean
}

/** Body update parsial (PATCH /instruments-assessment/{id}). */
export type UpdateInstrumentBody = Partial<CreateInstrumentBody>

export type ListInstrumentParams = {
  page?: number
  limit?: number
  /** false = tampilkan juga master non-aktif (default backend true). */
  active_only?: boolean
}
