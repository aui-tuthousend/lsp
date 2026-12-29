import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CalendarClock, Check, Eye, FileText, Loader2, Lock, Video } from 'lucide-react'
import { BackLink } from '@/components/ui/back-link'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Session } from '@/lib/auth/types'
import { useAppEvent } from '@/lib/sse/use-app-event'
import { cn } from '@/lib/utils'
import { QrPanel } from '../permohonan/-components/qr-panel'
import { useApplication, useSchemaRequirements, useTukOptions } from '../permohonan/-hooks'
import { ElementAnswer } from './-components/element-answer'
import {
  decisionLabel,
  formatDate,
  formatDateTime,
  groupElementsByUnit,
  purposeLabel,
  readVerifyToken,
  writeVerifyToken,
} from './-helpers'
import { apl02Keys } from './-queryKeys'
import { useAssessment, usePutElements, useSubmitAssessment } from './-hooks'
import { EMPTY_ANSWERS, useElementAnswersStore } from './-stores/element-answers-store'
import type { AssessmentDetail } from './-types'

export const Route = createFileRoute('/asesi/asesmen-mandiri/$assessmentId')({
  component: AssessmentPage,
})

function AssessmentPage() {
  const { assessmentId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const query = useAssessment(assessmentId, auth)

  if (query.isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat asesmen mandiri...
      </div>
    )
  }

  if (query.isError || !query.data) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-rose-600">Asesmen mandiri tidak ditemukan atau gagal dimuat.</CardContent>
      </Card>
    )
  }

  return <AssessmentForm detail={query.data} session={auth!} />
}

function AssessmentForm({ detail, session }: { detail: AssessmentDetail; session: Session }) {
  const assessmentId = detail.assessment.id
  const status = detail.assessment.status
  // Terkunci begitu diajukan atau QR terbit (meski belum discan) → read-only.
  const isReadOnly = detail.locked
  // Terkunci karena QR sudah terbit tapi belum discan (status masih DRAFT).
  const pendingQR = isReadOnly && status === 'DRAFT'

  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const putElements = usePutElements(assessmentId, session)
  const submit = useSubmitAssessment(assessmentId, session)

  // Jadwal asesmen final (dapat disesuaikan asesor) dibaca dari permohonan APL-01.
  const application = useApplication(detail.assessment.application_id, session)
  const tukOptions = useTukOptions(session)
  const schedule = application.data?.schedule
  const tukName = schedule?.tuk_id
    ? (tukOptions.data?.data ?? []).find((tuk) => tuk.id === schedule.tuk_id)?.name ?? schedule.tuk_id
    : ''

  // Elemen dikelompokkan per unit (urut unit lalu elemen).
  const groups = useMemo(() => groupElementsByUnit(detail.elements), [detail.elements])

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [actionPending, setActionPending] = useState(false)
  const [verifyToken, setVerifyToken] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)

  // Jawaban ditahan di store (bukan state lokal) agar tidak hilang saat pindah halaman.
  const answers = useElementAnswersStore((s) => s.byAssessment[assessmentId] ?? EMPTY_ANSWERS)
  const setAnswer = useElementAnswersStore((s) => s.setAnswer)
  const hydrateAnswers = useElementAnswersStore((s) => s.hydrate)

  // Hidrasi jawaban dari server; tidak menimpa perubahan yang belum disimpan.
  useEffect(() => {
    const map: Record<string, boolean | null> = {}
    for (const element of detail.elements) map[element.id] = element.is_competent
    hydrateAnswers(assessmentId, map)
  }, [detail.elements, assessmentId, hydrateAnswers])

  // Pulihkan token QR tersimpan (server hanya menyimpan hash) agar QR tetap sama.
  useEffect(() => {
    setVerifyToken(readVerifyToken(assessmentId))
  }, [assessmentId])

  // Setelah asesi memverifikasi via QR di perangkat lain, segarkan status.
  useAppEvent('apl02.submitted', (event) => {
    if (event.data?.assessment_id !== assessmentId) return
    toast.success('Asesmen mandiri telah diverifikasi')
    void queryClient.invalidateQueries({ queryKey: apl02Keys.detail(assessmentId) })
    void navigate({ to: '/asesi/asesmen-mandiri', replace: true })
  })

  const saving = actionPending || putElements.isPending || submit.isPending

  function validate(): boolean {
    const next: Record<string, string> = {}
    for (const element of detail.elements) {
      if (answers[element.id] == null) next[element.id] = 'Belum dijawab'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function save(): Promise<boolean> {
    if (!validate()) {
      toast.error('Lengkapi seluruh elemen terlebih dahulu')
      return false
    }
    const items = detail.elements.map((element) => ({
      competency_unit_element_id: element.competency_unit_element_id,
      is_competent: answers[element.id] ?? null,
    }))
    await putElements.mutateAsync({ items })
    return true
  }

  async function handleSave() {
    if (isReadOnly || actionPending) return
    setActionPending(true)
    try {
      await save()
    } catch {
      // error sudah ditangani toast pada mutation
    } finally {
      setActionPending(false)
    }
  }

  async function handleSubmit() {
    if (isReadOnly || actionPending) return
    setActionPending(true)
    try {
      if (!(await save())) return
      const result = await submit.mutateAsync(readVerifyToken(assessmentId))
      setVerifyToken(result.verify_token)
      writeVerifyToken(assessmentId, result.verify_token)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      // error sudah ditangani toast
    } finally {
      setActionPending(false)
    }
  }

  // Terbitkan ulang / tampilkan kembali QR verifikasi tanpa mengubah jawaban
  // (dipakai saat token tersimpan hilang/kedaluwarsa).
  async function handleReissueQR() {
    if (actionPending) return
    setActionPending(true)
    try {
      const result = await submit.mutateAsync(readVerifyToken(assessmentId))
      setVerifyToken(result.verify_token)
      writeVerifyToken(assessmentId, result.verify_token)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      // error sudah ditangani toast
    } finally {
      setActionPending(false)
    }
  }

  /** Aksi footer: form pengajuan (simpan + ajukan) atau tombol tampilkan QR. */
  function renderFooterActions() {
    if (!isReadOnly) {
      return (
        <>
          <div className="flex items-center justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => void handleSave()} disabled={saving}>
              {putElements.isPending ? 'Menyimpan...' : 'Simpan'}
            </Button>
            <Button type="button" onClick={() => setConfirmOpen(true)} disabled={saving} className="gap-1.5">
              <Check className="h-4 w-4" />
              {actionPending || submit.isPending ? 'Memproses...' : 'Ajukan Asesmen Mandiri'}
            </Button>
          </div>

          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Konfirmasi Pengajuan Asesmen Mandiri</DialogTitle>
                <DialogDescription>
                  Apakah Anda sudah memastikan seluruh pernyataan kompetensi yang Anda masukkan sudah benar? Setelah
                  diajukan, asesmen mandiri tidak dapat diubah lagi.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirmOpen(false)}>
                  Batal
                </Button>
                <Button
                  className="gap-1.5"
                  onClick={() => {
                    setConfirmOpen(false)
                    void handleSubmit()
                  }}
                >
                  <Check className="h-4 w-4" />
                  Ya, Ajukan
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )
    }

    if (pendingQR && !verifyToken) {
      return (
        <div className="flex items-center justify-end">
          <Button type="button" variant="outline" onClick={() => void handleReissueQR()} disabled={saving}>
            Tampilkan QR Verifikasi
          </Button>
        </div>
      )
    }

    return null
  }

  const verifyBadge =
    status === 'DRAFT'
      ? { label: 'Menunggu dipindai', className: 'bg-amber-100 text-amber-700' }
      : { label: 'Sudah diverifikasi', className: 'bg-emerald-100 text-emerald-700' }

  return (
    <div className="space-y-5">
      <div>
        <BackLink to="/asesi/asesmen-mandiri" label="Kembali ke daftar" className="mb-2" />
        <h1 className="text-lg font-semibold text-slate-900">Asesmen Mandiri</h1>
        <p className="text-sm text-slate-500">
          {detail.assessment.code} · {groups.length} unit kompetensi · {detail.elements.length} elemen
        </p>
        {isReadOnly ? (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            <Lock className="h-3.5 w-3.5" />
            {pendingQR ? 'Formulir terkunci — menunggu verifikasi QR' : 'Asesmen sudah diajukan — hanya dapat dilihat'}
          </p>
        ) : null}
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">Informasi Asesmen</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <InfoItem label="Nama Skema" value={detail.application.schema_name} />
            <InfoItem label="Nomor Skema" value={detail.application.schema_code} />
            <InfoItem label="Tujuan Asesmen" value={purposeLabel(detail.application.purpose)} />
            <InfoItem label="Tanggal Diajukan" value={formatDate(detail.application.data_created_at)} />
          </dl>
        </CardContent>
      </Card>

      <ApplicationDocuments applicationId={detail.assessment.application_id} session={session} />

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pernyataan Kompetensi per Elemen</h2>
            <p className="text-sm text-slate-500">
              {groups.length} unit kompetensi · {detail.elements.length} elemen
            </p>
          </div>
          <div className="space-y-4">
            {groups.map((group) => (
              <div key={group.competency_unit_id} className="overflow-hidden rounded-lg border border-slate-200">
                <div className="space-y-0.5 border-b border-slate-100 bg-slate-50 px-3 py-2">
                  <p className="text-sm font-semibold text-slate-900">{group.unit_code}</p>
                  <p className="text-sm text-slate-600">{group.unit_title}</p>
                </div>
                <div className="divide-y divide-slate-100">
                  {group.elements.map((element) => (
                    <ElementAnswer
                      key={element.id}
                      element={element}
                      value={answers[element.id] ?? null}
                      disabled={isReadOnly || saving}
                      error={errors[element.id]}
                      onChange={(value) => setAnswer(assessmentId, element.id, value)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {verifyToken && status !== 'REVIEWED' ? (
        <Card>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="flex flex-col items-center gap-2 text-center">
              <h2 className="text-base font-semibold text-slate-900">Verifikasi Asesmen Mandiri</h2>
              <p className="text-xs text-slate-500">Formulir APL-02 — Asesmen Mandiri</p>
              <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium', verifyBadge.className)}>
                {verifyBadge.label}
              </span>
            </div>
            <QrPanel token={verifyToken} />
          </CardContent>
        </Card>
      ) : null}

      {renderFooterActions()}

      {status === 'REVIEWED' ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-6">
            <h2 className="text-base font-semibold text-slate-900">Hasil Tinjauan Asesor</h2>
            {detail.assessment.is_recommended != null ? (
              <p className="text-sm text-slate-600">
                Rekomendasi:{' '}
                <span className="font-medium text-slate-900">{decisionLabel(detail.assessment.is_recommended)}</span>
              </p>
            ) : null}
            {detail.assessment.asesor_note ? (
              <p className="whitespace-pre-line text-sm text-slate-600">{detail.assessment.asesor_note}</p>
            ) : null}
            {detail.pre_assessment?.zoom_link ? (
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <Video className="h-4 w-4 text-slate-400" />
                <a
                  href={detail.pre_assessment.zoom_link}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-slate-900 underline underline-offset-2"
                >
                  Tautan pertemuan
                </a>
              </div>
            ) : null}
            {detail.pre_assessment?.zoom_date ? (
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <CalendarClock className="h-4 w-4 text-slate-400" />
                {formatDate(detail.pre_assessment.zoom_date)}
              </p>
            ) : null}
            {detail.assessment.reviewed_at ? (
              <p className="text-xs text-slate-400">Ditinjau {formatDateTime(detail.assessment.reviewed_at)}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {status === 'APPROVED' && detail.pre_assessment?.zoom_link ? (
        <Card>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <h2 className="text-base font-semibold text-slate-900">Jadwal Asesmen & Tautan Zoom</h2>
            <p className="text-sm text-slate-500">
              Jadwal final dari asesor. Hubungi asesor bila perlu penyesuaian.
            </p>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <Video className="h-4 w-4 text-slate-400" />
              <a
                href={detail.pre_assessment.zoom_link}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-slate-900 underline underline-offset-2"
              >
                Tautan pertemuan
              </a>
            </div>
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Tanggal Asesmen</p>
                <p className="mt-0.5 text-sm font-medium text-slate-900">{formatDate(schedule?.scheduled_date)}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Metode</p>
                <p className="mt-0.5 text-sm font-medium text-slate-900">
                  {schedule?.is_online == null ? '—' : schedule.is_online ? 'Online' : 'Offline'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Lokasi TUK</p>
                <p className="mt-0.5 text-sm font-medium text-slate-900">{tukName || '—'}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}

/** Satu baris info read-only pada kartu "Informasi Asesmen". */
function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="text-sm text-slate-900">{value || '—'}</dd>
    </div>
  )
}

/**
 * Accordion pratinjau (read-only) dokumen bukti kelengkapan yang diunggah pada
 * APL-01. Tiap dokumen ditampilkan sebagai baris bergaya "berkas pendukung profil".
 */
function ApplicationDocuments({ applicationId, session }: { applicationId: string; session: Session }) {
  const { data: application, isLoading: applicationLoading } = useApplication(applicationId, session)
  const schemaId = application?.data?.certification_schema_id ?? ''
  const { data: requirements, isLoading: requirementsLoading } = useSchemaRequirements(schemaId, session)

  const { hasFile, viewUrl } = useMemo(() => {
    const hasFile = new Set<string>()
    const viewUrl: Record<string, string> = {}
    for (const document of application?.documents ?? []) {
      if (!document.file_url) continue
      hasFile.add(document.document_type_id)
      if (document.file_view_url) viewUrl[document.document_type_id] = document.file_view_url
    }
    return { hasFile, viewUrl }
  }, [application])

  const uploaded = (requirements?.data ?? []).filter((requirement) => hasFile.has(requirement.document_type_id))
  const loading = applicationLoading || (Boolean(schemaId) && requirementsLoading)

  return (
    <Card>
      <CardContent className="p-0">
        <Accordion type="single" collapsible defaultValue="documents" className="px-4">
          <AccordionItem value="documents">
            <AccordionTrigger>
              <span className="flex flex-wrap items-baseline gap-2">
                <span className="flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-slate-500" />
                  Dokumen Relevan APL-01
                </span>
                <span className="text-xs font-normal text-slate-400">{uploaded.length} berkas terunggah</span>
              </span>
            </AccordionTrigger>
            <AccordionContent>
              {loading ? (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memuat dokumen...
                </div>
              ) : uploaded.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada dokumen yang diunggah pada APL-01.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {uploaded.map((requirement) => (
                    <DocumentRow
                      key={requirement.document_type_id}
                      label={requirement.document_type.label}
                      url={viewUrl[requirement.document_type_id]}
                    />
                  ))}
                </div>
              )}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  )
}

/** Baris dokumen read-only bergaya "berkas pendukung profil" (label + Lihat). */
function DocumentRow({ label, url }: { label: string; url?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-3">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
          <FileText className="h-4 w-4 text-slate-400" />
          {label}
        </p>
        <p className="mt-0.5 truncate text-xs text-slate-500">Sudah diunggah</p>
      </div>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium transition-colors hover:bg-slate-50"
        >
          <Eye className="h-4 w-4" />
          Lihat
        </a>
      ) : null}
    </div>
  )
}
