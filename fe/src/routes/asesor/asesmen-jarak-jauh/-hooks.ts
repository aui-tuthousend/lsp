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
  participants: (params?: Record<string, unknown>) => [...rajKeys.all, 'participants', params ?? {}] as const,
  participant: (id: string) => [...rajKeys.all, 'participant', id] as const,
  job: (id: string) => [...rajKeys.all, 'job', id] as const,
  summary: (id: string) => [...rajKeys.all, 'summary', id] as const,
  movements: (id: string) => [...rajKeys.all, 'movements', id] as const,
  rubrics: (series?: string) => [...rajKeys.all, 'rubrics', series ?? 'all'] as const,
  hasilAI: (id: string, userId?: string) => [...rajKeys.all, 'hasil-ai', id, userId ?? 'anon'] as const,
  riwayat: (id: string, userId?: string) => [...rajKeys.all, 'riwayat', id, userId ?? 'anon'] as const,
}

export function useJobs(
  params: { page?: number; limit?: number; status?: string; application_id?: string; search?: string },
  session: Session | null,
) {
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

export function useParticipants(
  params: { page?: number; limit?: number; search?: string },
  session: Session | null,
) {
  return useQuery({
    queryKey: rajKeys.participants(params),
    queryFn: () => rajService.listParticipants(params, session),
    enabled: Boolean(session),
    // Peserta bergerak dari "menunggu" ke "selesai" tanpa aksi pengguna, jadi
    // daftar perlu disegarkan selama masih ada video yang belum DONE/FAILED.
    refetchInterval: (query) => {
      const items = query.state.data?.data ?? []
      const busy = items.some((p) => p.pending_count > 0 || p.processing_count > 0)
      return busy ? 5000 : false
    },
  })
}

export function useParticipant(userId: string, session: Session | null) {
  return useQuery({
    queryKey: rajKeys.participant(userId),
    queryFn: () => rajService.getParticipant(userId, session),
    enabled: Boolean(session) && Boolean(userId),
    refetchInterval: (query) => {
      const jobs = query.state.data?.jobs ?? []
      const busy = jobs.some((j) => j.status === 'PENDING' || j.status === 'PROCESSING')
      return busy ? 5000 : false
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

export function useRubrics(session: Session | null, seriesCode?: string) {
  return useQuery({
    queryKey: rajKeys.rubrics(seriesCode),
    queryFn: () => rajService.listRubrics(session, seriesCode),
    enabled: Boolean(session),
  })
}

/**
 * Hasil analisis AI satu job, beserta 21 indikator dan buktinya.
 *
 * `enabled` bergantung pada session dan jobId saja — bukan pada status job.
 * Alasannya: job DONE tanpa potret AI tetap perlu menjawab "kenapa kosong",
 * dan itu hanya terlihat dari respons endpoint (ringkasan_ai null), bukan dari
 * menebak di klien.
 */
export function useHasilAI(jobId: string, session: Session | null) {
  return useQuery({
    queryKey: rajKeys.hasilAI(jobId, session?.id),
    queryFn: () => rajService.getHasilAI(jobId, session),
    enabled: Boolean(session) && Boolean(jobId),
    // Hasil AI tidak berubah setelah worker selesai: sekali ditulis, ia potret
    // tetap. Tidak ada refetchInterval di sini.
    staleTime: Infinity,
  })
}

/**
 * Riwayat + potret run AI terakhir, untuk metadata integritas batas (T18).
 *
 * Dimuat terpisah dari hasil AI karena `batas_sha256` hanya ada di endpoint ini.
 * Kegagalan memuatnya tidak boleh menggagalkan tampilan hasil AI: hash adalah
 * metadata audit, bukan isi utama.
 */
export function useRiwayat(jobId: string, session: Session | null) {
  return useQuery({
    queryKey: rajKeys.riwayat(jobId, session?.id),
    queryFn: () => rajService.getRiwayat(jobId, session),
    enabled: Boolean(session) && Boolean(jobId),
    retry: false,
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
