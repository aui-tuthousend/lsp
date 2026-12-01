import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowRight, Inbox, Layers, Loader2, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ApplicationStatusBadge } from '../../asesi/permohonan/-components/application-status-badge'
import { formatDateTime } from '../../asesi/permohonan/-helpers'
import { AssignmentStatusBadge } from '../../manager/-components/assignment-status-badge'
import { useMyAssignments } from '../-hooks'
import type { AssignmentItem, ListAssignmentsParams } from '../-types'

export const Route = createFileRoute('/asesor/assignments/')({ component: AsesorAssignmentsPage })

const PAGE_SIZE = 20

// Tab filter status tinjauan asesor. "Belum Direview" = asesmen belum ditinjau;
// "Disetujui" = sudah disetujui (QR discan); "Ditolak" = keputusan NOT_RECOMMENDED.
const FILTER_TABS: { value: string; label: string; filter: Partial<ListAssignmentsParams> }[] = [
  { value: 'all', label: 'Semua', filter: {} },
  { value: 'submitted', label: 'Belum Direview', filter: { assessment_status: 'SUBMITTED' } },
  { value: 'approved', label: 'Disetujui', filter: { assessment_status: 'APPROVED' } },
  { value: 'rejected', label: 'Ditolak', filter: { decision: 'NOT_RECOMMENDED' } },
]

function AsesorAssignmentsPage() {
  const { auth } = Route.useRouteContext()
  const [tab, setTab] = useState('all')
  const activeTab = FILTER_TABS.find((item) => item.value === tab) ?? FILTER_TABS[0]
  const { data, isLoading, isError } = useMyAssignments(
    { page: 1, limit: PAGE_SIZE, status: 'ACCEPTED', ...activeTab.filter },
    auth,
  )
  const items = data?.data ?? []

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Penugasan Saya</h1>
        <p className="text-sm text-slate-500">
          Penugasan yang sudah Anda terima. Buka detail untuk menilai kesesuaian jawaban asesi dengan
          dokumen per unit kompetensi.
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          {FILTER_TABS.map((item) => (
            <TabsTrigger key={item.value} value={item.value}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card>
        <CardHeader>
          <CardTitle>Daftar Penugasan Diterima</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          {isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat penugasan...
            </div>
          ) : isError ? (
            <p className="py-6 text-sm text-rose-600">Gagal memuat daftar penugasan.</p>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <Inbox className="h-8 w-8 text-slate-300" />
              <p className="text-sm text-slate-500">Belum ada penugasan yang Anda terima.</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {items.map((item) => (
                <AssignmentRow key={item.id} item={item} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function AssignmentRow({ item }: { item: AssignmentItem }) {
  const navigate = useNavigate()

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 font-medium text-slate-900">
            <User className="h-4 w-4 text-slate-400" />
            {item.asesi_name || 'Asesi'}
          </span>
          {item.application_status ? <ApplicationStatusBadge status={item.application_status} /> : null}
        </div>
        <p className="text-xs text-slate-500">
          {item.application_code || item.code}
          <span className="text-slate-400"> · {item.code}</span>
        </p>
        {item.schema_name ? (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            <Layers className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-medium">{item.schema_name}</span>
            {item.schema_code ? <span className="text-slate-400">· {item.schema_code}</span> : null}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {item.asesor_assignment_status ? (
            <AssignmentStatusBadge status={item.asesor_assignment_status} />
          ) : null}
          <span className="text-xs text-slate-400">Diajukan {formatDateTime(item.submitted_at ?? item.created_at)}</span>
        </div>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="gap-1.5"
        onClick={() => navigate({ to: '/asesor/assignments/$assessmentId', params: { assessmentId: item.id } })}
      >
        Buka Penilaian
        <ArrowRight className="h-4 w-4" />
      </Button>
    </div>
  )
}
