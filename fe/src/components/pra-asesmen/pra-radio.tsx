import * as React from 'react'
import { cn } from '@/lib/utils'

export type PraRadioProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'disabled'> & {
  /** Mode lihat: radio asli tetap tampil, tetapi dinonaktifkan. */
  readOnly: boolean
  label?: React.ReactNode
}

/**
 * Radio pra-asesmen untuk pilihan tunggal: interaktif saat editable,
 * dinonaktifkan saat read-only. Radio dalam satu `name` membentuk grup.
 */
export function PraRadio({ readOnly, label, className, id, ...props }: PraRadioProps) {
  const inputId = id ?? props.name
  return (
    <label
      htmlFor={inputId}
      className={cn(
        'inline-flex items-center gap-2 text-sm text-slate-700',
        readOnly ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        className,
      )}
    >
      <span className="relative inline-flex h-4 w-4 shrink-0 items-center justify-center">
        <input
          id={inputId}
          type="radio"
          disabled={readOnly}
          className="peer h-4 w-4 cursor-pointer appearance-none rounded-full border border-slate-300 bg-white outline-none transition-colors checked:border-slate-900 focus-visible:ring-2 focus-visible:ring-slate-300 disabled:cursor-not-allowed"
          {...props}
        />
        <span className="pointer-events-none absolute h-1.5 w-1.5 rounded-full bg-slate-900 opacity-0 peer-checked:opacity-100" />
      </span>
      {label ? <span>{label}</span> : null}
    </label>
  )
}
