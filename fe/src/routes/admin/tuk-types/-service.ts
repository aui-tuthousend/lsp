import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { CreateTukTypeBody, ListTukTypeParams, TukType, UpdateTukTypeBody } from './-types'

const BASE = '/tuk-types'

function queryString(params: ListTukTypeParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.active_only !== undefined) search.set('active_only', String(params.active_only))
  const value = search.toString()
  return value ? `?${value}` : ''
}

/** Akses data master jenis TUK. Semua request memakai token sesi (admin). */
export const tukTypeService = {
  list(params: ListTukTypeParams, session: Session | null) {
    return apiFetch<PagedResponse<TukType>>(`${BASE}${queryString(params)}`, session)
  },

  get(id: string, session: Session | null) {
    return apiFetch<TukType>(`${BASE}/${id}`, session)
  },

  create(body: CreateTukTypeBody, session: Session | null) {
    return apiFetch<TukType>(BASE, session, { method: 'POST', body: JSON.stringify(body) })
  },

  update(id: string, body: UpdateTukTypeBody, session: Session | null) {
    return apiFetch<TukType>(`${BASE}/${id}`, session, { method: 'PATCH', body: JSON.stringify(body) })
  },

  remove(id: string, session: Session | null) {
    return apiFetch<void>(`${BASE}/${id}`, session, { method: 'DELETE' })
  },
}
