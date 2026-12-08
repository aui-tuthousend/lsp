import { createFileRoute } from '@tanstack/react-router'
import { PraAsesmenWorkspace } from '@/components/pra-asesmen'
import { ExportPraAsesmenButton } from '@/components/export/export-pra-asesmen-dialog'
import { BackLink } from '@/components/ui/back-link'
import { PreviewNotice } from '@/components/ui/preview-notice'

export const Route = createFileRoute('/asesi/pra-asesmen/$applicationId')({
  component: PraAsesmenDetailPage,
})

/**
 * Laman detail Pra-Asesmen (asesi). Dua fase (tab): Pra-Asesmen (AK.07/AK.04/
 * AK.01/MAPA) dan Pelaksanaan & Pasca Asesmen (AK.02/AK.03). Kapabilitas role
 * "asesi": sebagian besar hanya lihat, kecuali FR.AK.04 & FR.AK.03 (diisi asesi)
 * dan tanda tangan QR pada dokumen yang relevan.
 *
 * SCAFFOLD: step AK.02/AK.03 masih data contoh — integrasi backend menyusul.
 */
function PraAsesmenDetailPage() {
  const { applicationId } = Route.useParams()
  const { auth } = Route.useRouteContext()

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <BackLink to="/asesi/pra-asesmen" label="Kembali ke Pra-Asesmen" />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Pra-Asesmen</h1>
            <p className="text-sm text-slate-500">Permohonan {applicationId}</p>
          </div>
          {auth ? <ExportPraAsesmenButton applicationId={applicationId} session={auth} /> : null}
        </div>
      </div>

      <PreviewNotice />

      <PraAsesmenWorkspace role="asesi" applicationId={applicationId} session={auth} />
    </div>
  )
}
