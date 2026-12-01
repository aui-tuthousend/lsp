import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AssessmentList } from './-components/assessment-list'
import { ASSESSMENT_STATUS_LABELS } from './-helpers'
import { useMyAssessments } from './-hooks'
import type { AssessmentStatus } from './-types'

export const Route = createFileRoute('/asesi/asesmen-mandiri/')({
  component: AsesmenMandiriHome,
})

const PAGE_SIZE = 20

const STATUS_FILTERS: { value: AssessmentStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'DRAFT', label: ASSESSMENT_STATUS_LABELS.DRAFT },
  { value: 'SUBMITTED', label: ASSESSMENT_STATUS_LABELS.SUBMITTED },
  { value: 'REVIEWED', label: ASSESSMENT_STATUS_LABELS.REVIEWED },
  { value: 'APPROVED', label: ASSESSMENT_STATUS_LABELS.APPROVED },
]

function AsesmenMandiriHome() {
  const { auth } = Route.useRouteContext()
  const [status, setStatus] = useState<AssessmentStatus | 'ALL'>('ALL')
  const { data, isLoading, isError } = useMyAssessments(
    { page: 1, limit: PAGE_SIZE, status: status === 'ALL' ? undefined : status },
    auth,
  )

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Asesmen Mandiri</h1>
        <p className="text-sm text-slate-500">Pernyataan kompetensi per unit kompetensi (FR.APL.02).</p>
      </div>

      <Tabs value={status} onValueChange={(value) => setStatus(value as AssessmentStatus | 'ALL')}>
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
          <CardTitle>Daftar Asesmen Mandiri</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <AssessmentList items={data?.data ?? []} isLoading={isLoading} isError={isError} />
        </CardContent>
      </Card>
    </div>
  )
}
