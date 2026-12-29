// View-model export FR.AK.07 — "Ceklis Penyesuaian yang Wajar dan Beralasan".
//
// Dipakai bersama oleh pratinjau HTML (dialog) dan dokumen PDF agar keduanya
// menampilkan data yang sama. Struktur mengikuti blanko resmi:
//  - Halaman AK.07  : header + panduan + potensi asesi + Bagian A.
//  - Lampiran 2     : Bagian B + hasil penyesuaian + blok tanda tangan.
//
// Semua nilai diambil apa adanya dari sumber data (FR.AK.07 + master potensi +
// rencana/instrumen asesmen) tanpa transformasi agar hasil ekspor 100% sesuai
// catatan yang tersimpan di database.

import { formatDate } from '@/routes/asesi/permohonan/-helpers'
import type {
  AK07Detail,
  ApplicationInstrumentDetail,
  ApplicationPotentialsDetail,
  PlanDetail,
} from '@/components/pra-asesmen/-api'

/** Nilai kosong standar (konsisten dengan view-model lain). */
const EMPTY = '—'

/**
 * Panduan baku bagi asesor (teks tetap blanko FR.AK.07). Diambil dari formulir
 * aplikasi agar teks ekspor identik dengan yang diisi asesor.
 */
const PANDUAN: string[] = [
  'Formulir ini digunakan pada saat pelaksanaan pra asesmen, jika ada asesi yang mempunyai keterbatasan sesuai karakteristik yang dimilikinya sehingga diperlukan penyesuaian yang wajar dan beralasan dan/atau ada penyesuaian rencana asesmen.',
  'Berilah tanda Ya atau Tidak sesuai pilihan; jika jawaban Ya, berilah tanda pada kotak keterangan yang tersedia (pilihan boleh lebih dari satu).',
]

/**
 * Pertanyaan baku Bagian B. Urutan & penomoran mengikuti blanko (1, a, 2).
 * Hanya pertanyaan 1 & 2 yang memiliki jawaban tersimpan (answers[0]/[1]).
 */
const BAGIAN_B_QUESTIONS: { no: string; question: string; answerIndex?: number }[] = [
  {
    no: '1',
    question:
      'Apakah rekaman rencana asesmen termodifikasi dibuat menggunakan acuan pembanding, minimal standar kompetensi kerja?',
    answerIndex: 0,
  },
  {
    no: 'a',
    question: 'Apakah rekaman rencana asesmen termodifikasi sudah sesuai dengan potensi asesi yang akan diujikan?',
  },
  {
    no: '2',
    question:
      'Apakah rekaman rencana asesmen termodifikasi sudah sesuai dengan konteks asesi (berdasarkan rekaman APL.01 tervalidasi LSP dan rekaman APL.02 tervalidasi asesi)?',
    answerIndex: 1,
  },
]

/** Satu baris Bagian A (karakteristik asesi). */
export type Ak07BagianARow = {
  no: number
  characteristic: string
  /** Diperlukan penyesuaian? (undefined = belum diisi). */
  isRequired?: boolean
  /**
   * Seluruh opsi keterangan baris (dicentang bila terpilih). Semua opsi selalu
   * ditampilkan agar format persis blanko, termasuk yang tidak dicentang.
   */
  keterangan: { label: string; checked: boolean }[]
}

/** Satu baris Bagian B (rekaman rencana asesmen). */
export type Ak07BagianBRow = {
  no: string
  question: string
  /** Ya = true, Tidak = false, belum dijawab = undefined. */
  answer?: boolean
  /** Kolom "Keputusan Penyesuaian" (label + nilai). */
  keputusan: { label: string; value: string }[]
}

/** Penanda tangan blok Lampiran 2. */
export type Ak07Signer = {
  role: 'asesor' | 'asesi'
  name: string
  /** Token verifikasi QR (pratinjau HTML); hanya bila sudah menandatangani. */
  verifyToken?: string
  /** PNG data URL QR (hanya diisi pada jalur PDF). */
  qrDataUrl?: string
}

/** Data FR.AK.07 siap tampil/ekspor. */
export type Ak07FormData = {
  /** Form sudah pernah disimpan asesor? */
  filled: boolean
  // --- Header ---
  schemaName: string
  schemaCode: string
  tuk: string
  asesorName: string
  asesiName: string
  date: string
  // --- Isi ---
  panduan: string[]
  potensi: { label: string; checked: boolean }[]
  bagianA: Ak07BagianARow[]
  bagianB: Ak07BagianBRow[]
  /** "Hasil penyesuaian ... disepakati menggunakan" (bernomor). */
  hasil: { label: string; value: string }[]
  signers: Ak07Signer[]
}

function orEmpty(value?: string | null): string {
  return value && value.trim() ? value : EMPTY
}

/** Daftar metode asesmen unik dari rencana asesmen (MAPA.01). */
function methodsText(plan?: PlanDetail): string {
  const names = new Set<string>()
  for (const unit of plan?.units ?? []) {
    if (unit.method_name && unit.method_name.trim()) names.add(unit.method_name.trim())
  }
  return names.size > 0 ? [...names].join(', ') : EMPTY
}

/** Daftar kode instrumen unik dari peta instrumen (MAPA.02). */
function instrumentsText(instruments?: ApplicationInstrumentDetail): string {
  const codes = new Set<string>()
  for (const entry of instruments?.entries ?? []) {
    if (entry.instrument_code && entry.instrument_code.trim()) codes.add(entry.instrument_code.trim())
  }
  return codes.size > 0 ? [...codes].join(', ') : EMPTY
}

/**
 * Susun data FR.AK.07 dari agregat detail + konteks tambahan (TUK, nama asesor,
 * potensi, rencana & instrumen asesmen, serta status ttd).
 */
export function buildAk07FormData(
  detail: AK07Detail,
  ctx: {
    tukName?: string
    asesorName?: string
    asesiName?: string
    asesorVerifyToken?: string
    asesiVerifyToken?: string
    plan?: PlanDetail
    instruments?: ApplicationInstrumentDetail
    potentials?: ApplicationPotentialsDetail
  },
): Ak07FormData {
  const app = detail.application
  const form = detail.form
  const answers = form?.answers ?? []

  const bagianA: Ak07BagianARow[] = detail.rows.map((row, index) => {
    // Tampilkan seluruh opsi (bukan hanya yang dicentang) agar kolom Keterangan
    // persis blanko; status centang mengikuti pilihan yang tersimpan di database.
    const keterangan: { label: string; checked: boolean }[] = row.options.map((option) => ({
      label: option.option,
      checked: row.selected_option_ids.includes(option.id),
    }))
    if (row.description && row.description.trim()) {
      keterangan.push({ label: row.description.trim(), checked: true })
    }
    return {
      no: index + 1,
      characteristic: row.characteristic,
      isRequired: row.is_required,
      keterangan,
    }
  })

  const keputusanStandar = [
    { label: 'Standar Industri', value: orEmpty(form?.industry_standard_reference) },
    { label: 'SOP (jika ada)', value: orEmpty(form?.sop_reference) },
    { label: 'Regulasi Teknis', value: orEmpty(form?.technical_regulation_reference) },
  ]
  const keputusanMetode = [
    { label: 'Metode asesmen', value: methodsText(ctx.plan) },
    { label: 'Instrumen Asesmen', value: instrumentsText(ctx.instruments) },
  ]

  const bagianB: Ak07BagianBRow[] = BAGIAN_B_QUESTIONS.map((question) => ({
    no: question.no,
    question: question.question,
    answer: question.answerIndex === undefined ? undefined : answers[question.answerIndex],
    keputusan: question.no === '1' ? keputusanStandar : keputusanMetode,
  }))

  const selectedPotentialIds = ctx.potentials?.selected_potential_ids ?? []
  const potensi = (ctx.potentials?.available_potentials ?? []).map((potential) => ({
    label: potential.label,
    checked: selectedPotentialIds.includes(potential.id),
  }))

  const hasil = [
    { label: 'Acuan Pembanding Asesmen', value: orEmpty(form?.industry_standard_reference) },
    { label: 'Metode Asesmen', value: methodsText(ctx.plan) },
    { label: 'Instrumen Asesmen', value: instrumentsText(ctx.instruments) },
  ]

  const asesiName = ctx.asesiName?.trim() ? ctx.asesiName : orEmpty(app.asesi_name)
  const asesorName = ctx.asesorName?.trim() ? ctx.asesorName : EMPTY

  return {
    filled: Boolean(form),
    schemaName: orEmpty(app.schema_name),
    schemaCode: orEmpty(app.schema_code),
    tuk: ctx.tukName?.trim() ? ctx.tukName : EMPTY,
    asesorName,
    asesiName,
    date: formatDate(form?.submitted_at ?? app.submitted_at ?? app.data_created_at),
    panduan: PANDUAN,
    potensi,
    bagianA,
    bagianB,
    hasil,
    signers: [
      { role: 'asesor', name: asesorName, verifyToken: ctx.asesorVerifyToken },
      { role: 'asesi', name: asesiName, verifyToken: ctx.asesiVerifyToken },
    ],
  }
}
