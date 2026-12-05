import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ListState } from '@/components/ui/list-state'
import { cn } from '@/lib/utils'
import { MasterFormDialog } from './-components/master-form-dialog'
import { useDeleteMaster, useMasters } from './-hooks'
import type { ReasonableAdjustment } from './-types'

export const Route = createFileRoute('/admin/reasonable-adjustments/')({
  component: ReasonableAdjustmentsPage,
})

const PAGE_SIZE = 10

function ReasonableAdjustmentsPage() {
  const { auth } = Route.useRouteContext()
  const [page, setPage] = useState(1)
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = useMasters({ page, limit: PAGE_SIZE, active_only: false }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ReasonableAdjustment | null>(null)
  const [deleting, setDeleting] = useState<ReasonableAdjustment | null>(null)
  const remove = useDeleteMaster(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(master: ReasonableAdjustment) {
    setEditing(master)
    setFormOpen(true)
  }

  const items = data?.data ?? []
  const meta = data?.meta
  const totalPages = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Penyesuaian Wajar (FR.AK.07)</h1>
          <p className="text-sm text-slate-500">
            Kelola baris master Bagian A beserta opsinya. Baris ini tampil di form FR.AK.07 pada pra-asesmen.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Baris
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={items.length === 0}
            loadingText="Memuat..."
            errorText="Gagal memuat master penyesuaian."
            emptyText="Belum ada baris master penyesuaian."
            className="p-6"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Kode</th>
                    <th className="px-4 py-3 font-medium">Karakteristik</th>
                    <th className="px-4 py-3 font-medium">Opsi</th>
                    <th className="px-4 py-3 font-medium">Urutan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((master) => (
                    <tr key={master.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                          {master.code}
                        </code>
                      </td>
                      <td className="max-w-md px-4 py-3 text-slate-700">{master.characteristic}</td>
                      <td className="px-4 py-3 text-slate-500">{master.options.length}</td>
                      <td className="px-4 py-3 text-slate-500">{master.sort_order}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                            master.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
                          )}
                        >
                          {master.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Ubah ${master.code}`}
                            onClick={() => openEdit(master)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Hapus ${master.code}`}
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => setDeleting(master)}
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

      <MasterFormDialog open={formOpen} onOpenChange={setFormOpen} master={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Baris Penyesuaian"
        description={`Yakin ingin menghapus "${deleting?.code}"? Baris yang masih dipakai jawaban asesi tidak bisa dihapus.`}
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
