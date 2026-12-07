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
  /** URL tanda tangan digital asesi (bila diunggah & asesi sudah verifikasi). */
  asesiSignatureUrl?: string
  /** URL tanda tangan digital asesor (bila diunggah & asesor sudah menyetujui). */
  asesorSignatureUrl?: string
}

/**
 * Susun data APL-02 dari detail asesmen mandiri. `asesiSignatureUrl` berasal
 * dari profil asesi (di-fetch terpisah oleh pemanggil).
 */
export function buildApl02FormData(detail: AssessmentDetail, asesiSignatureUrl?: string): Apl02FormData {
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
    asesiSignatureUrl: verifiedByAsesi ? (asesiSignatureUrl ?? undefined) : undefined,
    asesorSignatureUrl: approvedByAsesor ? (detail.asesor_signature_url ?? undefined) : undefined,
  }
}
