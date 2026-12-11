import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { RoleFormDialog } from './-components/role-form-dialog'
import { roleColumns } from './-columns'
import { useDeleteRole, useRoles } from './-hooks'
import type { Role } from './-types'

export const Route = createFileRoute('/admin/roles/')({
  component: RolesPage,
})

function RolesPage() {
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError } = useRoles(auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Role | null>(null)
  const [deleting, setDeleting] = useState<Role | null>(null)
  const remove = useDeleteRole(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      roleColumns({
        onEdit: (role) => {
          setEditing(role)
          setFormOpen(true)
        },
        onDelete: (role) => setDeleting(role),
      }),
    [],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Master Role</h1>
          <p className="text-sm text-slate-500">Kelola daftar role pengguna.</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Role
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari role..."
        emptyMessage={isError ? 'Gagal memuat data role.' : 'Belum ada data role.'}
      />

      <RoleFormDialog open={formOpen} onOpenChange={setFormOpen} role={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Role"
        description={`Yakin ingin menghapus role "${deleting?.name}" (${deleting?.code})? Role yang masih dipakai user tidak bisa dihapus.`}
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
