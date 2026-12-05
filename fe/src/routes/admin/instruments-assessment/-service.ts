import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { CreateInstrumentBody, Instrument, ListInstrumentParams, UpdateInstrumentBody } from './-types'

const BASE = '/instruments-assessment'

function queryString(params: ListInstrumentParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.active_only !== undefined) search.set('active_only', String(params.active_only))
  const value = search.toString()
  return value ? `?${value}` : ''
}

/** Akses data master instrumen asesmen. Semua request memakai token sesi (admin). */
export const instrumentService = {
  list(params: ListInstrumentParams, session: Session | null) {
    return apiFetch<PagedResponse<Instrument>>(`${BASE}${queryString(params)}`, session)
  },

  get(id: string, session: Session | null) {
    return apiFetch<Instrument>(`${BASE}/${id}`, session)
  },

  create(body: CreateInstrumentBody, session: Session | null) {
    return apiFetch<Instrument>(BASE, session, { method: 'POST', body: JSON.stringify(body) })
  },

  update(id: string, body: UpdateInstrumentBody, session: Session | null) {
    return apiFetch<Instrument>(`${BASE}/${id}`, session, { method: 'PATCH', body: JSON.stringify(body) })
  },

  remove(id: string, session: Session | null) {
    return apiFetch<void>(`${BASE}/${id}`, session, { method: 'DELETE' })
  },
}
