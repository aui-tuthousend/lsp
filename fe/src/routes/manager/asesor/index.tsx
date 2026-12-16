import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { DataTable } from '@/components/ui/table-list'
import { AsesorCertificationsDialog } from './-components/asesor-certifications-dialog'
import { asesorDirectoryColumns } from './-columns'
import { useAsesorDirectory } from './-hooks'
import type { AsesorProfile } from './-types'

export const Route = createFileRoute('/manager/asesor/')({
  component: AsesorDirectoryPage,
})

// Ambil seluruh baris lalu biarkan DataTable menangani pencarian/pengurutan/paginasi
// di sisi klien (batas API = 100/permintaan).
const FETCH_LIMIT = 100

function AsesorDirectoryPage() {
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError } = useAsesorDirectory({ page: 1, limit: FETCH_LIMIT }, auth)

  const [viewing, setViewing] = useState<AsesorProfile | null>(null)

  const items = data?.data ?? []

  const columns = useMemo(
    () => asesorDirectoryColumns({ onViewCertifications: (asesor) => setViewing(asesor) }),
    [],
  )

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Daftar Asesor</h1>
        <p className="text-sm text-slate-500">Profil asesor beserta sertifikasinya.</p>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Cari asesor..."
        emptyMessage={isError ? 'Gagal memuat data asesor.' : 'Belum ada data asesor.'}
      />

      <AsesorCertificationsDialog
        open={Boolean(viewing)}
        onOpenChange={(open) => {
          if (!open) setViewing(null)
        }}
        asesor={viewing}
        session={auth}
      />
    </div>
  )
}
