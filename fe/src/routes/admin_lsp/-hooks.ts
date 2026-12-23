import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { praStepKeys } from '@/components/pra-asesmen/-api'
import { apl02Keys } from '../asesi/asesmen-mandiri/-queryKeys'
import { apl01Keys } from '../asesi/permohonan/-queryKeys'
import { adminLspKeys } from './-queryKeys'
import { adminLspService } from './-service'
import type { DecideBody, ListQueueParams, ListSchedulingParams, ScheduleZoomBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Antrian verifikasi (asesmen mandiri APL-02) untuk admin LSP (paged + filter status). */
export function useQueue(params: ListQueueParams, session: Session | null) {
  return useQuery({
    queryKey: adminLspKeys.queue(params),
    queryFn: () => adminLspService.listQueue(params, session),
    enabled: Boolean(session),
  })
}

/** Daftar APL-02 APPROVED yang menunggu penjadwalan zoom (paged). */
export function useScheduling(params: ListSchedulingParams, session: Session | null) {
  return useQuery({
    queryKey: adminLspKeys.scheduling(params),
    queryFn: () => adminLspService.listScheduling(params, session),
    enabled: Boolean(session),
  })
}

/** Keputusan admin atas sebuah permohonan (APPROVED/REJECTED). */
export function useDecide(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: DecideBody) => adminLspService.decide(applicationId, body, session),
    onSuccess: (detail) => {
      queryClient.setQueryData(apl01Keys.detail(applicationId), detail)
      void queryClient.invalidateQueries({ queryKey: adminLspKeys.queues() })
      toast.success(detail.application.status === 'APPROVED' ? 'Permohonan disetujui' : 'Permohonan ditolak')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan keputusan', { description: errorMessage(error) })
    },
  })
}

/** Jadwalkan zoom pra-asesmen (link + tanggal + jam) atas APL-02 yang disetujui. */
export function useScheduleZoom(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: { assessmentId: string; body: ScheduleZoomBody }) =>
      adminLspService.scheduleZoom(input.assessmentId, input.body, session),
    onSuccess: (detail) => {
      queryClient.setQueryData(apl02Keys.detail(detail.assessment.id), detail)
      void queryClient.invalidateQueries({ queryKey: adminLspKeys.schedulings() })
      void queryClient.invalidateQueries({ queryKey: apl02Keys.details() })
      void queryClient.invalidateQueries({
        queryKey: praStepKeys.agreement(detail.assessment.application_id),
      })
      toast.success('Jadwal zoom pra-asesmen disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan jadwal zoom', { description: errorMessage(error) })
    },
  })
}
