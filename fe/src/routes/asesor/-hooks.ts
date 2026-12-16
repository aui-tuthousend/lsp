import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { apl02Keys } from '../asesi/asesmen-mandiri/-queryKeys'
import { apl02Service } from '../asesi/asesmen-mandiri/-service'
import { apl01Keys } from '../asesi/permohonan/-queryKeys'
import { asesorKeys } from './-queryKeys'
import { asesorService } from './-service'
import { writeAsesorVerifyToken } from './-helpers'
import type { ListAssignmentsParams, ReviewAssessmentBody, SaveAsesorVerdictsBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Daftar penugasan (PENDING) milik asesor yang login. */
export function useMyAssignments(params: ListAssignmentsParams, session: Session | null) {
  return useQuery({
    queryKey: asesorKeys.assignment(params),
    queryFn: () => asesorService.listAssignments(params, session),
    enabled: Boolean(session),
  })
}

/** Terima penugasan. */
export function useAcceptAssignment(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (assignmentId: string) => asesorService.acceptAssignment(assignmentId, session),
    onSuccess: (detail) => {
      queryClient.setQueryData(apl01Keys.detail(applicationId), detail)
      void queryClient.invalidateQueries({ queryKey: asesorKeys.assignments() })
      toast.success('Penugasan diterima')
    },
    onError: (error) => {
      toast.error('Gagal menerima penugasan', { description: errorMessage(error) })
    },
  })
}

/** Tolak penugasan (ajukan ke asesor lain). */
export function useRejectAssignment(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: { assignmentId: string; note?: string }) =>
      asesorService.rejectAssignment(input.assignmentId, input.note, session),
    onSuccess: (detail) => {
      queryClient.setQueryData(apl01Keys.detail(applicationId), detail)
      void queryClient.invalidateQueries({ queryKey: asesorKeys.assignments() })
      toast.success('Penugasan diajukan ke asesor lain')
    },
    onError: (error) => {
      toast.error('Gagal mengajukan ke asesor lain', { description: errorMessage(error) })
    },
  })
}

/** Simpan penilaian asesor per unit kompetensi (kesesuaian dengan dokumen). */
export function useSaveAsesorVerdicts(assessmentId: string, session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: SaveAsesorVerdictsBody) =>
      asesorService.saveAsesorVerdicts(assessmentId, body, session),
    onSuccess: (detail) => {
      queryClient.setQueryData(apl02Keys.detail(assessmentId), detail)
      void queryClient.invalidateQueries({ queryKey: asesorKeys.assignments() })
      toast.success('Penilaian disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan penilaian', { description: errorMessage(error) })
    },
  })
}

/** Keputusan akhir asesor (Setuju/Tolak) beserta zoom & catatan. */
export function useReviewAssessment(assessmentId: string, session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: ReviewAssessmentBody) => asesorService.reviewAssessment(assessmentId, body, session),
    onSuccess: (result) => {
      queryClient.setQueryData(apl02Keys.detail(assessmentId), result.assessment)
      if (result.verify_token) writeAsesorVerifyToken(assessmentId, result.verify_token)
      void queryClient.invalidateQueries({ queryKey: asesorKeys.assignments() })
      toast.success('Keputusan asesor tersimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan keputusan', { description: errorMessage(error) })
    },
  })
}

/** Perbarui link zoom pra-asesmen (tanggal tidak diubah). */
export function useUpdateZoom(assessmentId: string, session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (zoomLink: string) => asesorService.updateZoom(assessmentId, zoomLink, session),
    onSuccess: (detail) => {
      queryClient.setQueryData(apl02Keys.detail(assessmentId), detail)
      toast.success('Link zoom diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui link zoom', { description: errorMessage(error) })
    },
  })
}

/** Verifikasi QR persetujuan APL-02 oleh asesor di tempat (tanpa buka laman baru). */
export function useVerifyAssessment(assessmentId: string, session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (token: string) => apl02Service.verify(token, session),
    onSuccess: (detail) => {
      queryClient.setQueryData(apl02Keys.detail(assessmentId), detail)
      void queryClient.invalidateQueries({ queryKey: asesorKeys.assignments() })
      toast.success('Persetujuan asesor terverifikasi')
    },
    onError: (error) => {
      toast.error('Gagal memverifikasi persetujuan', { description: errorMessage(error) })
    },
  })
}
