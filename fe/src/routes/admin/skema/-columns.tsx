// Definisi kolom tabel master Skema Sertifikasi untuk komponen DataTable.
//
// Dipisah dari halaman agar index.tsx lebih ringkas. Handler aksi baris
// (ubah/hapus) di-inject lewat factory karena bergantung pada state halaman.

import { Link } from '@tanstack/react-router'
import { Layers, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DataTableColumn } from '@/components/ui/table-list'
import { cn } from '@/lib/utils'
import type { CertificationSchema } from './-types'

/** Handler aksi baris yang disediakan halaman. */
export type SchemaColumnHandlers = {
  onEdit: (schema: CertificationSchema) => void
  onDelete: (schema: CertificationSchema) => void
}

/** Kolom tabel master Skema Sertifikasi. */
export function schemaColumns({ onEdit, onDelete }: SchemaColumnHandlers): DataTableColumn<CertificationSchema>[] {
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
      key: 'schema_code',
      header: 'Nomor Skema',
      render: (value: string | null | undefined) => value || <span className="text-slate-400">—</span>,
    },
    {
      key: 'is_active',
      header: 'Status',
      sortable: true,
      render: (value: boolean) => (
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-xs font-medium',
            value ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
          )}
        >
          {value ? 'Aktif' : 'Tidak aktif'}
        </span>
      ),
    },
    {
      key: 'id',
      header: 'Aksi',
      render: (_value, row) => (
        <div className="flex items-center gap-1">
          <Link
            to="/admin/skema/$schemaId"
            params={{ schemaId: row.id }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            <Layers className="h-4 w-4" />
            Struktur
          </Link>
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
