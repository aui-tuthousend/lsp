import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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

// --- Query keys ---

export const praStepKeys = {
  agreement: (applicationId: string) => ['pra-asesmen', 'agreement', applicationId] as const,
  plan: (applicationId: string) => ['pra-asesmen', 'plan', applicationId] as const,
}

// --- Service ---

export const praStepService = {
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
    onSuccess: (data) => queryClient.setQueryData(praStepKeys.agreement(applicationId), data),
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
