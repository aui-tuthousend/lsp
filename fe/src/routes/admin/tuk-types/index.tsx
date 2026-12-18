import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { TukTypeFormDialog } from './-components/tuk-type-form-dialog'
import { tukTypeColumns } from './-columns'
import { useDeleteTukType, useTukTypes } from './-hooks'
import type { TukType } from './-types'

export const Route = createFileRoute('/admin/tuk-types/')({
  component: TukTypesPage,
})

// Master jenis TUK jumlahnya sedikit; ambil seluruh baris lalu biarkan DataTable
// menangani pencarian/pengurutan/paginasi di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function TukTypesPage() {
  const { auth } = Route.useRouteContext()
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = useTukTypes({ page: 1, limit: FETCH_LIMIT, active_only: false }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TukType | null>(null)
  const [deleting, setDeleting] = useState<TukType | null>(null)
  const remove = useDeleteTukType(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      tukTypeColumns({
        onEdit: (tukType) => {
          setEditing(tukType)
          setFormOpen(true)
        },
        onDelete: (tukType) => setDeleting(tukType),
      }),
    [],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Jenis TUK</h1>
          <p className="text-sm text-slate-500">
            Kelola master jenis Tempat Uji Kompetensi (Mandiri / Sewaktu / Tempat Kerja). Dipilih asesi pada step Data
            Sertifikasi APL.01.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Jenis TUK
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari jenis TUK..."
        emptyMessage={isError ? 'Gagal memuat master jenis TUK.' : 'Belum ada master jenis TUK.'}
      />

      <TukTypeFormDialog open={formOpen} onOpenChange={setFormOpen} tukType={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Jenis TUK"
        description={`Yakin ingin menghapus "${deleting?.label}"? Jenis TUK yang masih dipakai permohonan tidak bisa dihapus.`}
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
