import { createFileRoute } from '@tanstack/react-router'
import { ApplicationReview } from '../../admin_lsp/-components/application-review'
import { AsesorUnitVerdict } from '../-components/asesor-unit-verdict'

export const Route = createFileRoute('/asesor/assignments/$assessmentId')({ component: AsesorAssignmentDetailPage })

function AsesorAssignmentDetailPage() {
  const { assessmentId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const session = auth!

  return (
    <ApplicationReview
      assessmentId={assessmentId}
      session={session}
      backTo="/asesor/assignments"
      backLabel="Kembali ke Penugasan Saya"
      title="Penilaian Penugasan"
      renderUnitVerdict={(unit) => (
        <AsesorUnitVerdict assessmentId={assessmentId} session={session} unit={unit} />
      )}
    />
  )
}
