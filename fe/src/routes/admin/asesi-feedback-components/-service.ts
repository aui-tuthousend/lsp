import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type {
  CreateFeedbackComponentBody,
  FeedbackComponent,
  ListFeedbackComponentParams,
  UpdateFeedbackComponentBody,
} from './-types'

const BASE = '/asesi-feedback-components'

function queryString(params: ListFeedbackComponentParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.active_only !== undefined) search.set('active_only', String(params.active_only))
  const value = search.toString()
  return value ? `?${value}` : ''
}

/** Akses data master komponen umpan balik. Semua request memakai token sesi (admin). */
export const feedbackComponentService = {
  list(params: ListFeedbackComponentParams, session: Session | null) {
    return apiFetch<PagedResponse<FeedbackComponent>>(`${BASE}${queryString(params)}`, session)
  },

  get(id: string, session: Session | null) {
    return apiFetch<FeedbackComponent>(`${BASE}/${id}`, session)
  },

  create(body: CreateFeedbackComponentBody, session: Session | null) {
    return apiFetch<FeedbackComponent>(BASE, session, { method: 'POST', body: JSON.stringify(body) })
  },

  update(id: string, body: UpdateFeedbackComponentBody, session: Session | null) {
    return apiFetch<FeedbackComponent>(`${BASE}/${id}`, session, { method: 'PATCH', body: JSON.stringify(body) })
  },

  remove(id: string, session: Session | null) {
    return apiFetch<void>(`${BASE}/${id}`, session, { method: 'DELETE' })
  },
}
