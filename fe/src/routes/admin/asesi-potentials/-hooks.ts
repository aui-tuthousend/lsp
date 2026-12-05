import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { potentialKeys } from './-queryKeys'
import { instrumentService, potentialService } from './-service'
import type { CreatePotentialBody, ListPotentialParams, UpdatePotentialBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar master potensi asesi (paged). */
export function usePotentials(params: ListPotentialParams, session: Session | null) {
  return useQuery({
    queryKey: potentialKeys.list(params),
    queryFn: () => potentialService.list(params, session),
    enabled: Boolean(session),
  })
}

/** Daftar master instrumen asesmen (IA) untuk pilihan form potensi. */
export function useInstruments(session: Session | null) {
  return useQuery({
    queryKey: potentialKeys.instruments(),
    queryFn: () => instrumentService.list(session),
    enabled: Boolean(session),
  })
}

export function useCreatePotential(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: CreatePotentialBody) => potentialService.create(body, session),
    onSuccess: (potential) => {
      void queryClient.invalidateQueries({ queryKey: potentialKeys.lists() })
      queryClient.setQueryData(potentialKeys.detail(potential.id), potential)
      toast.success('Master potensi asesi berhasil ditambahkan')
    },
    onError: (error) => {
      toast.error('Gagal menambahkan master potensi asesi', { description: errorMessage(error) })
    },
  })
}

export function useUpdatePotential(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdatePotentialBody }) => potentialService.update(id, body, session),
    onSuccess: (potential) => {
      void queryClient.invalidateQueries({ queryKey: potentialKeys.lists() })
      queryClient.setQueryData(potentialKeys.detail(potential.id), potential)
      toast.success('Master potensi asesi berhasil diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui master potensi asesi', { description: errorMessage(error) })
    },
  })
}

export function useDeletePotential(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => potentialService.remove(id, session),
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: potentialKeys.lists() })
      queryClient.removeQueries({ queryKey: potentialKeys.detail(id) })
      toast.success('Master potensi asesi berhasil dihapus')
    },
    onError: (error) => {
      toast.error('Gagal menghapus master potensi asesi', { description: errorMessage(error) })
    },
  })
}
