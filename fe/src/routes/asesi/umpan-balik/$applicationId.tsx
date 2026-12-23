import { createFileRoute } from '@tanstack/react-router'
import { UmpanBalikDetail } from '@/components/pra-asesmen'
import { BackLink } from '@/components/ui/back-link'

export const Route = createFileRoute('/asesi/umpan-balik/$applicationId')({
  component: UmpanBalikDetailPage,
})

/**
 * Detail Umpan Balik Asesi (FR.AK.03): asesi mengisi jawaban per komponen,
 * mengajukan, lalu menandatangani via QR.
 */
function UmpanBalikDetailPage() {
  const { applicationId } = Route.useParams()
  const { auth } = Route.useRouteContext()

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <BackLink to="/asesi/umpan-balik" label="Kembali ke Umpan Balik" />
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Umpan Balik</h1>
          <p className="text-sm text-slate-500">Umpan balik asesi (FR.AK.03) — permohonan {applicationId}</p>
        </div>
      </div>

      <UmpanBalikDetail role="asesi" applicationId={applicationId} session={auth} />
    </div>
  )
}
