// Tipe untuk laman asesor (/asesor).
//
// Beranda menampilkan penugasan (plotting) yang diberikan manager sertifikasi
// kepada asesor yang login dan belum ditindaklanjuti (status PENDING); asesor
// menerima atau mengajukannya ke asesor lain (tolak). Laman "Penugasan Saya"
// menampilkan penugasan yang sudah diterima (ACCEPTED) untuk dinilai per unit.

import type { AsesorDecision, Assessment, AssessmentDetail, AssessmentStatus } from '../asesi/asesmen-mandiri/-types'
import type { AsesorAssignmentStatus } from '../asesi/permohonan/-types'

/**
 * Satu baris penugasan. Field `asesi_name` dan `application_code` hanya terisi
 * pada daftar (hasil join backend); sisanya mengikuti tipe Assessment.
 */
export type AssignmentItem = Assessment & {
  asesi_name?: string
  application_code?: string
}

export type ListAssignmentsParams = {
  page?: number
  limit?: number
  /** Status penugasan: PENDING (menunggu tindakan) / ACCEPTED (sudah diterima). */
  status?: AsesorAssignmentStatus
  /** Filter status asesmen mandiri (mis. SUBMITTED = belum ditinjau, APPROVED = disetujui). */
  assessment_status?: AssessmentStatus
  /** Filter keputusan asesor (RECOMMENDED/NOT_RECOMMENDED). */
  decision?: AsesorDecision
}

/** Satu baris penilaian asesor per unit untuk PUT /apl02/{id}/asesor-units. */
export type AsesorUnitVerdictItem = {
  competency_unit_id: string
  is_verified?: boolean | null
}

/** Body PUT /apl02/{id}/asesor-units. */
export type SaveAsesorVerdictsBody = {
  items: AsesorUnitVerdictItem[]
}

/** Keputusan asesor: Setuju (RECOMMENDED) / Tolak (NOT_RECOMMENDED). */
export type ReviewDecision = 'RECOMMENDED' | 'NOT_RECOMMENDED'

/**
 * Body POST /apl02/{id}/review. Setuju wajib `zoom_link` (opsional `zoom_date`);
 * Tolak wajib `note`.
 */
export type ReviewAssessmentBody = {
  decision: ReviewDecision
  note?: string
  zoom_link?: string
  zoom_date?: string
}

/**
 * Hasil POST /apl02/{id}/review — detail asesmen + token QR persetujuan asesor
 * (`verify_token` kosong bila keputusan Tolak).
 */
export type ReviewAssessmentResult = {
  assessment: AssessmentDetail
  verify_token: string
}
