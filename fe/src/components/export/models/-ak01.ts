// View-model export FR.AK.01 — "Persetujuan Asesmen dan Kerahasiaan".
//
// Dipakai bersama oleh pratinjau HTML (dialog) dan dokumen PDF agar keduanya
// menampilkan data yang sama, dengan tata letak persis mengikuti blanko resmi:
// header skema, bukti yang akan dikumpulkan, pelaksanaan asesmen, 3 pernyataan,
// lalu tabel tanda tangan (Nama | Tanggal | Tanda Tangan QR).
//
// Nilai diambil apa adanya dari FR.AK.01 + konteks (asesor/TUK/status ttd).

import { formatDate } from '@/routes/asesi/permohonan/-helpers'
import type { AgreementDetail } from '@/components/pra-asesmen/-api'

/** Nilai kosong standar (konsisten dengan view-model lain). */
const EMPTY = '—'

/** Teks pengantar baku blanko FR.AK.01. */
const INTRO =
  'Persetujuan Asesmen ini untuk menjamin bahwa Peserta telah diberi arahan secara rinci tentang perencanaan dan proses asesmen'

/**
 * Tiga pernyataan kerahasiaan & persetujuan sesuai dokumen FR.AK.01
 * (Peserta / Asesor / Peserta).
 */
const DECLARATIONS: { role: string; text: string }[] = [
  {
    role: 'Peserta Sertifikasi:',
    text: 'Bahwa Saya Sudah Mendapatkan Penjelasan Hak dan Prosedur Banding Oleh Asesor.',
  },
  {
    role: 'Asesor :',
    text: 'Menyatakan tidak akan membuka hasil pekerjaan yang saya peroleh karena penugasan saya sebagai asesor dalam pekerjaan Asesmen kepada siapapun atau organisasi apapun selain kepada pihak yang berwenang sehubungan dengan kewajiban saya sebagai Asesor yang ditugaskan oleh LSP.',
  },
  {
    role: 'Peserta Sertifikasi:',
    text: 'Saya setuju mengikuti asesmen dengan pemahaman bahwa informasi yang dikumpulkan hanya digunakan untuk pengembangan profesional dan hanya dapat diakses oleh orang tertentu saja.',
  },
]

/** Penanda tangan blok tanda tangan AK.01. */
export type Ak01Signer = {
  role: 'asesi' | 'asesor'
  name: string
  /** Token verifikasi QR (pratinjau HTML); hanya bila sudah menandatangani. */
  verifyToken?: string
  /** PNG data URL QR (hanya diisi pada jalur PDF). */
  qrDataUrl?: string
}

/** Data FR.AK.01 siap tampil/ekspor. */
export type Ak01FormData = {
  /** Form sudah pernah disimpan? */
  filled: boolean
  intro: string
  // --- Header ---
  schemaName: string
  schemaCode: string
  tuk: string
  asesorName: string
  asesiName: string
  // --- Isi ---
  /** Nama metode asesmen (bukti) yang akan dikumpulkan. */
  evidence: string[]
  implementationDate: string
  implementationTime: string
  statements: { role: string; text: string }[]
  signers: Ak01Signer[]
}

function orEmpty(value?: string | null): string {
  return value && value.trim() ? value : EMPTY
}

/**
 * Susun data FR.AK.01 dari detail persetujuan + konteks tambahan (nama asesor,
 * TUK, dan token ttd kedua peran).
 */
export function buildAk01FormData(
  detail: AgreementDetail | undefined,
  ctx: { asesorName?: string; tukName?: string; asesiVerifyToken?: string; asesorVerifyToken?: string },
): Ak01FormData | undefined {
  if (!detail) return undefined
  const app = detail.application
  const form = detail.form
  const asesiName = orEmpty(app.asesi_name)
  const asesorName = ctx.asesorName?.trim() ? ctx.asesorName : EMPTY
  return {
    filled: Boolean(form),
    intro: INTRO,
    schemaName: orEmpty(app.schema_name),
    schemaCode: orEmpty(app.schema_code),
    tuk: ctx.tukName?.trim() ? ctx.tukName : EMPTY,
    asesorName,
    asesiName,
    evidence: detail.derived_methods.map((method) => method.name).filter((name) => name.trim().length > 0),
    implementationDate: form?.implementation_date ? formatDate(form.implementation_date) : EMPTY,
    implementationTime: orEmpty(form?.implementation_time),
    statements: DECLARATIONS,
    signers: [
      { role: 'asesi', name: asesiName, verifyToken: ctx.asesiVerifyToken },
      { role: 'asesor', name: asesorName, verifyToken: ctx.asesorVerifyToken },
    ],
  }
}
