// Definisi kolom tabel master asesor untuk komponen DataTable.
//
// Dipisah dari halaman agar index.tsx lebih ringkas. Handler aksi baris
// (ubah/hapus) di-inject lewat factory karena bergantung pada state halaman.

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DataTableColumn } from '@/components/ui/table-list'
import type { AsesorProfile } from './-types'

/** Handler aksi baris yang disediakan halaman. */
export type AsesorColumnHandlers = {
  onEdit: (asesor: AsesorProfile) => void
  onDelete: (asesor: AsesorProfile) => void
}

/** Gabungkan kota & provinsi menjadi "Kota, Provinsi" (kosong bila keduanya kosong). */
function formatRegion(city?: string | null, province?: string | null): string {
  return [city, province].filter(Boolean).join(', ')
}

/** Kolom tabel master asesor. */
export function asesorColumns({ onEdit, onDelete }: AsesorColumnHandlers): DataTableColumn<AsesorProfile>[] {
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
      key: 'tuk_name',
      header: 'TUK',
      render: (value: string | null | undefined) => value || <span className="text-slate-400">—</span>,
    },
    {
      key: 'city',
      header: 'Domisili',
      render: (_value, row) => formatRegion(row.city, row.province) || <span className="text-slate-400">—</span>,
    },
    {
      key: 'daily_assignment_limit',
      header: 'Batas Harian',
      sortable: true,
      render: (value: number) => (value === 0 ? 'Tanpa batas' : value),
    },
    {
      key: 'user_id',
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
