import type { ReactNode } from 'react'
import { Field, type FieldProps } from '@/components/ui/field'

export type PraFieldProps = Omit<FieldProps, 'children'> & {
  /** Mode lihat: tampilkan teks, bukan kontrol form. */
  readOnly: boolean
  /** Nilai tampilan saat read-only. */
  value?: ReactNode
  children: ReactNode
}

/** Field pra-asesmen: teks saat read-only, kontrol form saat editable. */
export function PraField({ readOnly, value, children, ...field }: PraFieldProps) {
  return <Field {...field}>{readOnly ? <p className="text-sm text-slate-900">{value ?? '—'}</p> : children}</Field>
}
