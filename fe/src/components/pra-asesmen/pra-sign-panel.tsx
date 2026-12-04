import { useState } from 'react'
import { PenLine } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export type PraSignPanelProps = {
  /** Judul aksi tanda tangan, mis. "Tanda Tangan Persetujuan". */
  title: string
  /** Token QR (sementara dummy; nanti dari backend). */
  token: string
}

/** Panel tanda tangan/verifikasi QR untuk sebuah dokumen pra-asesmen. */
export function PraSignPanel({ title, token }: PraSignPanelProps) {
  const [showQr, setShowQr] = useState(false)
  return (
    <Card>
      <CardContent className="space-y-3 p-4 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-500">Pindai QR untuk menandatangani dokumen ini.</p>
        </div>
        {showQr ? (
          <div className="flex justify-center rounded-lg border border-slate-200 bg-white p-4">
            <QRCodeSVG value={token} size={160} />
          </div>
        ) : (
          <Button type="button" variant="outline" className="gap-1.5" onClick={() => setShowQr(true)}>
            <PenLine className="h-4 w-4" />
            Tampilkan QR Tanda Tangan
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
