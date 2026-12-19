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

// --- Generator permohonan (dev) ---

/** Opsi user ringkas (asesi/asesor) untuk dropdown generator. */
export type DevUserOption = {
  id: string
  name: string
  email: string
}

/** Opsi skema sertifikasi. */
export type SchemaOption = {
  id: string
  code: string
  name: string
  is_active: boolean
}

/** Opsi jenis TUK. */
export type TukTypeOption = {
  id: string
  code: string
  label: string
  is_active: boolean
}

/** Opsi TUK (tempat uji). */
export type TukOption = {
  id: string
  name: string
}

/** Target akhir alur generator. */
export type DevGenerateTarget = 'asesor_assigned' | 'pra_asesmen'

/** Payload pembuatan permohonan dev. */
export type DevGenerateBody = {
  asesi_id: string
  certification_schema_id: string
  purpose: string
  tuk_type_id: string
  tuk_id: string
  asesor_id: string
  target: DevGenerateTarget
}

/** Hasil pembuatan permohonan dev. */
export type DevGenerateResult = {
  application_id: string
  code: string
  status: string
  verify_token?: string
  asesor_id?: string
  assignment_id?: string
  assignment_status?: string
}

/** Pilihan tujuan asesmen (harus cocok dengan enum backend). */
export const PURPOSE_OPTIONS = [
  { value: 'SERTIFIKASI', label: 'Sertifikasi' },
  { value: 'SERTIFIKASI_ULANG', label: 'Sertifikasi Ulang' },
  { value: 'REKOGNISI_PEMBELAJARAN_LAMPAU', label: 'Rekognisi Pembelajaran Lampau' },
  { value: 'PENGAKUAN_KOMPETENSI_TERKINI', label: 'Pengakuan Kompetensi Terkini' },
] as const

/** Pilihan target akhir alur. */
export const TARGET_OPTIONS = [
  { value: 'asesor_assigned', label: 'Sampai Penugasan Asesor' },
  { value: 'pra_asesmen', label: 'Sampai Pra-Asesmen (Siap Diisi Asesor)' },
] as const
