import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Inbox, Layers, Loader2, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ApplicationStatusBadge } from '../asesi/permohonan/-components/application-status-badge'
import { formatDateTime } from '../asesi/permohonan/-helpers'
import { AssignmentStatusBadge } from '../manager/-components/assignment-status-badge'
import { useMyAssignments } from './-hooks'
import type { AssignmentItem } from './-types'

export const Route = createFileRoute('/asesor/')({ component: AsesorHome })

const PAGE_SIZE = 20

function AsesorHome() {
  const { auth } = Route.useRouteContext()
  const navigate = useNavigate()
  const { data, isLoading, isError } = useMyAssignments({ page: 1, limit: PAGE_SIZE }, auth)
  const items = data?.data ?? []

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Penugasan Menunggu Tindakan</h1>
        <p className="text-sm text-slate-500">
          Permohonan yang ditugaskan kepada Anda dan belum ditindaklanjuti. Buka detail untuk
          menerima atau mengajukannya ke asesor lain.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Daftar Penugasan</CardTitle>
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
              <p className="text-sm text-slate-500">Tidak ada penugasan yang menunggu tindakan.</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-1 gap-1.5"
                onClick={() => navigate({ to: '/asesor/assignments' })}
              >
                Lihat Penugasan Saya
                <ArrowRight className="h-4 w-4" />
              </Button>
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
        onClick={() => navigate({ to: '/asesor/penugasan/$assessmentId', params: { assessmentId: item.id } })}
      >
        Tinjau
        <ArrowRight className="h-4 w-4" />
      </Button>
    </div>
  )
}
