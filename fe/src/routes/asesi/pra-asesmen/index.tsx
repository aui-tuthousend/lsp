import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, Layers, User } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FormStatusBadge } from '@/components/ui/form-status-badge'
import { PreviewNotice } from '@/components/ui/preview-notice'
import type { FormStatus } from '@/lib/pra-asesmen'

export const Route = createFileRoute('/asesi/pra-asesmen/')({
  component: PraAsesmenListPage,
})

/**
 * Daftar Pra-Asesmen (FR.AK.01) untuk asesi. Masih shell UI statis (data
 * contoh) — belum tersambung ke backend.
 */
type PraAsesmenRow = {
  applicationId: string
  code: string
  schemaName: string
  schemaCode: string
  status: FormStatus
}

const SAMPLE: PraAsesmenRow[] = [
  { applicationId: 'sample-app-1', code: 'FR.AK.01-2025-0001', schemaName: 'Junior Web Developer', schemaCode: 'SKM-001', status: 'DRAFT' },
  { applicationId: 'sample-app-2', code: 'FR.AK.01-2025-0002', schemaName: 'Data Analyst', schemaCode: 'SKM-014', status: 'ACCEPTED' },
  { applicationId: 'sample-app-3', code: 'FR.AK.01-2025-0003', schemaName: 'Network Administrator', schemaCode: 'SKM-007', status: 'DRAFT' },
]

function PraAsesmenListPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Pra-Asesmen</h1>
        <p className="text-sm text-slate-500">Pra-asesmen & persetujuan asesmen (FR.AK.01).</p>
      </div>

      <PreviewNotice />

      <Card>
        <CardHeader>
          <CardTitle>Daftar Pra-Asesmen</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid gap-3">
            {SAMPLE.map((item) => (
              <PraAsesmenItem key={item.applicationId} item={item} />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function PraAsesmenItem({ item }: { item: PraAsesmenRow }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 font-medium text-slate-900">
            <User className="h-4 w-4 text-slate-400" />
            {item.code}
          </span>
          <FormStatusBadge status={item.status} />
        </div>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <Layers className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-medium">{item.schemaName}</span>
          <span className="text-slate-400">· {item.schemaCode}</span>
        </p>
      </div>
      <Link
        to="/asesi/pra-asesmen/$applicationId"
        params={{ applicationId: item.applicationId }}
        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium transition-colors hover:bg-slate-50"
      >
        Buka
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  )
}
