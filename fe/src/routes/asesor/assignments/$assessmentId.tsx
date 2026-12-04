import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/back-link'
import { ApplicationReview } from '../../admin_lsp/-components/application-review'
import { AsesorReviewPanel } from '../-components/asesor-review-panel'
import { AsesorUnitVerdict } from '../-components/asesor-unit-verdict'

export const Route = createFileRoute('/asesor/assignments/$assessmentId')({ component: AsesorAssignmentDetailPage })

function AsesorAssignmentDetailPage() {
  const { assessmentId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const session = auth!

  return (
    <div className="space-y-5">
      <BackLink to="/asesor/assignments" label="Kembali ke Penugasan Saya" />
      <ApplicationReview
        assessmentId={assessmentId}
        session={session}
        title="Penilaian Penugasan"
        renderUnitVerdict={(unit) => (
          <AsesorUnitVerdict assessmentId={assessmentId} session={session} unit={unit} />
        )}
        footer={({ applicationDetail, assessment, units, tukName, preAssessment }) => (
          <AsesorReviewPanel
            assessmentId={assessmentId}
            session={session}
            assessment={assessment}
            units={units}
            scheduledDate={applicationDetail.schedule?.scheduled_date}
            isOnline={applicationDetail.schedule?.is_online}
            tukName={tukName}
            preAssessment={preAssessment}
          />
        )}
      />
    </div>
  )
}
