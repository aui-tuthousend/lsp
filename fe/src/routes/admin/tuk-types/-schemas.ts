// Schema & aturan validasi form master Jenis TUK.
//
// Field mengikuti body POST/PATCH `/tuk-types`.

import { z } from 'zod'

export const tukTypeFormSchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(50, 'Maksimal 50 karakter'),
  label: z.string().trim().min(1, 'Label wajib diisi'),
  is_active: z.boolean(),
})

export type TukTypeFormValues = z.infer<typeof tukTypeFormSchema>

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

export function validateTukTypeForm(values: unknown): FormValidation<TukTypeFormValues> {
  const result = tukTypeFormSchema.safeParse(values)
  return result.success ? { ok: true, data: result.data } : { ok: false, errors: toErrorMap(result.error.issues) }
}
