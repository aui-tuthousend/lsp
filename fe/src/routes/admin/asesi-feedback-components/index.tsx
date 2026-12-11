import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { FeedbackComponentFormDialog } from './-components/feedback-component-form-dialog'
import { feedbackComponentColumns } from './-columns'
import { useDeleteFeedbackComponent, useFeedbackComponents } from './-hooks'
import type { FeedbackComponent } from './-types'

export const Route = createFileRoute('/admin/asesi-feedback-components/')({
  component: FeedbackComponentsPage,
})

// Master komponen umpan balik jumlahnya sedikit; ambil seluruh baris lalu biarkan
// DataTable menangani pencarian/pengurutan/paginasi di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function FeedbackComponentsPage() {
  const { auth } = Route.useRouteContext()
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = useFeedbackComponents({ page: 1, limit: FETCH_LIMIT, active_only: false }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<FeedbackComponent | null>(null)
  const [deleting, setDeleting] = useState<FeedbackComponent | null>(null)
  const remove = useDeleteFeedbackComponent(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      feedbackComponentColumns({
        onEdit: (component) => {
          setEditing(component)
          setFormOpen(true)
        },
        onDelete: (component) => setDeleting(component),
      }),
    [],
  )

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

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari komponen..."
        emptyMessage={isError ? 'Gagal memuat master komponen umpan balik.' : 'Belum ada master komponen umpan balik.'}
      />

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
