import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { unitMethodKeys } from './-queryKeys'
import { unitMethodService } from './-service'
import type { SaveUnitMethodsBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar skema sertifikasi (untuk pemilih skema pada pemetaan metode). */
export function useSchemas(session: Session | null) {
  return useQuery({
    queryKey: unitMethodKeys.schemas(),
    queryFn: () => unitMethodService.listSchemas(session),
    enabled: Boolean(session),
  })
}

/** Daftar master potensi asesi aktif (untuk pemilih potensi). */
export function usePotentials(session: Session | null) {
  return useQuery({
    queryKey: unitMethodKeys.potentials(),
    queryFn: () => unitMethodService.listPotentials(session),
    enabled: Boolean(session),
  })
}

/** Daftar master jenis TUK aktif (untuk pemilih jenis TUK). */
export function useTukTypes(session: Session | null) {
  return useQuery({
    queryKey: unitMethodKeys.tukTypes(),
    queryFn: () => unitMethodService.listTukTypes(session),
    enabled: Boolean(session),
  })
}

/** Pemetaan unit->metode satu kombinasi (skema, potensi, jenis TUK) (murni baca). */
export function useUnitMethods(
  schemaId: string | undefined,
  potentialId: string | undefined,
  tukTypeId: string | undefined,
  session: Session | null,
) {
  return useQuery({
    queryKey: unitMethodKeys.detail(schemaId ?? '', potentialId ?? '', tukTypeId ?? ''),
    queryFn: () => unitMethodService.get(schemaId as string, potentialId as string, tukTypeId as string, session),
    enabled: Boolean(session) && Boolean(schemaId) && Boolean(potentialId) && Boolean(tukTypeId),
  })
}

/** Simpan pemetaan unit->metode satu kombinasi (set-semantik). */
export function useSaveUnitMethods(
  schemaId: string,
  potentialId: string,
  tukTypeId: string,
  session: Session | null,
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: SaveUnitMethodsBody) =>
      unitMethodService.save(schemaId, potentialId, tukTypeId, body, session),
    onSuccess: (detail) => {
      queryClient.setQueryData(unitMethodKeys.detail(schemaId, potentialId, tukTypeId), detail)
      toast.success('Pemetaan metode asesmen berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan pemetaan metode asesmen', { description: errorMessage(error) })
    },
  })
}
