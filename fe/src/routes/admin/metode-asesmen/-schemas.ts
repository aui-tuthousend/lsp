// Schema & aturan validasi form master Metode Asesmen.
//
// Field mengikuti body POST/PATCH `/assessment-methods`.

import { z } from 'zod'

export const methodFormSchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(50, 'Maksimal 50 karakter'),
  name: z.string().trim().min(1, 'Nama wajib diisi'),
  is_active: z.boolean(),
  instrument_ids: z.array(z.string()),
})

export type MethodFormValues = z.infer<typeof methodFormSchema>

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

export function validateMethodForm(values: unknown): FormValidation<MethodFormValues> {
  const result = methodFormSchema.safeParse(values)
  return result.success ? { ok: true, data: result.data } : { ok: false, errors: toErrorMap(result.error.issues) }
}
