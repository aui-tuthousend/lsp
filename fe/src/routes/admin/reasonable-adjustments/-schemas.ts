// Schema & aturan validasi form master Bagian A FR.AK.07.
//
// Field mengikuti body POST/PATCH `/reasonable-adjustment-masters`. `sort_order`
// disimpan sebagai string di form lalu dikonversi ke number saat membentuk payload.

import { z } from 'zod'

const SORT_ORDER_RE = /^\d+$/

const sortOrderField = z
  .string()
  .trim()
  .refine((value) => value === '' || SORT_ORDER_RE.test(value), 'Harus bilangan bulat ≥ 0')

export const masterOptionFormSchema = z.object({
  id: z.string().optional(),
  option: z.string().trim().min(1, 'Teks opsi wajib diisi'),
  sort_order: sortOrderField,
  is_active: z.boolean(),
})

export type MasterOptionFormValues = z.infer<typeof masterOptionFormSchema>

export const masterFormSchema = z.object({
  code: z.string().trim().min(1, 'Kode wajib diisi').max(50, 'Maksimal 50 karakter'),
  characteristic: z.string().trim().min(1, 'Karakteristik wajib diisi'),
  sort_order: sortOrderField,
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

/** Konversi sort_order string ke number (default 0). */
export function parseSortOrder(value: string): number {
  const trimmed = value.trim()
  return trimmed === '' ? 0 : Number.parseInt(trimmed, 10)
}
