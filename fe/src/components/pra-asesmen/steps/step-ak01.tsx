import { useEffect, useState } from 'react'
import { Loader2, Save, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { EVIDENCE_OPTIONS, type EvidenceOption } from '@/lib/pra-asesmen'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useAgreement, useSaveAgreement, useSubmitAgreement } from '../-api'
import { PraCheckbox } from '../pra-checkbox'
import { PraField } from '../pra-field'
import { PraSignPairPanel } from '../pra-sign-pair'
import { StepError, StepLoading } from '../pra-step-state'
import type { StepProps } from '../types'

type AgreementFormState = {
  evidence: EvidenceOption[]
  implDate: string
  implTime: string
  zoomLink: string
  zoomDate: string
  zoomTime: string
}

/** Kunci pembanding isian agar tombol Simpan nonaktif saat tidak ada perubahan. */
function agreementKey(values: AgreementFormState): string {
  return JSON.stringify({
    evidence: [...values.evidence].sort(),
    implementation_date: values.implDate || '',
    implementation_time: values.implTime || '',
    zoom_link: values.zoomLink || '',
    zoom_date: values.zoomDate || '',
    zoom_time: values.zoomTime || '',
  })
}

/**
 * Step FR.AK.01 — Persetujuan Asesmen & Kerahasiaan.
 *
 * Asesor mengisi & menyimpan draf, lalu "Ajukan" mengunci form & menerbitkan QR
 * asesor. Setelah asesor menandatangani, QR asesi muncul; asesi menandatangani
 * terakhir.
 */
export function StepAK01({ capabilities, applicationId, session }: StepProps) {
  const { data, isLoading, isError } = useAgreement(applicationId, session)
  const saveAgreement = useSaveAgreement(applicationId, session)
  const submitAgreement = useSubmitAgreement(applicationId, session)
  const readOnly = !capabilities.editable || Boolean(data?.locked)
  const viewerRole = session?.role === 'asesi' || session?.role === 'asesor' ? session.role : undefined
  const [confirmOpen, setConfirmOpen] = useState(false)

  const [evidence, setEvidence] = useState<EvidenceOption[]>([])
  const [implDate, setImplDate] = useState('')
  const [implTime, setImplTime] = useState('')
  const [zoomLink, setZoomLink] = useState('')
  const [zoomDate, setZoomDate] = useState('')
  const [zoomTime, setZoomTime] = useState('')
  // Snapshot isian terakhir yang tersimpan; null = data belum termuat.
  const [baseline, setBaseline] = useState<string | null>(null)

  useEffect(() => {
    if (!data) return
    const form = data.form
    const next: AgreementFormState = {
      evidence: (form?.evidence_options as EvidenceOption[]) ?? [],
      implDate: form?.implementation_date ?? '',
      implTime: form?.implementation_time ?? '',
      zoomLink: form?.zoom_link ?? '',
      zoomDate: form?.zoom_date ?? '',
      zoomTime: form?.zoom_time ?? '',
    }
    setEvidence(next.evidence)
    setImplDate(next.implDate)
    setImplTime(next.implTime)
    setZoomLink(next.zoomLink)
    setZoomDate(next.zoomDate)
    setZoomTime(next.zoomTime)
    setBaseline(agreementKey(next))
  }, [data])

  if (isLoading) {
    return <StepLoading />
  }

  if (isError || !data) {
    return <StepError message="Gagal memuat persetujuan asesmen." />
  }

  const isDirty =
    baseline !== null && agreementKey({ evidence, implDate, implTime, zoomLink, zoomDate, zoomTime }) !== baseline

  function toggleEvidence(value: EvidenceOption, checked: boolean) {
    setEvidence((prev) => (checked ? [...prev, value] : prev.filter((item) => item !== value)))
  }

  function onSave() {
    saveAgreement.mutate({
      evidence_options: evidence,
      implementation_date: implDate || undefined,
      implementation_time: implTime || undefined,
      zoom_link: zoomLink || undefined,
      zoom_date: zoomDate || undefined,
      zoom_time: zoomTime || undefined,
    })
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">FR.AK.01 — Persetujuan Asesmen & Kerahasiaan</h2>
            <p className="text-sm text-slate-500">
              Metode pengumpulan bukti, waktu pelaksanaan, dan pernyataan persetujuan.
            </p>
          </div>

          <PraField readOnly={readOnly} label="Metode Pengumpulan Bukti">
            <div className="grid gap-2 sm:grid-cols-2">
              {EVIDENCE_OPTIONS.map((option) => (
                <PraCheckbox
                  key={option.value}
                  readOnly={readOnly}
                  name={`evidence-${option.value}`}
                  checked={evidence.includes(option.value)}
                  onChange={(event) => toggleEvidence(option.value, event.target.checked)}
                  label={option.label}
                />
              ))}
            </div>
          </PraField>

          <div className="grid gap-4 sm:grid-cols-2">
            <PraField readOnly={readOnly} label="Tanggal Pelaksanaan" htmlFor="impl-date">
              <Input
                id="impl-date"
                type="date"
                value={implDate}
                onChange={(event) => setImplDate(event.target.value)}
              />
            </PraField>
            <PraField readOnly={readOnly} label="Waktu Pelaksanaan" htmlFor="impl-time">
              <Input
                id="impl-time"
                type="time"
                value={implTime}
                onChange={(event) => setImplTime(event.target.value)}
              />
            </PraField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <PraField readOnly={readOnly} label="Tautan Zoom" htmlFor="zoom-link">
              <Input
                id="zoom-link"
                value={zoomLink}
                onChange={(event) => setZoomLink(event.target.value)}
                placeholder="https://"
              />
            </PraField>
            <PraField readOnly={readOnly} label="Tanggal Zoom" htmlFor="zoom-date">
              <Input
                id="zoom-date"
                type="date"
                value={zoomDate}
                onChange={(event) => setZoomDate(event.target.value)}
              />
            </PraField>
            <PraField readOnly={readOnly} label="Jam Zoom" htmlFor="zoom-time">
              <Input
                id="zoom-time"
                value={zoomTime}
                onChange={(event) => setZoomTime(event.target.value)}
                placeholder="HH:MM"
              />
            </PraField>
          </div>

          {!readOnly ? (
            <div className="space-y-2">
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="outline"
                  className="gap-2"
                  disabled={saveAgreement.isPending || !isDirty}
                  onClick={onSave}
                >
                  {saveAgreement.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {saveAgreement.isPending ? 'Menyimpan...' : 'Simpan'}
                </Button>
                <Button
                  className="gap-2"
                  disabled={submitAgreement.isPending || !data.form || isDirty}
                  onClick={() => setConfirmOpen(true)}
                >
                  {submitAgreement.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {submitAgreement.isPending ? 'Mengajukan...' : 'Ajukan'}
                </Button>
              </div>
              <p className="text-right text-xs text-slate-400">
                Setelah diajukan, data tidak dapat diubah lagi dan menunggu tanda tangan kedua pihak.
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <PraSignPairPanel
        title="Tanda Tangan Persetujuan Asesmen"
        signatures={data.signatures}
        viewerRole={viewerRole}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Ajukan FR.AK.01?"
        description="Setelah diajukan, form akan terkunci dan tidak dapat diubah lagi. QR asesor terbit untuk ditandatangani, lalu dilanjutkan tanda tangan asesi."
        confirmLabel="Ajukan"
        pendingLabel="Mengajukan..."
        pending={submitAgreement.isPending}
        onConfirm={() => submitAgreement.mutate(undefined, { onSettled: () => setConfirmOpen(false) })}
      />
    </div>
  )
}
