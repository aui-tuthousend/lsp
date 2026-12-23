// Tipe untuk master Metode Asesmen (/admin/metode-asesmen).
//
// Field mengikuti DTO backend modul praasesmen (`MethodDTO`, `InstrumentDTO`)
// dan body POST/PATCH `/assessment-methods`.

/** Master metode asesmen beserta id instrumen (IA) terkait. */
export type AssessmentMethod = {
  id: string
  code: string
  name: string
  sort_order: number
  is_active: boolean
  /** ID master MUK terkait (opsional). */
  muk_id?: string | null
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

/** Master MUK (untuk opsi pilihan & filter pada metode asesmen). */
export type MUKOption = {
  id: string
  code: string
  is_active: boolean
}

/** Body pembuatan master metode (POST /assessment-methods). */
export type CreateMethodBody = {
  code: string
  name: string
  sort_order?: number
  is_active?: boolean
  /** ID master MUK (opsional). */
  muk_id?: string
  instrument_ids: string[]
}

/** Body update parsial (PATCH /assessment-methods/{id}). */
export type UpdateMethodBody = Partial<CreateMethodBody>

export type ListMethodParams = {
  page?: number
  limit?: number
  /** false = tampilkan juga master non-aktif (default backend true). */
  active_only?: boolean
  /** Filter metode per MUK (kosong = semua MUK). */
  muk_id?: string
}
