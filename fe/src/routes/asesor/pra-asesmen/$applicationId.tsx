import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { Check, Save } from 'lucide-react'
import { BackLink } from '@/components/ui/back-link'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PreviewNotice } from '@/components/ui/preview-notice'
import { AGREEMENT_STATEMENTS, EVIDENCE_OPTIONS, PRE_ASSESSMENT_CHECKLIST } from '@/lib/pra-asesmen'

export const Route = createFileRoute('/asesor/pra-asesmen/$applicationId')({
  component: PraAsesmenFormPage,
})

/**
 * Laman Pra-Asesmen (FR.AK.01) untuk asesor: mengisi ceklis pra-asesmen dan
 * persetujuan asesmen, lalu mengajukan ke asesi untuk discan (QR).
 *
 * CATATAN: ini masih shell UI statis (state lokal) — belum tersambung ke
 * backend. Integrasi data/mutasi menyusul.
 */
function PraAsesmenFormPage() {
  const { applicationId } = Route.useParams()

  const [checklist, setChecklist] = useState<Record<string, boolean>>({})
  const [zoomLink, setZoomLink] = useState('')
  const [zoomDate, setZoomDate] = useState('')

  const [evidence, setEvidence] = useState<Record<string, boolean>>({})
  const [implementationDate, setImplementationDate] = useState('')
  const [implementationTime, setImplementationTime] = useState('')
  const [statements, setStatements] = useState<boolean[]>(AGREEMENT_STATEMENTS.map(() => false))

  function toggleChecklist(key: string, value: boolean) {
    setChecklist((prev) => ({ ...prev, [key]: value }))
  }

  function toggleStatement(index: number, value: boolean) {
    setStatements((prev) => prev.map((item, i) => (i === index ? value : item)))
  }

  const notWired = () => toast.info('Belum tersambung ke backend — integrasi menyusul.')

  return (
    <div className="space-y-5">
      <div>
        <BackLink to="/asesor/assignments" label="Kembali ke Penugasan Saya" className="mb-2" />
        <h1 className="text-lg font-semibold text-slate-900">Pra-Asesmen (FR.AK.01)</h1>
        <p className="text-sm text-slate-500">Permohonan {applicationId}</p>
      </div>

      <PreviewNotice />

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pra-Asesmen</h2>
            <p className="text-sm text-slate-500">Centang item yang sudah dijelaskan/disepakati dengan asesi.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {PRE_ASSESSMENT_CHECKLIST.map((item) => (
              <Checkbox
                key={item.key}
                name={`checklist-${item.key}`}
                checked={Boolean(checklist[item.key])}
                onChange={(event) => toggleChecklist(item.key, event.target.checked)}
                label={item.label}
              />
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tautan Pertemuan (Zoom)" htmlFor="zoom-link">
              <Input
                id="zoom-link"
                type="url"
                placeholder="https://zoom.us/j/..."
                value={zoomLink}
                onChange={(event) => setZoomLink(event.target.value)}
              />
            </Field>
            <Field label="Tanggal Pertemuan" htmlFor="zoom-date">
              <Input
                id="zoom-date"
                type="date"
                value={zoomDate}
                onChange={(event) => setZoomDate(event.target.value)}
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Persetujuan Asesmen</h2>
            <p className="text-sm text-slate-500">Pilih metode pengumpulan bukti dan lengkapi jadwal pelaksanaan.</p>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">Metode Pengumpulan Bukti</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {EVIDENCE_OPTIONS.map((option) => (
                <Checkbox
                  key={option.value}
                  name={`evidence-${option.value}`}
                  checked={Boolean(evidence[option.value])}
                  onChange={(event) =>
                    setEvidence((prev) => ({ ...prev, [option.value]: event.target.checked }))
                  }
                  label={option.label}
                />
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tanggal Pelaksanaan" htmlFor="impl-date">
              <Input
                id="impl-date"
                type="date"
                value={implementationDate}
                onChange={(event) => setImplementationDate(event.target.value)}
              />
            </Field>
            <Field label="Waktu Pelaksanaan" htmlFor="impl-time">
              <Input
                id="impl-time"
                type="time"
                value={implementationTime}
                onChange={(event) => setImplementationTime(event.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">Pernyataan Persetujuan</p>
            <div className="space-y-3">
              {AGREEMENT_STATEMENTS.map((statement, index) => (
                <Checkbox
                  key={statement}
                  name={`statement-${index}`}
                  checked={statements[index]}
                  onChange={(event) => toggleStatement(index, event.target.checked)}
                  label={statement}
                />
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-3">
        <Button type="button" variant="outline" className="gap-1.5" onClick={notWired}>
          <Save className="h-4 w-4" />
          Simpan Draf
        </Button>
        <Button type="button" className="gap-1.5" onClick={notWired}>
          <Check className="h-4 w-4" />
          Ajukan ke Asesi
        </Button>
      </div>
    </div>
  )
}
