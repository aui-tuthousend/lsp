// Definisi kolom tabel master Potensi Asesi untuk komponen DataTable.
//
// Dipisah dari halaman agar index.tsx lebih ringkas. Handler aksi baris
// (ubah/hapus) dan peta kode instrumen di-inject lewat factory karena bergantung
// pada state halaman.

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DataTableColumn } from '@/components/ui/table-list'
import { cn } from '@/lib/utils'
import type { AsesiPotential } from './-types'

/** Handler aksi baris + lookup kode instrumen yang disediakan halaman. */
export type PotentialColumnHandlers = {
  onEdit: (potential: AsesiPotential) => void
  onDelete: (potential: AsesiPotential) => void
  /** Map id instrumen → kode (mis. IA.01) untuk menampilkan instrumen terkait. */
  instrumentCodes: Map<string, string>
}

/** Kolom tabel master Potensi Asesi. */
export function potentialColumns({
  onEdit,
  onDelete,
  instrumentCodes,
}: PotentialColumnHandlers): DataTableColumn<AsesiPotential>[] {
  return [
    {
      key: 'code',
      header: 'Kode',
      sortable: true,
      render: (_value, row) => (
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">{row.code}</code>
      ),
    },
    { key: 'label', header: 'Label', sortable: true },
    {
      key: 'instrument_ids',
      header: 'Instrumen',
      render: (value: string[]) =>
        value.length === 0 ? (
          <span className="text-slate-400">—</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {value.map((id) => (
              <span key={id} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                {instrumentCodes.get(id) ?? id}
              </span>
            ))}
          </div>
        ),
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
