import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Layers, User } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ListState } from '@/components/ui/list-state'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Session } from '@/lib/auth/types'
import { cn } from '@/lib/utils'
import { useFeedbacks, type FeedbackListItem, type FeedbackStatus } from './-api'

const PAGE_SIZE = 20

/** Label status umpan balik asesi (FR.AK.03). */
const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  DRAFT: 'Draf',
  SUBMITTED: 'Terkirim',
}

const STATUS_FILTERS: { value: FeedbackStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'DRAFT', label: FEEDBACK_STATUS_LABELS.DRAFT },
  { value: 'SUBMITTED', label: FEEDBACK_STATUS_LABELS.SUBMITTED },
]

export type UmpanBalikListProps = {
  session: Session | null
}

/** Daftar Umpan Balik Asesi (FR.AK.03) milik asesi. */
export function UmpanBalikList({ session }: UmpanBalikListProps) {
  const [status, setStatus] = useState<FeedbackStatus | 'ALL'>('ALL')
  const { data, isLoading, isError } = useFeedbacks(
    { page: 1, limit: PAGE_SIZE, status: status === 'ALL' ? undefined : status },
    session,
  )
  const items = data?.data ?? []

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Umpan Balik</h1>
        <p className="text-sm text-slate-500">Umpan balik asesi (FR.AK.03) setelah proses asesmen.</p>
      </div>

      <Tabs value={status} onValueChange={(value) => setStatus(value as FeedbackStatus | 'ALL')}>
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
          <CardTitle>Daftar Umpan Balik</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={items.length === 0}
            loadingText="Memuat umpan balik..."
            errorText="Gagal memuat umpan balik."
            emptyText="Belum ada umpan balik. Formulir muncul setelah asesmen selesai."
          >
            <div className="grid gap-3">
              {items.map((item) => (
                <UmpanBalikRow key={item.application_id} item={item} />
              ))}
            </div>
          </ListState>
        </CardContent>
      </Card>
    </div>
  )
}

function UmpanBalikRow({ item }: { item: FeedbackListItem }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 font-medium text-slate-900">
            <User className="h-4 w-4 text-slate-400" />
            {item.asesi_name || 'Asesi'}
          </span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              item.status === 'SUBMITTED' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700',
            )}
          >
            {FEEDBACK_STATUS_LABELS[item.status]}
          </span>
        </div>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <Layers className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-medium">{item.schema_name || '—'}</span>
          {item.schema_code ? <span className="text-slate-400">· {item.schema_code}</span> : null}
        </p>
      </div>
      <Link
        to="/asesi/umpan-balik/$applicationId"
        params={{ applicationId: item.application_id }}
        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium transition-colors hover:bg-slate-50"
      >
        Buka
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  )
}
