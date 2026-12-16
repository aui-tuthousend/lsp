// Definisi kolom tabel directory asesor untuk komponen DataTable.

import { Award } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DataTableColumn } from '@/components/ui/table-list'
import type { AsesorProfile } from './-types'

/** Handler aksi baris yang disediakan halaman. */
export type AsesorDirectoryColumnHandlers = {
  onViewCertifications: (asesor: AsesorProfile) => void
}

/** Gabungkan kota & provinsi menjadi "Kota, Provinsi" (kosong bila keduanya kosong). */
function formatRegion(city?: string | null, province?: string | null): string {
  return [city, province].filter(Boolean).join(', ')
}

/** Kolom tabel directory asesor (profil + aksi lihat sertifikasi). */
export function asesorDirectoryColumns({
  onViewCertifications,
}: AsesorDirectoryColumnHandlers): DataTableColumn<AsesorProfile>[] {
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
      header: 'Sertifikasi',
      render: (_value, row) => (
        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => onViewCertifications(row)}>
          <Award className="h-3.5 w-3.5" />
          Lihat
        </Button>
      ),
    },
  ]
}
