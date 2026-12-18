import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type {
  ApplicationItem,
  DevGenerateBody,
  DevGenerateResult,
  DevUserOption,
  ListApplicationsParams,
  SchemaOption,
  TukOption,
  TukTypeOption,
} from './-types'

const APL01 = '/apl01'
const DEV = '/apl01/dev'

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

/** Akses generator permohonan (dev) beserta opsi dropdown-nya. */
export const devService = {
  /** Buat permohonan lengkap secara otomatis. */
  generate(body: DevGenerateBody, session: Session | null) {
    return apiFetch<DevGenerateResult>(`${DEV}/generate`, session, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  },

  listAsesi(session: Session | null) {
    return apiFetch<{ data: DevUserOption[] }>(`${DEV}/asesi`, session)
  },

  listAsesorCandidates(tukId: string, session: Session | null) {
    const search = new URLSearchParams({ tuk_id: tukId })
    return apiFetch<{ data: DevUserOption[] }>(`${DEV}/asesor-candidates?${search.toString()}`, session)
  },

  listSchemas(session: Session | null) {
    return apiFetch<PagedResponse<SchemaOption>>('/certification-schemas?limit=100', session)
  },

  listTukTypes(session: Session | null) {
    return apiFetch<PagedResponse<TukTypeOption>>('/tuk-types?active_only=true&limit=100', session)
  },

  listTuks(session: Session | null) {
    return apiFetch<PagedResponse<TukOption>>('/tuks?limit=100', session)
  },
}
