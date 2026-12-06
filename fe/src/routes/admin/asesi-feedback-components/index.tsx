import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ListState } from '@/components/ui/list-state'
import { cn } from '@/lib/utils'
import { FeedbackComponentFormDialog } from './-components/feedback-component-form-dialog'
import { useDeleteFeedbackComponent, useFeedbackComponents } from './-hooks'
import type { FeedbackComponent } from './-types'

export const Route = createFileRoute('/admin/asesi-feedback-components/')({
  component: FeedbackComponentsPage,
})

const PAGE_SIZE = 10

function FeedbackComponentsPage() {
  const { auth } = Route.useRouteContext()
  const [page, setPage] = useState(1)
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = useFeedbackComponents({ page, limit: PAGE_SIZE, active_only: false }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<FeedbackComponent | null>(null)
  const [deleting, setDeleting] = useState<FeedbackComponent | null>(null)
  const remove = useDeleteFeedbackComponent(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(component: FeedbackComponent) {
    setEditing(component)
    setFormOpen(true)
  }

  const items = data?.data ?? []
  const meta = data?.meta
  const totalPages = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Komponen Umpan Balik (AK.03)</h1>
          <p className="text-sm text-slate-500">
            Kelola komponen baku umpan balik asesi (FR.AK.03) — pertanyaan yang dinilai asesi (Ya/Tidak) beserta
            catatannya.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Komponen
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={items.length === 0}
            loadingText="Memuat..."
            errorText="Gagal memuat master komponen umpan balik."
            emptyText="Belum ada master komponen umpan balik."
            className="p-6"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Kode</th>
                    <th className="px-4 py-3 font-medium">Pernyataan Komponen</th>
                    <th className="px-4 py-3 font-medium">Urutan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((component) => (
                    <tr key={component.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                          {component.code}
                        </code>
                      </td>
                      <td className="max-w-lg px-4 py-3 text-slate-700">{component.component}</td>
                      <td className="px-4 py-3 text-slate-500">{component.sort_order}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                            component.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
                          )}
                        >
                          {component.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Ubah ${component.code}`}
                            onClick={() => openEdit(component)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Hapus ${component.code}`}
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => setDeleting(component)}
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

      <FeedbackComponentFormDialog open={formOpen} onOpenChange={setFormOpen} component={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Komponen Umpan Balik"
        description={`Yakin ingin menghapus "${deleting?.code}"? Komponen yang masih dipakai form umpan balik tidak bisa dihapus.`}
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
