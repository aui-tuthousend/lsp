// View-model export Pra-Asesmen — menyatukan tiap dokumen (AK.07/AK.04/AK.01/
// MAPA.01–02/AK.02/AK.03) ke bentuk blok generik agar pratinjau HTML dan
// dokumen PDF memakai data yang sama. APL-01 & APL-02 punya view-model sendiri
// (lihat -apl01.ts / -apl02.ts).
//
// Dipakai oleh dialog export (bagian per tab) dan dokumen PDF gabungan.

import type {
  AK07Detail,
  AgreementDetail,
  AppealDetail,
  ApplicationInstrumentDetail,
  ApplicationPotentialsDetail,
  FeedbackDetail,
  PlanDetail,
  RecordDetail,
  StepSignatures,
} from '@/components/pra-asesmen/-api'

/** Kunci tiap bagian pada dialog/PDF export. */
export type PraSectionKey = 'ak07' | 'ak04' | 'ak01' | 'mapa' | 'ak02' | 'ak03'

/** Satu field label/nilai. */
export type PraField = { label: string; value: string }

/** Satu tabel generik (baris = array string sesuai urutan kolom). */
export type PraTable = { columns: string[]; rows: string[][]; widths?: string[] }

/** Blok konten dalam satu bagian. */
export type PraBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'fields'; fields: PraField[] }
  | { kind: 'table'; table: PraTable }
  | { kind: 'note'; text: string }

/** Penanda tangan pada footer bagian (ttd digital dari profil asesi/asesor). */
export type PraSigner = {
  role: 'asesi' | 'asesor'
  name: string
  /** Token verifikasi QR — hanya diisi bila penanda tangan sudah menandatangani. */
  verifyToken?: string
  /** PNG data URL QR (hanya diisi pada jalur PDF). */
  qrDataUrl?: string
}

/** Data satu bagian siap tampil/ekspor. `filled=false` = belum diisi. */
export type PraSectionData = {
  key: PraSectionKey
  code: string
  title: string
  filled: boolean
  blocks: PraBlock[]
  /** Footer tanda tangan (asesi/asesor) bila bagian ini memiliki ttd. */
  signers?: PraSigner[]
}

/** Nama penanda tangan yang dibagi ke seluruh bagian. */
export type PraSignerContext = {
  asesiName: string
  asesorName: string
}

/** Footer ttd berpasangan (asesi + asesor); QR hanya bila sudah menandatangani. */
export function pairSigners(signatures: StepSignatures | undefined, ctx: PraSignerContext): PraSigner[] | undefined {
  if (!signatures) return undefined
  return [
    { role: 'asesi', name: ctx.asesiName, verifyToken: signatures.asesi_scanned ? signatures.asesi_token : undefined },
    { role: 'asesor', name: ctx.asesorName, verifyToken: signatures.asesor_scanned ? signatures.asesor_token : undefined },
  ]
}

/** Footer ttd tunggal asesi (mis. FR.AK.03). */
export function asesiSigner(signatures: StepSignatures | undefined, ctx: PraSignerContext): PraSigner[] | undefined {
  if (!signatures) return undefined
  return [
    { role: 'asesi', name: ctx.asesiName, verifyToken: signatures.asesi_scanned ? signatures.asesi_token : undefined },
  ]
}

const EMPTY = '—'
const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draf',
  SUBMITTED: 'Diajukan',
  REVIEWED: 'Ditinjau',
  ACCEPTED: 'Diterima',
  APPROVED: 'Disetujui',
  VALIDATED: 'Tervalidasi',
  REJECTED: 'Ditolak',
}

function statusLabel(status?: string): string {
  if (!status) return EMPTY
  return STATUS_LABELS[status] ?? status
}

function methodLabels(methods: readonly { id: string; name: string }[]): Map<string, string> {
  return new Map(methods.map((method) => [method.id, method.name]))
}

function methodLabel(labels: Map<string, string>, id: string): string {
  return labels.get(id) ?? id
}

function yesNo(value?: boolean | null): string {
  return value == null ? 'Belum dijawab' : value ? 'Ya' : 'Tidak'
}

function requiredLabel(value?: boolean | null): string {
  return value == null ? 'Belum diisi' : value ? 'Ya' : 'Tidak'
}

function orEmpty(value?: string | null): string {
  return value && value.trim() ? value : EMPTY
}

function emptySection(key: PraSectionKey, code: string, title: string): PraSectionData {
  return { key, code, title, filled: false, blocks: [{ kind: 'note', text: 'Bagian ini masih belum diisi.' }] }
}

/** FR.AK.07 — Ceklis Penyesuaian yang Wajar dan Beralasan. */
export function buildAk07Section(detail?: AK07Detail): PraSectionData {
  const key: PraSectionKey = 'ak07'
  const code = 'FR.AK.07'
  const title = 'Ceklis Penyesuaian yang Wajar dan Beralasan'
  if (!detail?.form) return emptySection(key, code, title)
  const form = detail.form
  const rows = detail.rows.map((row) => [
    row.characteristic,
    requiredLabel(row.is_required),
    row.options
      .filter((option) => row.selected_option_ids.includes(option.id))
      .map((option) => option.option)
      .join(', ') || EMPTY,
  ])
  return {
    key,
    code,
    title,
    filled: true,
    blocks: [
      {
        kind: 'fields',
        fields: [
          { label: 'Nomor', value: orEmpty(form.code) },
          { label: 'Status', value: statusLabel(form.status) },
          { label: 'Kesimpulan keterbatasan', value: yesNo(form.has_limitation) },
          {
            label: 'Jawaban Bagian B',
            value: (form.answers ?? []).map((answer) => (answer ? 'Ya' : 'Tidak')).join(' / ') || EMPTY,
          },
          { label: 'Standar industri', value: orEmpty(form.industry_standard_reference) },
          { label: 'SOP', value: orEmpty(form.sop_reference) },
          { label: 'Regulasi teknis', value: orEmpty(form.technical_regulation_reference) },
        ],
      },
      {
        kind: 'table',
        table: {
          columns: ['Karakteristik Asesi', 'Diperlukan?', 'Keterangan'],
          rows,
          widths: ['52%', '16%', '32%'],
        },
      },
    ],
  }
}

/** FR.AK.04 — Banding Asesmen. */
export function buildAk04Section(detail?: AppealDetail): PraSectionData {
  const key: PraSectionKey = 'ak04'
  const code = 'FR.AK.04'
  const title = 'Banding Asesmen'
  if (!detail?.form) return emptySection(key, code, title)
  const form = detail.form
  return {
    key,
    code,
    title,
    filled: true,
    blocks: [
      {
        kind: 'fields',
        fields: [
          { label: 'Nomor', value: orEmpty(form.code) },
          { label: 'Status', value: statusLabel(form.status) },
          { label: 'Proses banding dijelaskan', value: yesNo(form.process_explained) },
          { label: 'Didiskusikan dengan asesor', value: yesNo(form.discussed_with_asesor) },
          { label: 'Melibatkan pihak lain', value: yesNo(form.involves_third_party) },
          {
            label: 'Keputusan',
            value: form.is_accepted == null ? 'Belum diputuskan' : form.is_accepted ? 'Diterima' : 'Ditolak',
          },
          { label: 'Alasan banding', value: orEmpty(form.appeal_reason) },
          { label: 'Catatan admin', value: orEmpty(form.admin_note) },
        ],
      },
    ],
  }
}

/** FR.AK.01 — Persetujuan Asesmen dan Kerahasiaan. */
export function buildAk01Section(detail?: AgreementDetail): PraSectionData {
  const key: PraSectionKey = 'ak01'
  const code = 'FR.AK.01'
  const title = 'Persetujuan Asesmen dan Kerahasiaan'
  if (!detail?.form) return emptySection(key, code, title)
  const form = detail.form
  // Label dari snapshot record (bukan master live) agar history stabil.
  const labels = methodLabels(detail.derived_methods)
  const evidenceRows = (form.method_ids ?? []).map((id) => [methodLabel(labels, id)])
  return {
    key,
    code,
    title,
    filled: true,
    blocks: [
      {
        kind: 'fields',
        fields: [
          { label: 'Nomor', value: orEmpty(form.code) },
          { label: 'Status', value: statusLabel(form.status) },
          { label: 'Tanggal pelaksanaan', value: orEmpty(form.implementation_date) },
          { label: 'Waktu pelaksanaan', value: orEmpty(form.implementation_time) },
          { label: 'Tautan Zoom', value: orEmpty(detail.zoom?.link) },
          { label: 'Tanggal Zoom', value: orEmpty(detail.zoom?.date) },
          { label: 'Jam Zoom', value: orEmpty(detail.zoom?.time) },
        ],
      },
      {
        kind: 'table',
        table: {
          columns: ['Metode pengumpulan bukti'],
          rows: evidenceRows.length > 0 ? evidenceRows : [[EMPTY]],
          widths: ['100%'],
        },
      },
    ],
  }
}

/** FR.MAPA.01–02 — Rencana Asesmen & Peta Instrumen. */
export function buildMapaSection(
  plan?: PlanDetail,
  instruments?: ApplicationInstrumentDetail,
  potentials?: ApplicationPotentialsDetail,
): PraSectionData {
  const key: PraSectionKey = 'mapa'
  const code = 'FR.MAPA.01–02'
  const title = 'Rencana Asesmen & Peta Instrumen'
  const planRows = (plan?.units ?? []).map((unit) => [
    unit.unit_code,
    unit.unit_title,
    orEmpty(unit.method_name),
    orEmpty(unit.evidence),
  ])
  const instrumentRows = (instruments?.entries ?? []).map((entry) => [
    entry.instrument_code,
    entry.instrument_name,
    entry.unit_code,
    entry.unit_title,
  ])
  const selectedPotentials = (potentials?.available_potentials ?? []).filter((potential) =>
    (potentials?.selected_potential_ids ?? []).includes(potential.id),
  )
  if (planRows.length === 0 && instrumentRows.length === 0 && selectedPotentials.length === 0)
    return emptySection(key, code, title)

  const blocks: PraBlock[] = []
  if (selectedPotentials.length > 0) {
    blocks.push({
      kind: 'fields',
      fields: [{ label: 'Potensi Asesi', value: selectedPotentials.map((potential) => potential.label).join(', ') }],
    })
  }
  if (planRows.length > 0) {
    blocks.push({ kind: 'heading', text: 'FR.MAPA.01 — Rencana Asesmen' })
    blocks.push({
      kind: 'table',
      table: {
        columns: ['Unit', 'Judul Unit', 'Metode', 'Bukti'],
        rows: planRows,
        widths: ['14%', '46%', '22%', '18%'],
      },
    })
  }
  if (instrumentRows.length > 0) {
    blocks.push({ kind: 'heading', text: 'FR.MAPA.02 — Peta Instrumen Asesmen' })
    blocks.push({
      kind: 'table',
      table: {
        columns: ['Kode Instrumen', 'Instrumen', 'Unit', 'Judul Unit'],
        rows: instrumentRows,
        widths: ['16%', '34%', '16%', '34%'],
      },
    })
  }
  return { key, code, title, filled: true, blocks }
}

/** FR.AK.02 — Rekaman Asesmen Kompetensi. */
export function buildAk02Section(detail?: RecordDetail): PraSectionData {
  const key: PraSectionKey = 'ak02'
  const code = 'FR.AK.02'
  const title = 'Rekaman Asesmen Kompetensi'
  if (!detail?.form) return emptySection(key, code, title)
  const form = detail.form
  const labels = methodLabels(detail.available_methods)
  const rows = detail.units.map((unit) => [
    unit.unit_code,
    unit.unit_title,
    (unit.methods ?? []).map((id) => methodLabel(labels, id)).join(', ') || EMPTY,
  ])
  return {
    key,
    code,
    title,
    filled: true,
    blocks: [
      {
        kind: 'fields',
        fields: [
          { label: 'Status', value: statusLabel(form.status) },
          {
            label: 'Rekomendasi',
            value:
              form.is_recommended == null
                ? 'Belum diisi'
                : form.is_recommended
                  ? 'Direkomendasikan (Kompeten)'
                  : 'Tidak direkomendasikan (Belum kompeten)',
          },
          { label: 'Tindak lanjut', value: orEmpty(form.follow_up) },
          { label: 'Komentar', value: orEmpty(form.comment) },
        ],
      },
      {
        kind: 'table',
        table: { columns: ['Unit', 'Judul Unit', 'Metode Bukti'], rows, widths: ['16%', '48%', '36%'] },
      },
    ],
  }
}

/** FR.AK.03 — Umpan Balik Asesi. */
export function buildAk03Section(detail?: FeedbackDetail): PraSectionData {
  const key: PraSectionKey = 'ak03'
  const code = 'FR.AK.03'
  const title = 'Umpan Balik Asesi'
  if (!detail?.form) return emptySection(key, code, title)
  const form = detail.form
  const rows = detail.rows.map((row) => [
    row.component.component,
    yesNo(row.answer?.result),
    orEmpty(row.answer?.note),
  ])
  return {
    key,
    code,
    title,
    filled: true,
    blocks: [
      {
        kind: 'fields',
        fields: [
          { label: 'Status', value: statusLabel(form.status) },
          { label: 'Catatan / komentar lainnya', value: orEmpty(form.other_notes) },
        ],
      },
      {
        kind: 'table',
        table: { columns: ['Komponen', 'Jawaban', 'Catatan'], rows, widths: ['50%', '20%', '30%'] },
      },
    ],
  }
}
