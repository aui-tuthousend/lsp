import { useState, type ReactNode } from 'react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePraAssessmentDetail } from '@/routes/asesi/pra-asesmen/-hooks'
import type { Session } from '@/lib/auth/types'
import { PRA_ASESMEN_CAPABILITIES } from './capabilities'
import { PraAsesmenWizard } from './pra-asesmen-wizard'
import { RevisionNotice } from './revision-notice'
import { PRA_ASESMEN_PHASES, PraAsesmenStepContent } from './steps'
import type { PraAsesmenRole } from './types'

export type PraAsesmenWorkspaceProps = {
  role: PraAsesmenRole
  applicationId: string
  session: Session | null
  /**
   * Panel aksi khas role (mis. keputusan validator). Ditampilkan pada fase
   * Pra-Asesmen saja, karena keputusan/validasi melekat pada fase itu.
   */
  panel?: ReactNode
}

/**
 * Ruang kerja pra-asesmen: pemilih fase (tab) + stepper dokumen per fase.
 * Fase 1 = Pra-Asesmen (AK.07/AK.04/AK.01/MAPA), fase 2 = Pelaksanaan & Pasca
 * Asesmen (AK.02/AK.03). Berpindah fase mengembalikan ke step pertama fase itu.
 */
export function PraAsesmenWorkspace({ role, applicationId, session, panel }: PraAsesmenWorkspaceProps) {
  const [phaseIndex, setPhaseIndex] = useState(0)
  const [stepIndex, setStepIndex] = useState(0)
  const { data: detail } = usePraAssessmentDetail(applicationId, session)

  const phase = PRA_ASESMEN_PHASES[phaseIndex]
  const step = phase.steps[stepIndex]
  const capabilities = PRA_ASESMEN_CAPABILITIES[role][step.key]

  function selectPhase(nextIndex: number) {
    if (nextIndex === phaseIndex) return
    setPhaseIndex(nextIndex)
    setStepIndex(0)
  }

  return (
    <div className="space-y-5">
      {role !== 'validator' && detail?.status === 'REJECTED' ? (
        <RevisionNotice note={detail.validation_note} validatedAt={detail.validated_at} />
      ) : null}
      <Tabs
        value={phase.key}
        onValueChange={(value) => {
          const nextIndex = PRA_ASESMEN_PHASES.findIndex((item) => item.key === value)
          if (nextIndex >= 0) selectPhase(nextIndex)
        }}
      >
        <TabsList>
          {PRA_ASESMEN_PHASES.map((item) => (
            <TabsTrigger key={item.key} value={item.key}>
              {item.title}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <PraAsesmenWizard
        steps={phase.steps}
        activeIndex={stepIndex}
        onNavigate={setStepIndex}
        panel={phase.key === 'pra-asesmen' ? panel : undefined}
      >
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
