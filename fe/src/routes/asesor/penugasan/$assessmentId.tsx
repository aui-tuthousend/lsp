import { createFileRoute } from '@tanstack/react-router'
import { ApplicationReview } from '../../admin_lsp/-components/application-review'
import { AsesorDecisionPanel } from '../-components/asesor-decision-panel'

export const Route = createFileRoute('/asesor/penugasan/$assessmentId')({ component: AsesorPenugasanPage })

function AsesorPenugasanPage() {
  const { assessmentId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const session = auth!

  return (
    <ApplicationReview
      assessmentId={assessmentId}
      session={session}
      backTo="/asesor"
      backLabel="Kembali ke daftar"
      title="Penugasan Asesor"
      footer={({ applicationDetail }) => (
        <AsesorDecisionPanel
          application={applicationDetail.application}
          assignment={applicationDetail.assignment ?? null}
          session={session}
        />
      )}
    />
  )
}
