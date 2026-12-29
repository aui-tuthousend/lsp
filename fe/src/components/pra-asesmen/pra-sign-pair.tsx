import { useState } from 'react'
import { CheckCircle2, Clock, ExternalLink } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { verifyUrl } from '@/components/export/models/-qr'
import { IS_PRODUCTION } from '@/lib/env'
import type { StepSignatures } from './-api'

export type PraSignPairPanelProps = {
  /** Judul aksi tanda tangan, mis. "Tanda Tangan Persetujuan Asesmen". */
  title: string
  /** Status tanda tangan berpasangan (asesi & asesor) beserta token QR-nya. */
  signatures: StepSignatures
  /** Peran pemakai saat ini; tombol aksi hanya muncul pada QR milik peran ini. */
  viewerRole?: 'asesi' | 'asesor'
  /**
   * Verifikasi QR asesor di tempat (klik → dialog konfirmasi). Bila kosong,
   * tombol "Buka di laman baru" dipertahankan. QR asesi selalu memakai tombol lama.
   */
  onVerifyAsesor?: (token: string) => void
  /** Status proses verifikasi QR asesor. */
  verifyingAsesor?: boolean
}

/**
 * Panel tanda tangan QR berpasangan (asesi + asesor) untuk step pra-asesmen.
 * Asesor menandatangani lebih dulu, baru asesi. QR ditampilkan selama belum
 * ditandatangani. Tombol aksi hanya ditampilkan pada QR milik peran pemakai
 * (asesor melihat QR asesor, asesi melihat QR asesi).
 */
export function PraSignPairPanel({
  title,
  signatures,
  viewerRole,
  onVerifyAsesor,
  verifyingAsesor,
}: PraSignPairPanelProps) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  // Di production, tombol tautan (buka laman baru) QR asesi disembunyikan agar
  // asesi wajib memindai QR dengan perangkat lain.
  const showLinkActions = !IS_PRODUCTION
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
                    role.key === 'asesor' && onVerifyAsesor ? (
                      <Button
                        variant="outline"
                        className="w-full gap-1.5"
                        disabled={verifyingAsesor}
                        onClick={() => setConfirmOpen(true)}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {verifyingAsesor ? 'Memverifikasi...' : 'Setuju & Verifikasi'}
                      </Button>
                    ) : showLinkActions ? (
                      <a
                        href={verifyUrl(role.token)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium transition-colors hover:bg-slate-50"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Buka di laman baru
                      </a>
                    ) : null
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

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Konfirmasi tanda tangan asesor"
        description="Pastikan data sudah benar. Tanda tangan asesor hanya dapat dilakukan sekali dan mengunci dokumen ini."
        confirmLabel="Ya, Verifikasi"
        pendingLabel="Memverifikasi..."
        pending={verifyingAsesor}
        onConfirm={() => {
          setConfirmOpen(false)
          if (signatures.asesor_token) onVerifyAsesor?.(signatures.asesor_token)
        }}
      />
    </Card>
  )
}
