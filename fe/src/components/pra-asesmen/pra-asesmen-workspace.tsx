import { useState, type ReactNode } from 'react'
import { usePraAssessmentDetail } from '@/routes/asesi/pra-asesmen/-hooks'
import type { Session } from '@/lib/auth/types'
import { PRA_ASESMEN_CAPABILITIES } from './capabilities'
import { PraAsesmenWizard } from './pra-asesmen-wizard'
import { RevisionNotice } from './revision-notice'
import { PRA_ASESMEN_STEPS, PraAsesmenStepContent } from './steps'
import type { PraAsesmenRole } from './types'

export type PraAsesmenWorkspaceProps = {
  role: PraAsesmenRole
  applicationId: string
  session: Session | null
  /** Panel aksi khas role (mis. keputusan validator), ditampilkan di bawah step. */
  panel?: ReactNode
}

/**
 * Ruang kerja pra-asesmen: stepper dokumen fase Pra-Asesmen (AK.07, AK.04,
 * AK.01, MAPA.01–02). AK.02 (rekaman) & AK.03 (umpan balik) punya laman sendiri,
 * sehingga ruang kerja ini tidak lagi memakai tab fase.
 */
export function PraAsesmenWorkspace({ role, applicationId, session, panel }: PraAsesmenWorkspaceProps) {
  const [stepIndex, setStepIndex] = useState(0)
  const { data: detail } = usePraAssessmentDetail(applicationId, session)

  const step = PRA_ASESMEN_STEPS[stepIndex]
  const capabilities = PRA_ASESMEN_CAPABILITIES[role][step.key]

  return (
    <div className="space-y-5">
      {role !== 'validator' && detail?.status === 'REJECTED' ? (
        <RevisionNotice note={detail.validation_note} validatedAt={detail.validated_at} />
      ) : null}

      <PraAsesmenWizard steps={PRA_ASESMEN_STEPS} activeIndex={stepIndex} onNavigate={setStepIndex} panel={panel}>
        <PraAsesmenStepContent
          stepKey={step.key}
          capabilities={capabilities}
          applicationId={applicationId}
          session={session}
        />
      </PraAsesmenWizard>
    </div>
  )
}
