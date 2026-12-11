import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { InstrumentFormDialog } from './-components/instrument-form-dialog'
import { instrumentColumns } from './-columns'
import { useDeleteInstrument, useInstruments } from './-hooks'
import type { Instrument } from './-types'

export const Route = createFileRoute('/admin/instruments-assessment/')({
  component: InstrumentsAssessmentPage,
})

// Master instrumen jumlahnya sedikit; ambil seluruh baris lalu biarkan DataTable
// menangani pencarian/pengurutan/paginasi di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function InstrumentsAssessmentPage() {
  const { auth } = Route.useRouteContext()
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = useInstruments({ page: 1, limit: FETCH_LIMIT, active_only: false }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Instrument | null>(null)
  const [deleting, setDeleting] = useState<Instrument | null>(null)
  const remove = useDeleteInstrument(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      instrumentColumns({
        onEdit: (instrument) => {
          setEditing(instrument)
          setFormOpen(true)
        },
        onDelete: (instrument) => setDeleting(instrument),
      }),
    [],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Instrumen Asesmen (IA)</h1>
          <p className="text-sm text-slate-500">
            Kelola master instrumen asesmen (IA.01..IA.11). Instrumen ini dipilih pada MAPA dan potensi asesi.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Instrumen
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari instrumen..."
        emptyMessage={isError ? 'Gagal memuat master instrumen.' : 'Belum ada master instrumen asesmen.'}
      />

      <InstrumentFormDialog open={formOpen} onOpenChange={setFormOpen} instrument={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Instrumen Asesmen"
        description={`Yakin ingin menghapus "${deleting?.code}"? Instrumen yang masih dipakai MAPA/potensi tidak bisa dihapus.`}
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
