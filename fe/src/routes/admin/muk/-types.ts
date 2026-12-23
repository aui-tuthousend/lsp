// Tipe untuk master MUK / Materi Uji Kompetensi (/admin/muk).
//
// Field mengikuti DTO backend modul praasesmen (`MUKDTO`) dan body
// POST/PATCH `/muk`. MUK hanya memiliki kode & status aktif (tanpa urutan
// tampil); metode asesmen dapat dipetakan ke satu MUK.

/** Master MUK (Materi Uji Kompetensi). */
export type MUK = {
  id: string
  code: string
  is_active: boolean
  created_at: string
  updated_at: string
}

/** Body pembuatan master MUK (POST /muk). MUK baru selalu dibuat nonaktif. */
export type CreateMUKBody = {
  code: string
}

/** Body update parsial (PATCH /muk/{id}) — kode dan/atau status aktif. */
export type UpdateMUKBody = Partial<{
  code: string
  is_active: boolean
}>

export type ListMUKParams = {
  page?: number
  limit?: number
  /** false = tampilkan juga master non-aktif (default backend true). */
  active_only?: boolean
}
