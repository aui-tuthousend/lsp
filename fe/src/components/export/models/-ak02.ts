// View-model export FR.AK.02 — "Rekaman Asesmen Kompetensi".
//
// Dipakai bersama oleh pratinjau HTML (dialog) dan dokumen PDF agar keduanya
// menampilkan data yang sama, dengan tata letak persis mengikuti blanko resmi:
// header skema, matriks unit × metode bukti, rekomendasi/tindak lanjut/komentar,
// lalu tabel tanda tangan (asesi & asesor) dengan QR verifikasi.
//
// Nilai diambil apa adanya dari FR.AK.02 + konteks (asesor/TUK/jadwal ttd).

import type { RecordDetail } from '@/components/pra-asesmen/-api'

/** Nilai kosong standar (konsisten dengan view-model lain). */
const EMPTY = '—'

/** Satu baris unit kompetensi pada matriks (methods = id AssessmentMethod). */
export type Ak02UnitRow = { code: string; title: string; methods: string[] }

/** Penanda tangan blok tanda tangan AK.02. */
export type Ak02Signer = {
  role: 'asesi' | 'asesor'
  name: string
  /** Token verifikasi QR (pratinjau HTML); hanya bila sudah menandatangani. */
  verifyToken?: string
  /** PNG data URL QR (hanya diisi pada jalur PDF). */
  qrDataUrl?: string
}

/** Data FR.AK.02 siap tampil/ekspor. */
export type Ak02FormData = {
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
  /** Kolom metode asesmen (dari available_methods, urut sort_order). */
  methods: { id: string; name: string }[]
  units: Ak02UnitRow[]
  isRecommended: boolean | null
  followUp: string
  comment: string
  signers: Ak02Signer[]
}

function orEmpty(value?: string | null): string {
  return value && value.trim() ? value : EMPTY
}

/**
 * Susun data FR.AK.02 dari detail rekaman + konteks tambahan (nama asesor, TUK,
 * rentang waktu asesmen, dan token ttd kedua peran).
 */
export function buildAk02FormData(
  detail: RecordDetail | undefined,
  ctx: {
    asesorName?: string
    tukName?: string
    startAt?: string
    endAt?: string
    asesiVerifyToken?: string
    asesorVerifyToken?: string
  },
): Ak02FormData | undefined {
  if (!detail) return undefined
  const app = detail.application
  const form = detail.form
  const asesiName = orEmpty(app.asesi_name)
  const asesorName = ctx.asesorName?.trim() ? ctx.asesorName : EMPTY
  const methods = [...detail.available_methods]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((method) => ({ id: method.id, name: method.name }))
  return {
    filled: Boolean(form),
    schemaName: orEmpty(app.schema_name),
    schemaCode: orEmpty(app.schema_code),
    tuk: ctx.tukName?.trim() ? ctx.tukName : EMPTY,
    asesorName,
    asesiName,
    startAt: ctx.startAt?.trim() ? ctx.startAt : EMPTY,
    endAt: ctx.endAt?.trim() ? ctx.endAt : EMPTY,
    methods,
    units: detail.units.map((unit) => ({
      code: unit.unit_code,
      title: unit.unit_title,
      methods: unit.methods,
    })),
    isRecommended: form?.is_recommended ?? null,
    followUp: form?.follow_up ?? '',
    comment: form?.comment ?? '',
    signers: [
      { role: 'asesi', name: asesiName, verifyToken: ctx.asesiVerifyToken },
      { role: 'asesor', name: asesorName, verifyToken: ctx.asesorVerifyToken },
    ],
  }
}
