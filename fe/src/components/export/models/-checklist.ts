// Data statis "Daftar Periksa Kelengkapan Dokumen Asesi" — modul netral (tanpa
// @react-pdf/renderer) agar dipakai bersama oleh dokumen PDF (checklist-pdf-page)
// dan pratinjau HTML (checklist-form-view). Urutan & teks mengikuti template.

export type ChecklistRow =
  | { kind: 'section'; text: string }
  | { kind: 'sub'; text: string }
  | { kind: 'item'; no: string; text: string }

/**
 * Status satu item ceklis: 'ada' (dokumen tersedia), 'tidak' (belum ada), atau
 * undefined (belum dapat ditentukan dari data).
 */
export type ChecklistStatus = 'ada' | 'tidak'

/** Peta nomor item ('1'..'13') → status. */
export type ChecklistStatuses = Partial<Record<string, ChecklistStatus>>

/** Lebar kolom (persen) — total 100%. */
export const CHECKLIST_COLUMNS = { no: '6%', jenis: '55%', ada: '9%', tidak: '9%', ket: '21%' } as const

/** Daftar dokumen (statis). */
export const CHECKLIST_ROWS: ChecklistRow[] = [
  { kind: 'section', text: 'A. PELAKSANAAN ASESMEN' },
  { kind: 'item', no: '1', text: 'FR.APL.01 : Permohonan Sertifikasi Kompetensi' },
  { kind: 'item', no: '2', text: 'Berkas Persyaratan Dasar dan Administrasi Asesi' },
  { kind: 'item', no: '3', text: 'FR.APL.02 : Asesmen Mandiri' },
  { kind: 'item', no: '4', text: 'Dokumen Hasil Laporan Pelaksanaan Tugas' },
  { kind: 'item', no: '5', text: 'FR.AK.07 : Ceklis Penyesuaian yang Wajar' },
  { kind: 'item', no: '6', text: 'FR.AK.04 : Formulir Banding' },
  { kind: 'item', no: '7', text: 'FR.AK.01 : Persetujuan Asesmen dan Kerahasiaan' },
  { kind: 'section', text: 'INSTRUMEN ASESMEN (disesuaikan dengan MAPA.01-MAPA.02)' },
  { kind: 'item', no: '8', text: 'FR.AI.01 : Ceklis Observasi Aktivitas Di Tempat Kerja atau Tempat Kerja Simulasi' },
  { kind: 'item', no: '9', text: 'FR.IA.02 : TPD - Tugas Praktik Demonstrasi' },
  { kind: 'item', no: '10', text: 'FR.IA.03 : PMO - Pertanyaan Untuk Mendukung Observasi' },
  {
    kind: 'item',
    no: '11',
    text: 'FR.IA.05 : DPT - Pertanyaan Tertulis Pilihan Ganda\nFR.IA.06 : Lembar Kunci Jawaban Pilihan Ganda\nFR.IA.05 C Lembar Jawaban Pilihan Ganda',
  },
  { kind: 'sub', text: 'B. KEPUTUSAN :' },
  { kind: 'item', no: '12', text: 'FR.AK.02 : Rekaman Asesmen Kompetensi' },
  { kind: 'item', no: '13', text: 'FR.AK.03 : Umpan Balik dan Catatan Asesmen' },
]
