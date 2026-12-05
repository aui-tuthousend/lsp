import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { masterKeys } from './-queryKeys'
import { masterService } from './-service'
import type { CreateMasterBody, ListMasterParams, UpdateMasterBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar master Bagian A FR.AK.07 (paged). */
export function useMasters(params: ListMasterParams, session: Session | null) {
  return useQuery({
    queryKey: masterKeys.list(params),
    queryFn: () => masterService.list(params, session),
    enabled: Boolean(session),
  })
}

export function useCreateMaster(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: CreateMasterBody) => masterService.create(body, session),
    onSuccess: (master) => {
      void queryClient.invalidateQueries({ queryKey: masterKeys.lists() })
      queryClient.setQueryData(masterKeys.detail(master.id), master)
      toast.success('Master penyesuaian berhasil ditambahkan')
    },
    onError: (error) => {
      toast.error('Gagal menambahkan master penyesuaian', { description: errorMessage(error) })
    },
  })
}

export function useUpdateMaster(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateMasterBody }) => masterService.update(id, body, session),
    onSuccess: (master) => {
      void queryClient.invalidateQueries({ queryKey: masterKeys.lists() })
      queryClient.setQueryData(masterKeys.detail(master.id), master)
      toast.success('Master penyesuaian berhasil diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui master penyesuaian', { description: errorMessage(error) })
    },
  })
}

export function useDeleteMaster(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => masterService.remove(id, session),
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: masterKeys.lists() })
      queryClient.removeQueries({ queryKey: masterKeys.detail(id) })
      toast.success('Master penyesuaian berhasil dihapus')
    },
    onError: (error) => {
      toast.error('Gagal menghapus master penyesuaian', { description: errorMessage(error) })
    },
  })
}
