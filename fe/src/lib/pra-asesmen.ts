// Konstanta & tipe untuk formulir Pra-Asesmen & Persetujuan Asesmen (FR.AK.01).
//
// Mengikuti skema backend (migrasi 000015 & 000016): tabel `pre_assessments`
// (checklist agenda asesor + jadwal zoom) dan `assessment_agreements` (metode
// pengumpulan bukti, jadwal pelaksanaan, pernyataan persetujuan).

export type FormStatus = 'DRAFT' | 'ACCEPTED' | 'VALIDATED' | 'REJECTED'

export const FORM_STATUS_LABELS: Record<FormStatus, string> = {
  DRAFT: 'Draf',
  ACCEPTED: 'Menunggu Validasi',
  VALIDATED: 'Tervalidasi',
  REJECTED: 'Ditolak',
}

/**
 * 8 item ceklis agenda asesor saat pertemuan (zoom) — bagian Pra-Asesmen
 * (FR.AK.01). `key` adalah pengenal stabil yang disimpan di kolom
 * `pre_assessments.checklist` (text[]); `label` hanya untuk tampilan sehingga
 * teksnya boleh diubah tanpa merusak data lama.
 */
export const PRE_ASSESSMENT_CHECKLIST = [
  {
    key: 'konfirmasi_permohonan_apl01',
    label:
      'Mengkonfirmasi permohonan sertifikasi kompetensi sesuai formulir APL.01 yang diajukan: Memastikan kebenaran identitas asesi (bukan orang lain) & Memastikan skema sertifikasi yang diajukan asesi',
  },
  {
    key: 'relevansi_bukti_apl02',
    label:
      'Konfirmasi relevansi bukti relevan yang telah dilampirkan pada APL.02 dan mengkonfirmasi apakah masih ada bukti lain relevan yang akan diberikan oleh asesi',
  },
  {
    key: 'rencana_metode_instrumen',
    label: 'Menjelaskan rencana metode asesmen dan instrumen yang akan digunakan',
  },
  {
    key: 'keterbatasan_asesi',
    label: 'Mengkonfirmasi apakah asesi memiliki keterbatasan untuk mengikuti rencana, metode dan instrumen asesmen',
  },
  {
    key: 'hak_banding',
    label: 'Menjelaskan hak banding apabila asesi nanti akan melakukan banding',
  },
  {
    key: 'k3',
    label: 'Mengingatkan selama proses asesmen untuk memperhatikan dan menerapkan Keselamatan dan Kesehatan Kerja',
  },
  {
    key: 'kerahasiaan',
    label: 'Menjelaskan persetujuan kerahasiaan dan dalam proses asesmen',
  },
  {
    key: 'umpan_balik',
    label: 'Meminta Asesi untuk memberikan umpan balik dan catatan setelah proses asesmen',
  },
] as const

export type ChecklistKey = (typeof PRE_ASSESSMENT_CHECKLIST)[number]['key']

/** Metode pengumpulan bukti (multi-pilih, minimal 1). */
export const EVIDENCE_OPTIONS = [
  { value: 'OBSERVASI_DEMONSTRASI', label: 'Observasi Demonstrasi' },
  { value: 'PORTOFOLIO', label: 'Portofolio' },
  { value: 'PERTANYAAN_WAWANCARA', label: 'Pertanyaan Wawancara' },
  { value: 'PERTANYAAN_LISAN', label: 'Pertanyaan Lisan' },
  { value: 'PERTANYAAN_TERTULIS', label: 'Pertanyaan Tertulis' },
  { value: 'PROYEK_KERJA', label: 'Proyek Kerja' },
  { value: 'LAINNYA', label: 'Lainnya' },
] as const

export type EvidenceOption = (typeof EVIDENCE_OPTIONS)[number]['value']

export function evidenceOptionLabel(value: string): string {
  return EVIDENCE_OPTIONS.find((option) => option.value === value)?.label ?? value
}

/** 3 pernyataan tetap bagian Persetujuan Asesmen. */
export const AGREEMENT_STATEMENTS = [
  'Saya telah menerima penjelasan tentang tujuan, proses, dan metode asesmen.',
  'Saya memahami hak dan kewajiban saya sebagai asesi.',
  'Saya menyetujui pelaksanaan asesmen sesuai jadwal dan metode yang disepakati.',
] as const
