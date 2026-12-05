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
  available_instruments: Instrument[]
  locked: boolean
  signatures: StepSignatures
}

export type Instrument = {
  id: string
  code: string
  name: string
  sort_order: number
  is_active: boolean
}

/** Body simpan draf rencana asesmen (PUT /pra-asesmen/assessment-plans/{id}). */
export type SavePlanPayload = {
  note?: string
  units: {
    competency_unit_id: string
    evidence_method: string
    instrument_id?: string
    evidence?: string
  }[]
}

// --- FR.MAPA.02 (Peta Instrumen Asesmen) ---

export type ApplicationInstrumentEntry = {
  id: string
  instrument_id: string
  instrument_code: string
  instrument_name: string
  competency_unit_id: string
  unit_code: string
  unit_title: string
  competency_unit_criteria_id?: string
  criteria_content?: string
  sort_order: number
}

export type ApplicationInstrumentDetail = {
  application: ApplicationInfo
  entries: ApplicationInstrumentEntry[]
  available_instruments: Instrument[]
  units: PlanSchemaUnit[]
}

/** Body simpan peta instrumen (PUT /pra-asesmen/application-instruments/{id}). */
export type SaveApplicationInstrumentsPayload = {
  entries: {
    instrument_id: string
    competency_unit_id: string
    competency_unit_criteria_id?: string
  }[]
}

// --- Potensi Asesi pada permohonan (dipilih asesor, bagian step MAPA) ---

/** Master potensi asesi beserta id instrumen (IA) terkait. */
export type AsesiPotential = {
  id: string
  code: string
  label: string
  sort_order: number
  is_active: boolean
  instrument_ids: string[]
  created_at: string
  updated_at: string
}

export type ApplicationPotentialsDetail = {
  application: ApplicationInfo
  selected_potential_ids: string[]
  available_potentials: AsesiPotential[]
}

/** Body simpan pilihan potensi asesi (PUT /pra-asesmen/asesi-potentials/{id}). */
export type SaveApplicationPotentialsPayload = {
  potential_ids: string[]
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
  applicationInstruments: (applicationId: string) =>
    ['pra-asesmen', 'application-instruments', applicationId] as const,
  applicationPotentials: (applicationId: string) =>
    ['pra-asesmen', 'application-potentials', applicationId] as const,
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
  /** Simpan draf rencana asesmen (FR.MAPA.01): header + baris unit. */
  savePlan(applicationId: string, payload: SavePlanPayload, session: Session | null) {
    return apiFetch<PlanDetail>(`/pra-asesmen/assessment-plans/${applicationId}`, session, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },
  /** Ajukan rencana asesmen (FR.MAPA.01). */
  submitPlan(applicationId: string, session: Session | null) {
    return apiFetch<PlanDetail>(`/pra-asesmen/assessment-plans/${applicationId}/submit`, session, {
      method: 'POST',
    })
  },
  /** Detail peta instrumen (FR.MAPA.02): baris + master instrumen + unit skema. */
  getApplicationInstruments(applicationId: string, session: Session | null) {
    return apiFetch<ApplicationInstrumentDetail>(`/pra-asesmen/application-instruments/${applicationId}`, session)
  },
  /** Simpan peta instrumen (FR.MAPA.02), set-semantik (mengganti seluruh baris). */
  saveApplicationInstruments(
    applicationId: string,
    payload: SaveApplicationInstrumentsPayload,
    session: Session | null,
  ) {
    return apiFetch<ApplicationInstrumentDetail>(`/pra-asesmen/application-instruments/${applicationId}`, session, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },
  /** Potensi asesi terpilih pada permohonan + master aktif untuk dipilih. */
  getApplicationPotentials(applicationId: string, session: Session | null) {
    return apiFetch<ApplicationPotentialsDetail>(`/pra-asesmen/asesi-potentials/${applicationId}`, session)
  },
  /** Simpan pilihan potensi asesi pada permohonan (asesor), set-semantik. */
  saveApplicationPotentials(
    applicationId: string,
    payload: SaveApplicationPotentialsPayload,
    session: Session | null,
  ) {
    return apiFetch<ApplicationPotentialsDetail>(`/pra-asesmen/asesi-potentials/${applicationId}`, session, {
      method: 'PUT',
      body: JSON.stringify(payload),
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

/** Simpan draf FR.MAPA.01; hasil terbaru menggantikan cache detail. */
export function useSavePlan(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SavePlanPayload) => praStepService.savePlan(applicationId, payload, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.plan(applicationId), data)
      toast.success('Draf rencana asesmen berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan draf rencana asesmen', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/** Detail peta instrumen (FR.MAPA.02) — murni baca. */
export function useApplicationInstruments(applicationId: string, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.applicationInstruments(applicationId),
    queryFn: () => praStepService.getApplicationInstruments(applicationId, session),
    enabled: Boolean(session) && Boolean(applicationId),
  })
}

/** Simpan peta instrumen (FR.MAPA.02); hasil terbaru menggantikan cache detail. */
export function useSaveApplicationInstruments(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SaveApplicationInstrumentsPayload) =>
      praStepService.saveApplicationInstruments(applicationId, payload, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.applicationInstruments(applicationId), data)
      toast.success('Draf peta instrumen berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan draf peta instrumen', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/** Potensi asesi terpilih + master untuk dipilih (bagian step MAPA) — murni baca. */
export function useApplicationPotentials(applicationId: string, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.applicationPotentials(applicationId),
    queryFn: () => praStepService.getApplicationPotentials(applicationId, session),
    enabled: Boolean(session) && Boolean(applicationId),
  })
}

/** Simpan pilihan potensi asesi (asesor); hasil terbaru menggantikan cache detail. */
export function useSaveApplicationPotentials(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SaveApplicationPotentialsPayload) =>
      praStepService.saveApplicationPotentials(applicationId, payload, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.applicationPotentials(applicationId), data)
      toast.success('Pilihan potensi asesi berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan pilihan potensi asesi', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}
