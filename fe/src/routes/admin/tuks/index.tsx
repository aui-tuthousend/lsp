import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { TUKFormDialog } from './-components/tuk-form-dialog'
import { tukColumns } from './-columns'
import { useDeleteTuk, useTuks } from './-hooks'
import type { TUK } from './-types'

export const Route = createFileRoute('/admin/tuks/')({
  component: TuksPage,
})

// Ambil seluruh baris lalu biarkan DataTable menangani pencarian/pengurutan/paginasi
// di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function TuksPage() {
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError } = useTuks({ page: 1, limit: FETCH_LIMIT }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TUK | null>(null)
  const [deleting, setDeleting] = useState<TUK | null>(null)
  const remove = useDeleteTuk(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      tukColumns({
        onEdit: (tuk) => {
          setEditing(tuk)
          setFormOpen(true)
        },
        onDelete: (tuk) => setDeleting(tuk),
      }),
    [],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Master TUK</h1>
          <p className="text-sm text-slate-500">Kelola Tempat Uji Kompetensi.</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah TUK
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari TUK..."
        emptyMessage={isError ? 'Gagal memuat data TUK.' : 'Belum ada data TUK.'}
      />

      <TUKFormDialog open={formOpen} onOpenChange={setFormOpen} tuk={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus TUK"
        description={`Yakin ingin menghapus "${deleting?.name}"? Tindakan ini tidak bisa dibatalkan.`}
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
