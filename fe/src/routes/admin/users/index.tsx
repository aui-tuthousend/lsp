import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { UserFormDialog } from './-components/user-form-dialog'
import { userColumns } from './-columns'
import { useDeleteUser, useUsers } from './-hooks'
import { MANAGED_ROLES } from './-schemas'
import type { User } from './-types'

export const Route = createFileRoute('/admin/users/')({
  component: UsersPage,
})

// Ambil seluruh baris lalu biarkan DataTable menangani pencarian/pengurutan/paginasi
// di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100
const MANAGED_ROLE_LIST = [...MANAGED_ROLES]

function UsersPage() {
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError } = useUsers({ page: 1, limit: FETCH_LIMIT, roles: MANAGED_ROLE_LIST }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const [deleting, setDeleting] = useState<User | null>(null)
  const remove = useDeleteUser(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      userColumns({
        onEdit: (user) => {
          setEditing(user)
          setFormOpen(true)
        },
        onDelete: (user) => setDeleting(user),
      }),
    [],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Master User</h1>
          <p className="text-sm text-slate-500">Kelola akun validator &amp; manager sertifikasi.</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah User
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari user..."
        emptyMessage={isError ? 'Gagal memuat data user.' : 'Belum ada data user.'}
      />

      <UserFormDialog open={formOpen} onOpenChange={setFormOpen} user={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus User"
        description={`Yakin ingin menghapus akun "${deleting?.name}"? Tindakan ini tidak bisa dibatalkan.`}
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
