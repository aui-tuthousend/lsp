import { CheckCircle2, Circle } from 'lucide-react'
import { Checkbox, type CheckboxProps } from '@/components/ui/checkbox'

export type PraCheckboxProps = Omit<CheckboxProps, 'disabled'> & {
  /** Mode lihat: tampilkan status sebagai teks (bukan kontrol). */
  readOnly: boolean
}

/** Checkbox pra-asesmen: interaktif saat editable, status teks saat read-only. */
export function PraCheckbox({ readOnly, checked, label, ...props }: PraCheckboxProps) {
  if (readOnly) {
    return (
      <span className="inline-flex items-start gap-2 text-sm">
        {checked ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        ) : (
          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
        )}
        <span className={checked ? 'text-slate-700' : 'text-slate-400'}>{label}</span>
      </span>
    )
  }
  return <Checkbox checked={checked} label={label} {...props} />
}
