import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { tukTypeKeys } from './-queryKeys'
import { tukTypeService } from './-service'
import type { CreateTukTypeBody, ListTukTypeParams, UpdateTukTypeBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar master jenis TUK (paged). */
export function useTukTypes(params: ListTukTypeParams, session: Session | null) {
  return useQuery({
    queryKey: tukTypeKeys.list(params),
    queryFn: () => tukTypeService.list(params, session),
    enabled: Boolean(session),
  })
}

export function useCreateTukType(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: CreateTukTypeBody) => tukTypeService.create(body, session),
    onSuccess: (tukType) => {
      void queryClient.invalidateQueries({ queryKey: tukTypeKeys.lists() })
      queryClient.setQueryData(tukTypeKeys.detail(tukType.id), tukType)
      toast.success('Jenis TUK berhasil ditambahkan')
    },
    onError: (error) => {
      toast.error('Gagal menambahkan jenis TUK', { description: errorMessage(error) })
    },
  })
}

export function useUpdateTukType(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateTukTypeBody }) => tukTypeService.update(id, body, session),
    onSuccess: (tukType) => {
      void queryClient.invalidateQueries({ queryKey: tukTypeKeys.lists() })
      queryClient.setQueryData(tukTypeKeys.detail(tukType.id), tukType)
      toast.success('Jenis TUK berhasil diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui jenis TUK', { description: errorMessage(error) })
    },
  })
}

export function useDeleteTukType(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => tukTypeService.remove(id, session),
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: tukTypeKeys.lists() })
      queryClient.removeQueries({ queryKey: tukTypeKeys.detail(id) })
      toast.success('Jenis TUK berhasil dihapus')
    },
    onError: (error) => {
      toast.error('Gagal menghapus jenis TUK', { description: errorMessage(error) })
    },
  })
}
