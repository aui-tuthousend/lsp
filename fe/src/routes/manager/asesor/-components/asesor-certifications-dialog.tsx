import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Session } from '@/lib/auth/types'
import { AsesorCertificationList } from '../../-components/asesor-certification-list'
import { useAsesorCertifications } from '../-hooks'
import type { AsesorProfile } from '../-types'

/** Dialog daftar sertifikasi milik seorang asesor (dimuat saat dibuka). */
export function AsesorCertificationsDialog({
  open,
  onOpenChange,
  asesor,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  asesor: AsesorProfile | null
  session: Session | null
}) {
  const { data, isLoading, isError } = useAsesorCertifications(asesor?.user_id, session)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sertifikasi Asesor</DialogTitle>
          <DialogDescription>{asesor?.name ?? 'Asesor'}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat sertifikasi...
            </div>
          ) : isError ? (
            <p className="py-6 text-sm text-rose-600">Gagal memuat sertifikasi.</p>
          ) : (
            <AsesorCertificationList certifications={data?.data ?? []} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
