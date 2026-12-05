import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ListState } from '@/components/ui/list-state'
import { cn } from '@/lib/utils'
import { PotentialFormDialog } from './-components/potential-form-dialog'
import { useDeletePotential, useInstruments, usePotentials } from './-hooks'
import type { AsesiPotential } from './-types'

export const Route = createFileRoute('/admin/asesi-potentials/')({
  component: AsesiPotentialsPage,
})

const PAGE_SIZE = 10

function AsesiPotentialsPage() {
  const { auth } = Route.useRouteContext()
  const [page, setPage] = useState(1)
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = usePotentials({ page, limit: PAGE_SIZE, active_only: false }, auth)
  const { data: instrumentsData } = useInstruments(auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AsesiPotential | null>(null)
  const [deleting, setDeleting] = useState<AsesiPotential | null>(null)
  const remove = useDeletePotential(auth)

  const instrumentCodes = new Map((instrumentsData?.data ?? []).map((instrument) => [instrument.id, instrument.code]))

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(potential: AsesiPotential) {
    setEditing(potential)
    setFormOpen(true)
  }

  const items = data?.data ?? []
  const meta = data?.meta
  const totalPages = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Potensi Asesi</h1>
          <p className="text-sm text-slate-500">
            Kelola master potensi asesi beserta instrumen (IA) terkait. Potensi ini dipilih asesor pada step MAPA.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Potensi
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={items.length === 0}
            loadingText="Memuat..."
            errorText="Gagal memuat master potensi asesi."
            emptyText="Belum ada master potensi asesi."
            className="p-6"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Kode</th>
                    <th className="px-4 py-3 font-medium">Label</th>
                    <th className="px-4 py-3 font-medium">Instrumen</th>
                    <th className="px-4 py-3 font-medium">Urutan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((potential) => (
                    <tr key={potential.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                          {potential.code}
                        </code>
                      </td>
                      <td className="max-w-md px-4 py-3 text-slate-700">{potential.label}</td>
                      <td className="px-4 py-3">
                        {potential.instrument_ids.length === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {potential.instrument_ids.map((id) => (
                              <span
                                key={id}
                                className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600"
                              >
                                {instrumentCodes.get(id) ?? id}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{potential.sort_order}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                            potential.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
                          )}
                        >
                          {potential.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Ubah ${potential.code}`}
                            onClick={() => openEdit(potential)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Hapus ${potential.code}`}
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => setDeleting(potential)}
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

      <PotentialFormDialog open={formOpen} onOpenChange={setFormOpen} potential={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Potensi Asesi"
        description={`Yakin ingin menghapus "${deleting?.code}"? Potensi yang masih dipakai permohonan tidak bisa dihapus.`}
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
