// View-model export Pra-Asesmen — menyatukan tiap dokumen generik (MAPA.01–02)
// ke bentuk blok agar pratinjau HTML dan dokumen PDF memakai data yang sama.
// APL-01, APL-02, FR.AK.07, FR.AK.04, FR.AK.01, FR.AK.02, dan FR.AK.03 punya
// view-model sendiri (lihat -apl01.ts / -apl02.ts / -ak07.ts / -ak04.ts /
// -ak01.ts / -ak02.ts / -ak03.ts).
//
// Dipakai oleh dialog export (bagian per tab) dan dokumen PDF gabungan.

import type {
  ApplicationInstrumentDetail,
  ApplicationPotentialsDetail,
  PlanDetail,
  StepSignatures,
} from '@/components/pra-asesmen/-api'

/** Kunci tiap bagian pada dialog/PDF export. */
export type PraSectionKey = 'ak04' | 'ak01' | 'mapa' | 'ak02' | 'ak03'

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

const EMPTY = '—'

function orEmpty(value?: string | null): string {
  return value && value.trim() ? value : EMPTY
}

function emptySection(key: PraSectionKey, code: string, title: string): PraSectionData {
  return { key, code, title, filled: false, blocks: [{ kind: 'note', text: 'Bagian ini masih belum diisi.' }] }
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
