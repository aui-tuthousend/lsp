// Dialog export Pra-Asesmen lengkap: FR.APL.01 + FR.APL.02 + seluruh dokumen
// pra-asesmen (AK.07/AK.04/AK.01/MAPA.01–02/AK.02/AK.03).
//
// Alur: tombol (selalu aktif) → dialog menampilkan pratinjau per tab → tombol
// footer mengunduh SATU berkas PDF berisi semua bagian. Bagian yang belum
// diisi tetap bisa dibuka & ditandai "belum diisi".
//
// PDF dibangun dengan @react-pdf/renderer yang di-load dinamis (client-only).
// Data hanya di-fetch saat dialog dibuka (isi dialog baru di-mount saat `open`).

import { useState } from 'react'
import { FileDown, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Session } from '@/lib/auth/types'
import { useApplication, useSchemaOptions, useSchemaRequirements, useTukOptions } from '@/routes/asesi/permohonan/-hooks'
import { useAsesiProfileByUser } from '@/routes/asesi/profil/-hooks'
import { useAssessmentByApplication } from '@/routes/asesi/asesmen-mandiri/-hooks'
import {
  useAK07,
  useAgreement,
  useAppeal,
  useApplicationInstruments,
  useApplicationPotentials,
  useExportSignatures,
  useFeedback,
  usePlan,
  useRecord,
} from '@/components/pra-asesmen/-api'
import { buildApl01FormData } from './-apl01'
import { buildApl02FormData } from './-apl02'
import {
  asesiSigner,
  buildAk01Section,
  buildAk02Section,
  buildAk03Section,
  buildAk04Section,
  buildAk07Section,
  buildMapaSection,
  pairSigners,
  type PraSectionData,
  type PraSigner,
  type PraSignerContext,
} from './-pra-sections'
import { Apl01FormView } from './apl01-form-view'
import { Apl02FormView } from './apl02-form-view'
import { PraSectionView } from './pra-section-view'

const PRA_EXPORT_TABS: { value: string; label: string }[] = [
  { value: 'apl01', label: 'APL-01' },
  { value: 'apl02', label: 'APL-02' },
  { value: 'ak07', label: 'AK.07' },
  { value: 'ak04', label: 'AK.04' },
  { value: 'ak01', label: 'AK.01' },
  { value: 'mapa', label: 'MAPA' },
  { value: 'ak02', label: 'AK.02' },
  { value: 'ak03', label: 'AK.03' },
]

export type ExportPraAsesmenButtonProps = {
  applicationId: string
  session: Session
  /** Label tombol pemicu (default: "Export PDF"). */
  label?: string
  variant?: 'default' | 'outline'
  size?: 'default' | 'sm'
}

/**
 * Tombol pembuka dialog export pra-asesmen lengkap. Selalu aktif — bagian yang
 * belum diisi tetap dapat dibuka dan ditandai "belum diisi" di dalam dialog.
 */
export function ExportPraAsesmenButton({
  applicationId,
  session,
  label = 'Export PDF',
  variant = 'outline',
  size = 'default',
}: ExportPraAsesmenButtonProps) {
  const [open, setOpen] = useState(false)

  // Asesi tidak diizinkan mengekspor PDF.
  if (session.role === 'asesi') return null

  return (
    <>
      <Button type="button" variant={variant} size={size} className="gap-1.5" onClick={() => setOpen(true)}>
        <FileDown className="h-4 w-4" />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="grid-rows-[auto_minmax(0,1fr)_auto] max-w-3xl overflow-hidden">
          <DialogHeader>
            <DialogTitle>Export Pra-Asesmen</DialogTitle>
            <DialogDescription>
              Pratinjau APL-01, APL-02, dan seluruh dokumen pra-asesmen. Klik “Download PDF” untuk mengunduh semuanya
              sebagai satu berkas.
            </DialogDescription>
          </DialogHeader>
          {open ? (
            <PraAsesmenExportContent applicationId={applicationId} session={session} onClose={() => setOpen(false)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

function EmptyNote() {
  return (
    <p className="rounded border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-700">
      Bagian ini masih belum diisi.
    </p>
  )
}

/** Lampirkan footer ttd ke bagian yang sudah diisi (bagian kosong tetap tanpa footer). */
function withSigners(section: PraSectionData, signers?: PraSigner[]): PraSectionData {
  return section.filled && signers ? { ...section, signers } : section
}

function PraAsesmenExportContent({
  applicationId,
  session,
  onClose,
}: {
  applicationId: string
  session: Session
  onClose: () => void
}) {
  const detailQuery = useApplication(applicationId, session)
  const userId = detailQuery.data?.application.user_id ?? ''
  const schemaId = detailQuery.data?.data?.certification_schema_id ?? ''

  const profileQuery = useAsesiProfileByUser(userId, session)
  const schemaOptions = useSchemaOptions(session)
  const requirements = useSchemaRequirements(schemaId, session)
  const tukOptions = useTukOptions(session)
  const apl02Query = useAssessmentByApplication(applicationId, session)

  const ak07 = useAK07(applicationId, session)
  const appeal = useAppeal(applicationId, session)
  const agreement = useAgreement(applicationId, session)
  const plan = usePlan(applicationId, session)
  const instruments = useApplicationInstruments(applicationId, session)
  const potentials = useApplicationPotentials(applicationId, session)
  const record = useRecord(applicationId, session)
  const feedback = useFeedback(applicationId, session)
  // Status ttd QR kedua peran (tanpa masking) untuk footer tiap bagian.
  const exportSignatures = useExportSignatures(applicationId, session)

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
  const apl02 = apl02Query.data
    ? buildApl02FormData(apl02Query.data, {
        asesiName: profileQuery.data?.full_name ?? '',
        asesorName: detail?.assignment?.asesor_name ?? '',
      })
    : null

  // Nama penanda tangan (dari profil asesi & penugasan asesor) untuk footer tiap bagian.
  const signerCtx: PraSignerContext = {
    asesiName: profileQuery.data?.full_name ?? '',
    asesorName: detail?.assignment?.asesor_name ?? '',
  }

  // Footer ttd dibangun dari status ttd tanpa masking (kedua peran) agar QR
  // asesi & asesor sama-sama muncul, apa pun peran pemanggil export.
  const signatures = exportSignatures.data
  const sections: PraSectionData[] = [
    withSigners(buildAk07Section(ak07.data), pairSigners(signatures?.penyesuaian_wajar, signerCtx)),
    buildAk04Section(appeal.data),
    withSigners(buildAk01Section(agreement.data), pairSigners(signatures?.persetujuan_asesmen, signerCtx)),
    withSigners(
      buildMapaSection(plan.data, instruments.data, potentials.data),
      pairSigners(signatures?.rencana_asesmen, signerCtx),
    ),
    withSigners(buildAk02Section(record.data), pairSigners(signatures?.rekaman_asesmen, signerCtx)),
    withSigners(buildAk03Section(feedback.data), asesiSigner(signatures?.umpan_balik, signerCtx)),
  ]

  const loading = detailQuery.isLoading || (Boolean(userId) && profileQuery.isLoading)

  async function handleDownload() {
    setDownloading(true)
    try {
      const [{ pdf }, { ExportPraAsesmenDocument }, { qrPngDataUrl }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('./export-pra-asesmen-document'),
        import('./-qr'),
      ])
      const [apl01Qr, apl02AsesiQr, apl02AsesorQr] = await Promise.all([
        apl01?.verifyToken ? qrPngDataUrl(apl01.verifyToken) : undefined,
        apl02?.asesiVerifyToken ? qrPngDataUrl(apl02.asesiVerifyToken) : undefined,
        apl02?.asesorVerifyToken ? qrPngDataUrl(apl02.asesorVerifyToken) : undefined,
      ])
      const sectionsWithQr = await Promise.all(
        sections.map(async (section) =>
          section.signers
            ? {
                ...section,
                signers: await Promise.all(
                  section.signers.map(async (signer) => ({
                    ...signer,
                    qrDataUrl: signer.verifyToken ? await qrPngDataUrl(signer.verifyToken) : undefined,
                  })),
                ),
              }
            : section,
        ),
      )
      const blob = await pdf(
        <ExportPraAsesmenDocument
          apl01={apl01 ? { ...apl01, qrDataUrl: apl01Qr } : undefined}
          apl02={
            apl02 ? { ...apl02, asesiQrDataUrl: apl02AsesiQr, asesorQrDataUrl: apl02AsesorQr } : undefined
          }
          sections={sectionsWithQr}
        />,
      ).toBlob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `Pra-Asesmen_${apl01?.code || applicationId}.pdf`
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
    <>
      <div className="min-h-0 overflow-y-auto pr-1">
        {loading ? (
          <div className="flex items-center gap-2 py-10 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat data pra-asesmen...
          </div>
        ) : (
          <Tabs defaultValue="apl01">
            <TabsList className="flex-wrap">
              {PRA_EXPORT_TABS.map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="apl01">
              {apl01 ? <Apl01FormView data={apl01} /> : <EmptyNote />}
            </TabsContent>
            <TabsContent value="apl02">
              {apl02 ? <Apl02FormView data={apl02} /> : <EmptyNote />}
            </TabsContent>
            <TabsContent value="ak07">
              <PraSectionView data={sections.find((s) => s.key === 'ak07')!} />
            </TabsContent>
            <TabsContent value="ak04">
              <PraSectionView data={sections.find((s) => s.key === 'ak04')!} />
            </TabsContent>
            <TabsContent value="ak01">
              <PraSectionView data={sections.find((s) => s.key === 'ak01')!} />
            </TabsContent>
            <TabsContent value="mapa">
              <PraSectionView data={sections.find((s) => s.key === 'mapa')!} />
            </TabsContent>
            <TabsContent value="ak02">
              <PraSectionView data={sections.find((s) => s.key === 'ak02')!} />
            </TabsContent>
            <TabsContent value="ak03">
              <PraSectionView data={sections.find((s) => s.key === 'ak03')!} />
            </TabsContent>
          </Tabs>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={downloading}>
          Tutup
        </Button>
        <Button
          type="button"
          className="gap-1.5"
          disabled={downloading || loading}
          onClick={() => void handleDownload()}
        >
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
          {downloading ? 'Menyiapkan...' : 'Download PDF'}
        </Button>
      </DialogFooter>
    </>
  )
}
