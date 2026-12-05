// Schema & aturan validasi form master Potensi Asesi.
//
// Field mengikuti body POST/PATCH `/asesi-potentials`. `sort_order` disimpan
// sebagai string di form lalu dikonversi ke number saat membentuk payload.

import { z } from 'zod'

const SORT_ORDER_RE = /^\d+$/

const sortOrderField = z
  .string()
  .trim()
  .refine((value) => value === '' || SORT_ORDER_RE.test(value), 'Harus bilangan bulat ≥ 0')

export const potentialFormSchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(50, 'Maksimal 50 karakter'),
  label: z.string().trim().min(1, 'Label wajib diisi'),
  sort_order: sortOrderField,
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

/** Konversi sort_order string ke number (default 0). */
export function parseSortOrder(value: string): number {
  const trimmed = value.trim()
  return trimmed === '' ? 0 : Number.parseInt(trimmed, 10)
}
