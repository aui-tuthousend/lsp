// Definisi kolom tabel master Staff untuk komponen DataTable.
//
// Dipisah dari halaman agar index.tsx lebih ringkas. Handler aksi baris
// (ubah/hapus) di-inject lewat factory karena bergantung pada state halaman.

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DataTableColumn } from '@/components/ui/table-list'
import { roleLabel, type StaffRoleOption } from './-schemas'
import type { Staff } from './-types'

/** Handler aksi baris yang disediakan halaman. */
export type StaffColumnHandlers = {
  onEdit: (staff: Staff) => void
  onDelete: (staff: Staff) => void
  roleOptions: StaffRoleOption[]
}

/** Kolom tabel master Staff (semua role kecuali asesi & asesor). */
export function staffColumns({ onEdit, onDelete, roleOptions }: StaffColumnHandlers): DataTableColumn<Staff>[] {
  return [
    {
      key: 'name',
      header: 'Nama',
      sortable: true,
      render: (_value, row) => (
        <div>
          <div className="font-medium text-slate-900">{row.name}</div>
          <div className="truncate text-xs text-slate-400">{row.email}</div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      sortable: true,
      render: (value: string) => (
        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
          {roleLabel(value, roleOptions)}
        </span>
      ),
    },
    {
      key: 'phone',
      header: 'Kontak',
      render: (_value, row) => (
        <div className="text-slate-600">
          <div>{row.phone ?? <span className="text-slate-400">—</span>}</div>
          {row.nomor_registrasi ? <div className="text-xs text-slate-400">{row.nomor_registrasi}</div> : null}
        </div>
      ),
    },
    {
      key: 'id',
      header: 'Aksi',
      render: (_value, row) => {
        // Akun admin tidak boleh dihapus.
        const protectedAdmin = row.name.trim().toLowerCase() === 'admin'
        return (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label={`Ubah ${row.name}`} onClick={() => onEdit(row)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Hapus ${row.name}`}
              title={protectedAdmin ? 'Akun admin tidak dapat dihapus' : undefined}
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
