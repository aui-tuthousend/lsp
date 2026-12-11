// Definisi kolom tabel master TUK (Tempat Uji Kompetensi) untuk komponen DataTable.
//
// Dipisah dari halaman agar index.tsx lebih ringkas. Handler aksi baris
// (ubah/hapus) di-inject lewat factory karena bergantung pada state halaman.

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DataTableColumn } from '@/components/ui/table-list'
import type { TUK } from './-types'

/** Handler aksi baris yang disediakan halaman. */
export type TukColumnHandlers = {
  onEdit: (tuk: TUK) => void
  onDelete: (tuk: TUK) => void
}

/** Kolom tabel master TUK. */
export function tukColumns({ onEdit, onDelete }: TukColumnHandlers): DataTableColumn<TUK>[] {
  return [
    {
      key: 'name',
      header: 'Nama',
      sortable: true,
      render: (value: string) => <span className="font-medium text-slate-900">{value}</span>,
    },
    {
      key: 'email',
      header: 'Kontak',
      render: (_value, row) => (
        <div className="text-slate-600">
          <div className="truncate">{row.email}</div>
          <div className="text-xs text-slate-400">{row.phone}</div>
        </div>
      ),
    },
    {
      key: 'city',
      header: 'Wilayah',
      render: (_value, row) => (
        <span className="text-slate-600">
          {row.city}, {row.province}
        </span>
      ),
    },
    {
      key: 'id',
      header: 'Aksi',
      render: (_value, row) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label={`Ubah ${row.name}`} onClick={() => onEdit(row)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Hapus ${row.name}`}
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
