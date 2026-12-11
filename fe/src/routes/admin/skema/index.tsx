import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { SchemaFormDialog } from './-components/schema-form-dialog'
import { schemaColumns } from './-columns'
import { useDeleteSchema, useSchemas } from './-hooks'
import type { CertificationSchema } from './-types'

export const Route = createFileRoute('/admin/skema/')({
  component: SkemaPage,
})

// Master skema jumlahnya sedikit; ambil seluruh baris lalu biarkan DataTable
// menangani pencarian/pengurutan/paginasi di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function SkemaPage() {
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError } = useSchemas({ page: 1, limit: FETCH_LIMIT }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<CertificationSchema | null>(null)
  const [deleting, setDeleting] = useState<CertificationSchema | null>(null)
  const remove = useDeleteSchema(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      schemaColumns({
        onEdit: (schema) => {
          setEditing(schema)
          setFormOpen(true)
        },
        onDelete: (schema) => setDeleting(schema),
      }),
    [],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Master Skema Sertifikasi</h1>
          <p className="text-sm text-slate-500">Kelola skema beserta unit, elemen, dan kriteria unjuk kerja (KUK).</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Skema
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari skema..."
        emptyMessage={isError ? 'Gagal memuat data skema sertifikasi.' : 'Belum ada data skema sertifikasi.'}
      />

      <SchemaFormDialog open={formOpen} onOpenChange={setFormOpen} schema={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Skema Sertifikasi"
        description={`Yakin ingin menghapus "${deleting?.name}"? Seluruh unit, elemen, dan KUK di dalamnya akan ikut terhapus.`}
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
