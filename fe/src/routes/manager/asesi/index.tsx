import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { DataTable } from '@/components/ui/table-list'
import { AsesiProfileDialog } from './-components/asesi-profile-dialog'
import { asesiDirectoryColumns } from './-columns'
import { useAsesiDirectory } from './-hooks'
import type { AsesiProfile } from './-types'

export const Route = createFileRoute('/manager/asesi/')({
  component: AsesiDirectoryPage,
})

// Ambil seluruh baris lalu biarkan DataTable menangani pencarian/pengurutan/paginasi
// di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function AsesiDirectoryPage() {
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError } = useAsesiDirectory({ page: 1, limit: FETCH_LIMIT }, auth)

  const [viewing, setViewing] = useState<AsesiProfile | null>(null)

  const items = data?.data ?? []

  const columns = useMemo(() => asesiDirectoryColumns({ onViewProfile: (asesi) => setViewing(asesi) }), [])

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Daftar Asesi</h1>
        <p className="text-sm text-slate-500">Profil asesi beserta data biodata dan pekerjaannya.</p>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari asesi..."
        emptyMessage={isError ? 'Gagal memuat data asesi.' : 'Belum ada data asesi.'}
      />

      <AsesiProfileDialog
        open={Boolean(viewing)}
        onOpenChange={(open) => {
          if (!open) setViewing(null)
        }}
        asesi={viewing}
        session={auth}
      />
    </div>
  )
}
