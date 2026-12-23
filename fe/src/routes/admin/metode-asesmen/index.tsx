import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DataTable } from '@/components/ui/table-list'
import { MethodFormDialog } from './-components/method-form-dialog'
import { methodColumns } from './-columns'
import { useDeleteMethod, useInstruments, useMethods, useMukOptions } from './-hooks'
import type { AssessmentMethod } from './-types'

export const Route = createFileRoute('/admin/metode-asesmen/')({
  component: MetodeAsesmenPage,
})

// Master metode jumlahnya sedikit; ambil seluruh baris lalu biarkan DataTable
// menangani pencarian/pengurutan/paginasi di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function MetodeAsesmenPage() {
  const { auth } = Route.useRouteContext()
  const [mukFilter, setMukFilter] = useState('')
  const { data: instrumentsData } = useInstruments(auth)
  const { data: mukData } = useMukOptions(auth)
  const mukOptions = mukData?.data ?? []
  // Default filter = MUK yang aktif (versi yang dipakai pra-asesmen); tanpa opsi "semua".
  const activeMukId = mukOptions.find((muk) => muk.is_active)?.id ?? ''
  const selectedMukId = mukFilter || activeMukId
  // active_only=false → admin melihat seluruh baris, termasuk yang non-aktif.
  const { data, isLoading, isError } = useMethods(
    { page: 1, limit: FETCH_LIMIT, active_only: false, muk_id: selectedMukId || undefined },
    auth,
  )

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AssessmentMethod | null>(null)
  const [deleting, setDeleting] = useState<AssessmentMethod | null>(null)
  const remove = useDeleteMethod(auth)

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
      methodColumns({
        onEdit: (method) => {
          setEditing(method)
          setFormOpen(true)
        },
        onDelete: (method) => setDeleting(method),
        instrumentCodes,
      }),
    [instrumentCodes],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Metode Asesmen</h1>
          <p className="text-sm text-slate-500">
            Kelola master metode asesmen beserta instrumen (IA) terkait. Dipakai pada FR.MAPA.01.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Metode
        </Button>
      </div>

      <div className="w-full sm:w-64">
        <label className="mb-1 block text-xs font-medium text-slate-500">MUK</label>
        <Select
          value={selectedMukId}
          onValueChange={(value) => setMukFilter(String(value ?? ''))}
          items={
            mukOptions.length === 0
              ? [{ value: '', label: 'Belum ada MUK' }]
              : mukOptions.map((muk) => ({ value: muk.id, label: `${muk.code}${muk.is_active ? ' (aktif)' : ''}` }))
          }
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {mukOptions.length === 0 ? (
              <SelectItem value="">Belum ada MUK</SelectItem>
            ) : (
              mukOptions.map((muk) => (
                <SelectItem key={muk.id} value={muk.id}>
                  {muk.code}
                  {muk.is_active ? ' (aktif)' : ''}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari metode asesmen..."
        emptyMessage={isError ? 'Gagal memuat master metode asesmen.' : 'Belum ada master metode asesmen.'}
      />

      <MethodFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        method={editing}
        mukId={selectedMukId}
        session={auth}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Metode Asesmen"
        description={`Yakin ingin menghapus "${deleting?.name}"? Metode yang masih dipakai rencana asesmen tidak bisa dihapus.`}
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
