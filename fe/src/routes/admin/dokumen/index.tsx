import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable } from '@/components/ui/table-list'
import { DocumentTypeFormDialog } from './-components/document-type-form-dialog'
import { documentTypeColumns } from './-columns'
import { useDeleteDocumentType, useDocumentTypes } from './-hooks'
import type { DocumentType } from './-types'

export const Route = createFileRoute('/admin/dokumen/')({
  component: DocumentTypesPage,
})

// Master jenis dokumen jumlahnya sedikit; ambil seluruh baris lalu biarkan DataTable
// menangani pencarian/pengurutan/paginasi di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function DocumentTypesPage() {
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError } = useDocumentTypes({ page: 1, limit: FETCH_LIMIT }, auth)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<DocumentType | null>(null)
  const [deleting, setDeleting] = useState<DocumentType | null>(null)
  const remove = useDeleteDocumentType(auth)

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  const items = data?.data ?? []

  const columns = useMemo(
    () =>
      documentTypeColumns({
        onEdit: (docType) => {
          setEditing(docType)
          setFormOpen(true)
        },
        onDelete: (docType) => setDeleting(docType),
      }),
    [],
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Master Jenis Dokumen</h1>
          <p className="text-sm text-slate-500">Kelola daftar jenis dokumen yang dapat dipersyaratkan pada skema.</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Tambah Jenis Dokumen
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari jenis dokumen..."
        emptyMessage={isError ? 'Gagal memuat data jenis dokumen.' : 'Belum ada data jenis dokumen.'}
      />

      <DocumentTypeFormDialog open={formOpen} onOpenChange={setFormOpen} docType={editing} session={auth} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus Jenis Dokumen"
        description={`Yakin ingin menghapus "${deleting?.label}"? Jenis dokumen yang masih dipakai skema tidak bisa dihapus.`}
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
