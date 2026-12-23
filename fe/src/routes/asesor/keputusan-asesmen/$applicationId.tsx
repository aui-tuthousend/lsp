import { createFileRoute } from '@tanstack/react-router'
import { KeputusanAsesmenDetail } from '@/components/pra-asesmen'
import { BackLink } from '@/components/ui/back-link'

export const Route = createFileRoute('/asesor/keputusan-asesmen/$applicationId')({
  component: KeputusanAsesmenDetailPage,
})

/**
 * Detail Keputusan Asesmen (asesor): rekaman asesmen kompetensi (FR.AK.02) untuk
 * sebuah permohonan. Asesor mengisi + mengajukan + menandatangani via QR.
 */
function KeputusanAsesmenDetailPage() {
  const { applicationId } = Route.useParams()
  const { auth } = Route.useRouteContext()

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <BackLink to="/asesor/keputusan-asesmen" label="Kembali ke Keputusan Asesmen" />
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Keputusan Asesmen</h1>
          <p className="text-sm text-slate-500">
            Rekaman asesmen kompetensi (FR.AK.02) — permohonan {applicationId}
          </p>
        </div>
      </div>

      <KeputusanAsesmenDetail role="asesor" applicationId={applicationId} session={auth} />
    </div>
  )
}
