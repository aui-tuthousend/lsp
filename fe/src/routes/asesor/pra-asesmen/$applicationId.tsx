import { createFileRoute } from '@tanstack/react-router'
import { PraAsesmenWorkspace } from '@/components/pra-asesmen'
import { ExportPraAsesmenButton } from '@/components/export/export-pra-asesmen-dialog'
import { BackLink } from '@/components/ui/back-link'
import { PreviewNotice } from '@/components/ui/preview-notice'

export const Route = createFileRoute('/asesor/pra-asesmen/$applicationId')({
  component: PraAsesmenDetailPage,
})

/**
 * Laman detail Pra-Asesmen (asesor). Dua fase (tab): Pra-Asesmen (AK.07/AK.04/
 * AK.01/MAPA) dan Pelaksanaan & Pasca Asesmen (AK.02/AK.03), memakai komponen
 * bersama di `@/components/pra-asesmen` dengan kapabilitas role "asesor".
 *
 * SCAFFOLD: step AK.02/AK.03 masih data contoh — integrasi backend menyusul.
 */
function PraAsesmenDetailPage() {
  const { applicationId } = Route.useParams()
  const { auth } = Route.useRouteContext()

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <BackLink to="/asesor/pra-asesmen" label="Kembali ke Pra-Asesmen" />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Pra-Asesmen</h1>
            <p className="text-sm text-slate-500">Permohonan {applicationId}</p>
          </div>
          {auth ? <ExportPraAsesmenButton applicationId={applicationId} session={auth} /> : null}
        </div>
      </div>

      <PreviewNotice />

      <PraAsesmenWorkspace role="asesor" applicationId={applicationId} session={auth} />
    </div>
  )
}
