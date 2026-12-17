// Definisi kolom tabel master Role untuk komponen DataTable.
//
// Dipisah dari halaman agar index.tsx lebih ringkas. Handler aksi baris
// (ubah/hapus) di-inject lewat factory karena bergantung pada state halaman.

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DataTableColumn } from '@/components/ui/table-list'
import type { Role } from './-types'

/** Handler aksi baris yang disediakan halaman. */
export type RoleColumnHandlers = {
  onEdit: (role: Role) => void
  onDelete: (role: Role) => void
}

/** Kolom tabel master Role. */
export function roleColumns({ onEdit, onDelete }: RoleColumnHandlers): DataTableColumn<Role>[] {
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
      key: 'name',
      header: 'Nama',
      sortable: true,
      render: (value: string) => <span className="font-medium text-slate-900">{value}</span>,
    },
    {
      key: 'description',
      header: 'Deskripsi',
      render: (value: string | null | undefined) => value || <span className="text-slate-400">—</span>,
    },
    {
      key: 'id',
      header: 'Aksi',
      render: (_value, row) => {
        // Role admin tidak boleh dihapus.
        const protectedAdmin =
          row.code.trim().toLowerCase() === 'admin' || row.name.trim().toLowerCase() === 'admin'
        return (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label={`Ubah ${row.name}`} onClick={() => onEdit(row)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Hapus ${row.name}`}
              title={protectedAdmin ? 'Role admin tidak dapat dihapus' : undefined}
              className="text-rose-600 hover:bg-rose-50"
              disabled={protectedAdmin}
              onClick={() => onDelete(row)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )
      },
    },
  ]
}
