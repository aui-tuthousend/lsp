import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/back-link'
import { ApplicationReview } from '../../admin_lsp/-components/application-review'
import { AsesorDecisionPanel } from '../-components/asesor-decision-panel'

export const Route = createFileRoute('/asesor/penugasan/$assessmentId')({ component: AsesorPenugasanPage })

function AsesorPenugasanPage() {
  const { assessmentId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const session = auth!

  return (
    <div className="space-y-5">
      <BackLink to="/asesor" label="Kembali ke daftar" />
      <ApplicationReview
        assessmentId={assessmentId}
        session={session}
        title="Penugasan Asesor"
        footer={({ applicationDetail }) => (
          <AsesorDecisionPanel
            application={applicationDetail.application}
            assignment={applicationDetail.assignment ?? null}
            session={session}
          />
        )}
      />
    </div>
  )
}
