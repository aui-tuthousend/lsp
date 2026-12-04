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

export const Route = createFileRoute('/asesor/pra-asesmen/$applicationId')({
  component: PraAsesmenDetailPage,
})

/**
 * Laman detail Pra-Asesmen (asesor) berupa stepper dokumen. Memakai komponen
 * bersama di `@/components/pra-asesmen` dengan kapabilitas role "asesor"
 * (asesor mengisi hampir semua dokumen).
 *
 * SCAFFOLD: tiap step masih memakai data contoh — integrasi backend menyusul.
 */
function PraAsesmenDetailPage() {
  const { applicationId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const [activeIndex, setActiveIndex] = useState(0)
  const step = PRA_ASESMEN_STEPS[activeIndex]
  const capabilities = PRA_ASESMEN_CAPABILITIES.asesor[step.key]

  return (
    <div className="space-y-5">
      <div>
        <BackLink to="/asesor/pra-asesmen" label="Kembali ke Pra-Asesmen" className="mb-2" />
        <h1 className="text-lg font-semibold text-slate-900">Pra-Asesmen</h1>
        <p className="text-sm text-slate-500">Permohonan {applicationId}</p>
      </div>

      <PreviewNotice />

      <PraAsesmenWizard steps={PRA_ASESMEN_STEPS} activeIndex={activeIndex} onNavigate={setActiveIndex}>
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
