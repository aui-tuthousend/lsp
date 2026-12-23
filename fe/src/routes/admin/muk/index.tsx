import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { MUKFormDialog } from './-components/muk-form-dialog'
import { mukColumns } from './-columns'
import { useDeleteMUK, useMUKs, useUpdateMUK } from './-hooks'
import type { MUK } from './-types'

export const Route = createFileRoute('/admin/muk/')({
  component: MUKPage,
})

// Master MUK jumlahnya sedikit; ambil seluruh baris lalu biarkan DataTable
// menangani pencarian/pengurutan/paginasi di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function MUKPage() {
  const { auth } = Route.useRouteContext()
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = useMUKs({ page: 1, limit: FETCH_LIMIT, active_only: false }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<MUK | null>(null)
  const [deleting, setDeleting] = useState<MUK | null>(null)
  const remove = useDeleteMUK(auth)
  const update = useUpdateMUK(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []
  // Hanya satu MUK boleh aktif; MUK aktif inilah yang dipakai pra-asesmen.
  const activeMuk = items.find((muk) => muk.is_active)

  const columns = useMemo(
    () =>
      mukColumns({
        onEdit: (muk) => {
          setEditing(muk)
          setFormOpen(true)
        },
        onDelete: (muk) => setDeleting(muk),
        onToggleActive: (muk, next) => {
          // Guard: aktifkan MUK hanya bila belum ada MUK aktif lain.
          if (next && activeMuk && activeMuk.id !== muk.id) {
            toast.error(`Nonaktifkan "${activeMuk.code}" dulu sebelum mengaktifkan "${muk.code}"`)
            return
          }
          update.mutate({ id: muk.id, body: { is_active: next } })
        },
      }),
    [activeMuk, update],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Materi Uji Kompetensi (MUK)</h1>
          <p className="text-sm text-slate-500">
            Kelola master MUK (versi materi uji kompetensi). Metode asesmen dari MUK yang aktif dipakai pada
            pra-asesmen — hanya satu MUK yang boleh aktif.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah MUK
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari MUK..."
        emptyMessage={isError ? 'Gagal memuat master MUK.' : 'Belum ada master MUK.'}
      />

      <MUKFormDialog open={formOpen} onOpenChange={setFormOpen} muk={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus MUK"
        description={`Yakin ingin menghapus "${deleting?.code}"? Metode asesmen yang memakai MUK ini akan dilepas keterkaitannya.`}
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
