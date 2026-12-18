import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { CertificationSchema } from '../../admin/skema/-types'
import type { PotentialOption, SaveUnitMethodsBody, TukTypeOption, UnitMethodDetail } from './-types'

const SCHEMAS = '/certification-schemas'
const POTENTIALS = '/asesi-potentials'
const TUK_TYPES = '/tuk-types'
const UNIT_METHODS = '/pra-asesmen/unit-methods'

function scopeQuery(potentialId: string, tukTypeId: string): string {
  const search = new URLSearchParams({ potential_id: potentialId, tuk_type_id: tukTypeId })
  return `?${search.toString()}`
}

/** Akses pemetaan default unit kompetensi -> metode asesmen (Admin LSP). */
export const unitMethodService = {
  /** Daftar skema sertifikasi (untuk pemilih skema). */
  listSchemas(session: Session | null) {
    return apiFetch<PagedResponse<CertificationSchema>>(`${SCHEMAS}?page=1&limit=100`, session)
  },

  /** Daftar master potensi asesi aktif (untuk pemilih potensi). */
  listPotentials(session: Session | null) {
    return apiFetch<PagedResponse<PotentialOption>>(`${POTENTIALS}?page=1&limit=100&active_only=true`, session)
  },

  /** Daftar master jenis TUK aktif (untuk pemilih jenis TUK). */
  listTukTypes(session: Session | null) {
    return apiFetch<PagedResponse<TukTypeOption>>(`${TUK_TYPES}?page=1&limit=100&active_only=true`, session)
  },

  /** Pemetaan unit->metode satu kombinasi (skema, potensi, jenis TUK) + master metode. */
  get(schemaId: string, potentialId: string, tukTypeId: string, session: Session | null) {
    return apiFetch<UnitMethodDetail>(
      `${UNIT_METHODS}/${schemaId}${scopeQuery(potentialId, tukTypeId)}`,
      session,
    )
  },

  /** Ganti pemetaan unit->metode satu kombinasi (set-semantik). */
  save(schemaId: string, potentialId: string, tukTypeId: string, body: SaveUnitMethodsBody, session: Session | null) {
    return apiFetch<UnitMethodDetail>(
      `${UNIT_METHODS}/${schemaId}${scopeQuery(potentialId, tukTypeId)}`,
      session,
      { method: 'PUT', body: JSON.stringify(body) },
    )
  },
}
