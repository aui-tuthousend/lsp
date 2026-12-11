import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { AsesorFormDialog } from './-components/asesor-form-dialog'
import { asesorColumns } from './-columns'
import { useAsesorList, useDeleteAsesor } from './-hooks'
import type { AsesorProfile } from './-types'

export const Route = createFileRoute('/admin/asesor/')({
  component: AsesorPage,
})

// Ambil seluruh baris lalu biarkan DataTable menangani pencarian/pengurutan/paginasi
// di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function AsesorPage() {
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError } = useAsesorList({ page: 1, limit: FETCH_LIMIT }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AsesorProfile | null>(null)
  const [deleting, setDeleting] = useState<AsesorProfile | null>(null)
  const remove = useDeleteAsesor(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      asesorColumns({
        onEdit: (asesor) => {
          setEditing(asesor)
          setFormOpen(true)
        },
        onDelete: (asesor) => setDeleting(asesor),
      }),
    [],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Master Asesor</h1>
          <p className="text-sm text-slate-500">Kelola akun dan profil asesor.</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Asesor
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari asesor..."
        emptyMessage={isError ? 'Gagal memuat data asesor.' : 'Belum ada data asesor.'}
      />

      <AsesorFormDialog open={formOpen} onOpenChange={setFormOpen} asesor={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Asesor"
        description={`Yakin ingin menghapus akun "${deleting?.name}"? Tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus"
        pendingLabel="Menghapus..."
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (!deleting) return
          remove.mutate(deleting.user_id, { onSuccess: () => setDeleting(null) })
        }}
      />
    </div>
  )
}
