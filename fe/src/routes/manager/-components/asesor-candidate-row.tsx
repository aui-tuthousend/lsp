import { ChevronDown } from 'lucide-react'
import type { AsesorCandidate } from '../-types'
import { AsesorCandidateDetail } from './asesor-candidate-detail'

/**
 * Baris kandidat asesor pada tabel plotting. Baris utama memuat radio pemilihan
 * dan tombol buka/tutup detail; baris detail dirender tepat di bawahnya saat
 * dibuka.
 */
export function AsesorCandidateRow({
  candidate,
  selected,
  expanded,
  onSelect,
  onToggle,
}: {
  candidate: AsesorCandidate
  selected: boolean
  expanded: boolean
  onSelect: () => void
  onToggle: () => void
}) {
  const domisili = [candidate.city, candidate.province].filter(Boolean).join(', ')
  const countLabel =
    candidate.daily_assignment_limit > 0
      ? `${candidate.assigned_count}/${candidate.daily_assignment_limit}`
      : `${candidate.assigned_count}`

  return (
    <>
      <tr
        className={candidate.disabled ? 'opacity-60' : 'cursor-pointer hover:bg-slate-50'}
        onClick={() => {
          if (!candidate.disabled) onSelect()
        }}
      >
        <td className="px-3 py-2">
          <input
            type="radio"
            name="asesor"
            value={candidate.user_id}
            checked={selected}
            disabled={candidate.disabled}
            onChange={onSelect}
          />
        </td>
        <td className="px-3 py-2 font-medium text-slate-900">{candidate.name}</td>
        <td className="px-3 py-2 text-slate-600">{domisili || '—'}</td>
        <td className="px-3 py-2 text-slate-700">
          {countLabel}
          {candidate.disabled ? (
            <span className="ml-2 rounded bg-rose-50 px-1.5 py-0.5 text-xs text-rose-700">Penuh</span>
          ) : null}
        </td>
        <td className="px-3 py-2 text-slate-700">{candidate.total_assigned_count}</td>
        <td className="px-3 py-2 text-right">
          <button
            type="button"
            aria-label={expanded ? 'Tutup detail' : 'Lihat detail'}
            aria-expanded={expanded}
            className="rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            onClick={(event) => {
              event.stopPropagation()
              onToggle()
            }}
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        </td>
      </tr>
      {expanded ? <AsesorCandidateDetail candidate={candidate} /> : null}
    </>
  )
}
