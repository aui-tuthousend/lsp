import type { Session } from '@/lib/auth/types'
import { asesiProfileService } from '@/routes/asesi/profil/-service'
import type { ListAsesiProfilesParams } from './-types'

/**
 * Directory asesi untuk manager sertifikasi. Memakai kembali service profil
 * asesi yang sudah ada (DRY): daftar profil & data pekerjaan per user.
 */
export const asesiDirectoryService = {
  /** Daftar profil asesi (reuse GET /asesi-profiles). */
  list(params: ListAsesiProfilesParams, session: Session | null) {
    return asesiProfileService.list(params, session)
  },

  /** Data pekerjaan asesi milik user (GET /users/{user_id}/asesi-occupation). */
  getOccupationByUser(userId: string, session: Session | null) {
    return asesiProfileService.getOccupationByUser(userId, session)
  },
}
