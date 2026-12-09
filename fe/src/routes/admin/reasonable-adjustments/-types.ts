// Tipe untuk master Bagian A FR.AK.07 (/admin/reasonable-adjustments).
//
// Field mengikuti DTO backend modul praasesmen (`MasterDTO`, `MasterOptionDTO`)
// dan body POST/PATCH `/reasonable-adjustment-masters`.

/** Opsi checkbox baku satu baris master Bagian A. */
export type ReasonableAdjustmentOption = {
  id: string
  option: string
  sort_order: number
  is_active: boolean
}

/** Baris master Bagian A (karakteristik baku) seperti dikembalikan backend. */
export type ReasonableAdjustment = {
  id: string
  code: string
  characteristic: string
  sort_order: number
  is_active: boolean
  options: ReasonableAdjustmentOption[]
}

/** Opsi pada body POST/PATCH; id kosong menandai opsi baru. */
export type MasterOptionBody = {
  id?: string
  option: string
  sort_order?: number
  is_active?: boolean
}

/** Body pembuatan master (POST /reasonable-adjustment-masters). */
export type CreateMasterBody = {
  code: string
  characteristic: string
  sort_order?: number
  is_active?: boolean
  options: MasterOptionBody[]
}

/**
 * Body update parsial (PATCH /reasonable-adjustment-masters/{id}); `options`
 * bila dikirim menggantikan seluruh opsi master.
 */
export type UpdateMasterBody = Partial<CreateMasterBody>

export type ListMasterParams = {
  page?: number
  limit?: number
  /** false = tampilkan juga master non-aktif (default backend true). */
  active_only?: boolean
}
