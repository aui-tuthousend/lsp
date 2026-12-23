// Tipe untuk daftar Pra-Asesmen (FR.AK.01) di /asesi/pra-asesmen.
//
// Field mengikuti DTO backend (GET /pra-asesmen/pre-assessments).

import type { FormStatus } from '@/lib/pra-asesmen'

/** Satu baris daftar pra-asesmen (FR.AK.01). */
export type PraAsesmenListItem = {
  application_id: string
  code?: string
  status: FormStatus
  asesi_name?: string
  schema_name?: string
  schema_code?: string
  asesor_name?: string
  created_at: string
  updated_at: string
}

export type ListPraAsesmenParams = {
  page?: number
  limit?: number
  /** Filter status FR.AK.01; kosong = semua. */
  status?: FormStatus
}

/** Header pra-asesmen (FR.AK.01) + jejak validasi validator. */
export type PreAssessmentDetail = {
  application_id: string
  code?: string
  status: FormStatus
  validated_by?: string
  validated_at?: string
  validation_note?: string
  updated_at: string
}

/** Keputusan validasi pra-asesmen oleh validator. */
export type ValidatePraAsesmenInput = {
  valid: boolean
  note?: string
}
