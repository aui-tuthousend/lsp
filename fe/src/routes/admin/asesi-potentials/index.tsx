import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { PotentialFormDialog } from './-components/potential-form-dialog'
import { potentialColumns } from './-columns'
import { useDeletePotential, useInstruments, usePotentials } from './-hooks'
import type { AsesiPotential } from './-types'

export const Route = createFileRoute('/admin/asesi-potentials/')({
  component: AsesiPotentialsPage,
})

// Master potensi jumlahnya sedikit; ambil seluruh baris lalu biarkan DataTable
// menangani pencarian/pengurutan/paginasi di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function AsesiPotentialsPage() {
  const { auth } = Route.useRouteContext()
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = usePotentials({ page: 1, limit: FETCH_LIMIT, active_only: false }, auth)
  const { data: instrumentsData } = useInstruments(auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AsesiPotential | null>(null)
  const [deleting, setDeleting] = useState<AsesiPotential | null>(null)
  const remove = useDeletePotential(auth)

  const instrumentCodes = useMemo(
    () => new Map((instrumentsData?.data ?? []).map((instrument) => [instrument.id, instrument.code])),
    [instrumentsData],
  )

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      potentialColumns({
        onEdit: (potential) => {
          setEditing(potential)
          setFormOpen(true)
        },
        onDelete: (potential) => setDeleting(potential),
        instrumentCodes,
      }),
    [instrumentCodes],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Potensi Asesi</h1>
          <p className="text-sm text-slate-500">
            Kelola master potensi asesi beserta instrumen (IA) terkait. Potensi ini dipilih asesor pada step MAPA.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Potensi
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari potensi..."
        emptyMessage={isError ? 'Gagal memuat master potensi asesi.' : 'Belum ada master potensi asesi.'}
      />

      <PotentialFormDialog open={formOpen} onOpenChange={setFormOpen} potential={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Potensi Asesi"
        description={`Yakin ingin menghapus "${deleting?.code}"? Potensi yang masih dipakai permohonan tidak bisa dihapus.`}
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
