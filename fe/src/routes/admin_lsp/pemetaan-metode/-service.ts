import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { CertificationSchema } from '../../admin/skema/-types'
import type { SaveUnitMethodsBody, UnitMethodDetail } from './-types'

const SCHEMAS = '/certification-schemas'
const UNIT_METHODS = '/pra-asesmen/unit-methods'

/** Akses pemetaan default unit kompetensi -> metode asesmen (Admin LSP). */
export const unitMethodService = {
  /** Daftar skema sertifikasi (untuk pemilih skema). */
  listSchemas(session: Session | null) {
    return apiFetch<PagedResponse<CertificationSchema>>(`${SCHEMAS}?page=1&limit=100`, session)
  },

  /** Pemetaan unit->metode sebuah skema + master metode untuk dipilih. */
  get(schemaId: string, session: Session | null) {
    return apiFetch<UnitMethodDetail>(`${UNIT_METHODS}/${schemaId}`, session)
  },

  /** Ganti pemetaan unit->metode sebuah skema (set-semantik). */
  save(schemaId: string, body: SaveUnitMethodsBody, session: Session | null) {
    return apiFetch<UnitMethodDetail>(`${UNIT_METHODS}/${schemaId}`, session, {
      method: 'PUT',
      body: JSON.stringify(body),
    })
  },
}
