import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Construction } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const Route = createFileRoute('/asesi/pra-asesmen/$applicationId')({
  component: PraAsesmenPlaceholder,
})

/**
 * Placeholder laman Pra-Asesmen (FR.AK.01). Konten detailnya dikerjakan
 * menyusul; untuk saat ini hanya menandai bahwa permohonan sudah masuk tahap
 * pra-asesmen (APL-02 disetujui asesor).
 */
function PraAsesmenPlaceholder() {
  const { applicationId } = Route.useParams()

  return (
    <div className="space-y-4">
      <Link
        to="/asesi/asesmen-mandiri"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 transition-colors hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Asesmen Mandiri
      </Link>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Construction className="h-5 w-5" />
            Pra-Asesmen (FR.AK.01)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm text-slate-600">
          <p>Halaman detail pra-asesmen sedang disiapkan.</p>
          <p className="text-xs text-slate-400">Permohonan: {applicationId}</p>
        </CardContent>
      </Card>
    </div>
  )
}
