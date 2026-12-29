import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { CheckCircle2, Copy, ExternalLink, QrCode } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { verifyUrl } from '@/components/export/models/-qr'
import { IS_PRODUCTION } from '@/lib/env'

/**
 * Panel QR verifikasi APL-01/APL-02. QR berisi tautan laman verifikasi
 * (`/verify/{token}`) yang dipindai di perangkat lain.
 *
 * Bila `onVerify` diberikan (mis. QR milik asesor), tombol "Buka di laman baru"
 * diganti tombol konfirmasi yang memverifikasi langsung di tempat lewat dialog.
 * Di production, tombol tautan (buka laman baru & salin) disembunyikan agar
 * asesi wajib memindai QR dengan perangkat lain.
 */
export function QrPanel({
  token,
  onVerify,
  verifying = false,
}: {
  token: string
  /** Verifikasi token di tempat; bila kosong, tombol membuka laman verifikasi. */
  onVerify?: () => void
  /** Status proses verifikasi di tempat. */
  verifying?: boolean
}) {
  const [url, setUrl] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const showLinkActions = !IS_PRODUCTION

  useEffect(() => {
    setUrl(verifyUrl(token))
  }, [token])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Tautan verifikasi disalin')
    } catch {
      toast.error('Gagal menyalin tautan')
    }
  }

  const instruction = onVerify
    ? 'Scan QR ini dengan kamera perangkat lain, atau tekan Setuju & Verifikasi untuk memverifikasi langsung di sini. Halaman ini akan otomatis diperbarui.'
    : showLinkActions
      ? 'Scan QR ini dengan kamera perangkat lain, atau buka tautannya untuk memverifikasi. Halaman ini akan otomatis diperbarui.'
      : 'Scan QR ini dengan kamera HP untuk memverifikasi. Halaman ini akan otomatis diperbarui.'

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        {url ? (
          <QRCodeSVG value={url} size={200} level="M" />
        ) : (
          <div className="flex h-[200px] w-[200px] items-center justify-center text-slate-300">
            <QrCode className="h-10 w-10" />
          </div>
        )}
      </div>
      <p className="max-w-sm text-sm text-slate-500">{instruction}</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {onVerify ? (
          <Button
            variant="outline"
            className="gap-2"
            disabled={!url || verifying}
            onClick={() => setConfirmOpen(true)}
          >
            <CheckCircle2 className="h-4 w-4" />
            {verifying ? 'Memverifikasi...' : 'Setuju & Verifikasi'}
          </Button>
        ) : showLinkActions ? (
          <Button
            variant="outline"
            className="gap-2"
            disabled={!url}
            onClick={() => window.open(url, '_blank', 'noopener')}
          >
            <ExternalLink className="h-4 w-4" />
            Buka di laman baru
          </Button>
        ) : null}
        {showLinkActions ? (
          <Button variant="ghost" className="gap-2" disabled={!url} onClick={() => void copyLink()}>
            <Copy className="h-4 w-4" />
            Salin tautan
          </Button>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Konfirmasi verifikasi"
        description="Pastikan data yang Anda masukkan sudah benar. Tanda tangan hanya dapat dilakukan sekali."
        confirmLabel="Ya, Verifikasi"
        pendingLabel="Memverifikasi..."
        pending={verifying}
        onConfirm={() => {
          setConfirmOpen(false)
          onVerify?.()
        }}
      />
    </div>
  )
}
