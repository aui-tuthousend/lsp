import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { applicationKeys } from './-queryKeys'
import { applicationService } from './-service'
import type { ListApplicationsParams } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar permohonan untuk zona eksperimental. */
export function useApplications(params: ListApplicationsParams, session: Session | null) {
  return useQuery({
    queryKey: applicationKeys.list(params),
    queryFn: () => applicationService.list(params, session),
    enabled: Boolean(session),
  })
}

/** Hapus permanen sebuah permohonan beserta seluruh turunannya. */
export function usePurgeApplication(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => applicationService.purge(id, session),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: applicationKeys.all })
      toast.success('Permohonan beserta seluruh datanya berhasil dihapus')
    },
    onError: (error) => {
      toast.error('Gagal menghapus permohonan', { description: errorMessage(error) })
    },
  })
}
