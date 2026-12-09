// Schema & aturan validasi form master Bagian A FR.AK.07.
//
// Field mengikuti body POST/PATCH `/reasonable-adjustment-masters`.

import { z } from 'zod'

export const masterOptionFormSchema = z.object({
  id: z.string().optional(),
  option: z.string().trim().min(1, 'Teks opsi wajib diisi'),
  is_active: z.boolean(),
})

export type MasterOptionFormValues = z.infer<typeof masterOptionFormSchema>

export const masterFormSchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(50, 'Maksimal 50 karakter'),
  characteristic: z.string().trim().min(1, 'Karakteristik wajib diisi'),
  is_active: z.boolean(),
  options: z.array(masterOptionFormSchema).max(50, 'Maksimal 50 opsi'),
})

export type MasterFormValues = z.infer<typeof masterFormSchema>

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

export function validateMasterForm(values: unknown): FormValidation<MasterFormValues> {
  const result = masterFormSchema.safeParse(values)
  return result.success ? { ok: true, data: result.data } : { ok: false, errors: toErrorMap(result.error.issues) }
}
