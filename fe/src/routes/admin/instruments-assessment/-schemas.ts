// Schema & aturan validasi form master Instrumen Asesmen (IA).
//
// Field mengikuti body POST/PATCH `/instruments-assessment`.

import { z } from 'zod'

export const instrumentFormSchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(20, 'Maksimal 20 karakter'),
  name: z.string().trim().min(1, 'Nama wajib diisi'),
  is_active: z.boolean(),
})

export type InstrumentFormValues = z.infer<typeof instrumentFormSchema>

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

export function validateInstrumentForm(values: unknown): FormValidation<InstrumentFormValues> {
  const result = instrumentFormSchema.safeParse(values)
  return result.success ? { ok: true, data: result.data } : { ok: false, errors: toErrorMap(result.error.issues) }
}
