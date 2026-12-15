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
