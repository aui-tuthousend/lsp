import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/back-link'
import { ApplicationReview } from '../../admin_lsp/-components/application-review'
import { AsesorReviewPanel } from '../-components/asesor-review-panel'
import { AsesorElementVerdict } from '../-components/asesor-element-verdict'
import { AsesorCriteriaScore } from '../-components/asesor-criteria-score'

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
        renderElementVerdict={(element) => (
          <AsesorElementVerdict assessmentId={assessmentId} session={session} element={element} />
        )}
        renderCriteriaControl={(criteria) => (
          <AsesorCriteriaScore assessmentId={assessmentId} session={session} criterion={criteria} />
        )}
        footer={({ applicationDetail, assessment, elements, tukName, preAssessment }) => (
          <AsesorReviewPanel
            assessmentId={assessmentId}
            session={session}
            assessment={assessment}
            elements={elements}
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
