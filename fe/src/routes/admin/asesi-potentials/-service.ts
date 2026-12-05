import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { AsesiPotential, CreatePotentialBody, Instrument, ListPotentialParams, UpdatePotentialBody } from './-types'

const BASE = '/asesi-potentials'
const INSTRUMENTS = '/instruments-assessment'

function queryString(params: ListPotentialParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.active_only !== undefined) search.set('active_only', String(params.active_only))
  const value = search.toString()
  return value ? `?${value}` : ''
}

/** Akses data master potensi asesi. Semua request memakai token sesi (admin). */
export const potentialService = {
  list(params: ListPotentialParams, session: Session | null) {
    return apiFetch<PagedResponse<AsesiPotential>>(`${BASE}${queryString(params)}`, session)
  },

  get(id: string, session: Session | null) {
    return apiFetch<AsesiPotential>(`${BASE}/${id}`, session)
  },

  create(body: CreatePotentialBody, session: Session | null) {
    return apiFetch<AsesiPotential>(BASE, session, { method: 'POST', body: JSON.stringify(body) })
  },

  update(id: string, body: UpdatePotentialBody, session: Session | null) {
    return apiFetch<AsesiPotential>(`${BASE}/${id}`, session, { method: 'PATCH', body: JSON.stringify(body) })
  },

  remove(id: string, session: Session | null) {
    return apiFetch<void>(`${BASE}/${id}`, session, { method: 'DELETE' })
  },
}

/** Daftar master instrumen asesmen (IA) untuk pilihan pada form potensi. */
export const instrumentService = {
  list(session: Session | null) {
    return apiFetch<PagedResponse<Instrument>>(`${INSTRUMENTS}?active_only=false&limit=100`, session)
  },
}
