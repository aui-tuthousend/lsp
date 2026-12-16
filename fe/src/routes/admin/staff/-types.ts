// Tipe untuk halaman master staf (/admin/staff).
//
// Mengelola akun staf pada tabel `users` via endpoint admin:
// POST /users, GET /users, PATCH /users/{id}, DELETE /users/{id}.
// Staf = semua role kecuali asesi & asesor (asesi mendaftar mandiri; asesor
// punya halaman sendiri).

/** Staf seperti dikembalikan backend (GET /users). */
export type Staff = {
  id: string
  email: string
  name: string
  role: string
  isvalid: boolean
  phone?: string | null
  nomor_registrasi?: string | null
  email_verified_at?: string | null
  created_at: string
  updated_at: string
}

/** Body pembuatan staf (POST /users). */
export type CreateStaffBody = {
  email: string
  password: string
  name: string
  role: string
  phone?: string
  nomor_registrasi?: string
}

/** Body update parsial (PATCH /users/{id}) — kirim field yang berubah saja. */
export type UpdateStaffBody = {
  name?: string
  phone?: string
  nomor_registrasi?: string
  password?: string
  isvalid?: boolean
}

export type ListStaffParams = {
  page?: number
  limit?: number
  /** Filter kode role; dikirim sebagai query `roles` berulang. */
  roles?: string[]
}
