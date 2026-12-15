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

/** Pemetaan unit->metode sebuah skema (murni baca). */
export function useUnitMethods(schemaId: string | undefined, session: Session | null) {
  return useQuery({
    queryKey: unitMethodKeys.detail(schemaId ?? ''),
    queryFn: () => unitMethodService.get(schemaId as string, session),
    enabled: Boolean(session) && Boolean(schemaId),
  })
}

/** Simpan pemetaan unit->metode sebuah skema (set-semantik). */
export function useSaveUnitMethods(schemaId: string, session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: SaveUnitMethodsBody) => unitMethodService.save(schemaId, body, session),
    onSuccess: (detail) => {
      queryClient.setQueryData(unitMethodKeys.detail(schemaId), detail)
      toast.success('Pemetaan metode asesmen berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan pemetaan metode asesmen', { description: errorMessage(error) })
    },
  })
}
