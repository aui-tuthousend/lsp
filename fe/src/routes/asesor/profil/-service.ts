import type { Session } from '@/lib/auth/types'
import { apiFetch } from '@/lib/api'
import type {
  AsesorCertification,
  AsesorProfile,
  CreateCertificationBody,
  UpdateAsesorProfileBody,
  UpdateCertificationBody,
} from './-types'

const BASE = '/asesor-profiles'

/**
 * Akses profil asesor ke backend. Asesor hanya mengakses profil & sertifikasinya
 * sendiri (backend membatasi via self-or-admin).
 */
export const asesorProfileService = {
  getByUser(userId: string, session: Session | null) {
    return apiFetch<AsesorProfile>(`${BASE}/${userId}`, session)
  },

  update(userId: string, body: UpdateAsesorProfileBody, session: Session | null) {
    return apiFetch<AsesorProfile>(`${BASE}/${userId}`, session, { method: 'PATCH', body: JSON.stringify(body) })
  },

  listCertifications(userId: string, session: Session | null) {
    return apiFetch<{ data: AsesorCertification[] }>(`${BASE}/${userId}/certifications`, session)
  },

  createCertification(userId: string, body: CreateCertificationBody, session: Session | null) {
    return apiFetch<AsesorCertification>(`${BASE}/${userId}/certifications`, session, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  },

  updateCertification(userId: string, certId: string, body: UpdateCertificationBody, session: Session | null) {
    return apiFetch<AsesorCertification>(`${BASE}/${userId}/certifications/${certId}`, session, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
  },

  deleteCertification(userId: string, certId: string, session: Session | null) {
    return apiFetch<void>(`${BASE}/${userId}/certifications/${certId}`, session, { method: 'DELETE' })
  },
}
