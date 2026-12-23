import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { AssessmentDetail } from '../asesi/asesmen-mandiri/-types'
import type { ApplicationDetail } from '../asesi/permohonan/-types'
import type { DecideBody, ListQueueParams, ListSchedulingParams, QueueItem, ScheduleZoomBody } from './-types'

const APL01 = '/apl01'
const APL02 = '/apl02'

function queryString(params: ListQueueParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.application_status) search.set('application_status', params.application_status)
  const value = search.toString()
  return value ? `?${value}` : ''
}

function schedulingQueryString(params: ListSchedulingParams): string {
  const search = new URLSearchParams()
  search.set('status', 'APPROVED')
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  return `?${search.toString()}`
}

/**
 * Akses antrian verifikasi & keputusan admin LSP. Detail APL-01/APL-02 dan
 * data pendukung (skema, profil asesi) memakai ulang hook modul terkait.
 */
export const adminLspService = {
  /** Antrian asesmen mandiri (APL-02) milik seluruh asesi (paged + filter status). */
  listQueue(params: ListQueueParams, session: Session | null) {
    return apiFetch<PagedResponse<QueueItem>>(`${APL02}${queryString(params)}`, session)
  },

  /** Daftar APL-02 berstatus APPROVED yang menunggu penjadwalan zoom (paged). */
  listScheduling(params: ListSchedulingParams, session: Session | null) {
    return apiFetch<PagedResponse<QueueItem>>(`${APL02}${schedulingQueryString(params)}`, session)
  },

  /** Jadwalkan zoom pra-asesmen (link wajib; tanggal & jam opsional). */
  scheduleZoom(assessmentId: string, body: ScheduleZoomBody, session: Session | null) {
    return apiFetch<AssessmentDetail>(`${APL02}/${assessmentId}/zoom`, session, {
      method: 'PUT',
      body: JSON.stringify(body),
    })
  },

  /** Tetapkan keputusan admin atas sebuah permohonan (APPROVED/REJECTED + catatan). */
  decide(applicationId: string, body: DecideBody, session: Session | null) {
    return apiFetch<ApplicationDetail>(`${APL01}/${applicationId}/decision`, session, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  },
}
