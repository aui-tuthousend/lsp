import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { staffKeys } from './-queryKeys'
import { staffService } from './-service'
import type { CreateStaffBody, ListStaffParams, UpdateStaffBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar staf (paged, difilter per role). `enabled` dipakai menunggu daftar role siap. */
export function useStaff(params: ListStaffParams, session: Session | null, enabled = true) {
  return useQuery({
    queryKey: staffKeys.list(params),
    queryFn: () => staffService.list(params, session),
    enabled: Boolean(session) && enabled,
  })
}

export function useCreateStaff(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: CreateStaffBody) => staffService.create(body, session),
    onSuccess: (staff) => {
      void queryClient.invalidateQueries({ queryKey: staffKeys.lists() })
      queryClient.setQueryData(staffKeys.detail(staff.id), staff)
      toast.success('Staff berhasil ditambahkan')
    },
    onError: (error) => {
      toast.error('Gagal menambahkan staff', { description: errorMessage(error) })
    },
  })
}

export function useUpdateStaff(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateStaffBody }) => staffService.update(id, body, session),
    onSuccess: (staff) => {
      void queryClient.invalidateQueries({ queryKey: staffKeys.lists() })
      queryClient.setQueryData(staffKeys.detail(staff.id), staff)
      toast.success('Staff berhasil diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui staff', { description: errorMessage(error) })
    },
  })
}

export function useDeleteStaff(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => staffService.remove(id, session),
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: staffKeys.lists() })
      queryClient.removeQueries({ queryKey: staffKeys.detail(id) })
      toast.success('Staff berhasil dihapus')
    },
    onError: (error) => {
      toast.error('Gagal menghapus staff', { description: errorMessage(error) })
    },
  })
}
