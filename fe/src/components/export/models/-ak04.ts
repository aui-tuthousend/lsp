// View-model export FR.AK.04 — "Formulir Banding Asesmen".
//
// Dipakai bersama oleh pratinjau HTML (dialog) dan dokumen PDF agar keduanya
// menampilkan data yang sama, dengan tata letak persis mengikuti blanko resmi
// (header info, tabel pertanyaan Ya/Tidak, tabel unit, alasan, hak banding,
// lalu baris tanda tangan asesi).
//
// Semua nilai diambil apa adanya dari sumber data (FR.AK.04 + konteks asesor/
// TUK/tanggal asesmen) tanpa transformasi.

import type { AppealDetail } from '@/components/pra-asesmen/-api'

/** Nilai kosong standar (konsisten dengan view-model lain). */
const EMPTY = '—'

/**
 * Tiga pertanyaan baku bagian "Jawablah dengan Ya atau Tidak ...". Urutan &
 * pemetaan mengikuti blanko FR.AK.04.
 */
const QUESTIONS: {
  question: string
  field: 'process_explained' | 'discussed_with_asesor' | 'involves_third_party'
}[] = [
  { question: 'Apakah Proses Banding telah dijelaskan kepada Anda?', field: 'process_explained' },
  { question: 'Apakah Anda telah mendiskusikan Banding dengan Asesor?', field: 'discussed_with_asesor' },
  {
    question: 'Apakah Anda mau melibatkan "orang lain" membantu Anda dalam Proses Banding?',
    field: 'involves_third_party',
  },
]

/** Satu pertanyaan Ya/Tidak (undefined = belum dijawab). */
export type Ak04Question = { question: string; answer?: boolean }

/** Data FR.AK.04 siap tampil/ekspor. */
export type Ak04FormData = {
  /** Form sudah pernah disimpan? */
  filled: boolean
  // --- Header ---
  schemaName: string
  schemaCode: string
  asesiName: string
  asesorName: string
  tuk: string
  assessmentDate: string
  // --- Isi ---
  questions: Ak04Question[]
  reason: string
}

function orEmpty(value?: string | null): string {
  return value && value.trim() ? value : EMPTY
}

/**
 * Susun data FR.AK.04 dari detail banding + konteks tambahan (nama asesor, TUK,
 * dan tanggal asesmen dari APL-02).
 */
export function buildAk04FormData(
  detail: AppealDetail | undefined,
  ctx: { asesorName?: string; tukName?: string; assessmentDate?: string },
): Ak04FormData | undefined {
  if (!detail) return undefined
  const app = detail.application
  const form = detail.form
  return {
    filled: Boolean(form),
    schemaName: orEmpty(app.schema_name),
    schemaCode: orEmpty(app.schema_code),
    asesiName: orEmpty(app.asesi_name),
    asesorName: ctx.asesorName?.trim() ? ctx.asesorName : EMPTY,
    tuk: ctx.tukName?.trim() ? ctx.tukName : EMPTY,
    assessmentDate: ctx.assessmentDate?.trim() ? ctx.assessmentDate : EMPTY,
    questions: QUESTIONS.map((question) => ({ question: question.question, answer: form?.[question.field] })),
    reason: orEmpty(form?.appeal_reason),
  }
}
