// Schema & aturan validasi form master staf.
//
// Role staf = semua role master kecuali asesi & asesor (diisi dinamis dari
// master data role). Email & password wajib saat create; saat edit password
// opsional (reset).

import { z } from 'zod'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^[0-9+\-\s()]{5,20}$/

/** Role yang tidak dikelola di halaman staf (punya alur/halaman sendiri). */
export const EXCLUDED_STAFF_ROLES = ['asesi', 'asesor'] as const

/** Apakah kode role termasuk staf (semua role kecuali asesi & asesor). */
export function isStaffRole(code: string): boolean {
  return code !== '' && !(EXCLUDED_STAFF_ROLES as readonly string[]).includes(code)
}

/** Opsi role staf yang disusun dari master data role. */
export type StaffRoleOption = { value: string; label: string }

export function staffRoleOptions(roles: { code: string; name: string }[]): StaffRoleOption[] {
  return roles.filter((role) => isStaffRole(role.code)).map((role) => ({ value: role.code, label: role.name }))
}

export function roleLabel(code: string, options: StaffRoleOption[]): string {
  return options.find((option) => option.value === code)?.label ?? code
}

const sharedFields = {
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(255, 'Maksimal 255 karakter'),
  role: z.string().refine(isStaffRole, 'Pilih role yang valid'),
  phone: z.string().trim().refine((value) => value === '' || PHONE_RE.test(value), 'Nomor telepon tidak valid (5-20 karakter)'),
  nomor_registrasi: z.string().trim().max(50, 'Maksimal 50 karakter'),
}

export const staffCreateSchema = z.object({
  ...sharedFields,
  email: z.string().trim().max(255, 'Maksimal 255 karakter').regex(EMAIL_RE, 'Format email tidak valid'),
  password: z.string().min(8, 'Minimal 8 karakter').max(72, 'Maksimal 72 karakter'),
})

export const staffEditSchema = z.object({
  ...sharedFields,
  email: z.string().trim(),
  password: z.string().refine((value) => value === '' || (value.length >= 8 && value.length <= 72), 'Password 8-72 karakter'),
})

export type StaffFormValues = {
  name: string
  email: string
  password: string
  role: string
  phone: string
  nomor_registrasi: string
}

export type StaffFormMode = 'create' | 'edit'

export type StaffFormValidation =
  | { ok: true; data: StaffFormValues }
  | { ok: false; errors: Record<string, string> }

/** Validasi form staf; mengembalikan data yang sudah dinormalisasi bila valid. */
export function validateStaffForm(values: StaffFormValues, mode: StaffFormMode): StaffFormValidation {
  const schema = mode === 'create' ? staffCreateSchema : staffEditSchema
  const result = schema.safeParse(values)
  if (result.success) return { ok: true, data: result.data as StaffFormValues }

  const errors: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? '')
    if (key && !(key in errors)) errors[key] = issue.message
  }
  return { ok: false, errors }
}
