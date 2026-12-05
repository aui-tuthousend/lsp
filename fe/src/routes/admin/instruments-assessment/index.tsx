import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ListState } from '@/components/ui/list-state'
import { cn } from '@/lib/utils'
import { InstrumentFormDialog } from './-components/instrument-form-dialog'
import { useDeleteInstrument, useInstruments } from './-hooks'
import type { Instrument } from './-types'

export const Route = createFileRoute('/admin/instruments-assessment/')({
  component: InstrumentsAssessmentPage,
})

const PAGE_SIZE = 10

function InstrumentsAssessmentPage() {
  const { auth } = Route.useRouteContext()
  const [page, setPage] = useState(1)
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = useInstruments({ page, limit: PAGE_SIZE, active_only: false }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Instrument | null>(null)
  const [deleting, setDeleting] = useState<Instrument | null>(null)
  const remove = useDeleteInstrument(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(instrument: Instrument) {
    setEditing(instrument)
    setFormOpen(true)
  }

  const items = data?.data ?? []
  const meta = data?.meta
  const totalPages = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Instrumen Asesmen (IA)</h1>
          <p className="text-sm text-slate-500">
            Kelola master instrumen asesmen (IA.01..IA.11). Instrumen ini dipilih pada MAPA dan potensi asesi.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Instrumen
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={items.length === 0}
            loadingText="Memuat..."
            errorText="Gagal memuat master instrumen."
            emptyText="Belum ada master instrumen asesmen."
            className="p-6"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Kode</th>
                    <th className="px-4 py-3 font-medium">Nama</th>
                    <th className="px-4 py-3 font-medium">Urutan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((instrument) => (
                    <tr key={instrument.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                          {instrument.code}
                        </code>
                      </td>
                      <td className="max-w-md px-4 py-3 text-slate-700">{instrument.name}</td>
                      <td className="px-4 py-3 text-slate-500">{instrument.sort_order}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                            instrument.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
                          )}
                        >
                          {instrument.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Ubah ${instrument.code}`}
                            onClick={() => openEdit(instrument)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Hapus ${instrument.code}`}
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => setDeleting(instrument)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ListState>
        </CardContent>
      </Card>

      {meta && totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Halaman {meta.page} dari {totalPages} · {meta.total} data
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            >
              Sebelumnya
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((prev) => prev + 1)}>
              Berikutnya
            </Button>
          </div>
        </div>
      ) : null}

      <InstrumentFormDialog open={formOpen} onOpenChange={setFormOpen} instrument={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Instrumen Asesmen"
        description={`Yakin ingin menghapus "${deleting?.code}"? Instrumen yang masih dipakai MAPA/potensi tidak bisa dihapus.`}
        confirmLabel="Hapus"
        pendingLabel="Menghapus..."
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (!deleting) return
          remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })
        }}
      />
    </div>
  )
}
