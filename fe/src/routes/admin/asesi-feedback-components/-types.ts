// Tipe untuk master Komponen Umpan Balik Asesi / FR.AK.03
// (/admin/asesi-feedback-components).
//
// Field mengikuti DTO backend modul praasesmen (`FeedbackComponentDTO`) dan body
// POST/PATCH `/asesi-feedback-components`.

/** Master komponen baku umpan balik asesi (10 item tetap). */
export type FeedbackComponent = {
  id: string
  code: string
  component: string
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

/** Body pembuatan master komponen (POST /asesi-feedback-components). */
export type CreateFeedbackComponentBody = {
  code: string
  component: string
  sort_order?: number
  is_active?: boolean
}

/** Body update parsial (PATCH /asesi-feedback-components/{id}). */
export type UpdateFeedbackComponentBody = Partial<CreateFeedbackComponentBody>

export type ListFeedbackComponentParams = {
  page?: number
  limit?: number
  /** false = tampilkan juga master non-aktif (default backend true). */
  active_only?: boolean
}
