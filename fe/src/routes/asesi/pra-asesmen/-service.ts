import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type {
  ListPraAsesmenParams,
  PraAsesmenListItem,
  PreAssessmentDetail,
  ValidatePraAsesmenInput,
} from './-types'

const BASE = '/pra-asesmen/pre-assessments'

function queryString(params: ListPraAsesmenParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.status) search.set('status', params.status)
  const value = search.toString()
  return value ? `?${value}` : ''
}

/** Akses data pra-asesmen (FR.AK.01). */
export const praAsesmenService = {
  /**
   * Daftar pra-asesmen milik pemanggil (paged). Backend memfilter sesuai peran:
   * asesi → miliknya sendiri, asesor → permohonan yang di-plotting.
   */
  list(params: ListPraAsesmenParams, session: Session | null) {
    return apiFetch<PagedResponse<PraAsesmenListItem>>(`${BASE}${queryString(params)}`, session)
  },
  /** Header pra-asesmen + jejak validasi. */
  detail(applicationId: string, session: Session | null) {
    return apiFetch<PreAssessmentDetail>(`${BASE}/${applicationId}`, session)
  },
  /** Menetapkan keputusan validasi pra-asesmen (validator). */
  validate(applicationId: string, payload: ValidatePraAsesmenInput, session: Session | null) {
    return apiFetch<PreAssessmentDetail>(`${BASE}/${applicationId}/validation`, session, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },
}
