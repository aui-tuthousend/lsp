import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { AssessmentElement } from '../-types'

export type ElementAnswerProps = {
  element: AssessmentElement
  /** Pernyataan mandiri asesi untuk elemen ini (null = belum dijawab). */
  value: boolean | null
  disabled?: boolean
  error?: string
  onChange: (value: boolean) => void
}

/** Satu elemen kompetensi: judul elemen, KUK (read-only), dan pernyataan kompetensi. */
export function ElementAnswer({ element, value, disabled, error, onChange }: ElementAnswerProps) {
  const criteria = [...element.criteria].sort((a, b) => a.sort_order - b.sort_order)
  const statementBadge =
    value === true
      ? { label: 'Kompeten', className: 'bg-emerald-100 text-emerald-700' }
      : value === false
        ? { label: 'Belum Kompeten', className: 'bg-rose-100 text-rose-700' }
        : { label: 'Belum dijawab', className: 'bg-slate-100 text-slate-600' }

  return (
    <div className="space-y-3 p-4">
      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-900">
          {element.element_title || `Elemen ${element.element_sort_order}`}
        </p>
        {criteria.length === 0 ? (
          <p className="text-xs text-slate-400">Belum ada KUK.</p>
        ) : (
          <ul className="space-y-1">
            {criteria.map((criteria) => (
              <li key={criteria.id} className="flex items-start gap-2">
                <span className="text-xs text-slate-400">{criteria.sort_order}.</span>
                <span className="text-sm text-slate-700">{criteria.content}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-slate-700">Pernyataan Kompetensi</span>
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
              statementBadge.className,
            )}
          >
            {statementBadge.label}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={value === true ? 'default' : 'outline'}
            className="gap-1.5"
            disabled={disabled}
            onClick={() => onChange(true)}
          >
            <Check className="h-4 w-4" />
            Kompeten
          </Button>
          <Button
            type="button"
            size="sm"
            variant={value === false ? 'default' : 'outline'}
            className="gap-1.5"
            disabled={disabled}
            onClick={() => onChange(false)}
          >
            <X className="h-4 w-4" />
            Belum Kompeten
          </Button>
        </div>
      </div>

      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
    </div>
  )
}
