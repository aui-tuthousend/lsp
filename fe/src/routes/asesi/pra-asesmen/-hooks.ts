import { useQuery } from '@tanstack/react-query'
import type { Session } from '@/lib/auth/types'
import { praAsesmenKeys } from './-queryKeys'
import { praAsesmenService } from './-service'
import type { ListPraAsesmenParams } from './-types'

/** Daftar pra-asesmen (FR.AK.01) milik pemanggil (asesi/asesor, sesuai peran). */
export function usePraAssessments(params: ListPraAsesmenParams, session: Session | null) {
  return useQuery({
    queryKey: praAsesmenKeys.list(params),
    queryFn: () => praAsesmenService.list(params, session),
    enabled: Boolean(session),
  })
}
