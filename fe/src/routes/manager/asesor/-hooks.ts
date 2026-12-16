import { useQuery } from '@tanstack/react-query'
import type { Session } from '@/lib/auth/types'
import { asesorDirectoryKeys } from './-queryKeys'
import { asesorDirectoryService } from './-service'
import type { ListAsesorParams } from './-types'

/** Daftar asesor (profil) untuk manager sertifikasi. */
export function useAsesorDirectory(params: ListAsesorParams, session: Session | null) {
  return useQuery({
    queryKey: asesorDirectoryKeys.list(params),
    queryFn: () => asesorDirectoryService.list(params, session),
    enabled: Boolean(session),
  })
}

/** Sertifikasi satu asesor (dimuat saat dialog dibuka). */
export function useAsesorCertifications(userId: string | null | undefined, session: Session | null) {
  return useQuery({
    queryKey: asesorDirectoryKeys.certifications(userId ?? ''),
    queryFn: () => asesorDirectoryService.listCertifications(userId as string, session),
    enabled: Boolean(session && userId),
  })
}
