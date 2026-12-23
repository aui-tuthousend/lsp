// Definisi kolom tabel master MUK untuk komponen DataTable.
//
// Dipisah dari halaman agar index.tsx lebih ringkas. Handler aksi baris
// (ubah/hapus/toggle aktif) di-inject lewat factory karena bergantung pada
// state halaman.

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import type { DataTableColumn } from '@/components/ui/table-list'
import type { MUK } from './-types'

/** Handler aksi baris yang disediakan halaman. */
export type MUKColumnHandlers = {
  onEdit: (muk: MUK) => void
  onDelete: (muk: MUK) => void
  /** Aktifkan/nonaktifkan MUK (hanya satu MUK yang boleh aktif). */
  onToggleActive: (muk: MUK, next: boolean) => void
}

/** Kolom tabel master MUK. */
export function mukColumns({ onEdit, onDelete, onToggleActive }: MUKColumnHandlers): DataTableColumn<MUK>[] {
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
      key: 'is_active',
      header: 'Status',
      sortable: true,
      render: (value: boolean, row) => (
        <div className="flex items-center gap-2">
          <Switch
            checked={value}
            onCheckedChange={(next) => onToggleActive(row, next)}
            aria-label={`${value ? 'Nonaktifkan' : 'Aktifkan'} ${row.code}`}
          />
          <span className={value ? 'text-xs font-medium text-emerald-700' : 'text-xs font-medium text-slate-500'}>
            {value ? 'Aktif' : 'Nonaktif'}
          </span>
        </div>
      ),
    },
    {
      key: 'id',
      header: 'Aksi',
      render: (_value, row) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label={`Ubah ${row.code}`} onClick={() => onEdit(row)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Hapus ${row.code}`}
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
