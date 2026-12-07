import { CheckCircle2, Clock, ExternalLink } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Card, CardContent } from '@/components/ui/card'
import type { StepSignatures } from './-api'

export type PraSignPairPanelProps = {
  /** Judul aksi tanda tangan, mis. "Tanda Tangan Persetujuan Asesmen". */
  title: string
  /** Status tanda tangan berpasangan (asesi & asesor) beserta token QR-nya. */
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
 * Panel tanda tangan QR berpasangan (asesi + asesor) untuk step pra-asesmen.
 * Asesor menandatangani lebih dulu, baru asesi. QR ditampilkan selama belum
 * ditandatangani. Tombol "Buka di laman baru" hanya ditampilkan pada QR milik
 * peran pemakai (asesor melihat QR asesor, asesi melihat QR asesi).
 */
export function PraSignPairPanel({ title, signatures, viewerRole }: PraSignPairPanelProps) {
  const roles = [
    { key: 'asesor', label: 'Asesor', token: signatures.asesor_token, scanned: signatures.asesor_scanned },
    { key: 'asesi', label: 'Asesi', token: signatures.asesi_token, scanned: signatures.asesi_scanned },
  ] as const

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-500">Pindai QR untuk menandatangani. Urutan: asesor dulu, lalu asesi.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {roles.map((role) => (
            <div key={role.key} className="space-y-2 rounded-lg border border-slate-200 p-4">
              <p className="text-sm font-medium text-slate-800">{role.label}</p>
              {role.scanned ? (
                <p className="flex items-center gap-2 text-sm text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                  Sudah verifikasi
                </p>
              ) : role.token ? (
                <>
                  <div className="flex justify-center rounded-lg bg-white p-2">
                    <QRCodeSVG value={verifyUrl(role.token)} size={140} />
                  </div>
                  {role.key === viewerRole ? (
                    <a
                      href={verifyUrl(role.token)}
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
                  {role.key === 'asesi' ? 'Menunggu asesor menandatangani.' : 'QR muncul setelah form diajukan.'}
                </p>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
