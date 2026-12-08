import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ListState } from '@/components/ui/list-state'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FORM_STATUS_LABELS, type FormStatus } from '@/lib/pra-asesmen'
import { usePraAssessments } from '../../asesi/pra-asesmen/-hooks'
import { PraAsesmenList } from './-components/pra-asesmen-list'

export const Route = createFileRoute('/validator/pra-asesmen/')({
  component: PraAsesmenListPage,
})

const PAGE_SIZE = 20

const STATUS_FILTERS: { value: FormStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'ACCEPTED', label: FORM_STATUS_LABELS.ACCEPTED },
  { value: 'VALIDATED', label: FORM_STATUS_LABELS.VALIDATED },
  { value: 'REJECTED', label: FORM_STATUS_LABELS.REJECTED },
]

/** Daftar Pra-Asesmen (FR.AK.01) yang perlu divalidasi. */
function PraAsesmenListPage() {
  const { auth } = Route.useRouteContext()
  const [status, setStatus] = useState<FormStatus | 'ALL'>('ALL')
  const { data, isLoading, isError } = usePraAssessments(
    { page: 1, limit: PAGE_SIZE, status: status === 'ALL' ? undefined : status },
    auth,
  )
  const items = data?.data ?? []

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Validasi Pra-Asesmen</h1>
        <p className="text-sm text-slate-500">Tinjau pengisian pra-asesmen asesi & asesor, lalu tetapkan validitasnya.</p>
      </div>

      <Tabs value={status} onValueChange={(value) => setStatus(value as FormStatus | 'ALL')}>
        <TabsList>
          {STATUS_FILTERS.map((filter) => (
            <TabsTrigger key={filter.value} value={filter.value}>
              {filter.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card>
        <CardHeader>
          <CardTitle>Daftar Pra-Asesmen</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={items.length === 0}
            loadingText="Memuat pra-asesmen..."
            errorText="Gagal memuat pra-asesmen."
            emptyText="Belum ada pra-asesmen untuk divalidasi."
          >
            <PraAsesmenList items={items} session={auth} />
          </ListState>
        </CardContent>
      </Card>
    </div>
  )
}
