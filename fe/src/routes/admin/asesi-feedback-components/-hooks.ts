import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { feedbackComponentKeys } from './-queryKeys'
import { feedbackComponentService } from './-service'
import type { CreateFeedbackComponentBody, ListFeedbackComponentParams, UpdateFeedbackComponentBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar master komponen umpan balik (paged). */
export function useFeedbackComponents(params: ListFeedbackComponentParams, session: Session | null) {
  return useQuery({
    queryKey: feedbackComponentKeys.list(params),
    queryFn: () => feedbackComponentService.list(params, session),
    enabled: Boolean(session),
  })
}

export function useCreateFeedbackComponent(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: CreateFeedbackComponentBody) => feedbackComponentService.create(body, session),
    onSuccess: (component) => {
      void queryClient.invalidateQueries({ queryKey: feedbackComponentKeys.lists() })
      queryClient.setQueryData(feedbackComponentKeys.detail(component.id), component)
      toast.success('Komponen umpan balik berhasil ditambahkan')
    },
    onError: (error) => {
      toast.error('Gagal menambahkan komponen umpan balik', { description: errorMessage(error) })
    },
  })
}

export function useUpdateFeedbackComponent(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateFeedbackComponentBody }) =>
      feedbackComponentService.update(id, body, session),
    onSuccess: (component) => {
      void queryClient.invalidateQueries({ queryKey: feedbackComponentKeys.lists() })
      queryClient.setQueryData(feedbackComponentKeys.detail(component.id), component)
      toast.success('Komponen umpan balik berhasil diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui komponen umpan balik', { description: errorMessage(error) })
    },
  })
}

export function useDeleteFeedbackComponent(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => feedbackComponentService.remove(id, session),
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: feedbackComponentKeys.lists() })
      queryClient.removeQueries({ queryKey: feedbackComponentKeys.detail(id) })
      toast.success('Komponen umpan balik berhasil dihapus')
    },
    onError: (error) => {
      toast.error('Gagal menghapus komponen umpan balik', { description: errorMessage(error) })
    },
  })
}
