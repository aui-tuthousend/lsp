import type { ReactNode } from 'react'
import { Field, type FieldProps } from '@/components/ui/field'

export type PraFieldProps = Omit<FieldProps, 'children'> & {
  /** Mode lihat: kontrol asli tetap tampil, tetapi dinonaktifkan. */
  readOnly: boolean
  children: ReactNode
}

/**
 * Field pra-asesmen: selalu menampilkan kontrol aslinya (input/select/dsb).
 * Saat read-only, kontrol dinonaktifkan lewat `<fieldset disabled>` sehingga
 * nilainya tetap terlihat — field yang kosong tampil sebagai field kosong,
 * bukan "—".
 */
export function PraField({ readOnly, children, ...field }: PraFieldProps) {
  return (
    <Field {...field}>
      {readOnly ? (
        <fieldset disabled className="m-0 min-w-0 border-0 p-0">
          {children}
        </fieldset>
      ) : (
        children
      )}
    </Field>
  )
}
