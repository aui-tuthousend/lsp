// View-model export FR.AK.03 — "Umpan Balik Asesi".
//
// Dipakai bersama oleh pratinjau HTML (dialog) dan dokumen PDF agar keduanya
// menampilkan data yang sama, dengan tata letak persis mengikuti blanko resmi:
// header skema, tabel umpan balik komponen (Ya/Tidak + catatan), catatan
// lainnya, lalu tabel tanda tangan asesi dengan QR verifikasi.
//
// Nilai diambil apa adanya dari FR.AK.03 + konteks (asesor/TUK/jadwal ttd).

import type { FeedbackDetail } from '@/components/pra-asesmen/-api'

/** Nilai kosong standar (konsisten dengan view-model lain). */
const EMPTY = '—'

/** Satu baris komponen umpan balik pada tabel. */
export type Ak03Row = { component: string; result: boolean | null; note: string }

/** Penanda tangan blok tanda tangan AK.03 (asesi). */
export type Ak03Signer = {
  role: 'asesi'
  name: string
  /** Token verifikasi QR (pratinjau HTML); hanya bila sudah menandatangani. */
  verifyToken?: string
  /** PNG data URL QR (hanya diisi pada jalur PDF). */
  qrDataUrl?: string
}

/** Data FR.AK.03 siap tampil/ekspor. */
export type Ak03FormData = {
  /** Form sudah pernah disimpan? */
  filled: boolean
  // --- Header ---
  schemaName: string
  schemaCode: string
  tuk: string
  asesorName: string
  asesiName: string
  startAt: string
  endAt: string
  // --- Isi ---
  rows: Ak03Row[]
  otherNotes: string
  signers: Ak03Signer[]
}

function orEmpty(value?: string | null): string {
  return value && value.trim() ? value : EMPTY
}

/**
 * Susun data FR.AK.03 dari detail umpan balik + konteks tambahan (nama asesor,
 * TUK, rentang waktu asesmen, dan token ttd asesi).
 */
export function buildAk03FormData(
  detail: FeedbackDetail | undefined,
  ctx: { asesorName?: string; tukName?: string; startAt?: string; endAt?: string; asesiVerifyToken?: string },
): Ak03FormData | undefined {
  if (!detail) return undefined
  const app = detail.application
  const form = detail.form
  const asesiName = orEmpty(app.asesi_name)
  const asesorName = ctx.asesorName?.trim() ? ctx.asesorName : EMPTY
  return {
    filled: Boolean(form),
    schemaName: orEmpty(app.schema_name),
    schemaCode: orEmpty(app.schema_code),
    tuk: ctx.tukName?.trim() ? ctx.tukName : EMPTY,
    asesorName,
    asesiName,
    startAt: ctx.startAt?.trim() ? ctx.startAt : EMPTY,
    endAt: ctx.endAt?.trim() ? ctx.endAt : EMPTY,
    rows: detail.rows.map((row) => ({
      component: row.component.component,
      result: row.answer?.result ?? null,
      note: row.answer?.note ?? '',
    })),
    otherNotes: form?.other_notes ?? '',
    signers: [{ role: 'asesi', name: asesiName, verifyToken: ctx.asesiVerifyToken }],
  }
}
