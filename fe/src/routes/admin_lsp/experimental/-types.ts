// Tipe halaman Zona Eksperimental (Admin LSP): hapus permanen permohonan.

/** Ringkasan permohonan untuk zona eksperimental. */
export type ApplicationItem = {
  id: string
  user_id: string
  asesi_name: string
  code: string
  status: string
  apl02_status?: string
  current_step: number
  submitted_at?: string
  created_at: string
  updated_at: string
}

export type ListApplicationsParams = {
  page?: number
  limit?: number
  status?: string
  user_id?: string
}
