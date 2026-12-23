import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { mukKeys } from './-queryKeys'
import { mukService } from './-service'
import type { CreateMUKBody, ListMUKParams, UpdateMUKBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar master MUK (paged). */
export function useMUKs(params: ListMUKParams, session: Session | null) {
  return useQuery({
    queryKey: mukKeys.list(params),
    queryFn: () => mukService.list(params, session),
    enabled: Boolean(session),
  })
}

export function useCreateMUK(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: CreateMUKBody) => mukService.create(body, session),
    onSuccess: (muk) => {
      void queryClient.invalidateQueries({ queryKey: mukKeys.lists() })
      queryClient.setQueryData(mukKeys.detail(muk.id), muk)
      toast.success('Master MUK berhasil ditambahkan')
    },
    onError: (error) => {
      toast.error('Gagal menambahkan master MUK', { description: errorMessage(error) })
    },
  })
}

export function useUpdateMUK(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateMUKBody }) => mukService.update(id, body, session),
    onSuccess: (muk) => {
      void queryClient.invalidateQueries({ queryKey: mukKeys.lists() })
      queryClient.setQueryData(mukKeys.detail(muk.id), muk)
      toast.success('Master MUK berhasil diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui master MUK', { description: errorMessage(error) })
    },
  })
}

export function useDeleteMUK(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => mukService.remove(id, session),
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: mukKeys.lists() })
      queryClient.removeQueries({ queryKey: mukKeys.detail(id) })
      toast.success('Master MUK berhasil dihapus')
    },
    onError: (error) => {
      toast.error('Gagal menghapus master MUK', { description: errorMessage(error) })
    },
  })
}
