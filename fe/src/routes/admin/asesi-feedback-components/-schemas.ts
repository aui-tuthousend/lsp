// Schema & aturan validasi form master Komponen Umpan Balik (FR.AK.03).
//
// Field mengikuti body POST/PATCH `/asesi-feedback-components`. `sort_order`
// disimpan sebagai string di form lalu dikonversi ke number saat membentuk payload.

import { z } from 'zod'

const SORT_ORDER_RE = /^\d+$/

const sortOrderField = z
  .string()
  .trim()
  .refine((value) => value === '' || SORT_ORDER_RE.test(value), 'Harus bilangan bulat ≥ 0')

export const feedbackComponentFormSchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(50, 'Maksimal 50 karakter'),
  component: z.string().trim().min(1, 'Pernyataan komponen wajib diisi'),
  sort_order: sortOrderField,
  is_active: z.boolean(),
})

export type FeedbackComponentFormValues = z.infer<typeof feedbackComponentFormSchema>

export type FormValidation<T> = { ok: true; data: T } | { ok: false; errors: Record<string, string> }

/** Ubah error zod menjadi map field -> pesan (pesan pertama per field). */
function toErrorMap(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const issue of issues) {
    const key = String(issue.path[0] ?? '')
    if (key && !(key in errors)) errors[key] = issue.message
  }
  return errors
}

export function validateFeedbackComponentForm(values: unknown): FormValidation<FeedbackComponentFormValues> {
  const result = feedbackComponentFormSchema.safeParse(values)
  return result.success ? { ok: true, data: result.data } : { ok: false, errors: toErrorMap(result.error.issues) }
}

/** Konversi sort_order string ke number (default 0). */
export function parseSortOrder(value: string): number {
  const trimmed = value.trim()
  return trimmed === '' ? 0 : Number.parseInt(trimmed, 10)
}
