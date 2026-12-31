// View-model export APL-02 (Asesmen Mandiri) — dipakai oleh pratinjau HTML dan
// dokumen PDF agar menampilkan data yang sama. Mengikuti blanko resmi:
// header skema → panduan → rincian bukti pendukung → tabel per unit kompetensi
// → keputusan & tanda tangan.

import { groupElementsByUnit } from '@/routes/asesi/asesmen-mandiri/-helpers'
import type { AssessmentDetail } from '@/routes/asesi/asesmen-mandiri/-types'

/** Satu baris elemen kompetensi pada tabel APL-02. */
export type Apl02ElementRow = {
  title: string
  /** Pernyataan mandiri asesi (null = belum dijawab). */
  isCompetent: boolean | null
}

/** Elemen-elemen APL-02 pada satu unit kompetensi. */
export type Apl02UnitGroup = {
  code: string
  title: string
  elements: Apl02ElementRow[]
}

/** Data APL-02 yang sudah dinormalisasi untuk ditampilkan/di-export. */
export type Apl02FormData = {
  schemaName: string
  schemaCode: string
  groups: Apl02UnitGroup[]
  /** Rekomendasi asesor (null = belum dinilai). */
  isRecommended: boolean | null
  /** Nama asesi untuk label ttd. */
  asesiName?: string
  /** Nama asesor untuk label ttd. */
  asesorName?: string
  /** Token verifikasi QR tanda tangan asesi (bila asesi sudah menandatangani). */
  asesiVerifyToken?: string
  /** Token verifikasi QR tanda tangan asesor (bila asesor sudah menyetujui). */
  asesorVerifyToken?: string
  /** PNG data URL QR asesi (hanya diisi pada jalur PDF). */
  asesiQrDataUrl?: string
  /** PNG data URL QR asesor (hanya diisi pada jalur PDF). */
  asesorQrDataUrl?: string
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
    schemaName: detail.application.schema_name,
    schemaCode: detail.application.schema_code,
    groups: groupElementsByUnit(detail.elements).map((group) => ({
      code: group.unit_code,
      title: group.unit_title,
      elements: group.elements.map((element) => ({
        title: element.element_title || `Elemen ${element.element_sort_order}`,
        isCompetent: element.is_competent,
      })),
    })),
    isRecommended: assessment.is_recommended ?? null,
    asesiName: names?.asesiName ?? '',
    asesorName: names?.asesorName ?? assessment.asesor_name ?? '',
    asesiVerifyToken: verifiedByAsesi ? (detail.asesi_verify_token ?? undefined) : undefined,
    asesorVerifyToken: approvedByAsesor ? (detail.asesor_verify_token ?? undefined) : undefined,
  }
}
