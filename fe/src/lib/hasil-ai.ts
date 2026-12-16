import type { AIIndicator, AIIndicatorStatus, AIMovement, AISummary, JobRiwayat } from './asesmen-jarak-jauh'

/**
 * Aturan tampilan hasil AI.
 *
 * Semua logika yang menentukan APA yang terlihat diletakkan di sini, bukan
 * tersebar di JSX. Alasannya bukan kerapian: aturan-aturan ini punya
 * konsekuensi makna (nilai null ≠ 0; PROPOSED ≠ VERIFIED; indikator ≠ kriteria),
 * dan logika yang tersebar sulit diuji sekaligus sulit ditinjau.
 */

/**
 * Format angka pengukuran.
 *
 * `null`/undefined WAJIB menjadi label "tidak terukur", bukan 0. Menampilkan 0
 * akan dibaca sebagai pengukuran bernilai nol — untuk indikator seperti
 * `tinggi_loncatan` itu artinya "tidak melompat sama sekali", bukan "tidak
 * dapat diukur".
 */
export function fmtUkur(v: number | null | undefined, satuan?: string, digit = 2): string {
  if (v == null || Number.isNaN(v)) return 'tidak terukur'
  const num = v.toFixed(digit)
  return satuan ? `${num} ${satuan}` : num
}

/**
 * Format skor 0..1 sebagai persentase.
 *
 * `null` = tidak tersedia. Dibedakan dari 0 karena 0 adalah skor sah (indikator
 * jauh di luar toleransi).
 */
export function fmtSkor01(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return 'tidak tersedia'
  return v.toFixed(2)
}

/** Format rasio 0..1 sebagai persen. `null` = tidak diketahui. */
export function fmtPersen(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return 'tidak diketahui'
  return `${(v * 100).toFixed(0)}%`
}

/**
 * Format `ai_technical_score`.
 *
 * Ini ringkasan mesin, BUKAN keputusan akhir dan BUKAN nilai rubrik LSP. Nilai
 * null berarti skor tidak diterbitkan (mis. pemetaan indikator belum ada), dan
 * harus terbaca begitu — bukan 0, bukan "gagal".
 */
export function fmtSkorTeknis(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return 'belum tersedia'
  return v.toFixed(2)
}

/** Label manusiawi untuk status indikator AI. */
export function labelStatusIndikator(status: string): string {
  switch (status) {
    case 'compliant':
      return 'sesuai toleransi'
    case 'needs_improvement':
      return 'di luar toleransi'
    case 'observed':
      return 'terukur'
    case 'unobservable':
      return 'tidak dapat diamati'
    default:
      return status || 'tidak diketahui'
  }
}

/** Label status hasil AI satu gerakan/job. */
export function labelStatusAI(status: string): string {
  switch (status) {
    case 'completed':
      return 'lengkap'
    case 'incomplete':
      return 'belum lengkap'
    case 'low_quality':
      return 'kualitas rendah'
    case 'series_mismatch':
      return 'seri tidak cocok'
    default:
      return status || 'tidak diketahui'
  }
}

/**
 * Kelas warna status indikator.
 *
 * `unobservable` sengaja netral-abu, bukan merah: tidak terukur bukan kesalahan
 * asesi, dan mewarnainya merah akan terbaca sebagai penilaian buruk.
 */
export function kelasStatusIndikator(status: string): string {
  switch (status) {
    case 'compliant':
      return 'bg-emerald-100 text-emerald-800'
    case 'needs_improvement':
      return 'bg-amber-100 text-amber-800'
    case 'unobservable':
      return 'bg-slate-100 text-slate-600'
    default:
      return 'bg-blue-50 text-blue-700'
  }
}

/** Indikator dianggap terukur bila punya nilai DAN statusnya bukan unobservable. */
export function indikatorTerukur(ind: AIIndicator): boolean {
  return ind.status !== 'unobservable' && ind.nilai != null
}

/** Indikator punya bukti video bila engine menyertakan rentang frame atau klip. */
export function punyaBukti(ind: AIIndicator): boolean {
  return Boolean(ind.clip_ref || (ind.frame_start != null && ind.frame_end != null))
}

/**
 * Alasan indikator tidak dapat diamati, atau null bila terukur.
 *
 * Mengembalikan teks eksplisit ketika status `unobservable` tetapi engine tidak
 * menyertakan alasannya: ketiadaan alasan adalah informasi, bukan alasan untuk
 * menampilkan kolom kosong.
 */
export function alasanTidakTerukur(ind: AIIndicator): string | null {
  if (ind.status !== 'unobservable') return null
  if (ind.alasan_unobservable) return ind.alasan_unobservable
  return 'Engine tidak melaporkan alasan; indikator ini tidak dapat diamati.'
}

/** Ringkasan coverage satu gerakan sebagai persen; null bila tidak dilaporkan. */
export function coverageGerakan(mv: AIMovement): string {
  return fmtPersen(mv.coverage)
}

/**
 * Apakah ringkasan AI memuat hasil yang bisa ditampilkan.
 *
 * `ringkasan_ai` null berarti worker belum pernah menyimpan potret untuk job ini
 * (mis. masih PENDING/PROCESSING, atau analisis gagal). Ini kondisi kosong yang
 * sah, bukan error.
 */
export function adaHasilAI(ringkasan: AISummary | null | undefined): boolean {
  return ringkasan != null
}

/**
 * Apakah pemetaan indikator ke kriteria LSP sudah ada.
 *
 * Selama `indicator_map_status` bukan `dipetakan`, TIDAK ADA dasar untuk
 * menampilkan hubungan indikator-kriteria. UI tidak boleh menyimpulkannya dari
 * kemiripan nama (itu tugas T19).
 */
export function sudahDipetakan(ringkasan: AISummary | null | undefined): boolean {
  return ringkasan?.indicator_map_status === 'dipetakan'
}

/** Alasan skor rubrik tidak diterbitkan, digabung dari backend. */
export function alasanTanpaSkorRubrik(ringkasan: AISummary | null | undefined): string | null {
  if (!ringkasan) return null
  if (ringkasan.penolakan.length > 0) return ringkasan.penolakan.join(' • ')
  if (!sudahDipetakan(ringkasan)) {
    return 'Pemetaan indikator AI ke kriteria rubrik LSP belum ada, sehingga skor rubrik tidak diterbitkan dari hasil AI.'
  }
  return null
}

/**
 * Status rubrik LSP untuk ditampilkan.
 *
 * NULL berarti backend tidak mengetahui statusnya — bukan "draf". Menampilkan
 * "draf" untuk NULL akan menuduh rubrik belum disahkan padahal LSP tidak tahu.
 */
export function labelStatusRubrikLSP(v: string | null | undefined): string {
  if (v == null || v === '') return 'tidak diketahui'
  switch (v) {
    case 'disahkan':
      return 'disahkan'
    case 'draf':
      return 'draf'
    default:
      return v
  }
}

/** Status rubrik engine Alumada (klaim engine, bukan status LSP). */
export function labelStatusRubrikEngine(v: string | null | undefined): string {
  if (v == null || v === '') return 'tidak dilaporkan'
  return v
}

/** Label sumber batas gerakan dari T18. */
export function labelSumberBatas(v: string | null | undefined): string {
  switch (v) {
    case 'manual':
      return 'CSV asesor (manual)'
    case 'propose':
      return 'detektor (propose)'
    default:
      return 'tidak dilaporkan'
  }
}

/**
 * Metadata integritas batas dari potret run.
 *
 * `batas_sha256` membuktikan IDENTITAS data batas yang di-hash, bukan bahwa
 * batas itu benar secara substantif dan bukan bahwa batas sudah diverifikasi.
 * Field `verifikasi` di sini menyebut sumbernya supaya UI tidak menyiratkan
 * lebih dari itu.
 */
export type MetadataBatas = {
  hash: string | null
  versiKanonik: number | null
  sumber: string
  /** `PROPOSED`/`VERIFIED` per gerakan, atau null bila tidak ada gerakan. */
  statusGerakan: { PROPOSED: number; VERIFIED: number } | null
  runID: string | null
  runSeq: number | null
  modelVersion: string | null
  rubricVersi: number | null
  /** false bila hash tidak ada: integritas batas TIDAK dapat diverifikasi. */
  hashTersedia: boolean
}

export function metadataBatas(riwayat: JobRiwayat | undefined, movements: AIMovement[]): MetadataBatas {
  const run = riwayat?.hasil_ai
  const hash = run?.batas_sha256 ?? null
  const hitung = movements.reduce(
    (acc, m) => {
      if (m.boundary_source === 'VERIFIED') acc.VERIFIED += 1
      else acc.PROPOSED += 1
      return acc
    },
    { PROPOSED: 0, VERIFIED: 0 },
  )
  return {
    hash,
    versiKanonik: run?.batas_kanonik_version ?? null,
    sumber: labelSumberBatas(run?.batas_sumber),
    statusGerakan: movements.length > 0 ? hitung : null,
    runID: run?.run_id ?? null,
    runSeq: run?.run_seq ?? null,
    modelVersion: run?.model_version ?? null,
    rubricVersi: run?.rubric_version ?? null,
    hashTersedia: hash != null && hash !== '',
  }
}

/**
 * Kelompokkan indikator per seri, lalu per gerakan.
 *
 * Hasil AI dinampilkan menurut identitas aslinya (21 indikator Alumada), TIDAK
 * dikonversi ke 7 kriteria rubrik LSP. Pengelompokan per seri memakai prefix
 * label gerakan (`s4_g1` -> `seri4`), yang sudah menjadi konvensi backend.
 */
export type GerakanAI = {
  idx: number
  movementID: string | null
  seri: string | null
  gerakan: AIMovement
}

export function kelompokkanPerSeri(movements: AIMovement[]): { seri: string; gerakan: GerakanAI[] }[] {
  const map = new Map<string, GerakanAI[]>()
  for (const m of movements) {
    const seri = seriDariLabel(m.movement_id) ?? 'tanpa-seri'
    const item: GerakanAI = {
      idx: m.idx,
      movementID: m.movement_id ?? null,
      seri: seri === 'tanpa-seri' ? null : seri,
      gerakan: m,
    }
    const arr = map.get(seri)
    if (arr) arr.push(item)
    else map.set(seri, [item])
  }
  // Urutkan seri secara numerik (seri1, seri2, ...), bukan leksikografis
  // (seri10 < seri2). Gerakan di dalam seri tetap urut idx.
  return [...map.entries()]
    .map(([seri, gerakan]) => ({
      seri,
      gerakan: gerakan.sort((a, b) => a.idx - b.idx),
    }))
    .sort((a, b) => seriUrut(a.seri) - seriUrut(b.seri) || a.seri.localeCompare(b.seri))
}

function seriUrut(seri: string): number {
  const m = /^seri(\d+)$/.exec(seri)
  return m ? Number(m[1]) : 9999
}

/** `s4_g1` -> `seri4`. Null bila label tidak mengikuti pola. */
export function seriDariLabel(label: string | undefined | null): string | null {
  if (!label) return null
  const m = /^s(\d+)_g\d+$/i.exec(label)
  if (!m) return null
  return `seri${m[1]}`
}

/**
 * Nama tampilan indikator.
 *
 * Nama dari engine dipakai apa adanya bila ada. `indicator_id` TIDAK diubah
 * menjadi teks yang mirip kriteria rubrik LSP: itu akan menyamarkan fakta bahwa
 * keduanya kosakata berbeda.
 */
export function namaIndikator(ind: AIIndicator): string {
  if (ind.nama && ind.nama.trim() !== '') return ind.nama
  return ind.indicator_id
}

/** Jumlah indikator yang terukur dan yang tidak, untuk ringkasan. */
export function hitungIndikator(movements: AIMovement[]): {
  total: number
  terukur: number
  tidakTerukur: number
  perluPerbaikan: number
} {
  let total = 0
  let terukur = 0
  let tidakTerukur = 0
  let perluPerbaikan = 0
  for (const m of movements) {
    for (const ind of m.indicators) {
      total += 1
      if (ind.status === 'unobservable') tidakTerukur += 1
      else if (ind.nilai != null) terukur += 1
      if (ind.status === 'needs_improvement') perluPerbaikan += 1
    }
  }
  return { total, terukur, tidakTerukur, perluPerbaikan }
}

/** ID indikator unik yang muncul (untuk memastikan kosakata tidak dicampur). */
export function daftarIndikatorUnik(movements: AIMovement[]): string[] {
  const set = new Set<string>()
  for (const m of movements) for (const ind of m.indicators) set.add(ind.indicator_id)
  return [...set].sort()
}

/** Status indikator sebagai union sempit, untuk pemakaian yang butuh tipe. */
export function statusIndikator(ind: AIIndicator): AIIndicatorStatus | 'lainnya' {
  switch (ind.status) {
    case 'observed':
    case 'compliant':
    case 'needs_improvement':
    case 'unobservable':
      return ind.status
    default:
      return 'lainnya'
  }
}
