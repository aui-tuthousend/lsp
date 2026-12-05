import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { CreateMasterBody, ListMasterParams, ReasonableAdjustment, UpdateMasterBody } from './-types'

const BASE = '/reasonable-adjustment-masters'

function queryString(params: ListMasterParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.active_only !== undefined) search.set('active_only', String(params.active_only))
  const value = search.toString()
  return value ? `?${value}` : ''
}

/** Akses data master Bagian A FR.AK.07. Semua request memakai token sesi (admin). */
export const masterService = {
  list(params: ListMasterParams, session: Session | null) {
    return apiFetch<PagedResponse<ReasonableAdjustment>>(`${BASE}${queryString(params)}`, session)
  },

  get(id: string, session: Session | null) {
    return apiFetch<ReasonableAdjustment>(`${BASE}/${id}`, session)
  },

  create(body: CreateMasterBody, session: Session | null) {
    return apiFetch<ReasonableAdjustment>(BASE, session, { method: 'POST', body: JSON.stringify(body) })
  },

  update(id: string, body: UpdateMasterBody, session: Session | null) {
    return apiFetch<ReasonableAdjustment>(`${BASE}/${id}`, session, { method: 'PATCH', body: JSON.stringify(body) })
  },

  remove(id: string, session: Session | null) {
    return apiFetch<void>(`${BASE}/${id}`, session, { method: 'DELETE' })
  },
}
