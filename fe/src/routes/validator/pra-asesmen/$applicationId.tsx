import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import {
  PRA_ASESMEN_CAPABILITIES,
  PRA_ASESMEN_STEPS,
  PraAsesmenStepContent,
  PraAsesmenWizard,
} from '@/components/pra-asesmen'
import { BackLink } from '@/components/ui/back-link'
import { PreviewNotice } from '@/components/ui/preview-notice'
import { ValidatorDecisionPanel } from './-components/validator-decision-panel'

export const Route = createFileRoute('/validator/pra-asesmen/$applicationId')({
  component: PraAsesmenValidatePage,
})

/**
 * Laman validasi Pra-Asesmen (validator) berupa stepper dokumen. Memakai
 * komponen bersama di `@/components/pra-asesmen` dengan kapabilitas role
 * "validator" (read-only semua), plus panel keputusan akhir.
 */
function PraAsesmenValidatePage() {
  const { applicationId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const [activeIndex, setActiveIndex] = useState(0)
  const step = PRA_ASESMEN_STEPS[activeIndex]
  const capabilities = PRA_ASESMEN_CAPABILITIES.validator[step.key]

  return (
    <div className="space-y-5">
      <div>
        <BackLink to="/validator/pra-asesmen" label="Kembali ke Validasi Pra-Asesmen" className="mb-2" />
        <h1 className="text-lg font-semibold text-slate-900">Validasi Pra-Asesmen</h1>
        <p className="text-sm text-slate-500">Permohonan {applicationId}</p>
      </div>

      <PreviewNotice />

      <PraAsesmenWizard
        steps={PRA_ASESMEN_STEPS}
        activeIndex={activeIndex}
        onNavigate={setActiveIndex}
        panel={<ValidatorDecisionPanel applicationId={applicationId} session={auth} />}
      >
        <PraAsesmenStepContent
          stepKey={step.key}
          capabilities={capabilities}
          applicationId={applicationId}
          session={auth}
        />
      </PraAsesmenWizard>
    </div>
  )
}
