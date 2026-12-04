import { Link } from '@tanstack/react-router'
import { ArrowRight, Layers, User } from 'lucide-react'
import { FormStatusBadge } from '@/components/ui/form-status-badge'
import type { PraAsesmenListItem } from '../../../asesi/pra-asesmen/-types'

export type PraAsesmenListProps = {
  items: PraAsesmenListItem[]
}

/** Daftar pra-asesmen (FR.AK.01) untuk validator (menampilkan nama asesi). */
export function PraAsesmenList({ items }: PraAsesmenListProps) {
  return (
    <div className="grid gap-3">
      {items.map((item) => (
        <div
          key={item.application_id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 font-medium text-slate-900">
                <User className="h-4 w-4 text-slate-400" />
                {item.asesi_name || 'Asesi'}
              </span>
              <FormStatusBadge status={item.status} />
            </div>
            <p className="text-xs text-slate-500">{item.code || 'FR.AK.01'}</p>
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
              <Layers className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-medium">{item.schema_name || '—'}</span>
              {item.schema_code ? <span className="text-slate-400">· {item.schema_code}</span> : null}
            </p>
          </div>
          <Link
            to="/validator/pra-asesmen/$applicationId"
            params={{ applicationId: item.application_id }}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium transition-colors hover:bg-slate-50"
          >
            Validasi
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ))}
    </div>
  )
}
