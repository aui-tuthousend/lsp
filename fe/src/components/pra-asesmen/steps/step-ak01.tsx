import { useEffect, useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { EVIDENCE_OPTIONS, type EvidenceOption } from '@/lib/pra-asesmen'
import { useAgreement, useSaveAgreement } from '../-api'
import { PraField } from '../pra-field'
import { PraSignPairPanel } from '../pra-sign-pair'
import type { StepProps } from '../types'

/**
 * Step FR.AK.01 — Persetujuan Asesmen & Kerahasiaan.
 *
 * Asesor mengisi & menyimpan draf. Saat asesor membuka step ini, backend
 * menerbitkan QR berpasangan (asesor + asesi); keduanya menandatangani berurutan.
 */
export function StepAK01({ capabilities, applicationId, session }: StepProps) {
  const { data, isLoading, isError } = useAgreement(applicationId, session, capabilities.editable)
  const saveAgreement = useSaveAgreement(applicationId, session)
  const readOnly = !capabilities.editable
  const viewerRole = session?.role === 'asesi' || session?.role === 'asesor' ? session.role : undefined

  const [evidence, setEvidence] = useState<EvidenceOption[]>([])
  const [implDate, setImplDate] = useState('')
  const [implTime, setImplTime] = useState('')
  const [zoomLink, setZoomLink] = useState('')
  const [zoomDate, setZoomDate] = useState('')
  const [zoomTime, setZoomTime] = useState('')

  const form = data?.form

  useEffect(() => {
    if (!form) return
    setEvidence((form.evidence_options as EvidenceOption[]) ?? [])
    setImplDate(form.implementation_date ?? '')
    setImplTime(form.implementation_time ?? '')
    setZoomLink(form.zoom_link ?? '')
    setZoomDate(form.zoom_date ?? '')
    setZoomTime(form.zoom_time ?? '')
  }, [form])

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat...
      </div>
    )
  }

  if (isError || !data) {
    return <p className="p-6 text-sm text-rose-600">Gagal memuat persetujuan asesmen.</p>
  }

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
                <Checkbox
                  key={option.value}
                  name={`evidence-${option.value}`}
                  checked={evidence.includes(option.value)}
                  disabled={readOnly}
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
                readOnly={readOnly}
                onChange={(event) => setImplDate(event.target.value)}
              />
            </PraField>
            <PraField readOnly={readOnly} label="Waktu Pelaksanaan" htmlFor="impl-time">
              <Input
                id="impl-time"
                type="time"
                value={implTime}
                readOnly={readOnly}
                onChange={(event) => setImplTime(event.target.value)}
              />
            </PraField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <PraField readOnly={readOnly} label="Tautan Zoom" htmlFor="zoom-link">
              <Input
                id="zoom-link"
                value={zoomLink}
                readOnly={readOnly}
                onChange={(event) => setZoomLink(event.target.value)}
                placeholder="https://"
              />
            </PraField>
            <PraField readOnly={readOnly} label="Tanggal Zoom" htmlFor="zoom-date">
              <Input
                id="zoom-date"
                type="date"
                value={zoomDate}
                readOnly={readOnly}
                onChange={(event) => setZoomDate(event.target.value)}
              />
            </PraField>
            <PraField readOnly={readOnly} label="Jam Zoom" htmlFor="zoom-time">
              <Input
                id="zoom-time"
                value={zoomTime}
                readOnly={readOnly}
                onChange={(event) => setZoomTime(event.target.value)}
                placeholder="HH:MM"
              />
            </PraField>
          </div>

          {!readOnly ? (
            <div className="flex justify-end">
              <Button className="gap-2" disabled={saveAgreement.isPending} onClick={onSave}>
                {saveAgreement.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saveAgreement.isPending ? 'Menyimpan...' : 'Simpan'}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <PraSignPairPanel
        title="Tanda Tangan Persetujuan Asesmen"
        signatures={data.signatures}
        viewerRole={viewerRole}
      />
    </div>
  )
}
