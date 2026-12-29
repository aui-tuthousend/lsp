// View-model "Daftar Unit Kompetensi" + "Bagian 3 : Bukti Kelengkapan Pemohon"
// (lanjutan FR.APL.01, disisipkan setelah APL-01 dan sebelum APL-02).
//
// Modul netral (tanpa @react-pdf/renderer) agar dipakai bersama oleh dokumen PDF
// (apl01-bukti-pdf-page) dan pratinjau HTML (apl01-bukti-form-view).

/** Jenis standar default (tidak tersedia di master unit kompetensi). */
export const JENIS_STANDAR = 'SKNNI'

/** Satu baris unit kompetensi. */
export type Apl01UnitRow = { no: number; code: string; title: string; standard: string }

/** Status centang pada tabel bukti kelengkapan. */
export type Apl01EvidenceStatus = 'memenuhi' | 'tidak_memenuhi' | 'tidak_ada'

/** Satu baris bukti kelengkapan (persyaratan dasar / administrasi). */
export type Apl01EvidenceRow = { no: number; label: string; status: Apl01EvidenceStatus }

/** Blok "Rekomendasi" + "Catatan" beserta kolom tanda tangan. */
export type Apl01RekomendasiData = {
  /** 'diterima' bila APL-02 disetujui asesor; 'tidak_diterima' bila ditolak; undefined bila belum diputuskan. */
  decision?: 'diterima' | 'tidak_diterima'
  /** Catatan asesor pada APL-02. */
  note: string
  /** Nama pemohon (asesi). */
  pemohonName: string
  /** Tanggal permohonan dibuat. */
  pemohonDate: string
  /** Token verifikasi QR ttd asesi APL-01 (dipakai pratinjau HTML). */
  pemohonVerifyToken?: string
  /** PNG data URL QR ttd asesi APL-01 (hanya diisi pada jalur PDF). */
  pemohonQrDataUrl?: string
}

/** Data lengkap blok "Daftar Unit Kompetensi + Bagian 3". */
export type Apl01BuktiData = {
  units: Apl01UnitRow[]
  persyaratanDasar: Apl01EvidenceRow[]
  administrasi: Apl01EvidenceRow[]
  rekomendasi: Apl01RekomendasiData
}

/** Baris "Daftar Unit Kompetensi" dari unit skema sertifikasi. */
export function buildUnitRows(units: { code: string; title: string }[]): Apl01UnitRow[] {
  return units.map((unit, index) => ({ no: index + 1, code: unit.code, title: unit.title, standard: JENIS_STANDAR }))
}

/**
 * Baris "3.1 Bukti Persyaratan Dasar" dari persyaratan dokumen skema
 * (schema_document_requirements) + status unggah berkas (application_documents).
 */
export function buildPersyaratanRows(
  requirements: { id: string; label: string }[],
  documents: Map<string, { uploaded: boolean; status: string }>,
): Apl01EvidenceRow[] {
  return requirements.map((requirement, index) => {
    const doc = documents.get(requirement.id)
    const status: Apl01EvidenceStatus = doc?.uploaded
      ? doc.status === 'TIDAK_MEMENUHI_SYARAT'
        ? 'tidak_memenuhi'
        : 'memenuhi'
      : 'tidak_ada'
    return { no: index + 1, label: requirement.label, status }
  })
}

/**
 * Baris "3.2 Bukti Administrasi" — daftar tetap sesuai referensi. Status diambil
 * dari berkas profil asesi (asesi_profiles) yang relevan.
 */
export function buildAdministrasiRows(profile?: {
  photo?: string | null
  ktp_file?: string | null
  cv_file?: string | null
} | null): Apl01EvidenceRow[] {
  const has = (value?: string | null) => Boolean(value && value.trim())
  const items: { label: string; present: boolean }[] = [
    { label: 'Copy Kartu Tanda Penduduk (KTP)', present: has(profile?.ktp_file) },
    { label: 'Daftar Riwayat Hidup terakhir', present: has(profile?.cv_file) },
    { label: 'Surat Keterangan Kerja', present: false },
    { label: 'Surat rekomendasi mengikuti uji kompetensi', present: false },
    { label: 'Pas foto berwarna ukuran 3x4 sebanyak 2 lembar', present: has(profile?.photo) },
  ]
  return items.map((item, index) => ({
    no: index + 1,
    label: item.label,
    status: item.present ? 'memenuhi' : 'tidak_ada',
  }))
}

/**
 * Blok "Rekomendasi": keputusan diambil dari hasil review asesor pada APL-02
 * (`is_recommended`), catatan dari `asesor_note`, nama & tanggal dari permohonan.
 */
export function buildRekomendasi(input: {
  isRecommended?: boolean | null
  note?: string | null
  pemohonName: string
  pemohonDate: string
  /** Token verifikasi QR ttd asesi APL-01. */
  verifyToken?: string
}): Apl01RekomendasiData {
  const decision: Apl01RekomendasiData['decision'] =
    input.isRecommended === true ? 'diterima' : input.isRecommended === false ? 'tidak_diterima' : undefined
  return {
    decision,
    note: (input.note ?? '').trim(),
    pemohonName: input.pemohonName.trim(),
    pemohonDate: input.pemohonDate.trim(),
    pemohonVerifyToken: input.verifyToken,
  }
}
