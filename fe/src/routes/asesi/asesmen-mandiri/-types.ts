// Tipe untuk asesmen mandiri APL-02 (/asesi/asesmen-mandiri).
//
// Field mengikuti DTO backend modul apl02. Jawaban per elemen kompetensi berupa
// boolean (kompeten/belum kompeten); daftar KUK ditampilkan sebagai konteks.

import type { ElementNode, SchemaTree } from '../../admin/skema/-types'
import type { AsesorAssignmentStatus, ApplicationStatus, SignatureStatus } from '../permohonan/-types'

export type { ElementNode, SchemaTree, SignatureStatus }

export type AssessmentStatus = 'DRAFT' | 'SUBMITTED' | 'REVIEWED' | 'APPROVED'

/** Header asesmen mandiri (1:1 dengan permohonan APL-01). */
export type Assessment = {
  id: string
  application_id: string
  code: string
  status: AssessmentStatus
  asesor_note?: string | null
  is_recommended?: boolean | null
  submitted_at?: string | null
  reviewed_by?: string | null
  reviewed_at?: string | null
  zoom_link?: string | null
  zoom_date?: string | null
  zoom_time?: string | null
  /** Skema yang dipilih (hanya terisi pada daftar). */
  schema_name?: string
  schema_code?: string
  /** Status permohonan APL-01 (hanya terisi pada daftar). */
  application_status?: ApplicationStatus
  /** Catatan verifikasi admin pada permohonan APL-01 (mis. alasan penolakan). */
  application_note?: string | null
  /** Info penugasan asesor (hanya terisi pada daftar staff bila sudah di-plotting). */
  asesor_id?: string | null
  asesor_name?: string
  asesor_assignment_status?: AsesorAssignmentStatus | null
  created_at: string
  updated_at: string
}

/** Kriteria unjuk kerja (KUK) sebagai konteks jawaban elemen (read-only). */
export type AssessmentCriterion = {
  id: string
  content: string
  sort_order: number
  /** Penilaian asesor per KUK (1..5); null = belum dinilai. */
  score: number | null
}

/** Jawaban asesi untuk satu elemen kompetensi. */
export type AssessmentElement = {
  id: string
  competency_unit_element_id: string
  competency_unit_id: string
  unit_code: string
  unit_title: string
  unit_sort_order: number
  element_title: string
  element_sort_order: number
  /** Daftar KUK (read-only) sebagai konteks jawaban elemen. */
  criteria: AssessmentCriterion[]
  /** Pernyataan mandiri asesi (null = belum dijawab). */
  is_competent: boolean | null
  /** Penilaian asesor: jawaban asesi sesuai bukti? (null = belum dinilai). */
  asesor_is_verified: boolean | null
}

/** Info permohonan/skema yang ditampilkan pada laman asesmen mandiri (read-only). */
export type ApplicationInfo = {
  certification_schema_id: string
  schema_name: string
  schema_code: string
  purpose: string
  data_created_at: string
}

/** Ringkasan pra-asesmen (FR.AK.01) yang ditampilkan pada laman APL-02. */
export type PreAssessment = {
  zoom_link?: string | null
  zoom_date?: string | null
  zoom_time?: string | null
}

/** Detail asesmen mandiri lengkap seluruh elemen (GET /apl02/{id}). */
export type AssessmentDetail = {
  assessment: Assessment
  application: ApplicationInfo
  elements: AssessmentElement[]
  /** Formulir terkunci (sudah diajukan / QR sudah terbit). */
  locked: boolean
  /** Pra-asesmen terkait (terisi bila asesor sudah menyetujui). */
  pre_assessment?: PreAssessment | null
  /** Token verifikasi QR tanda tangan asesi (bila asesi sudah menandatangani). */
  asesi_verify_token?: string
  /** Token verifikasi QR tanda tangan asesor (bila asesor sudah menyetujui). */
  asesor_verify_token?: string
}

export type ListAssessmentsParams = {
  page?: number
  limit?: number
  /** Filter status asesmen mandiri; kosong = semua. */
  status?: AssessmentStatus
}

/** Satu baris jawaban elemen untuk PUT /apl02/{id}/elements. */
export type ElementAnswerItemBody = {
  competency_unit_element_id: string
  is_competent?: boolean | null
}

/** Body PUT /apl02/{id}/elements (set-semantik: daftar lengkap jawaban). */
export type PutElementsBody = {
  items: ElementAnswerItemBody[]
}

/** Satu baris penilaian asesor per KUK untuk PUT /apl02/{id}/criteria-scores. */
export type CriteriaScoreItemBody = {
  competency_unit_criteria_id: string
  /** Nilai asesor 1..5. */
  score: number
}

/** Body PUT /apl02/{id}/criteria-scores (batch: banyak nilai dalam satu request). */
export type PutCriteriaScoresBody = {
  items: CriteriaScoreItemBody[]
}

/** Hasil POST /apl02/{id}/submit — token mentah untuk QR (muncul sekali). */
export type SubmitAssessmentResult = {
  assessment: AssessmentDetail
  verify_token: string
}

/** Status token verifikasi (GET /apl02/verify/{token}). */
export type AssessmentVerifyStatus = {
  status: SignatureStatus
  code?: string
  expires_at: string
  verified_at?: string | null
}
