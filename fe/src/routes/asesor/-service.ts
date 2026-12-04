import type { Session } from '@/lib/auth/types'
import { apiFetch, type PagedResponse } from '@/lib/api'
import type { AssessmentDetail } from '../asesi/asesmen-mandiri/-types'
import type { ApplicationDetail } from '../asesi/permohonan/-types'
import type { AssignmentItem, ListAssignmentsParams, ReviewAssessmentBody, ReviewAssessmentResult, SaveAsesorVerdictsBody } from './-types'

const APL01 = '/apl01'
const APL02 = '/apl02'

function queryString(params: ListAssignmentsParams): string {
  const search = new URLSearchParams()
  if (params.page) search.set('page', String(params.page))
  if (params.limit) search.set('limit', String(params.limit))
  if (params.status) search.set('status', params.status)
  if (params.assessment_status) search.set('assessment_status', params.assessment_status)
  if (params.is_recommended !== undefined) search.set('is_recommended', String(params.is_recommended))
  const value = search.toString()
  return value ? `?${value}` : ''
}

/**
 * Akses data untuk laman asesor: daftar penugasan (menunggu tindakan / sudah
 * diterima), keputusan asesor (terima / ajukan ke asesor lain), dan penilaian
 * per unit kompetensi.
 */
export const asesorService = {
  /** Daftar penugasan milik asesor yang login (paged), difilter status. */
  listAssignments(params: ListAssignmentsParams, session: Session | null) {
    return apiFetch<PagedResponse<AssignmentItem>>(`${APL02}/assigned${queryString(params)}`, session)
  },

  /** Terima penugasan. */
  acceptAssignment(assignmentId: string, session: Session | null) {
    return apiFetch<ApplicationDetail>(`${APL01}/assignments/${assignmentId}/accept`, session, {
      method: 'POST',
    })
  },

  /** Tolak penugasan (ajukan ke asesor lain) dengan alasan opsional. */
  rejectAssignment(assignmentId: string, note: string | undefined, session: Session | null) {
    return apiFetch<ApplicationDetail>(`${APL01}/assignments/${assignmentId}/reject`, session, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })
  },

  /** Simpan penilaian asesor per unit kompetensi (kesesuaian dengan dokumen). */
  saveAsesorVerdicts(assessmentId: string, body: SaveAsesorVerdictsBody, session: Session | null) {
    return apiFetch<AssessmentDetail>(`${APL02}/${assessmentId}/asesor-units`, session, {
      method: 'PUT',
      body: JSON.stringify(body),
    })
  },

  /** Keputusan akhir asesor (Setuju/Tolak) beserta zoom & catatan. */
  reviewAssessment(assessmentId: string, body: ReviewAssessmentBody, session: Session | null) {
    return apiFetch<ReviewAssessmentResult>(`${APL02}/${assessmentId}/review`, session, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  },

  /** Perbarui link zoom pra-asesmen (tanggal tidak diubah). */
  updateZoom(assessmentId: string, zoomLink: string, session: Session | null) {
    return apiFetch<AssessmentDetail>(`${APL02}/${assessmentId}/zoom`, session, {
      method: 'PUT',
      body: JSON.stringify({ zoom_link: zoomLink }),
    })
  },
}
