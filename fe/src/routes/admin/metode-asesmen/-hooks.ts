import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { methodKeys } from './-queryKeys'
import { instrumentService, methodService, mukService } from './-service'
import type { CreateMethodBody, ListMethodParams, UpdateMethodBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar master metode asesmen (paged). */
export function useMethods(params: ListMethodParams, session: Session | null) {
  return useQuery({
    queryKey: methodKeys.list(params),
    queryFn: () => methodService.list(params, session),
    enabled: Boolean(session),
  })
}

/** Daftar master instrumen asesmen (IA) untuk pilihan form metode. */
export function useInstruments(session: Session | null) {
  return useQuery({
    queryKey: methodKeys.instruments(),
    queryFn: () => instrumentService.list(session),
    enabled: Boolean(session),
  })
}

/** Daftar master MUK untuk filter & pilihan form metode. */
export function useMukOptions(session: Session | null) {
  return useQuery({
    queryKey: methodKeys.mukOptions(),
    queryFn: () => mukService.list(session),
    enabled: Boolean(session),
  })
}

export function useCreateMethod(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: CreateMethodBody) => methodService.create(body, session),
    onSuccess: (method) => {
      void queryClient.invalidateQueries({ queryKey: methodKeys.lists() })
      queryClient.setQueryData(methodKeys.detail(method.id), method)
      toast.success('Master metode asesmen berhasil ditambahkan')
    },
    onError: (error) => {
      toast.error('Gagal menambahkan master metode asesmen', { description: errorMessage(error) })
    },
  })
}

export function useUpdateMethod(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateMethodBody }) => methodService.update(id, body, session),
    onSuccess: (method) => {
      void queryClient.invalidateQueries({ queryKey: methodKeys.lists() })
      queryClient.setQueryData(methodKeys.detail(method.id), method)
      toast.success('Master metode asesmen berhasil diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui master metode asesmen', { description: errorMessage(error) })
    },
  })
}

export function useDeleteMethod(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => methodService.remove(id, session),
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: methodKeys.lists() })
      queryClient.removeQueries({ queryKey: methodKeys.detail(id) })
      toast.success('Master metode asesmen berhasil dihapus')
    },
    onError: (error) => {
      toast.error('Gagal menghapus master metode asesmen', { description: errorMessage(error) })
    },
  })
}
