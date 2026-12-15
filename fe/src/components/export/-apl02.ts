// View-model export APL-02 (Asesmen Mandiri) — dipakai oleh pratinjau HTML dan
// dokumen PDF agar menampilkan data yang sama.

import { ASSESSMENT_STATUS_LABELS, decisionLabel, formatDate } from '@/routes/asesi/asesmen-mandiri/-helpers'
import type { AssessmentDetail } from '@/routes/asesi/asesmen-mandiri/-types'

/** Satu baris unit kompetensi pada form APL-02. */
export type Apl02UnitRow = {
  code: string
  title: string
  answer: string
  evidence: string
}

/** Data APL-02 yang sudah dinormalisasi untuk ditampilkan/di-export. */
export type Apl02FormData = {
  code: string
  status: string
  submittedAt: string
  schemaName: string
  schemaCode: string
  recommendation: string
  asesorNote: string
  units: Apl02UnitRow[]
  /** Token verifikasi QR tanda tangan asesi (bila asesi sudah menandatangani). */
  asesiVerifyToken?: string
  /** Token verifikasi QR tanda tangan asesor (bila asesor sudah menyetujui). */
  asesorVerifyToken?: string
  /** PNG data URL QR asesi (hanya diisi pada jalur PDF). */
  asesiQrDataUrl?: string
  /** PNG data URL QR asesor (hanya diisi pada jalur PDF). */
  asesorQrDataUrl?: string
  /** Nama asesi untuk label ttd pada PDF. */
  asesiName?: string
  /** Nama asesor untuk label ttd pada PDF. */
  asesorName?: string
}

/** Nama penanda tangan (asesi/asesor) dari detail terkait untuk footer PDF. */
export type Apl02SignerNames = {
  asesiName?: string
  asesorName?: string
}

/** Susun data APL-02 dari detail asesmen mandiri. */
export function buildApl02FormData(detail: AssessmentDetail, names?: Apl02SignerNames): Apl02FormData {
  const assessment = detail.assessment
  const verifiedByAsesi = assessment.status !== 'DRAFT'
  const approvedByAsesor = assessment.status === 'APPROVED'
  return {
    code: assessment.code,
    status: ASSESSMENT_STATUS_LABELS[assessment.status] ?? assessment.status,
    submittedAt: formatDate(assessment.submitted_at),
    schemaName: detail.application.schema_name,
    schemaCode: detail.application.schema_code,
    recommendation: decisionLabel(assessment.is_recommended),
    asesorNote: assessment.asesor_note ?? '—',
    units: detail.units.map((unit) => ({
      code: unit.unit_code,
      title: unit.unit_title,
      answer: unit.is_competent == null ? 'Belum dijawab' : unit.is_competent ? 'Kompeten' : 'Belum kompeten',
      evidence: unit.files.length > 0 ? `${unit.files.length} berkas` : '—',
    })),
    asesiVerifyToken: verifiedByAsesi ? (detail.asesi_verify_token ?? undefined) : undefined,
    asesorVerifyToken: approvedByAsesor ? (detail.asesor_verify_token ?? undefined) : undefined,
    asesiName: names?.asesiName,
    asesorName: names?.asesorName,
  }
}
