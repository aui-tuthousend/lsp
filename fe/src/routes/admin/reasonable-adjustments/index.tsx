import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { MasterFormDialog } from './-components/master-form-dialog'
import { masterColumns } from './-columns'
import { useDeleteMaster, useMasters } from './-hooks'
import type { ReasonableAdjustment } from './-types'

export const Route = createFileRoute('/admin/reasonable-adjustments/')({
  component: ReasonableAdjustmentsPage,
})

// Master penyesuaian jumlahnya sedikit; ambil seluruh baris lalu biarkan DataTable
// menangani pencarian/pengurutan/paginasi di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function ReasonableAdjustmentsPage() {
  const { auth } = Route.useRouteContext()
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = useMasters({ page: 1, limit: FETCH_LIMIT, active_only: false }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ReasonableAdjustment | null>(null)
  const [deleting, setDeleting] = useState<ReasonableAdjustment | null>(null)
  const remove = useDeleteMaster(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      masterColumns({
        onEdit: (master) => {
          setEditing(master)
          setFormOpen(true)
        },
        onDelete: (master) => setDeleting(master),
      }),
    [],
  )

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

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari penyesuaian..."
        emptyMessage={isError ? 'Gagal memuat master penyesuaian.' : 'Belum ada baris master penyesuaian.'}
      />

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
