// Definisi kolom tabel master jenis dokumen untuk komponen DataTable.
//
// Dipisah dari halaman agar index.tsx lebih ringkas. Handler aksi baris
// (ubah/hapus) di-inject lewat factory karena bergantung pada state halaman.

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DataTableColumn } from '@/components/ui/table-list'
import type { DocumentType } from './-types'

/** Handler aksi baris yang disediakan halaman. */
export type DocumentTypeColumnHandlers = {
  onEdit: (docType: DocumentType) => void
  onDelete: (docType: DocumentType) => void
}

/** Kolom tabel master jenis dokumen. */
export function documentTypeColumns({ onEdit, onDelete }: DocumentTypeColumnHandlers): DataTableColumn<DocumentType>[] {
  return [
    {
      key: 'code',
      header: 'Kode',
      sortable: true,
      render: (_value, row) => (
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">{row.code}</code>
      ),
    },
    {
      key: 'label',
      header: 'Label',
      sortable: true,
      render: (value: string) => <span className="font-medium text-slate-900">{value}</span>,
    },
    {
      key: 'id',
      header: 'Aksi',
      render: (_value, row) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label={`Ubah ${row.label}`} onClick={() => onEdit(row)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Hapus ${row.label}`}
            className="text-rose-600 hover:bg-rose-50"
            onClick={() => onDelete(row)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ]
}
