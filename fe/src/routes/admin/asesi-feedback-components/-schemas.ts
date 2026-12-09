// Schema & aturan validasi form master Komponen Umpan Balik (FR.AK.03).
//
// Field mengikuti body POST/PATCH `/asesi-feedback-components`.

import { z } from 'zod'

export const feedbackComponentFormSchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(50, 'Maksimal 50 karakter'),
  component: z.string().trim().min(1, 'Pernyataan komponen wajib diisi'),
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
