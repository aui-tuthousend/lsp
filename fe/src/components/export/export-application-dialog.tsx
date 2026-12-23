// Dialog export permohonan (APL-01 + APL-02) ke PDF.
//
// Alur: tombol → dialog memuat data APL-01 & APL-02 sebagai form (pratinjau) →
// tombol di footer mengunduh PDF dari data yang sama. Tombol pemicu dinonaktifkan
// sampai APL-02 dibuat & diverifikasi (ditandatangani) oleh asesi.
//
// PDF dibangun dengan @react-pdf/renderer yang di-load dinamis (client-only).

import { useState } from 'react'
import { FileDown, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Session } from '@/lib/auth/types'
import { useApplication, useSchemaOptions, useSchemaRequirements, useTukOptions } from '@/routes/asesi/permohonan/-hooks'
import { useAsesiProfileByUser } from '@/routes/asesi/profil/-hooks'
import { useAssessmentByApplication } from '@/routes/asesi/asesmen-mandiri/-hooks'
import { buildApl01FormData } from './-apl01'
import { buildApl02FormData } from './-apl02'
import { Apl01FormView } from './apl01-form-view'
import { Apl02FormView } from './apl02-form-view'

type ExportApplicationButtonProps = {
  applicationId: string
  session: Session
  /** Label tombol pemicu (default: "Export PDF"). */
  label?: string
  variant?: 'default' | 'outline'
  size?: 'default' | 'sm'
}

/**
 * Tombol pembuka dialog export permohonan ke PDF. Nonaktif sampai APL-02 sudah
 * dibuat & diverifikasi (ditandatangani) oleh asesi.
 */
export function ExportApplicationButton({
  applicationId,
  session,
  label = 'Export PDF',
  variant = 'outline',
  size = 'default',
}: ExportApplicationButtonProps) {
  const [open, setOpen] = useState(false)
  const apl02Query = useAssessmentByApplication(applicationId, session)

  // Asesi tidak diizinkan mengekspor PDF.
  if (session.role === 'asesi') return null

  const apl02Status = apl02Query.data?.assessment.status
  // APL-02 siap bila sudah ada dan bukan lagi DRAFT (asesi sudah menandatangani).
  const apl02Ready = Boolean(apl02Status) && apl02Status !== 'DRAFT'
  const checking = apl02Query.isLoading
  const blocked = checking || !apl02Ready
  const blockHint = checking
    ? 'Memeriksa ketersediaan APL-02...'
    : apl02Query.data
      ? 'Menunggu APL-02 diverifikasi (ditandatangani) oleh asesi.'
      : 'Menunggu APL-02 dibuat oleh asesi.'

  return (
    <>
      <div className="flex flex-col items-end gap-1">
        <span title={blocked ? blockHint : undefined}>
          <Button
            type="button"
            variant={variant}
            size={size}
            className="gap-1.5"
            disabled={blocked}
            onClick={() => setOpen(true)}
          >
            <FileDown className="h-4 w-4" />
            {label}
          </Button>
        </span>
        {blocked ? <span className="text-xs text-slate-400">{blockHint}</span> : null}
      </div>
      <ExportApplicationDialog
        open={open}
        onOpenChange={setOpen}
        applicationId={applicationId}
        session={session}
      />
    </>
  )
}

type ExportApplicationDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  applicationId: string
  session: Session
}

function ExportApplicationDialog({ open, onOpenChange, applicationId, session }: ExportApplicationDialogProps) {
  // Muat data hanya saat dialog terbuka agar tidak menambah request di halaman.
  const detailQuery = useApplication(open ? applicationId : '', session)
  const userId = detailQuery.data?.application.user_id ?? ''
  const schemaId = detailQuery.data?.data?.certification_schema_id ?? ''

  const profileQuery = useAsesiProfileByUser(userId, session)
  const schemaOptions = useSchemaOptions(session)
  const requirements = useSchemaRequirements(schemaId, session)
  const tukOptions = useTukOptions(session)
  const apl02Query = useAssessmentByApplication(open ? applicationId : '', session)

  const [downloading, setDownloading] = useState(false)

  const detail = detailQuery.data
  const schema = (schemaOptions.data?.data ?? []).find((item) => item.id === schemaId)
  const requirementMap = new Map(
    (requirements.data?.data ?? []).map((item) => [
      item.document_type_id,
      { label: item.document_type.label, required: item.is_required },
    ]),
  )
  const tukId = detail?.schedule?.tuk_id
  const tukName = tukId ? ((tukOptions.data?.data ?? []).find((tuk) => tuk.id === tukId)?.name ?? tukId) : '—'

  const apl01 = detail
    ? buildApl01FormData({
        detail,
        profile: profileQuery.data,
        schemaName: schema?.name,
        schemaCode: schema?.code,
        requirements: requirementMap,
        tukName,
      })
    : null
  const apl02 = apl02Query.data ? buildApl02FormData(apl02Query.data) : null

  const loading = detailQuery.isLoading || (Boolean(userId) && profileQuery.isLoading)

  async function handleDownload() {
    if (!apl01) return
    setDownloading(true)
    try {
      const [{ pdf }, { ExportPdfDocument }, { qrPngDataUrl }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('./export-pdf-document'),
        import('./-qr'),
      ])
      const [apl01Qr, apl02AsesiQr, apl02AsesorQr] = await Promise.all([
        apl01.verifyToken ? qrPngDataUrl(apl01.verifyToken) : undefined,
        apl02?.asesiVerifyToken ? qrPngDataUrl(apl02.asesiVerifyToken) : undefined,
        apl02?.asesorVerifyToken ? qrPngDataUrl(apl02.asesorVerifyToken) : undefined,
      ])
      const blob = await pdf(
        <ExportPdfDocument
          apl01={{ ...apl01, qrDataUrl: apl01Qr }}
          apl02={
            apl02 ? { ...apl02, asesiQrDataUrl: apl02AsesiQr, asesorQrDataUrl: apl02AsesorQr } : undefined
          }
        />,
      ).toBlob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `Permohonan_${apl01.code || 'apl01'}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Gagal membuat PDF. Silakan coba lagi.')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-rows-[auto_minmax(0,1fr)_auto] max-w-3xl overflow-hidden">
        <DialogHeader>
          <DialogTitle>Export Permohonan — APL-01 &amp; APL-02</DialogTitle>
          <DialogDescription>
            Pratinjau data permohonan APL-01 dan asesmen mandiri APL-02. Klik “Download PDF” untuk mengunduh sebagai
            berkas.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat data permohonan...
            </div>
          ) : !apl01 ? (
            <p className="py-10 text-center text-sm text-rose-600">Permohonan tidak ditemukan atau gagal dimuat.</p>
          ) : apl02 ? (
            <Tabs defaultValue="apl01">
              <TabsList>
                <TabsTrigger value="apl01">APL-01</TabsTrigger>
                <TabsTrigger value="apl02">APL-02</TabsTrigger>
              </TabsList>
              <TabsContent value="apl01">
                <Apl01FormView data={apl01} />
              </TabsContent>
              <TabsContent value="apl02">
                <Apl02FormView data={apl02} />
              </TabsContent>
            </Tabs>
          ) : (
            <Apl01FormView data={apl01} />
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={downloading}>
            Tutup
          </Button>
          <Button type="button" className="gap-1.5" disabled={!apl01 || downloading} onClick={() => void handleDownload()}>
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
            {downloading ? 'Menyiapkan...' : 'Download PDF'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
