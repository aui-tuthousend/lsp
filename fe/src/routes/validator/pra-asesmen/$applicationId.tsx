import { createFileRoute } from '@tanstack/react-router'
import { PraAsesmenWorkspace } from '@/components/pra-asesmen'
import { ExportPraAsesmenButton } from '@/components/export/export-pra-asesmen-dialog'
import { BackLink } from '@/components/ui/back-link'
import { PreviewNotice } from '@/components/ui/preview-notice'
import { ValidatorDecisionPanel } from './-components/validator-decision-panel'

export const Route = createFileRoute('/validator/pra-asesmen/$applicationId')({
  component: PraAsesmenValidatePage,
})

/**
 * Laman validasi Pra-Asesmen (validator). Dua fase (tab): Pra-Asesmen (AK.07/
 * AK.04/AK.01/MAPA) dan Pelaksanaan & Pasca Asesmen (AK.02/AK.03). Kapabilitas
 * role "validator" (read-only semua), plus panel keputusan akhir pada fase
 * Pra-Asesmen.
 */
function PraAsesmenValidatePage() {
  const { applicationId } = Route.useParams()
  const { auth } = Route.useRouteContext()

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <BackLink to="/validator/pra-asesmen" label="Kembali ke Validasi Pra-Asesmen" />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Validasi Pra-Asesmen</h1>
            <p className="text-sm text-slate-500">Permohonan {applicationId}</p>
          </div>
          {auth ? <ExportPraAsesmenButton applicationId={applicationId} session={auth} /> : null}
        </div>
      </div>

      <PreviewNotice />

      <PraAsesmenWorkspace
        role="validator"
        applicationId={applicationId}
        session={auth}
        panel={<ValidatorDecisionPanel applicationId={applicationId} session={auth} />}
      />
    </div>
  )
}
