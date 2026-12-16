// Definisi kolom tabel directory asesi untuk komponen DataTable.

import { Eye } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DataTableColumn } from '@/components/ui/table-list'
import type { AsesiProfile } from './-types'

/** Handler aksi baris yang disediakan halaman. */
export type AsesiDirectoryColumnHandlers = {
  onViewProfile: (asesi: AsesiProfile) => void
}

/** Gabungkan kota & provinsi menjadi "Kota, Provinsi" (kosong bila keduanya kosong). */
function formatRegion(city?: string | null, province?: string | null): string {
  return [city, province].filter(Boolean).join(', ')
}

/** Kolom tabel directory asesi (biodata + aksi lihat profil). */
export function asesiDirectoryColumns({
  onViewProfile,
}: AsesiDirectoryColumnHandlers): DataTableColumn<AsesiProfile>[] {
  return [
    {
      key: 'full_name',
      header: 'Nama',
      sortable: true,
      render: (_value, row) => (
        <div>
          <div className="font-medium text-slate-900">{row.full_name}</div>
          <div className="truncate text-xs text-slate-400">NIK {row.nik || '—'}</div>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Kontak',
      render: (value: string) => value || <span className="text-slate-400">—</span>,
    },
    {
      key: 'city',
      header: 'Domisili',
      render: (_value, row) => formatRegion(row.city, row.province) || <span className="text-slate-400">—</span>,
    },
    {
      key: 'id',
      header: 'Aksi',
      render: (_value, row) => (
        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => onViewProfile(row)}>
          <Eye className="h-3.5 w-3.5" />
          Lihat
        </Button>
      ),
    },
  ]
}
