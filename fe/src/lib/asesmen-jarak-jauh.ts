import type { Session } from '@/lib/auth/types'
import { apiFetch } from '@/lib/api'
import { uploadFile } from '@/lib/upload'

const BASE = '/asesmen-jarak-jauh'

/** Job analisis video latihan tongkat (asesmen jarak jauh). */
export type RemoteJob = {
  id: string
  application_id: string
  user_id: string
  /** Identitas kandidat hasil join backend; '' bila profil asesi belum lengkap. */
  asesi_name: string
  application_code?: string
  schema_name?: string
  nomor_registrasi?: string
  object_key: string
  declared_series: string
  /** Kategori drill dari backend (tongkat/borgol/lalulintas); '' bila seri tak dikenal. */
  category?: string
  segmentation_mode: string
  batas_object_key?: string
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED'
  declaration_status?: string
  dominant_label?: string
  segmentation_status?: string
  error_message?: string
  video_duration_s?: number
  fps?: number
  created_at: string
  updated_at: string
  completed_at?: string
}

export type IndicatorScore = {
  criterion: string
  score: number
}

/** Satu segmen gerakan hasil analisis. */
export type Movement = {
  id: string
  idx: number
  movement_id?: string
  kind: 'GERAKAN' | 'NON_GERAKAN'
  start_frame: number
  end_frame: number
  start_s: number
  end_s: number
  boundary_source: 'PROPOSED' | 'VERIFIED'
  boundary_confidence?: 'RENDAH' | 'SEDANG' | 'TINGGI'
  boundary_note?: string
  /** null = tidak terukur (N/A), BUKAN 0. */
  observability: number | null
  edge_margin_f?: number
  verified_by?: string
  verified_at?: string
  technical_score?: number
  indicator_scores?: IndicatorScore[]
  scored_by?: string
  scored_at?: string
}

export type RubricIndicator = {
  criterion: string
  weight: number
}

export type Rubric = {
  id: string
  series_code: string
  movement_label: string
  title: string
  description?: string
  indicators: RubricIndicator[]
  status_pengesahan: 'draf' | 'disahkan'
  sort_order: number
  is_active: boolean
}

export type JobSummary = {
  job_id: string
  status: string
  declared_series: string
  video_duration_s?: number
  fps?: number
  total_movements: number
  verified_count: number
  scored_count: number
  average_score?: number
  has_rubric: boolean
  rubrik_status: string
}

// --- Hasil analisis AI (T16) ---------------------------------------------
//
// Cermin dari DTO backend `AIIndicatorDTO` / `AIMovementDTO` / `AISummaryDTO` /
// `HasilAIDTO`. Sengaja TIDAK diberi nama `score` atau `kelulusan`: field-nya
// `skor_0_1` (pengukuran indikator AI) dan `ai_technical_score` (ringkasan
// mesin). Keduanya bukan nilai rubrik LSP dan bukan keputusan akhir.

/** Status satu indikator AI. `unobservable` berarti TIDAK terukur, bukan 0. */
export type AIIndicatorStatus = 'observed' | 'compliant' | 'needs_improvement' | 'unobservable'

/**
 * Satu indikator hasil analisis AI.
 *
 * `nilai` dan `skor_0_1` bertipe `number | null` dan TIDAK optional: backend
 * selalu mengirim key-nya (bahkan bernilai null) supaya klien tidak bisa
 * membedakan "tidak ada key" dari "tidak terukur". Perbedaan itu penting —
 * indikator unobservable harus tampil sebagai "tidak terukur", bukan 0.
 */
export type AIIndicator = {
  indicator_id: string
  nama?: string
  satuan?: string
  nilai: number | null
  status: AIIndicatorStatus | string
  skor_0_1?: number | null
  toleransi?: number
  target?: number
  deviation?: number
  bobot_rubrik?: number
  observability: number
  n_frames_total: number
  n_frames_observed: number
  alasan_unobservable?: string
  risiko_observasi?: string
  error_code?: string
  timestamp_start?: number
  timestamp_end?: number
  frame_start?: number
  frame_end?: number
  /** Rujukan klip bukti dari engine; TIDAK boleh dikarang di frontend. */
  clip_ref?: string
  rekomendasi?: string
}

/** Satu gerakan beserta indikator AI-nya. */
export type AIMovement = {
  idx: number
  movement_id?: string
  /** null = skor rubrik tidak diterbitkan. BUKAN 0. */
  ai_score: number | null
  coverage: number
  /** `completed` | `incomplete` | `low_quality` | `series_mismatch` */
  status: string
  boundary_source: 'PROPOSED' | 'VERIFIED'
  start_frame?: number
  end_frame?: number
  start_s?: number
  end_s?: number
  indicators: AIIndicator[]
}

/**
 * Ringkasan AI tingkat job.
 *
 * `rubric_status` dan `lsp_rubric_status` milik DUA SISTEM BERBEDA dan tidak
 * boleh digabung: yang pertama adalah klaim engine Alumada tentang rubriknya
 * sendiri, yang kedua adalah fakta dari database LSP. Status yang NULL berarti
 * "tidak diketahui", bukan "draf".
 */
export type AISummary = {
  rubric_series?: string
  rubric_version?: number
  /** Klaim engine Alumada. BUKAN status rubrik LSP. */
  rubric_status?: string
  /** Identitas rubrik LSP yang dirujuk (T17); NULL = tidak diketahui. */
  lsp_rubric_id?: string
  /** Status rubrik LSP dari database LSP; NULL = tidak diketahui. */
  lsp_rubric_status?: string
  /** `belum_dipetakan` | `dipetakan` (T19 mengisi pemetaannya). */
  indicator_map_status: string
  /** `completed` | `incomplete` | `low_quality` | `series_mismatch` */
  status: string
  /** null = belum tersedia. WAJIB ditampilkan "belum tersedia", bukan 0. */
  ai_technical_score: number | null
  coverage: number
  assessment_confidence?: number
  coverage_minimum?: number
  /** Alasan skor rubrik tidak diterbitkan (mis. pemetaan belum ada). */
  penolakan: string[]
  engine_version?: string
  computed_at?: string
  /** Selalu false: field ini eksplisit supaya klien tidak menyimpulkan lulus. */
  keputusan_akhir: false
}

/** Paket hasil AI satu job. `ringkasan_ai` null bila analisis belum/tidak ada. */
export type HasilAI = {
  job_id: string
  ringkasan_ai: AISummary | null
  movements: AIMovement[]
  keputusan_akhir: false
  catatan_pemisahan: string
}

/**
 * Potret run AI terakhir dari endpoint riwayat (T18): metadata integritas batas.
 *
 * Dipisah dari `HasilAI` karena `batas_sha256` hanya ada di sini — hasil AI
 * tidak memuatnya, dan menambahkannya ke sana berarti mengubah kontrak.
 */
export type AIRunSnapshot = {
  run_id: string
  run_seq: number
  computed_at: string
  movements_sha256: string
  source_sha256?: string
  batas_sha256?: string
  batas_kanonik_version?: number
  batas_sumber?: 'manual' | 'propose'
  model_version?: string
  model_sha256?: string
  seq_len?: number
  stride?: number
  best_epoch?: number
  rubric_series?: string
  rubric_version?: number
  rubric_sha256?: string
  rubric_status?: string
  lsp_rubric_id?: string
  lsp_rubric_status?: string
  indicator_map_status: string
  fps_used?: number
  ai_confidence?: number
  engine_version?: string
}

/** Riwayat asesor — lapisan keputusan MANUSIA, terpisah dari hasil AI. */
export type AssessorReview = {
  review_id: string
  seq: number
  idx: number
  decision: string
  assessor_id: string
  reviewed_at: string
  assessor_notes?: string
  correction_reason?: string
  supersedes_id?: string
  hasil_asesor?: unknown
}

export type JobRiwayat = {
  job_id: string
  video_sha256?: string
  video_bytes?: number
  hash_algo: string
  hash_tersimpan: boolean
  hasil_ai?: AIRunSnapshot
  riwayat_asesor: AssessorReview[]
  audit: { audit_id: string; actor_id: string; action: string; reason?: string; at: string }[]
  bukti: { idx: number; clip_ref: string; frame_start?: number; frame_end?: number; start_s?: number; end_s?: number }[]
  keputusan_akhir: false
  catatan_pemisahan: string
}

type Paged<T> = {
  data: T[]
  meta: { page: number; limit: number; total: number }
}

/** Satu peserta (akun asesi) beserta ringkasan seluruh unggahannya. */
export type Participant = {
  user_id: string
  asesi_name: string
  nomor_registrasi?: string
  application_id?: string
  application_code?: string
  schema_name?: string
  /** Seri yang pernah diunggah, mis. ['seri1','seri3']. */
  series: string[]
  /** Kategori drill yang tercakup seri di atas, mis. ['tongkat']. */
  drill_categories: string[]
  video_count: number
  done_count: number
  processing_count: number
  pending_count: number
  failed_count: number
  latest_upload_at: string
}

/** Satu kategori drill beserta video peserta di dalamnya. */
export type CategoryGroup = {
  code: string
  label: string
  series: string[]
  /** false = model analisis kategori ini belum ada, unggahan dikunci. */
  available: boolean
  note?: string
  jobs: RemoteJob[]
}

/** Katalog kategori drill (dipakai UI unggah & pengelompokan). */
export type DrillCategory = Omit<CategoryGroup, 'jobs'>

/** Peserta + seluruh job (semua seri) miliknya, dikelompokkan per kategori drill. */
export type ParticipantDetail = Participant & { jobs: RemoteJob[]; categories: CategoryGroup[] }

/**
 * Unggah video latihan lalu buat job analisis.
 *
 * Backend tidak menerima file: video pergi ke object storage lewat presigned
 * URL, backend hanya menerima object_key (coding standard §3 pola B).
 */
export async function uploadVideoAndCreateJob(
  file: File,
  applicationId: string,
  declaredSeries: string,
  session: Session | null,
  segmentationMode: 'off' | 'propose' | 'manual' = 'propose',
): Promise<RemoteJob> {
  const objectKey = await uploadFile(file, 'video', undefined, session)
  return apiFetch<RemoteJob>(`${BASE}/jobs/${applicationId}`, session, {
    method: 'POST',
    body: JSON.stringify({
      object_key: objectKey,
      declared_series: declaredSeries,
      segmentation_mode: segmentationMode,
    }),
  })
}

export const rajService = {
  /** Daftar peserta (satu baris per akun asesi), bukan per video. */
  listParticipants(params: { page?: number; limit?: number; search?: string }, session: Session | null) {
    const q = new URLSearchParams()
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    if (params.search) q.set('search', params.search)
    const qs = q.toString()
    return apiFetch<Paged<Participant>>(`${BASE}/participants${qs ? `?${qs}` : ''}`, session)
  },

  /** Satu peserta + seluruh job (semua seri) miliknya, sudah dikelompokkan per kategori. */
  getParticipant(userId: string, session: Session | null) {
    return apiFetch<ParticipantDetail>(`${BASE}/participants/${userId}`, session)
  },

  /** Katalog kategori drill (tongkat/borgol/lalu lintas) beserta serinya. */
  listCategories(session: Session | null) {
    return apiFetch<{ items: DrillCategory[]; total: number }>(`${BASE}/categories`, session)
  },

  listJobs(
    params: { page?: number; limit?: number; status?: string; application_id?: string; search?: string },
    session: Session | null,
  ) {
    const q = new URLSearchParams()
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    if (params.status) q.set('status', params.status)
    if (params.application_id) q.set('application_id', params.application_id)
    if (params.search) q.set('search', params.search)
    const qs = q.toString()
    return apiFetch<Paged<RemoteJob>>(`${BASE}/jobs${qs ? `?${qs}` : ''}`, session)
  },

  getJob(jobId: string, session: Session | null) {
    return apiFetch<RemoteJob>(`${BASE}/jobs/${jobId}`, session)
  },

  getSummary(jobId: string, session: Session | null) {
    return apiFetch<JobSummary>(`${BASE}/jobs/${jobId}/summary`, session)
  },

  listMovements(jobId: string, session: Session | null) {
    return apiFetch<{ items: Movement[]; total: number }>(`${BASE}/jobs/${jobId}/movements?limit=500`, session)
  },

  getVideoUrl(jobId: string, session: Session | null) {
    return apiFetch<{ video_url: string }>(`${BASE}/jobs/${jobId}/video-url`, session)
  },

  /**
   * Hasil analisis AI satu job (T01) beserta bukti per indikator.
   *
   * Endpoint baca-saja; tidak ada endpoint tulis untuk hasil AI. Otorisasi
   * ditegakkan backend lewat scope per peran (asesi: job miliknya; asesor: job
   * pada penugasan aktif; staf: semua). Frontend TIDAK menambahkan pembatasan
   * sendiri sebagai pengganti — 403 dari backend adalah sumber kebenaran.
   */
  getHasilAI(jobId: string, session: Session | null) {
    return apiFetch<HasilAI>(`${BASE}/jobs/${jobId}/hasil-ai`, session)
  },

  /**
   * Riwayat verifikasi asesor + potret run AI terakhir (T04/T18).
   *
   * Dipakai khusus untuk metadata integritas batas (`batas_sha256`), yang tidak
   * ada di endpoint hasil AI. Blok `hasil_ai` dan `riwayat_asesor` di respons
   * ini adalah dua lapisan berbeda dan tidak boleh digabung di UI.
   */
  getRiwayat(jobId: string, session: Session | null) {
    return apiFetch<JobRiwayat>(`${BASE}/jobs/${jobId}/riwayat`, session)
  },

  listRubrics(session: Session | null, seriesCode?: string) {
    const q = seriesCode ? `?series_code=${encodeURIComponent(seriesCode)}` : ''
    return apiFetch<{ items: Rubric[]; total: number }>(`${BASE}/rubrics${q}`, session)
  },

  verifyBoundary(jobId: string, idx: number, confidence: 'RENDAH' | 'SEDANG' | 'TINGGI', note: string | undefined, session: Session | null) {
    return apiFetch<{ job_id: string; idx: number; boundary_status: string }>(
      `${BASE}/jobs/${jobId}/movements/${idx}/verify`,
      session,
      { method: 'PUT', body: JSON.stringify({ confidence, note }) },
    )
  },

  scoreMovement(jobId: string, idx: number, indicators: IndicatorScore[], session: Session | null) {
    return apiFetch<Movement>(`${BASE}/jobs/${jobId}/movements/${idx}/score`, session, {
      method: 'PUT',
      body: JSON.stringify({ indicators }),
    })
  },
}
