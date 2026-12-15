import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { ApplicationItem, ListApplicationsParams } from './-types'

const APL01 = '/apl01'

/** Akses permohonan untuk zona eksperimental (hapus permanen). */
export const applicationService = {
  list(params: ListApplicationsParams, session: Session | null) {
    const search = new URLSearchParams()
    search.set('page', String(params.page ?? 1))
    search.set('limit', String(params.limit ?? 100))
    if (params.status) search.set('status', params.status)
    if (params.user_id) search.set('user_id', params.user_id)
    return apiFetch<PagedResponse<ApplicationItem>>(`${APL01}?${search.toString()}`, session)
  },

  /** Hapus permanen permohonan + seluruh turunannya. */
  purge(id: string, session: Session | null) {
    return apiFetch<void>(`${APL01}/${id}`, session, { method: 'DELETE' })
  },
}
