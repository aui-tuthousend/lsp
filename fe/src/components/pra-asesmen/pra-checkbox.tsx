import { Checkbox, type CheckboxProps } from '@/components/ui/checkbox'

export type PraCheckboxProps = Omit<CheckboxProps, 'disabled'> & {
  /** Mode lihat: checkbox asli tetap tampil, tetapi dinonaktifkan. */
  readOnly: boolean
}

/** Checkbox pra-asesmen: interaktif saat editable, dinonaktifkan saat read-only. */
export function PraCheckbox({ readOnly, checked, label, ...props }: PraCheckboxProps) {
  return <Checkbox checked={checked} label={label} disabled={readOnly} {...props} />
}
