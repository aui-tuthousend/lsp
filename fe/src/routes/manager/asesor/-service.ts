import type { Session } from '@/lib/auth/types'
import { apiFetch } from '@/lib/api'
import { asesorService } from '@/routes/admin/asesor/-service'
import type { AsesorCertificationsResponse, ListAsesorParams } from './-types'

/**
 * Directory asesor untuk manager sertifikasi. Memakai kembali service asesor
 * yang sudah ada (DRY) untuk daftar profil, plus endpoint sertifikasi asesor.
 */
export const asesorDirectoryService = {
  /** Daftar profil asesor (reuse GET /asesor-profiles). */
  list(params: ListAsesorParams, session: Session | null) {
    return asesorService.list(params, session)
  },

  /** Sertifikasi satu asesor (GET /asesor-profiles/{user_id}/certifications). */
  listCertifications(userId: string, session: Session | null) {
    return apiFetch<AsesorCertificationsResponse>(`/asesor-profiles/${userId}/certifications`, session)
  },
}
