import type { ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { AssessmentCriterion, AssessmentElement } from '../../asesi/asesmen-mandiri/-types'

type CompetencyBadge = { label: string; className: string; icon: typeof Check | null }

const COMPETENCY_BADGES: Record<'true' | 'false' | 'unknown', CompetencyBadge> = {
  true: { label: 'Kompeten', className: 'bg-emerald-100 text-emerald-700', icon: Check },
  false: { label: 'Belum Kompeten', className: 'bg-rose-100 text-rose-700', icon: X },
  unknown: { label: 'Belum dijawab', className: 'bg-slate-100 text-slate-600', icon: null },
}

/** Peta status kompetensi elemen ke badge (menggantikan ternary bersarang). */
function competencyBadge(value: boolean | null | undefined): CompetencyBadge {
  if (value === true) return COMPETENCY_BADGES.true
  if (value === false) return COMPETENCY_BADGES.false
  return COMPETENCY_BADGES.unknown
}

/**
 * Ringkasan read-only satu elemen kompetensi APL-02 untuk admin LSP/asesor:
 * judul elemen, KUK (read-only), dan pernyataan kompetensi asesi. `verdict`
 * opsional dipakai laman asesor untuk menempel tombol penilaian per elemen.
 * `renderCriteriaControl` opsional menempel kontrol penilaian per KUK.
 */
export function ElementSummary({
  element,
  verdict,
  renderCriteriaControl,
}: {
  element: AssessmentElement
  verdict?: ReactNode
  renderCriteriaControl?: (criteria: AssessmentCriterion) => ReactNode
}) {
  const badge = competencyBadge(element.is_competent)
  const BadgeIcon = badge.icon
  const criteria = [...element.criteria].sort((a, b) => a.sort_order - b.sort_order)

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-sm font-medium text-slate-900">
            {element.element_title || `Elemen ${element.element_sort_order}`}
          </p>
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
              badge.className,
            )}
          >
            {BadgeIcon ? <BadgeIcon className="h-3.5 w-3.5" /> : null}
            {badge.label}
          </span>
        </div>

        <div className="space-y-1 border-t border-slate-100 pt-3">
          <p className="text-xs font-medium text-slate-500">Kriteria Unjuk Kerja</p>
          {criteria.length === 0 ? (
            <p className="text-xs text-slate-400">Belum ada KUK.</p>
          ) : (
            <ul className="space-y-1">
              {criteria.map((criteria) => (
                <li key={criteria.id} className="flex items-start gap-2">
                  <span className="text-xs text-slate-400">{criteria.sort_order}.</span>
                  <span className="flex-1 text-sm text-slate-700">{criteria.content}</span>
                  {renderCriteriaControl?.(criteria)}
                </li>
              ))}
            </ul>
          )}
        </div>

        {verdict ? <div className="border-t border-slate-100 pt-3">{verdict}</div> : null}
      </CardContent>
    </Card>
  )
}
