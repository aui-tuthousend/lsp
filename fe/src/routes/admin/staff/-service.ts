import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { CreateStaffBody, ListStaffParams, UpdateStaffBody, Staff } from './-types'

const BASE = '/users'

function queryString(params: ListStaffParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  for (const role of params.roles ?? []) search.append('roles', role)
  const value = search.toString()
  return value ? `?${value}` : ''
}

/** Akses data staf. Semua request memakai token sesi (admin). */
export const staffService = {
  list(params: ListStaffParams, session: Session | null) {
    return apiFetch<PagedResponse<Staff>>(`${BASE}${queryString(params)}`, session)
  },

  get(id: string, session: Session | null) {
    return apiFetch<Staff>(`${BASE}/${id}`, session)
  },

  create(body: CreateStaffBody, session: Session | null) {
    return apiFetch<Staff>(BASE, session, { method: 'POST', body: JSON.stringify(body) })
  },

  update(id: string, body: UpdateStaffBody, session: Session | null) {
    return apiFetch<Staff>(`${BASE}/${id}`, session, { method: 'PATCH', body: JSON.stringify(body) })
  },

  remove(id: string, session: Session | null) {
    return apiFetch<void>(`${BASE}/${id}`, session, { method: 'DELETE' })
  },
}
