import { useQuery } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'
import type { Session } from '@/lib/auth/types'
import { asesiDirectoryKeys } from './-queryKeys'
import { asesiDirectoryService } from './-service'
import type { ListAsesiProfilesParams } from './-types'

/** Daftar profil asesi untuk manager sertifikasi. */
export function useAsesiDirectory(params: ListAsesiProfilesParams, session: Session | null) {
  return useQuery({
    queryKey: asesiDirectoryKeys.list(params),
    queryFn: () => asesiDirectoryService.list(params, session),
    enabled: Boolean(session),
  })
}

/** Data pekerjaan asesi milik user; null bila belum pernah diisi (404). */
export function useAsesiOccupation(userId: string | null | undefined, session: Session | null) {
  return useQuery({
    queryKey: asesiDirectoryKeys.occupation(userId ?? ''),
    queryFn: async () => {
      try {
        return await asesiDirectoryService.getOccupationByUser(userId as string, session)
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
    },
    enabled: Boolean(session && userId),
  })
}
