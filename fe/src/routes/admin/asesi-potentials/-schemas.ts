// Schema & aturan validasi form master Potensi Asesi.
//
// Field mengikuti body POST/PATCH `/asesi-potentials`.

import { z } from 'zod'

export const potentialFormSchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(50, 'Maksimal 50 karakter'),
  label: z.string().trim().min(1, 'Label wajib diisi'),
  is_active: z.boolean(),
  instrument_ids: z.array(z.string()).max(50, 'Maksimal 50 instrumen'),
})

export type PotentialFormValues = z.infer<typeof potentialFormSchema>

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

export function validatePotentialForm(values: unknown): FormValidation<PotentialFormValues> {
  const result = potentialFormSchema.safeParse(values)
  return result.success ? { ok: true, data: result.data } : { ok: false, errors: toErrorMap(result.error.issues) }
}
