import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { useRoles } from '@/routes/admin/roles/-hooks'
import { StaffFormDialog } from './-components/staff-form-dialog'
import { staffColumns } from './-columns'
import { useDeleteStaff, useStaff } from './-hooks'
import { staffRoleOptions } from './-schemas'
import type { Staff } from './-types'

export const Route = createFileRoute('/admin/staff/')({
  component: StaffPage,
})

// Ambil seluruh baris lalu biarkan DataTable menangani pencarian/pengurutan/paginasi
// di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function StaffPage() {
  const { auth } = Route.useRouteContext()

  // Daftar role staf = semua role master kecuali asesi & asesor.
  const rolesQuery = useRoles(auth)
  const roleOptions = useMemo(() => staffRoleOptions(rolesQuery.data?.data ?? []), [rolesQuery.data])
  const roleCodes = useMemo(() => roleOptions.map((option) => option.value), [roleOptions])

  const { data, isLoading, isError } = useStaff(
    { page: 1, limit: FETCH_LIMIT, roles: roleCodes },
    auth,
    roleOptions.length > 0,
  )

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Staff | null>(null)
  const [deleting, setDeleting] = useState<Staff | null>(null)
  const remove = useDeleteStaff(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      staffColumns({
        roleOptions,
        onEdit: (staff) => {
          setEditing(staff)
          setFormOpen(true)
        },
        onDelete: (staff) => setDeleting(staff),
      }),
    [roleOptions],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Staff</h1>
          <p className="text-sm text-slate-500">Kelola akun staff (semua role kecuali asesi &amp; asesor).</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Staff
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari staff..."
        emptyMessage={isError ? 'Gagal memuat data staff.' : 'Belum ada data staff.'}
      />

      <StaffFormDialog open={formOpen} onOpenChange={setFormOpen} staff={editing} session={auth} roleOptions={roleOptions} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Staff"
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
