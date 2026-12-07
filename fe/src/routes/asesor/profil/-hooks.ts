import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { uploadFile } from '@/lib/upload'
import { asesorProfileKeys } from './-queryKeys'
import { asesorProfileService } from './-service'
import type { CreateCertificationBody, UpdateAsesorProfileBody, UpdateCertificationBody } from './-types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Profil asesor milik user tertentu — dipakai halaman profil sendiri (id = session.id). */
export function useAsesorProfileByUser(userId: string, session: Session | null) {
  return useQuery({
    queryKey: asesorProfileKeys.detail(userId),
    queryFn: () => asesorProfileService.getByUser(userId, session),
    enabled: Boolean(userId && session),
  })
}

/** Daftar sertifikasi milik asesor (self). */
export function useCertifications(userId: string, session: Session | null) {
  return useQuery({
    queryKey: asesorProfileKeys.certifications(userId),
    queryFn: () => asesorProfileService.listCertifications(userId, session),
    enabled: Boolean(userId && session),
  })
}

/** Update parsial biodata profil asesor (domisili & batas penugasan harian). */
export function useUpdateAsesorProfile(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ userId, body }: { userId: string; body: UpdateAsesorProfileBody }) =>
      asesorProfileService.update(userId, body, session),
    onSuccess: (profile) => {
      queryClient.setQueryData(asesorProfileKeys.detail(profile.user_id), profile)
      toast.success('Biodata diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui biodata', { description: errorMessage(error) })
    },
  })
}

/**
 * Ganti berkas tanda tangan digital asesor: unggah berkas ke object storage lalu
 * PATCH profil. Backend otomatis menghapus objek lama saat nilainya berubah.
 */
export function useReplaceAsesorSignature(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ userId, file }: { userId: string; file: File }) => {
      const objectKey = await uploadFile(file, 'signature_file')
      return asesorProfileService.update(userId, { signature_file: objectKey }, session)
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(asesorProfileKeys.detail(profile.user_id), profile)
      toast.success('Tanda tangan digital diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui tanda tangan', { description: errorMessage(error) })
    },
  })
}

/** Tambah satu sertifikasi untuk asesor. */
export function useCreateCertification(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ userId, body }: { userId: string; body: CreateCertificationBody }) =>
      asesorProfileService.createCertification(userId, body, session),
    onSuccess: (_cert, variables) => {
      void queryClient.invalidateQueries({ queryKey: asesorProfileKeys.certifications(variables.userId) })
      toast.success('Sertifikasi ditambahkan')
    },
    onError: (error) => {
      toast.error('Gagal menambahkan sertifikasi', { description: errorMessage(error) })
    },
  })
}

/** Ubah sebagian data sertifikasi. */
export function useUpdateCertification(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ userId, certId, body }: { userId: string; certId: string; body: UpdateCertificationBody }) =>
      asesorProfileService.updateCertification(userId, certId, body, session),
    onSuccess: (_cert, variables) => {
      void queryClient.invalidateQueries({ queryKey: asesorProfileKeys.certifications(variables.userId) })
      toast.success('Sertifikasi diperbarui')
    },
    onError: (error) => {
      toast.error('Gagal memperbarui sertifikasi', { description: errorMessage(error) })
    },
  })
}

/** Hapus satu sertifikasi. */
export function useDeleteCertification(session: Session | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ userId, certId }: { userId: string; certId: string }) =>
      asesorProfileService.deleteCertification(userId, certId, session),
    onSuccess: (_result, variables) => {
      void queryClient.invalidateQueries({ queryKey: asesorProfileKeys.certifications(variables.userId) })
      toast.success('Sertifikasi dihapus')
    },
    onError: (error) => {
      toast.error('Gagal menghapus sertifikasi', { description: errorMessage(error) })
    },
  })
}
