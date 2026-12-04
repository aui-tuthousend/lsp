import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@/lib/auth/types'
import { praAsesmenKeys } from './-queryKeys'
import { praAsesmenService } from './-service'
import type { ListPraAsesmenParams, ValidatePraAsesmenInput } from './-types'

/** Daftar pra-asesmen (FR.AK.01) milik pemanggil (asesi/asesor, sesuai peran). */
export function usePraAssessments(params: ListPraAsesmenParams, session: Session | null) {
  return useQuery({
    queryKey: praAsesmenKeys.list(params),
    queryFn: () => praAsesmenService.list(params, session),
    enabled: Boolean(session),
  })
}

/** Header pra-asesmen + jejak validasi (dipakai halaman validasi). */
export function usePraAssessmentDetail(applicationId: string, session: Session | null) {
  return useQuery({
    queryKey: praAsesmenKeys.detail(applicationId),
    queryFn: () => praAsesmenService.detail(applicationId, session),
    enabled: Boolean(session) && Boolean(applicationId),
  })
}

/** Menetapkan keputusan validasi pra-asesmen (validator). */
export function useValidatePraAssessment(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ValidatePraAsesmenInput) => praAsesmenService.validate(applicationId, payload, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praAsesmenKeys.detail(applicationId), data)
      queryClient.invalidateQueries({ queryKey: praAsesmenKeys.lists() })
    },
  })
}
