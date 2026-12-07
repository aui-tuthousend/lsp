import { CheckCircle2, Clock, ExternalLink } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Card, CardContent } from '@/components/ui/card'
import type { StepSignatures } from './-api'

export type PraSignPanelProps = {
  /** Judul aksi tanda tangan, mis. "Tanda Tangan Umpan Balik". */
  title: string
  /** Peran penandatangan tunggal dokumen ini (mis. 'asesi' untuk FR.AK.03). */
  role: 'asesi' | 'asesor'
  /** Status tanda tangan beserta token QR-nya. */
  signatures: StepSignatures
  /** Peran pemakai saat ini; tombol "Buka di laman baru" hanya muncul pada QR milik peran ini. */
  viewerRole?: 'asesi' | 'asesor'
}

/** URL yang dikodekan ke dalam QR: hasil scan membuka halaman /verify/{token}. */
function verifyUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/verify/${token}`
}

/**
 * Panel tanda tangan QR penandatangan TUNGGAL (mis. FR.AK.03 diisi & ttd asesi).
 * QR ditampilkan selama belum ditandatangani; tombol "Buka di laman baru" hanya
 * muncul bila peran pemakai sama dengan peran penandatangan.
 */
export function PraSignPanel({ title, role, signatures, viewerRole }: PraSignPanelProps) {
  const token = role === 'asesi' ? signatures.asesi_token : signatures.asesor_token
  const scanned = role === 'asesi' ? signatures.asesi_scanned : signatures.asesor_scanned
  const label = role === 'asesi' ? 'Asesi' : 'Asesor'

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-500">Pindai QR untuk menandatangani dokumen ini.</p>
        </div>

        <div className="max-w-sm space-y-2 rounded-lg border border-slate-200 p-4">
          <p className="text-sm font-medium text-slate-800">{label}</p>
          {scanned ? (
            <p className="flex items-center gap-2 text-sm text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              Sudah verifikasi
            </p>
          ) : token ? (
            <>
              <div className="flex justify-center rounded-lg bg-white p-2">
                <QRCodeSVG value={verifyUrl(token)} size={140} />
              </div>
              {role === viewerRole ? (
                <a
                  href={verifyUrl(token)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium transition-colors hover:bg-slate-50"
                >
                  <ExternalLink className="h-4 w-4" />
                  Buka di laman baru
                </a>
              ) : null}
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm text-slate-400">
              <Clock className="h-4 w-4" />
              QR belum tersedia.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
