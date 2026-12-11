// Definisi kolom tabel master Penyesuaian Wajar (FR.AK.07) untuk komponen DataTable.
//
// Dipisah dari halaman agar index.tsx lebih ringkas. Handler aksi baris
// (ubah/hapus) di-inject lewat factory karena bergantung pada state halaman.

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DataTableColumn } from '@/components/ui/table-list'
import { cn } from '@/lib/utils'
import type { ReasonableAdjustment } from './-types'

/** Handler aksi baris yang disediakan halaman. */
export type MasterColumnHandlers = {
  onEdit: (master: ReasonableAdjustment) => void
  onDelete: (master: ReasonableAdjustment) => void
}

/** Kolom tabel master Penyesuaian Wajar (Bagian A FR.AK.07). */
export function masterColumns({ onEdit, onDelete }: MasterColumnHandlers): DataTableColumn<ReasonableAdjustment>[] {
  return [
    {
      key: 'code',
      header: 'Kode',
      sortable: true,
      render: (_value, row) => (
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">{row.code}</code>
      ),
    },
    { key: 'characteristic', header: 'Karakteristik', sortable: true },
    {
      key: 'options',
      header: 'Opsi',
      render: (value: ReasonableAdjustment['options']) => <span className="text-slate-500">{value.length}</span>,
    },
    {
      key: 'is_active',
      header: 'Status',
      sortable: true,
      render: (value: boolean) => (
        <span
          className={cn(
            'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
            value ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
          )}
        >
          {value ? 'Aktif' : 'Nonaktif'}
        </span>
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
