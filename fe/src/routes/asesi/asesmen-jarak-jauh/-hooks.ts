import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { ApiError } from '@/lib/api'
import { rajService, uploadVideoAndCreateJob, type IndicatorScore } from '@/lib/asesmen-jarak-jauh'

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Video bukan milik akun Anda.'
    if (error.status === 413) return 'Berkas terlalu besar. Maksimal 512 MB.'
    if (error.status === 422) return 'Data tidak valid: periksa seri dan mode segmentasi.'
    if (error.status === 401) return 'Sesi berakhir. Silakan masuk kembali.'
  }
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

export const rajKeys = {
  all: ['asesmen-jarak-jauh'] as const,
  jobs: (params?: Record<string, unknown>) => [...rajKeys.all, 'jobs', params ?? {}] as const,
  job: (id: string) => [...rajKeys.all, 'job', id] as const,
  summary: (id: string) => [...rajKeys.all, 'summary', id] as const,
  movements: (id: string) => [...rajKeys.all, 'movements', id] as const,
  rubrics: (series?: string) => [...rajKeys.all, 'rubrics', series ?? 'all'] as const,
  hasilAI: (id: string, userId?: string) => [...rajKeys.all, 'hasil-ai', id, userId ?? 'anon'] as const,
  riwayat: (id: string, userId?: string) => [...rajKeys.all, 'riwayat', id, userId ?? 'anon'] as const,
}

export function useJobs(params: { page?: number; limit?: number; status?: string; application_id?: string }, session: Session | null) {
  return useQuery({
    queryKey: rajKeys.jobs(params),
    queryFn: () => rajService.listJobs(params, session),
    enabled: Boolean(session),
    // Job berpindah PENDING -> PROCESSING -> DONE tanpa aksi pengguna, jadi
    // daftar perlu disegarkan berkala selama ada yang belum selesai.
    refetchInterval: (query) => {
      const items = query.state.data?.data ?? []
      const pending = items.some((j) => j.status === 'PENDING' || j.status === 'PROCESSING')
      return pending ? 5000 : false
    },
  })
}

export function useJob(jobId: string, session: Session | null) {
  return useQuery({
    queryKey: rajKeys.job(jobId),
    queryFn: () => rajService.getJob(jobId, session),
    enabled: Boolean(session) && Boolean(jobId),
    refetchInterval: (query) => {
      const s = query.state.data?.status
      return s === 'PENDING' || s === 'PROCESSING' ? 5000 : false
    },
  })
}

export function useJobSummary(jobId: string, session: Session | null) {
  return useQuery({
    queryKey: rajKeys.summary(jobId),
    queryFn: () => rajService.getSummary(jobId, session),
    enabled: Boolean(session) && Boolean(jobId),
  })
}

export function useMovements(jobId: string, session: Session | null) {
  return useQuery({
    queryKey: rajKeys.movements(jobId),
    queryFn: () => rajService.listMovements(jobId, session),
    enabled: Boolean(session) && Boolean(jobId),
  })
}

export function useVideoUrl(jobId: string, session: Session | null) {
  return useQuery({
    queryKey: [...rajKeys.all, 'video-url', jobId],
    queryFn: () => rajService.getVideoUrl(jobId, session),
    enabled: Boolean(session) && Boolean(jobId),
  })
}

/**
 * Hasil analisis AI satu job (T16). Dipakai asesi untuk melihat observasi
 * mesin atas videonya sendiri, dan tidak memuat kontrol penilaian apa pun.
 */
export function useHasilAI(jobId: string, session: Session | null) {
  return useQuery({
    queryKey: rajKeys.hasilAI(jobId, session?.id),
    queryFn: () => rajService.getHasilAI(jobId, session),
    enabled: Boolean(session) && Boolean(jobId),
    // Potret AI tidak berubah setelah ditulis.
    staleTime: Infinity,
  })
}

/**
 * Riwayat + potret run AI terakhir, untuk metadata integritas batas (T18).
 *
 * Dipisah dari hasil AI karena `batas_sha256` hanya ada di endpoint ini, dan
 * kegagalan memuatnya tidak boleh menggagalkan tampilan hasil AI.
 */
export function useRiwayat(jobId: string, session: Session | null) {
  return useQuery({
    queryKey: rajKeys.riwayat(jobId, session?.id),
    queryFn: () => rajService.getRiwayat(jobId, session),
    enabled: Boolean(session) && Boolean(jobId),
    retry: false,
  })
}

export function useRubrics(session: Session | null, seriesCode?: string) {
  return useQuery({
    queryKey: rajKeys.rubrics(seriesCode),
    queryFn: () => rajService.listRubrics(session, seriesCode),
    enabled: Boolean(session),
  })
}

/** Katalog kategori drill (tongkat/borgol/lalu lintas) beserta serinya. */
export function useCategories(session: Session | null) {
  return useQuery({
    queryKey: [...rajKeys.all, 'categories'],
    queryFn: () => rajService.listCategories(session),
    enabled: Boolean(session),
    // Katalog berubah hanya saat model baru dirilis; tidak perlu sering.
    staleTime: 5 * 60 * 1000,
  })
}

/** Unggah video latihan lalu buat job analisis. */
export function useUploadVideo(session: Session | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { file: File; applicationId: string; declaredSeries: string }) =>
      uploadVideoAndCreateJob(input.file, input.applicationId, input.declaredSeries, session),
    onSuccess: () => {
      toast.success('Video terunggah. Analisis sedang diantrekan.')
      void qc.invalidateQueries({ queryKey: rajKeys.all })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
}

/** Asesor memverifikasi batas satu movement. */
export function useVerifyBoundary(session: Session | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { jobId: string; idx: number; confidence: 'RENDAH' | 'SEDANG' | 'TINGGI'; note?: string }) =>
      rajService.verifyBoundary(input.jobId, input.idx, input.confidence, input.note, session),
    onSuccess: (_data, variables) => {
      toast.success(`Batas movement #${variables.idx} diverifikasi.`)
      void qc.invalidateQueries({ queryKey: rajKeys.movements(variables.jobId) })
      void qc.invalidateQueries({ queryKey: rajKeys.summary(variables.jobId) })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
}

/** Asesor menilai satu movement verified terhadap rubrik. */
export function useScoreMovement(session: Session | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { jobId: string; idx: number; indicators: IndicatorScore[] }) =>
      rajService.scoreMovement(input.jobId, input.idx, input.indicators, session),
    onSuccess: (_data, variables) => {
      toast.success(`Nilai movement #${variables.idx} tersimpan.`)
      void qc.invalidateQueries({ queryKey: rajKeys.movements(variables.jobId) })
      void qc.invalidateQueries({ queryKey: rajKeys.summary(variables.jobId) })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
}
