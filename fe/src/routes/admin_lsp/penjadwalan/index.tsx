import { useEffect, useState, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { CalendarClock, Layers, Loader2, Save, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ListState } from '@/components/ui/list-state'
import type { Session } from '@/lib/auth/types'
import { formatDate } from '../../asesi/permohonan/-helpers'
import { useScheduleZoom, useScheduling } from '../-hooks'
import type { QueueItem } from '../-types'

export const Route = createFileRoute('/admin_lsp/penjadwalan/')({ component: PenjadwalanPage })

const PAGE_SIZE = 20

/**
 * Penjadwalan zoom pra-asesmen (Admin LSP): daftar APL-02 yang sudah disetujui
 * asesor; Admin LSP menetapkan link + tanggal + jam zoom.
 */
function PenjadwalanPage() {
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError } = useScheduling({ page: 1, limit: PAGE_SIZE }, auth)
  const items = data?.data ?? []

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Penjadwalan Pra-Asesmen</h1>
        <p className="text-sm text-slate-500">
          Tetapkan jadwal zoom pra-asesmen untuk pengajuan APL-02 yang sudah disetujui asesor.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Menunggu Penjadwalan</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={items.length === 0}
            loadingText="Memuat pengajuan..."
            errorText="Gagal memuat daftar pengajuan."
            emptyText="Belum ada pengajuan yang disetujui."
          >
            <div className="grid gap-3">
              {items.map((item) => (
                <SchedulingRow key={item.id} item={item} session={auth} />
              ))}
            </div>
          </ListState>
        </CardContent>
      </Card>
    </div>
  )
}

function SchedulingRow({ item, session }: { item: QueueItem; session: Session | null }) {
  const [open, setOpen] = useState(false)
  const scheduled = Boolean(item.zoom_link)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="min-w-0 space-y-1">
        <span className="flex items-center gap-1.5 font-medium text-slate-900">
          <User className="h-4 w-4 text-slate-400" />
          {item.asesi_name || 'Asesi'}
        </span>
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
        <div>
          <p className="text-xs font-medium text-slate-500">Zoom</p>
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
            {scheduled ? (
              <>
                <span className="break-all">{item.zoom_link}</span>
                <span className="text-slate-400">· {formatDate(item.zoom_date)}</span>
                {item.zoom_time ? <span className="text-slate-400">· {item.zoom_time}</span> : null}
              </>
            ) : (
              <span className="text-slate-400">Belum dijadwalkan</span>
            )}
          </p>
        </div>
      </div>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setOpen(true)}>
        {scheduled ? 'Ubah' : 'Jadwalkan'}
      </Button>
      <ScheduleZoomDialog open={open} onOpenChange={setOpen} item={item} session={session} />
    </div>
  )
}

function ScheduleZoomDialog({
  open,
  onOpenChange,
  item,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: QueueItem
  session: Session | null
}) {
  const scheduleZoom = useScheduleZoom(session)
  const [zoomLink, setZoomLink] = useState('')
  const [zoomDate, setZoomDate] = useState('')
  const [zoomTime, setZoomTime] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setZoomLink(item.zoom_link ?? '')
    setZoomDate(item.zoom_date ?? '')
    setZoomTime(item.zoom_time ?? '')
    setError(null)
  }, [open, item])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!zoomLink.trim()) {
      setError('Link Zoom wajib diisi.')
      return
    }
    setError(null)
    scheduleZoom.mutate(
      {
        assessmentId: item.id,
        body: {
          zoom_link: zoomLink.trim(),
          zoom_date: zoomDate || undefined,
          zoom_time: zoomTime || undefined,
        },
      },
      { onSuccess: () => onOpenChange(false) },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{item.zoom_link ? 'Ubah Jadwal Zoom' : 'Jadwalkan Zoom'}</DialogTitle>
          <DialogDescription>
            Tetapkan link dan jadwal zoom pra-asesmen untuk {item.asesi_name || 'asesi'}.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <Field label="Link Zoom" htmlFor="zoom-link" required error={error ?? undefined}>
            <Input
              id="zoom-link"
              value={zoomLink}
              onChange={(event) => setZoomLink(event.target.value)}
              placeholder="https://zoom.us/j/..."
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Tanggal" htmlFor="zoom-date">
              <Input
                id="zoom-date"
                type="date"
                value={zoomDate}
                onChange={(event) => setZoomDate(event.target.value)}
              />
            </Field>
            <Field label="Jam" htmlFor="zoom-time">
              <Input
                id="zoom-time"
                type="time"
                value={zoomTime}
                onChange={(event) => setZoomTime(event.target.value)}
              />
            </Field>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={scheduleZoom.isPending}
            >
              Batal
            </Button>
            <Button type="submit" disabled={scheduleZoom.isPending} className="gap-2">
              {scheduleZoom.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {scheduleZoom.isPending ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
