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
import { useAsesiProfileByUser, useOccupationByUser } from '@/routes/asesi/profil/-hooks'
import { useAssessmentByApplication, useSchemaTree } from '@/routes/asesi/asesmen-mandiri/-hooks'
import {
  useAK07,
  useActiveMUK,
  useAgreement,
  useAppeal,
  useApplicationInstruments,
  useApplicationPotentials,
  useExportSignatures,
  useFeedback,
  usePlan,
  useRecord,
} from '@/components/pra-asesmen/-api'
import { buildApl01FormData } from './models/-apl01'
import {
  buildAdministrasiRows,
  buildPersyaratanRows,
  buildRekomendasi,
  buildUnitRows,
  type Apl01BuktiData,
} from './models/-apl01-bukti'
import { buildApl02FormData } from './models/-apl02'
import { buildAk07FormData, type Ak07FormData } from './models/-ak07'
import { buildAk04FormData, type Ak04FormData } from './models/-ak04'
import { buildAk01FormData, type Ak01FormData } from './models/-ak01'
import { buildAk02FormData, type Ak02FormData } from './models/-ak02'
import { buildAk03FormData, type Ak03FormData } from './models/-ak03'
import { formatDate } from '@/routes/asesi/permohonan/-helpers'
import {
  buildMapaSection,
  pairSigners,
  type PraSectionData,
  type PraSigner,
  type PraSignerContext,
} from './models/-pra-sections'
import { Apl01BuktiFormView } from './preview/apl01-bukti-form-view'
import { Apl01FormView } from './preview/apl01-form-view'
import { Apl02FormView } from './preview/apl02-form-view'
import { Ak07FormView } from './preview/ak07-form-view'
import { Ak04FormView } from './preview/ak04-form-view'
import { Ak01FormView } from './preview/ak01-form-view'
import { Ak02FormView } from './preview/ak02-form-view'
import { Ak03FormView } from './preview/ak03-form-view'
import { ChecklistFormView } from './preview/checklist-form-view'
import { PraSectionView } from './preview/pra-section-view'
import { useChecklistStatuses } from './use-checklist-statuses'

const PRA_EXPORT_TABS: { value: string; label: string }[] = [
  { value: 'checklist', label: 'Daftar Periksa' },
  { value: 'apl01', label: 'APL-01' },
  { value: 'bukti', label: 'Unit & Bukti' },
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
  const occupationQuery = useOccupationByUser(userId, session)
  const schemaOptions = useSchemaOptions(session)
  const requirements = useSchemaRequirements(schemaId, session)
  const tukOptions = useTukOptions(session)
  const apl02Query = useAssessmentByApplication(applicationId, session)
  // Unit kompetensi skema (untuk lampiran "Daftar Unit Kompetensi").
  const schemaTree = useSchemaTree(schemaId, session)

  // Status ceklis: kelengkapan berkas wajib + keberadaan APL-02 + formulir pra-asesmen.
  const requiredDocIds = (requirements.data?.data ?? [])
    .filter((item) => item.is_required)
    .map((item) => item.document_type_id)
  const uploadedDocIds = new Set(
    (detailQuery.data?.documents ?? []).filter((doc) => doc.file_url).map((doc) => doc.document_type_id),
  )
  const { statuses: checklistStatuses, instruments: checklistInstruments } = useChecklistStatuses(
    applicationId,
    session,
    {
      apl02Exists: apl02Query.isSuccess ? Boolean(apl02Query.data) : undefined,
      requiredDocsComplete: requirements.isSuccess ? requiredDocIds.every((id) => uploadedDocIds.has(id)) : undefined,
    },
  )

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
  // MUK aktif (tunggal) untuk footer kiri dokumen (APL-02 s/d MAPA).
  const activeMuk = useActiveMUK(session)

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
        schemaCode: schema?.schema_code ?? schema?.code,
        occupation: occupationQuery.data,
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

  // Tanggal (permohonan dibuat) & nama asesor untuk blok tanda tangan Halaman 1.
  const checklistDate = apl01?.createdAt ?? ''
  const checklistAsesorName = detail?.assignment?.asesor_name ?? ''

  // Lampiran APL-01: Daftar Unit Kompetensi + Bagian 3 Bukti Kelengkapan Pemohon.
  const buktiData: Apl01BuktiData | undefined = apl01
    ? {
        units: buildUnitRows(schemaTree.data?.units ?? []),
        persyaratanDasar: buildPersyaratanRows(
          (requirements.data?.data ?? []).map((item) => ({
            id: item.document_type_id,
            label: item.document_type.label,
          })),
          new Map(
            (detail?.documents ?? []).map((doc) => [
              doc.document_type_id,
              { uploaded: Boolean(doc.file_url), status: doc.status },
            ]),
          ),
        ),
        administrasi: buildAdministrasiRows(profileQuery.data),
        rekomendasi: buildRekomendasi({
          isRecommended: apl02Query.data?.assessment.is_recommended,
          note: apl02Query.data?.assessment.asesor_note,
          pemohonName: apl01.asesi.fullName,
          pemohonDate: checklistDate,
          verifyToken: apl01.verifyToken,
        }),
      }
    : undefined

  // Nama penanda tangan (dari profil asesi & penugasan asesor) untuk footer tiap bagian.
  const signerCtx: PraSignerContext = {
    asesiName: profileQuery.data?.full_name ?? '',
    asesorName: detail?.assignment?.asesor_name ?? '',
  }

  // Footer ttd dibangun dari status ttd tanpa masking (kedua peran) agar QR
  // asesi & asesor sama-sama muncul, apa pun peran pemanggil export.
  const signatures = exportSignatures.data

  // FR.AK.07 — view-model khusus (halaman Bagian A + Lampiran 2 terpisah).
  const ak07Signatures = signatures?.penyesuaian_wajar
  const ak07Data: Ak07FormData | undefined = ak07.data
    ? buildAk07FormData(ak07.data, {
        tukName,
        asesorName: signerCtx.asesorName,
        asesiName: signerCtx.asesiName,
        asesorVerifyToken: ak07Signatures?.asesor_scanned ? ak07Signatures.asesor_token : undefined,
        asesiVerifyToken: ak07Signatures?.asesi_scanned ? ak07Signatures.asesi_token : undefined,
        plan: plan.data,
        instruments: instruments.data,
        potentials: potentials.data,
      })
    : undefined

  const sections: PraSectionData[] = [
    withSigners(
      buildMapaSection(plan.data, instruments.data, potentials.data),
      pairSigners(signatures?.rencana_asesmen, signerCtx),
    ),
  ]

  // FR.AK.01 — view-model khusus (blanko "Persetujuan Asesmen dan Kerahasiaan").
  const ak01Signatures = signatures?.persetujuan_asesmen
  const ak01Data: Ak01FormData | undefined = buildAk01FormData(agreement.data, {
    asesorName: signerCtx.asesorName,
    tukName,
    asesorVerifyToken: ak01Signatures?.asesor_scanned ? ak01Signatures.asesor_token : undefined,
    asesiVerifyToken: ak01Signatures?.asesi_scanned ? ak01Signatures.asesi_token : undefined,
  })

  // FR.AK.04 — view-model khusus (mengikuti blanko "Formulir Banding Asesmen").
  // Tanggal asesmen diambil dari asesmen mandiri (APL-02).
  const assessmentDate = formatDate(
    apl02Query.data?.assessment.submitted_at ?? apl02Query.data?.assessment.created_at,
  )
  const ak04Data: Ak04FormData | undefined = buildAk04FormData(appeal.data, {
    asesorName: signerCtx.asesorName,
    tukName,
    assessmentDate,
  })

  // FR.AK.02 — view-model khusus (mengikuti blanko "Rekaman Asesmen Kompetensi").
  // Rentang waktu asesmen diambil dari jadwal FR.AK.01 (tanggal + jam).
  const ak02Signatures = signatures?.rekaman_asesmen
  const agreementForm = agreement.data?.form
  const ak02StartAt = agreementForm?.implementation_date
    ? `${formatDate(agreementForm.implementation_date)}${
        agreementForm.implementation_time ? `, ${agreementForm.implementation_time}` : ''
      }`
    : '—'
  const ak02Data: Ak02FormData | undefined = buildAk02FormData(record.data, {
    asesorName: signerCtx.asesorName,
    tukName,
    startAt: ak02StartAt,
    endAt: '—',
    asesiVerifyToken: ak02Signatures?.asesi_scanned ? ak02Signatures.asesi_token : undefined,
    asesorVerifyToken: ak02Signatures?.asesor_scanned ? ak02Signatures.asesor_token : undefined,
  })

  // FR.AK.03 — view-model khusus (mengikuti blanko "Umpan Balik Asesi").
  // Rentang waktu asesmen diambil dari jadwal FR.AK.01 (tanggal + jam).
  const ak03Signatures = signatures?.umpan_balik
  const ak03Data: Ak03FormData | undefined = buildAk03FormData(feedback.data, {
    asesorName: signerCtx.asesorName,
    tukName,
    startAt: ak02StartAt,
    endAt: '—',
    asesiVerifyToken: ak03Signatures?.asesi_scanned ? ak03Signatures.asesi_token : undefined,
  })

  const loading =
    detailQuery.isLoading ||
    ak07.isLoading ||
    (Boolean(userId) && (profileQuery.isLoading || occupationQuery.isLoading))

  async function handleDownload() {
    setDownloading(true)
    try {
      const [{ pdf }, { ExportPraAsesmenDocument }, { qrPngDataUrl }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('./export-pra-asesmen-document'),
        import('./models/-qr'),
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
      // Suntikkan QR ttd asesi APL-01 ke blok lampiran (hanya jalur PDF).
      const buktiWithQr = buktiData
        ? { ...buktiData, rekomendasi: { ...buktiData.rekomendasi, pemohonQrDataUrl: apl01Qr } }
        : undefined
      // Suntikkan QR ttd AK.07 (asesor & asesi) ke Lampiran 2.
      const ak07WithQr = ak07Data
        ? {
            ...ak07Data,
            signers: await Promise.all(
              ak07Data.signers.map(async (signer) => ({
                ...signer,
                qrDataUrl: signer.verifyToken ? await qrPngDataUrl(signer.verifyToken) : undefined,
              })),
            ),
          }
        : undefined
      // Suntikkan QR ttd AK.01 (asesor & asesi) ke tabel tanda tangan.
      const ak01WithQr = ak01Data
        ? {
            ...ak01Data,
            signers: await Promise.all(
              ak01Data.signers.map(async (signer) => ({
                ...signer,
                qrDataUrl: signer.verifyToken ? await qrPngDataUrl(signer.verifyToken) : undefined,
              })),
            ),
          }
        : undefined
      // Suntikkan QR ttd AK.02 (asesor & asesi) ke tabel tanda tangan.
      const ak02WithQr = ak02Data
        ? {
            ...ak02Data,
            signers: await Promise.all(
              ak02Data.signers.map(async (signer) => ({
                ...signer,
                qrDataUrl: signer.verifyToken ? await qrPngDataUrl(signer.verifyToken) : undefined,
              })),
            ),
          }
        : undefined
      // Suntikkan QR ttd asesi AK.03 ke tabel tanda tangan.
      const ak03WithQr = ak03Data
        ? {
            ...ak03Data,
            signers: await Promise.all(
              ak03Data.signers.map(async (signer) => ({
                ...signer,
                qrDataUrl: signer.verifyToken ? await qrPngDataUrl(signer.verifyToken) : undefined,
              })),
            ),
          }
        : undefined
      const blob = await pdf(
        <ExportPraAsesmenDocument
          apl01={apl01 ? { ...apl01, qrDataUrl: apl01Qr } : undefined}
          apl02={
            apl02 ? { ...apl02, asesiQrDataUrl: apl02AsesiQr, asesorQrDataUrl: apl02AsesorQr } : undefined
          }
          ak07={ak07WithQr}
          ak04={ak04Data}
          ak01={ak01WithQr}
          ak02={ak02WithQr}
          ak03={ak03WithQr}
          sections={sectionsWithQr}
          mukCode={activeMuk.data?.code}
          checklistStatuses={checklistStatuses}
          checklistInstruments={checklistInstruments}
          checklistDate={checklistDate}
          checklistAsesorName={checklistAsesorName}
          buktiData={buktiWithQr}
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
          <Tabs defaultValue="checklist">
            <TabsList className="flex-wrap">
              {PRA_EXPORT_TABS.map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="checklist">
              {apl01 ? (
                <ChecklistFormView
                  schemaName={apl01.schemaName}
                  statuses={checklistStatuses}
                  instruments={checklistInstruments}
                  dateText={checklistDate}
                  asesorName={checklistAsesorName}
                />
              ) : (
                <EmptyNote />
              )}
            </TabsContent>
            <TabsContent value="apl01">
              {apl01 ? <Apl01FormView data={apl01} /> : <EmptyNote />}
            </TabsContent>
            <TabsContent value="bukti">
              {buktiData ? <Apl01BuktiFormView data={buktiData} /> : <EmptyNote />}
            </TabsContent>
            <TabsContent value="apl02">
              {apl02 ? <Apl02FormView data={apl02} /> : <EmptyNote />}
            </TabsContent>
            <TabsContent value="ak07">
              {ak07Data ? <Ak07FormView data={ak07Data} /> : <EmptyNote />}
            </TabsContent>
            <TabsContent value="ak04">
              {ak04Data ? <Ak04FormView data={ak04Data} /> : <EmptyNote />}
            </TabsContent>
            <TabsContent value="ak01">
              {ak01Data ? <Ak01FormView data={ak01Data} /> : <EmptyNote />}
            </TabsContent>
            <TabsContent value="mapa">
              <PraSectionView data={sections.find((s) => s.key === 'mapa')!} />
            </TabsContent>
            <TabsContent value="ak02">
              {ak02Data ? <Ak02FormView data={ak02Data} /> : <EmptyNote />}
            </TabsContent>
            <TabsContent value="ak03">
              {ak03Data ? <Ak03FormView data={ak03Data} /> : <EmptyNote />}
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
