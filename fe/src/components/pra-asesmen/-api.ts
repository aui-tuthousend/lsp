import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { FormStatus } from '@/lib/pra-asesmen'

// --- Tipe (mengikuti DTO backend pra-asesmen) ---

export type ApplicationInfo = {
  certification_schema_id: string
  schema_name: string
  schema_code: string
  asesi_name: string
  data_created_at: string
  /** Tanggal pengajuan permohonan (YYYY-MM-DD); kosong bila belum diajukan. */
  submitted_at?: string
}

/** Status tanda tangan QR berpasangan satu step. Token mentah hanya ada saat baru dibuat. */
export type StepSignatures = {
  asesi_scanned: boolean
  asesor_scanned: boolean
  asesi_token?: string
  asesor_token?: string
}

/**
 * Status ttd QR satu step untuk dokumen export (kedua peran, tanpa masking).
 * Bentuknya identik dengan {@link StepSignatures}; dibuat alias agar maksud
 * endpoint export tetap eksplisit tanpa menduplikasi definisi tipe.
 */
export type ExportSignature = StepSignatures

/** Peta entity step -> status ttd QR (kedua peran) untuk dokumen export. */
export type ExportSignatures = Record<string, ExportSignature>

export type AgreementForm = {
  id: string
  code: string
  method_ids: string[]
  implementation_date?: string
  implementation_time?: string
  statements: boolean[]
  status: FormStatus
  submitted_at?: string
  processed_at?: string
  created_at: string
  updated_at: string
}

/** Rujukan metode asesmen (id + snapshot kode/nama) pada FR.AK.01. */
export type AgreementMethodRef = {
  id: string
  code: string
  name: string
}

export type AgreementDetail = {
  application: ApplicationInfo
  form?: AgreementForm
  /**
   * Bukti (metode) "yang akan dikumpulkan" (read-only). Bila form sudah
   * tersimpan, nilainya diambil dari snapshot record sehingga history tidak ikut
   * berubah ketika master/pemetaan diubah.
   */
  derived_methods: AgreementMethodRef[]
  available_methods: AssessmentMethod[]
  locked: boolean
  signatures: StepSignatures
  /**
   * Jadwal zoom pra-asesmen (read-only, sumber tunggal di pre_assessments),
   * dijadwalkan Admin LSP setelah APL-02 disetujui.
   */
  zoom?: { link: string | null; date: string | null; time: string | null } | null
}

export type SaveAgreementPayload = {
  implementation_date?: string
  implementation_time?: string
  statements?: boolean[]
}

export type PlanUnit = {
  id: string
  competency_unit_id: string
  unit_code: string
  unit_title: string
  assessment_method_id: string
  method_code: string
  method_name: string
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
  available_methods: AssessmentMethod[]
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

/** Master metode asesmen beserta id instrumen (IA) terkait. */
export type AssessmentMethod = {
  id: string
  code: string
  name: string
  sort_order: number
  is_active: boolean
  instrument_ids: string[]
  created_at: string
  updated_at: string
}

/** Body simpan draf rencana asesmen (PUT /pra-asesmen/assessment-plans/{id}). */
export type SavePlanPayload = {
  note?: string
  units: {
    competency_unit_id: string
    assessment_method_id: string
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

/** Master potensi asesi. */
export type AsesiPotential = {
  id: string
  code: string
  label: string
  sort_order: number
  is_active: boolean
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

// --- Master MUK (Materi Uji Kompetensi) ---

/** MUK yang sedang aktif (maksimal satu); `code` kosong bila belum ada. */
export type ActiveMUK = {
  code: string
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
  /** Jawaban Bagian B (2 pertanyaan Ya/Tidak). */
  answers?: boolean[]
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

// --- FR.AK.02 (Rekaman Asesmen) ---

/** Satu baris rekaman: unit kompetensi + metode bukti terpilih (ID master). */
export type RecordUnit = {
  competency_unit_id: string
  unit_code: string
  unit_title: string
  methods: string[]
}

export type RecordForm = {
  id: string
  is_recommended?: boolean
  follow_up?: string
  comment?: string
  status: FormStatus
  submitted_at?: string
  processed_at?: string
  created_at: string
  updated_at: string
}

export type RecordDetail = {
  application: ApplicationInfo
  /** Form kosong bila rekaman belum dibuat. */
  form?: RecordForm
  units: RecordUnit[]
  available_methods: AssessmentMethod[]
  locked: boolean
  signatures: StepSignatures
}

/** Body simpan draf rekaman asesmen (PUT /pra-asesmen/assessment-records/{id}). */
export type SaveRecordPayload = {
  is_recommended?: boolean
  follow_up?: string
  comment?: string
  units: { competency_unit_id: string; methods: string[] }[]
}

/** Status siklus rekaman AK.02 (tanpa tahap validasi). */
export type RecordStatus = 'DRAFT' | 'ACCEPTED' | 'REJECTED'

/** Satu baris daftar rekaman AK.02 (satu permohonan). `status` kosong = belum diisi. */
export type RecordListItem = {
  application_id: string
  is_recommended?: boolean
  status: RecordStatus | ''
  asesi_name?: string
  schema_name?: string
  schema_code?: string
  submitted_at?: string
  created_at: string
  updated_at: string
}

/** Parameter daftar rekaman AK.02 (GET /pra-asesmen/assessment-records). */
export type ListRecordsParams = {
  page?: number
  limit?: number
  status?: RecordStatus
}

// --- FR.AK.03 (Umpan Balik Asesi) ---

/** Komponen baku umpan balik (master) yang menempel pada baris form. */
export type FeedbackComponentRef = {
  id: string
  code: string
  component: string
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export type FeedbackAnswer = {
  id: string
  component_id: string
  result?: boolean
  note?: string
}

export type FeedbackRow = {
  component: FeedbackComponentRef
  answer?: FeedbackAnswer
}

export type FeedbackForm = {
  id: string
  other_notes?: string
  status: 'DRAFT' | 'SUBMITTED'
  submitted_at?: string
  created_at: string
  updated_at: string
}

export type FeedbackDetail = {
  application: ApplicationInfo
  /** Form kosong bila asesi belum pernah menyimpan draf. */
  form?: FeedbackForm
  rows: FeedbackRow[]
  locked: boolean
  signatures: StepSignatures
}

/** Body simpan draf umpan balik (PUT /pra-asesmen/asesi-feedbacks/{id}). */
export type SaveFeedbackPayload = {
  other_notes?: string
  rows: { component_id: string; result?: boolean; note?: string }[]
}

/** Hasil pengajuan umpan balik: detail + token QR mentah (hanya muncul sekali). */
export type FeedbackSubmitResult = {
  form: FeedbackDetail
  verify_token: string
}

/** Status siklus umpan balik asesi (FR.AK.03). */
export type FeedbackStatus = 'DRAFT' | 'SUBMITTED'

/** Satu baris daftar umpan balik asesi (satu permohonan). */
export type FeedbackListItem = {
  application_id: string
  status: FeedbackStatus
  asesi_name?: string
  schema_name?: string
  schema_code?: string
  submitted_at?: string
  created_at: string
  updated_at: string
}

/** Parameter daftar umpan balik (GET /pra-asesmen/asesi-feedbacks). */
export type ListFeedbacksParams = {
  page?: number
  limit?: number
  status?: FeedbackStatus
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
  record: (applicationId: string) => ['pra-asesmen', 'record', applicationId] as const,
  records: (params: ListRecordsParams = {}) => ['pra-asesmen', 'records', params] as const,
  feedback: (applicationId: string) => ['pra-asesmen', 'feedback', applicationId] as const,
  feedbacks: (params: ListFeedbacksParams = {}) => ['pra-asesmen', 'feedbacks', params] as const,
  exportSignatures: (applicationId: string) =>
    ['pra-asesmen', 'export-signatures', applicationId] as const,
  activeMUK: () => ['pra-asesmen', 'active-muk'] as const,
}

// --- Service ---

export const praStepService = {
  /** Detail FR.AK.07 (murni baca): header + baris master beserta jawaban asesi. */
  getAK07(applicationId: string, session: Session | null) {
    return apiFetch<AK07Detail>(`/pra-asesmen/reasonable-adjustments/${applicationId}`, session)
  },
  /** Mengajukan draf FR.AK.07 (asesor) & menerbitkan QR asesor. */
  submitAK07(applicationId: string, session: Session | null) {
    return apiFetch<AK07Detail>(`/pra-asesmen/reasonable-adjustments/${applicationId}/submit`, session, {
      method: 'POST',
    })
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
  /** Mengajukan draf FR.AK.01 (asesor) & menerbitkan QR asesor. */
  submitAgreement(applicationId: string, session: Session | null) {
    return apiFetch<AgreementDetail>(`/pra-asesmen/agreements/${applicationId}/submit`, session, {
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
  /** Mengajukan draf FR.MAPA.01 (asesor) & menerbitkan QR asesor. */
  submitPlan(applicationId: string, session: Session | null) {
    return apiFetch<PlanDetail>(`/pra-asesmen/assessment-plans/${applicationId}/submit`, session, {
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
  /** Daftar rekaman asesmen (FR.AK.02) sesuai peran pemanggil (paged). */
  listRecords(params: ListRecordsParams, session: Session | null) {
    const search = new URLSearchParams()
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    if (params.status) search.set('status', params.status)
    const qs = search.toString()
    return apiFetch<PagedResponse<RecordListItem>>(`/pra-asesmen/assessment-records${qs ? `?${qs}` : ''}`, session)
  },
  /** Detail rekaman asesmen (FR.AK.02): header + unit + metode bukti + status QR. */
  getRecord(applicationId: string, session: Session | null) {
    return apiFetch<RecordDetail>(`/pra-asesmen/assessment-records/${applicationId}`, session)
  },
  /** Mengajukan draf FR.AK.02 (asesor) & menerbitkan QR asesor. */
  submitRecord(applicationId: string, session: Session | null) {
    return apiFetch<RecordDetail>(`/pra-asesmen/assessment-records/${applicationId}/submit`, session, {
      method: 'POST',
    })
  },
  /** Simpan draf rekaman asesmen (asesor): header + bukti per unit. */
  saveRecord(applicationId: string, payload: SaveRecordPayload, session: Session | null) {
    return apiFetch<RecordDetail>(`/pra-asesmen/assessment-records/${applicationId}`, session, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },
  verifyRecord(token: string, session: Session | null) {
    return apiFetch<RecordDetail>(`/pra-asesmen/assessment-records/verify`, session, {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
  },
  /** Daftar umpan balik asesi (FR.AK.03) sesuai peran pemanggil (paged). */
  listFeedbacks(params: ListFeedbacksParams, session: Session | null) {
    const search = new URLSearchParams()
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    if (params.status) search.set('status', params.status)
    const qs = search.toString()
    return apiFetch<PagedResponse<FeedbackListItem>>(`/pra-asesmen/asesi-feedbacks${qs ? `?${qs}` : ''}`, session)
  },
  /** Detail umpan balik asesi (FR.AK.03): komponen baku + jawaban + status QR. */
  getFeedback(applicationId: string, session: Session | null) {
    return apiFetch<FeedbackDetail>(`/pra-asesmen/asesi-feedbacks/${applicationId}`, session)
  },
  /** Simpan draf umpan balik (asesi): catatan umum + jawaban per komponen. */
  saveFeedback(applicationId: string, payload: SaveFeedbackPayload, session: Session | null) {
    return apiFetch<FeedbackDetail>(`/pra-asesmen/asesi-feedbacks/${applicationId}`, session, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },
  /** Ajukan umpan balik (asesi): menerbitkan token QR asesi. */
  submitFeedback(applicationId: string, session: Session | null) {
    return apiFetch<FeedbackSubmitResult>(`/pra-asesmen/asesi-feedbacks/${applicationId}/submit`, session, {
      method: 'POST',
    })
  },
  verifyFeedback(token: string, session: Session | null) {
    return apiFetch<FeedbackDetail>(`/pra-asesmen/asesi-feedbacks/verify`, session, {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
  },
  /** Status ttd QR (kedua peran, tanpa masking) tiap step pra-asesmen untuk export dokumen. */
  getExportSignatures(applicationId: string, session: Session | null) {
    return apiFetch<ExportSignatures>(`/pra-asesmen/export-signatures/${applicationId}`, session)
  },
  /** MUK (Materi Uji Kompetensi) yang sedang aktif untuk footer dokumen export. */
  getActiveMUK(session: Session | null) {
    return apiFetch<ActiveMUK>('/pra-asesmen/active-muk', session)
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
  verifyAK07(token: string, session: Session | null) {
    return apiFetch<AK07Detail>(`/pra-asesmen/reasonable-adjustments/verify`, session, {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
  },
}

// --- Hooks ---

/** Detail ceklis penyesuaian wajar (FR.AK.07) — murni baca. */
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

/** Ajukan FR.AK.07 (asesor); form terkunci & QR asesor terbit. */
export function useSubmitAK07(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => praStepService.submitAK07(applicationId, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.ak07(applicationId), data)
      toast.success('FR.AK.07 diajukan — tanda tangani via QR')
    },
    onError: (error) => {
      toast.error('Gagal mengajukan FR.AK.07', {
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

/** Detail persetujuan asesmen (FR.AK.01) — murni baca. */
export function useAgreement(applicationId: string, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.agreement(applicationId),
    queryFn: () => praStepService.getAgreement(applicationId, session),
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

/** Ajukan FR.AK.01 (asesor); form terkunci & QR asesor terbit. */
export function useSubmitAgreement(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => praStepService.submitAgreement(applicationId, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.agreement(applicationId), data)
      toast.success('FR.AK.01 diajukan — tanda tangani via QR')
    },
    onError: (error) => {
      toast.error('Gagal mengajukan FR.AK.01', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/** Detail rencana asesmen (FR.MAPA.01) — murni baca. */
export function usePlan(applicationId: string, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.plan(applicationId),
    queryFn: () => praStepService.getPlan(applicationId, session),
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

/** Ajukan FR.MAPA.01 (asesor); form terkunci & QR asesor terbit. */
export function useSubmitPlan(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => praStepService.submitPlan(applicationId, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.plan(applicationId), data)
      toast.success('FR.MAPA.01 diajukan — tanda tangani via QR')
    },
    onError: (error) => {
      toast.error('Gagal mengajukan FR.MAPA.01', {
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
      // Potensi asesi terpilih menentukan turunan bukti/metode pada FR.AK.01
      // ("Bukti yang akan dikumpulkan") dan FR.MAPA.01 — segarkan agar ikut
      // berubah segera setelah potensi diganti, bukan menunggu reload.
      queryClient.invalidateQueries({ queryKey: praStepKeys.agreement(applicationId) })
      queryClient.invalidateQueries({ queryKey: praStepKeys.plan(applicationId) })
      toast.success('Pilihan potensi asesi berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan pilihan potensi asesi', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/** Daftar rekaman asesmen (FR.AK.02) sesuai peran pemanggil (paged). */
export function useRecords(params: ListRecordsParams, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.records(params),
    queryFn: () => praStepService.listRecords(params, session),
    enabled: Boolean(session),
  })
}

/** Detail rekaman asesmen (FR.AK.02): header + unit + metode bukti + status QR. */
export function useRecord(applicationId: string, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.record(applicationId),
    queryFn: () => praStepService.getRecord(applicationId, session),
    enabled: Boolean(session) && Boolean(applicationId),
  })
}

/** Simpan draf FR.AK.02; hasil terbaru menggantikan cache detail. */
export function useSaveRecord(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SaveRecordPayload) => praStepService.saveRecord(applicationId, payload, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.record(applicationId), data)
      toast.success('Draf rekaman asesmen berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan draf rekaman asesmen', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/** Ajukan FR.AK.02 (asesor); form terkunci & QR asesor terbit. */
export function useSubmitRecord(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => praStepService.submitRecord(applicationId, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.record(applicationId), data)
      toast.success('FR.AK.02 diajukan — tanda tangani via QR')
    },
    onError: (error) => {
      toast.error('Gagal mengajukan FR.AK.02', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/** Daftar umpan balik asesi (FR.AK.03) sesuai peran pemanggil (paged). */
export function useFeedbacks(params: ListFeedbacksParams, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.feedbacks(params),
    queryFn: () => praStepService.listFeedbacks(params, session),
    enabled: Boolean(session),
  })
}

/** Detail umpan balik asesi (FR.AK.03) — murni baca. */
export function useFeedback(applicationId: string, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.feedback(applicationId),
    queryFn: () => praStepService.getFeedback(applicationId, session),
    enabled: Boolean(session) && Boolean(applicationId),
  })
}

/** Simpan draf umpan balik (asesi); hasil terbaru menggantikan cache detail. */
export function useSaveFeedback(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SaveFeedbackPayload) => praStepService.saveFeedback(applicationId, payload, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.feedback(applicationId), data)
      toast.success('Draf umpan balik berhasil disimpan')
    },
    onError: (error) => {
      toast.error('Gagal menyimpan draf umpan balik', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/** Ajukan umpan balik (asesi); hasil terbaru menggantikan cache detail. */
export function useSubmitFeedback(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => praStepService.submitFeedback(applicationId, session),
    onSuccess: (result) => {
      queryClient.setQueryData(praStepKeys.feedback(applicationId), result.form)
      toast.success('Umpan balik berhasil diajukan')
    },
    onError: (error) => {
      toast.error('Gagal mengajukan umpan balik', {
        description: error instanceof Error ? error.message : 'Silakan coba lagi',
      })
    },
  })
}

/**
 * Status ttd QR (kedua peran, tanpa masking) tiap step pra-asesmen — murni baca,
 * khusus untuk membangun footer ttd pada dokumen export.
 */
export function useExportSignatures(applicationId: string, session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.exportSignatures(applicationId),
    queryFn: () => praStepService.getExportSignatures(applicationId, session),
    enabled: Boolean(session) && Boolean(applicationId),
  })
}

/** MUK aktif (tunggal, jarang berubah) untuk footer dokumen export. */
export function useActiveMUK(session: Session | null) {
  return useQuery({
    queryKey: praStepKeys.activeMUK(),
    queryFn: () => praStepService.getActiveMUK(session),
    enabled: Boolean(session),
  })
}

// --- Verifikasi QR asesor di tempat (tanpa membuka laman baru) ---

function verifyErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Silakan coba lagi'
}

/** Verifikasi QR tanda tangan asesor FR.AK.01 di tempat; cache detail diperbarui. */
export function useVerifyAgreement(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => praStepService.verifyAgreement(token, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.agreement(applicationId), data)
      toast.success('Tanda tangan asesor terverifikasi')
    },
    onError: (error) => {
      toast.error('Gagal memverifikasi tanda tangan', { description: verifyErrorMessage(error) })
    },
  })
}

/** Verifikasi QR tanda tangan asesor FR.MAPA.01 di tempat; cache detail diperbarui. */
export function useVerifyPlan(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => praStepService.verifyPlan(token, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.plan(applicationId), data)
      toast.success('Tanda tangan asesor terverifikasi')
    },
    onError: (error) => {
      toast.error('Gagal memverifikasi tanda tangan', { description: verifyErrorMessage(error) })
    },
  })
}

/** Verifikasi QR tanda tangan asesor FR.AK.02 di tempat; cache detail diperbarui. */
export function useVerifyRecord(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => praStepService.verifyRecord(token, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.record(applicationId), data)
      toast.success('Tanda tangan asesor terverifikasi')
    },
    onError: (error) => {
      toast.error('Gagal memverifikasi tanda tangan', { description: verifyErrorMessage(error) })
    },
  })
}

/** Verifikasi QR tanda tangan asesor FR.AK.07 di tempat; cache detail diperbarui. */
export function useVerifyAK07(applicationId: string, session: Session | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => praStepService.verifyAK07(token, session),
    onSuccess: (data) => {
      queryClient.setQueryData(praStepKeys.ak07(applicationId), data)
      toast.success('Tanda tangan asesor terverifikasi')
    },
    onError: (error) => {
      toast.error('Gagal memverifikasi tanda tangan', { description: verifyErrorMessage(error) })
    },
  })
}
