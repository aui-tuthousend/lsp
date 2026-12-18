import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { applicationKeys, devKeys } from './-queryKeys'
import { applicationService, devService } from './-service'
import type { DevGenerateBody, ListApplicationsParams } from './-types'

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

/** Daftar asesi untuk dropdown generator dev. */
export function useDevAsesi(session: Session | null) {
  return useQuery({
    queryKey: devKeys.asesi(),
    queryFn: () => devService.listAsesi(session),
    enabled: Boolean(session),
  })
}

/** Daftar asesor terafiliasi TUK untuk dropdown generator dev. */
export function useDevAsesorCandidates(tukId: string, session: Session | null) {
  return useQuery({
    queryKey: devKeys.asesorCandidates(tukId),
    queryFn: () => devService.listAsesorCandidates(tukId, session),
    enabled: Boolean(session) && Boolean(tukId),
  })
}

/** Daftar skema sertifikasi untuk dropdown generator dev. */
export function useDevSchemas(session: Session | null) {
  return useQuery({
    queryKey: devKeys.schemas(),
    queryFn: () => devService.listSchemas(session),
    enabled: Boolean(session),
  })
}

/** Daftar jenis TUK untuk dropdown generator dev. */
export function useDevTukTypes(session: Session | null) {
  return useQuery({
    queryKey: devKeys.tukTypes(),
    queryFn: () => devService.listTukTypes(session),
    enabled: Boolean(session),
  })
}

/** Daftar TUK untuk dropdown generator dev. */
export function useDevTuks(session: Session | null) {
  return useQuery({
    queryKey: devKeys.tuks(),
    queryFn: () => devService.listTuks(session),
    enabled: Boolean(session),
  })
}

/** Buat permohonan lengkap secara otomatis (generator dev). */
export function useGenerateApplication(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: DevGenerateBody) => devService.generate(body, session),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: applicationKeys.all })
    },
    onError: (error) => {
      toast.error('Gagal membuat permohonan', { description: errorMessage(error) })
    },
  })
}
