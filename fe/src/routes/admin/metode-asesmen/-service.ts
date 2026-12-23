import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type {
  AssessmentMethod,
  CreateMethodBody,
  Instrument,
  ListMethodParams,
  MUKOption,
  UpdateMethodBody,
} from './-types'

const BASE = '/assessment-methods'
const INSTRUMENTS = '/instruments-assessment'
const MUK = '/muk'

function queryString(params: ListMethodParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.active_only !== undefined) search.set('active_only', String(params.active_only))
  if (params.muk_id) search.set('muk_id', params.muk_id)
  const value = search.toString()
  return value ? `?${value}` : ''
}

/** Akses data master metode asesmen. Semua request memakai token sesi (admin). */
export const methodService = {
  list(params: ListMethodParams, session: Session | null) {
    return apiFetch<PagedResponse<AssessmentMethod>>(`${BASE}${queryString(params)}`, session)
  },

  get(id: string, session: Session | null) {
    return apiFetch<AssessmentMethod>(`${BASE}/${id}`, session)
  },

  create(body: CreateMethodBody, session: Session | null) {
    return apiFetch<AssessmentMethod>(BASE, session, { method: 'POST', body: JSON.stringify(body) })
  },

  update(id: string, body: UpdateMethodBody, session: Session | null) {
    return apiFetch<AssessmentMethod>(`${BASE}/${id}`, session, { method: 'PATCH', body: JSON.stringify(body) })
  },

  remove(id: string, session: Session | null) {
    return apiFetch<void>(`${BASE}/${id}`, session, { method: 'DELETE' })
  },
}

/** Daftar master instrumen asesmen (IA) untuk pilihan pada form metode. */
export const instrumentService = {
  list(session: Session | null) {
    return apiFetch<PagedResponse<Instrument>>(`${INSTRUMENTS}?active_only=false&limit=100`, session)
  },
}

/** Daftar master MUK untuk filter & pilihan pada form metode. */
export const mukService = {
  list(session: Session | null) {
    return apiFetch<PagedResponse<MUKOption>>(`${MUK}?active_only=false&limit=100`, session)
  },
}
