import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { apiFetch } from '@/lib/api'
import type { FormStatus } from '@/lib/pra-asesmen'

// --- Tipe (mengikuti DTO backend pra-asesmen) ---

export type ApplicationInfo = {
  certification_schema_id: string
  schema_name: string
  schema_code: string
  asesi_name: string
  data_created_at: string
}

/** Status tanda tangan QR berpasangan satu step. Token mentah hanya ada saat baru dibuat. */
export type StepSignatures = {
  asesi_scanned: boolean
  asesor_scanned: boolean
  asesi_token?: string
  asesor_token?: string
}

export type AgreementForm = {
  id: string
  code: string
  evidence_options: string[]
  implementation_date?: string
  implementation_time?: string
  zoom_link?: string
  zoom_date?: string
  zoom_time?: string
  statements: boolean[]
  status: FormStatus
  submitted_at?: string
  processed_at?: string
  created_at: string
  updated_at: string
}

export type AgreementDetail = {
  application: ApplicationInfo
  form?: AgreementForm
  locked: boolean
  signatures: StepSignatures
}

export type SaveAgreementPayload = {
  evidence_options?: string[]
  implementation_date?: string
  implementation_time?: string
  zoom_link?: string
  zoom_date?: string
  zoom_time?: string
  statements?: boolean[]
}

export type PlanUnit = {
  id: string
  competency_unit_id: string
  unit_code: string
  unit_title: string
  evidence_method: string
  instrument_id?: string
  evidence?: string
  sort_order: number
}

export type PlanSchemaUnit = { id: string; code: string; title: string }

export type PlanForm = {
  id: string
  code: string
  prepared_by: string
  note?: string
  status: FormStatus
  submitted_at?: string
  processed_at?: string
  created_at: string
  updated_at: string
}

export type PlanDetail = {
  application: ApplicationInfo
  form?: PlanForm
  units: PlanUnit[]
  schema_units: PlanSchemaUnit[]
  locked: boolean
  signatures: StepSignatures
}

export type SignatureStatusInfo = {
  entity: string
  status: string
  application_id: string
  role: string
}

// --- FR.AK.07 (Ceklis Penyesuaian Wajar) ---

export type AK07Option = { id: string; option: string }

export type AK07Row = {
  reasonable_adjustment_id: string
  code: string
  characteristic: string
  options: AK07Option[]
  /** Diperlukan penyesuaian? kosong = belum diisi. */
  is_required?: boolean
  description?: string
  selected_option_ids: string[]
  has_answer: boolean
}

export type AK07Form = {
  id: string
  code: string
  has_limitation?: boolean
  note?: string
  answers: boolean[]
  industry_standard_reference?: string
  sop_reference?: string
  technical_regulation_reference?: string
  status: FormStatus
  submitted_at?: string
  processed_at?: string
  created_at: string
  updated_at: string
}

export type AK07Detail = {
  application: ApplicationInfo
  /** Form kosong bila asesor belum pernah menyimpan draf AK.07. */
  form?: AK07Form
  rows: AK07Row[]
  locked: boolean
  signatures: StepSignatures
}

/** Jawaban satu baris Bagian A yang dikirim saat menyimpan draf AK.07. */
export type SaveAK07RowPayload = {
  reasonable_adjustment_id: string
  is_required?: boolean
  option_ids: string[]
}

/** Body simpan draf AK.07 (PUT /pra-asesmen/reasonable-adjustments/{id}). */
export type SaveAK07Payload = {
  has_limitation?: boolean
  industry_standard_reference?: string
  sop_reference?: string
  technical_regulation_reference?: string
  rows: SaveAK07RowPayload[]
}

// --- FR.AK.04 (Banding Asesmen) ---

/** Status turunan banding (dihitung backend dari submitted_at & is_accepted). */
export type AppealStatus = 'DRAFT' | 'SUBMITTED' | 'ACCEPTED' | 'REJECTED'

export type AppealForm = {
  id: string
  code: string
  process_explained?: boolean
  discussed_with_asesor?: boolean
  involves_third_party?: boolean
  appeal_reason?: string
  status: AppealStatus
  submitted_at?: string
  is_accepted?: boolean
  admin_note?: string
  processed_at?: string
  created_at: string
  updated_at: string
}

export type AppealDetail = {
  application: ApplicationInfo
  /** Form kosong bila asesi belum pernah menyimpan draf banding. */
  form?: AppealForm
  locked: boolean
}

/** Body simpan draf banding (PUT /pra-asesmen/assessment-appeals/{id}). */
export type SaveAppealPayload = {
  process_explained?: boolean
  discussed_with_asesor?: boolean
  involves_third_party?: boolean
  appeal_reason?: string
}

// --- Query keys ---

export const praStepKeys = {
  ak07: (applicationId: string) => ['pra-asesmen', 'ak07', applicationId] as const,
  appeal: (applicationId: string) => ['pra-asesmen', 'appeal', applicationId] as const,
  agreement: (applicationId: string) => ['pra-asesmen', 'agreement', applicationId] as const,
  plan: (applicationId: string) => ['pra-asesmen', 'plan', applicationId] as const,
}

// --- Service ---

export const praStepService = {
  /** Detail FR.AK.07 (murni baca): header + baris master beserta jawaban asesi. */
  getAK07(applicationId: string, session: Session | null) {
    return apiFetch<AK07Detail>(`/pra-asesmen/reasonable-adjustments/${applicationId}`, session)
  },
  /** Simpan draf FR.AK.07 (asesor): header + jawaban per baris Bagian A. */
  saveAK07(applicationId: string, payload: SaveAK07Payload, session: Session | null) {
    return apiFetch<AK07Detail>(`/pra-asesmen/reasonable-adjustments/${applicationId}`, session, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },
  /** Detail banding (FR.AK.04) murni baca: konteks permohonan + form banding. */
  getAppeal(applicationId: string, session: Session | null) {
    return apiFetch<AppealDetail>(`/pra-asesmen/assessment-appeals/${applicationId}`, session)
  },
  /** Simpan draf banding (asesi): 3 boolean + alasan opsional. */
  saveAppeal(applicationId: string, payload: SaveAppealPayload, session: Session | null) {
    return apiFetch<AppealDetail>(`/pra-asesmen/assessment-appeals/${applicationId}`, session, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },
  /** Ajukan banding (asesi): backend mewajibkan alasan sudah tersimpan. */
  submitAppeal(applicationId: string, session: Session | null) {
    return apiFetch<AppealDetail>(`/pra-asesmen/assessment-appeals/${applicationId}/submit`, session, {
      method: 'POST',
    })
  },
  getAgreement(applicationId: string, session: Session | null) {
    return apiFetch<AgreementDetail>(`/pra-asesmen/agreements/${applicationId}`, session)
  },
  /** Menerbitkan (idempoten) QR berpasangan FR.AK.01; dipanggil asesor saat buka step. */
  ensureAgreement(applicationId: string, session: Session | null) {
    return apiFetch<AgreementDetail>(`/pra-asesmen/agreements/${applicationId}/signatures`, session, {
      method: 'POST',
    })
  },
  saveAgreement(applicationId: string, payload: SaveAgreementPayload, session: Session | null) {
    return apiFetch<AgreementDetail>(`/pra-asesmen/agreements/${applicationId}`, session, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },
  getPlan(applicationId: string, session: Session | null) {
    return apiFetch<PlanDetail>(`/pra-asesmen/assessment-plans/${applicationId}`, session)
  },
  /** Menerbitkan (idempoten) QR berpasangan FR.MAPA.01; dipanggil asesor saat buka step. */
  ensurePlan(applicationId: string, session: Session | null) {
    return apiFetch<PlanDetail>(`/pra-asesmen/assessment-plans/${applicationId}/signatures`, session, {
      method: 'POST',
    })
  },
  signatureStatus(token: string, session: Session | null) {
    return apiFetch<SignatureStatusInfo>(
      `/pra-asesmen/signatures/status?token=${encodeURIComponent(token)}`,
      session,
    )
  },
  verifyAgreement(token: string, session: Session | null) {
    return apiFetch<AgreementDetail>(`/pra-asesmen/agreements/verify`, session, {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
  },
  verifyPlan(token: string, session: Session | null) {
    return apiFetch<PlanDetail>(`/pra-asesmen/assessment-plans/verify`, session, {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
  },
}

// --- Hooks ---

/**
 * Detail ceklis penyesuaian wajar (FR.AK.07): header + baris master Bagian A
 * beserta jawaban tiap baris untuk permohonan ini. Murni baca (GET).
 */
export function useAK07(applicationId: string, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.ak07(applicationId),
    queryFn: () => praStepService.getAK07(applicationId, session),
    enabled: Boolean(session) && Boolean(applicationId),
  })
}

/** Simpan draf FR.AK.07; hasil terbaru langsung menggantikan cache detail. */
export function useSaveAK07(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SaveAK07Payload) => praStepService.saveAK07(applicationId, payload, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.ak07(applicationId), data)
      toast.success('Draf AK.07 berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan draf AK.07', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/** Detail banding (FR.AK.04) — murni baca. */
export function useAppeal(applicationId: string, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.appeal(applicationId),
    queryFn: () => praStepService.getAppeal(applicationId, session),
    enabled: Boolean(session) && Boolean(applicationId),
  })
}

/** Simpan draf banding (3 boolean + alasan); hasil terbaru menggantikan cache detail. */
export function useSaveAppeal(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SaveAppealPayload) => praStepService.saveAppeal(applicationId, payload, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.appeal(applicationId), data)
      toast.success('Draf banding berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan draf banding', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/** Ajukan banding (asesi); hasil terbaru menggantikan cache detail. */
export function useSubmitAppeal(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => praStepService.submitAppeal(applicationId, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.appeal(applicationId), data)
      toast.success('Banding berhasil diajukan')
    },
    onError: (error) => {
      toast.error('Gagal mengajukan banding', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/**
 * Detail persetujuan asesmen (FR.AK.01). Bila `canPrepare` (asesor), permintaan
 * memakai aksi idempoten `POST .../signatures` sehingga membuka step menerbitkan
 * QR berpasangan tanpa menerbitkan ulang token yang masih aktif; selain itu GET
 * murni baca.
 */
export function useAgreement(applicationId: string, session: Session | null, canPrepare = false) {
  return useQuery({
    queryKey: praStepKeys.agreement(applicationId),
    queryFn: () =>
      canPrepare
        ? praStepService.ensureAgreement(applicationId, session)
        : praStepService.getAgreement(applicationId, session),
    enabled: Boolean(session) && Boolean(applicationId),
  })
}

export function useSaveAgreement(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SaveAgreementPayload) => praStepService.saveAgreement(applicationId, payload, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.agreement(applicationId), data)
      toast.success('Draf persetujuan asesmen berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan draf persetujuan asesmen', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/**
 * Detail rencana asesmen (FR.MAPA.01). Bila `canPrepare` (asesor), memakai aksi
 * idempoten `POST .../signatures`; selain itu GET murni baca.
 */
export function usePlan(applicationId: string, session: Session | null, canPrepare = false) {
  return useQuery({
    queryKey: praStepKeys.plan(applicationId),
    queryFn: () =>
      canPrepare
        ? praStepService.ensurePlan(applicationId, session)
        : praStepService.getPlan(applicationId, session),
    enabled: Boolean(session) && Boolean(applicationId),
  })
}
