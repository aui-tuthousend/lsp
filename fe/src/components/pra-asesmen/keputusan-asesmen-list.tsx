import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Layers, User } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ListState } from '@/components/ui/list-state'
import { FormStatusBadge } from '@/components/ui/form-status-badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Session } from '@/lib/auth/types'
import { useRecords, type RecordListItem, type RecordStatus } from './-api'

const PAGE_SIZE = 20

/** Label status khusus rekaman AK.02 (tanpa tahap validasi). */
const RECORD_STATUS_LABELS: Record<RecordStatus, string> = {
  DRAFT: 'Draf',
  ACCEPTED: 'Selesai',
  REJECTED: 'Ditolak',
}

const STATUS_FILTERS: { value: RecordStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'DRAFT', label: RECORD_STATUS_LABELS.DRAFT },
  { value: 'ACCEPTED', label: RECORD_STATUS_LABELS.ACCEPTED },
  { value: 'REJECTED', label: RECORD_STATUS_LABELS.REJECTED },
]

export type KeputusanAsesmenListProps = {
  /** Peran pemanggil; menentukan tujuan tautan "Buka". */
  role: 'asesi' | 'asesor'
  session: Session | null
}

/** Daftar Keputusan Asesmen (rekaman FR.AK.02) untuk asesi/asesor. */
export function KeputusanAsesmenList({ role, session }: KeputusanAsesmenListProps) {
  const [status, setStatus] = useState<RecordStatus | 'ALL'>('ALL')
  const { data, isLoading, isError } = useRecords(
    { page: 1, limit: PAGE_SIZE, status: status === 'ALL' ? undefined : status },
    session,
  )
  const items = data?.data ?? []

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Keputusan Asesmen</h1>
        <p className="text-sm text-slate-500">Rekaman asesmen kompetensi (FR.AK.02) per permohonan.</p>
      </div>

      <Tabs value={status} onValueChange={(value) => setStatus(value as RecordStatus | 'ALL')}>
        <TabsList>
          {STATUS_FILTERS.map((filter) => (
            <TabsTrigger key={filter.value} value={filter.value}>
              {filter.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card>
        <CardHeader>
          <CardTitle>Daftar Rekaman</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={items.length === 0}
            loadingText="Memuat rekaman asesmen..."
            errorText="Gagal memuat rekaman asesmen."
            emptyText="Belum ada permohonan pada tahap ini."
          >
            <div className="grid gap-3">
              {items.map((item) => (
                <RecordRow key={item.application_id} role={role} item={item} />
              ))}
            </div>
          </ListState>
        </CardContent>
      </Card>
    </div>
  )
}

function RecordRow({ role, item }: { role: 'asesi' | 'asesor'; item: RecordListItem }) {
  const detailTo =
    role === 'asesi' ? '/asesi/keputusan-asesmen/$applicationId' : '/asesor/keputusan-asesmen/$applicationId'

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 font-medium text-slate-900">
            <User className="h-4 w-4 text-slate-400" />
            {item.asesi_name || 'Asesi'}
          </span>
          {item.status ? (
            <FormStatusBadge status={item.status} label={RECORD_STATUS_LABELS[item.status]} />
          ) : (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">Belum diisi</span>
          )}
          {item.is_recommended === undefined ? null : item.is_recommended ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Kompeten</span>
          ) : (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
              Belum Kompeten
            </span>
          )}
        </div>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <Layers className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-medium">{item.schema_name || '—'}</span>
          {item.schema_code ? <span className="text-slate-400">· {item.schema_code}</span> : null}
        </p>
      </div>
      <Link
        to={detailTo}
        params={{ applicationId: item.application_id }}
        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium transition-colors hover:bg-slate-50"
      >
        Buka
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  )
}
