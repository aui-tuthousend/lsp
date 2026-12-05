import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { instrumentKeys } from './-queryKeys'
import { instrumentService } from './-service'
import type { CreateInstrumentBody, ListInstrumentParams, UpdateInstrumentBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar master instrumen asesmen (paged). */
export function useInstruments(params: ListInstrumentParams, session: Session | null) {
  return useQuery({
    queryKey: instrumentKeys.list(params),
    queryFn: () => instrumentService.list(params, session),
    enabled: Boolean(session),
  })
}

export function useCreateInstrument(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: CreateInstrumentBody) => instrumentService.create(body, session),
    onSuccess: (instrument) => {
      void queryClient.invalidateQueries({ queryKey: instrumentKeys.lists() })
      queryClient.setQueryData(instrumentKeys.detail(instrument.id), instrument)
      toast.success('Master instrumen berhasil ditambahkan')
    },
    onError: (error) => {
      toast.error('Gagal menambahkan master instrumen', { description: errorMessage(error) })
    },
  })
}

export function useUpdateInstrument(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateInstrumentBody }) => instrumentService.update(id, body, session),
    onSuccess: (instrument) => {
      void queryClient.invalidateQueries({ queryKey: instrumentKeys.lists() })
      queryClient.setQueryData(instrumentKeys.detail(instrument.id), instrument)
      toast.success('Master instrumen berhasil diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui master instrumen', { description: errorMessage(error) })
    },
  })
}

export function useDeleteInstrument(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => instrumentService.remove(id, session),
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: instrumentKeys.lists() })
      queryClient.removeQueries({ queryKey: instrumentKeys.detail(id) })
      toast.success('Master instrumen berhasil dihapus')
    },
    onError: (error) => {
      toast.error('Gagal menghapus master instrumen', { description: errorMessage(error) })
    },
  })
}
