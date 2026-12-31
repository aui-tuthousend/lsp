// Data "Daftar Periksa Kelengkapan Dokumen Asesi" — modul netral (tanpa
// @react-pdf/renderer) agar dipakai bersama oleh dokumen PDF (checklist-pdf-page)
// dan pratinjau HTML (checklist-form-view). Urutan & teks mengikuti template.
//
// Bagian INSTRUMEN ASESMEN kini dibangun dinamis dari instrumen yang ditentukan
// lewat FR.MAPA.02 (lihat buildChecklistRows) — bukan lagi baris dummy statis.

export type ChecklistRow =
  | { kind: 'section'; text: string }
  | { kind: 'sub'; text: string }
  // `id` stabil (tidak bergeser saat jumlah instrumen berubah) agar status dapat
  // dipetakan lewat id, bukan nomor urut. `muted` = baris "Belum ditentukan".
  | { kind: 'item'; id: string; no: string; text: string; muted?: boolean }

/**
 * Status satu item ceklis: 'ada' (dokumen tersedia), 'tidak' (belum ada), atau
 * undefined (belum dapat ditentukan dari data).
 */
export type ChecklistStatus = 'ada' | 'tidak'

/** Peta id item stabil (mis. 'apl01', 'instr:FR.AI.01') → status. */
export type ChecklistStatuses = Partial<Record<string, ChecklistStatus>>

/** Satu instrumen asesmen (kode + nama) untuk baris INSTRUMEN ASESMEN. */
export type ChecklistInstrument = { code: string; name: string }

/** Lebar kolom (persen) — total 100%. */
export const CHECKLIST_COLUMNS = { no: '6%', jenis: '55%', ada: '9%', tidak: '9%', ket: '21%' } as const

/**
 * Bangun daftar baris ceklis. Item 1–7 tetap; baris INSTRUMEN ASESMEN berasal
 * dari `instruments` (bila kosong/undefined → satu baris "Belum ditentukan");
 * baris B. KEPUTUSAN (FR.AK.02 & FR.AK.03) dinomori tepat setelahnya.
 */
export function buildChecklistRows(instruments: ChecklistInstrument[] | undefined): ChecklistRow[] {
  const rows: ChecklistRow[] = [
    { kind: 'section', text: 'A. PELAKSANAAN ASESMEN' },
    { kind: 'item', id: 'apl01', no: '1', text: 'FR.APL.01 : Permohonan Sertifikasi Kompetensi' },
    { kind: 'item', id: 'docs', no: '2', text: 'Berkas Persyaratan Dasar dan Administrasi Asesi' },
    { kind: 'item', id: 'apl02', no: '3', text: 'FR.APL.02 : Asesmen Mandiri' },
    { kind: 'item', id: 'laporan', no: '4', text: 'Dokumen Hasil Laporan Pelaksanaan Tugas' },
    { kind: 'item', id: 'ak07', no: '5', text: 'FR.AK.07 : Ceklis Penyesuaian yang Wajar' },
    { kind: 'item', id: 'ak04', no: '6', text: 'FR.AK.04 : Formulir Banding' },
    { kind: 'item', id: 'ak01', no: '7', text: 'FR.AK.01 : Persetujuan Asesmen dan Kerahasiaan' },
    { kind: 'section', text: 'INSTRUMEN ASESMEN (disesuaikan dengan MAPA.01-MAPA.02)' },
  ]

  let no = 8
  if (instruments && instruments.length > 0) {
    for (const instrument of instruments) {
      rows.push({
        kind: 'item',
        id: `instr:${instrument.code}`,
        no: String(no++),
        text: `${instrument.code} : ${instrument.name}`,
      })
    }
  } else {
    // Instrumen belum ditentukan (FR.AK.07 belum disetujui kedua pihak): satu
    // baris tanpa nomor/centang, ditampilkan redup (muted).
    rows.push({ kind: 'item', id: 'instr:belum', no: '', text: 'Belum ditentukan', muted: true })
  }

  rows.push({ kind: 'sub', text: 'B. KEPUTUSAN :' })
  rows.push({ kind: 'item', id: 'ak02', no: String(no++), text: 'FR.AK.02 : Rekaman Asesmen Kompetensi' })
  rows.push({ kind: 'item', id: 'ak03', no: String(no++), text: 'FR.AK.03 : Umpan Balik dan Catatan Asesmen' })
  return rows
}
