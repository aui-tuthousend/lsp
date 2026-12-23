import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { CreateMUKBody, ListMUKParams, MUK, UpdateMUKBody } from './-types'

const BASE = '/muk'

function queryString(params: ListMUKParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.active_only !== undefined) search.set('active_only', String(params.active_only))
  const value = search.toString()
  return value ? `?${value}` : ''
}

/** Akses data master MUK. Semua request memakai token sesi (admin). */
export const mukService = {
  list(params: ListMUKParams, session: Session | null) {
    return apiFetch<PagedResponse<MUK>>(`${BASE}${queryString(params)}`, session)
  },

  get(id: string, session: Session | null) {
    return apiFetch<MUK>(`${BASE}/${id}`, session)
  },

  create(body: CreateMUKBody, session: Session | null) {
    return apiFetch<MUK>(BASE, session, { method: 'POST', body: JSON.stringify(body) })
  },

  update(id: string, body: UpdateMUKBody, session: Session | null) {
    return apiFetch<MUK>(`${BASE}/${id}`, session, { method: 'PATCH', body: JSON.stringify(body) })
  },

  remove(id: string, session: Session | null) {
    return apiFetch<void>(`${BASE}/${id}`, session, { method: 'DELETE' })
  },
}
