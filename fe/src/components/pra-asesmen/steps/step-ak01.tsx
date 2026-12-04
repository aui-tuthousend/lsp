import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { AGREEMENT_STATEMENTS, EVIDENCE_OPTIONS, PRE_ASSESSMENT_CHECKLIST } from '@/lib/pra-asesmen'
import { PraCheckbox } from '../pra-checkbox'
import { PraField } from '../pra-field'
import { PraSignPanel } from '../pra-sign-panel'
import type { StepProps } from '../types'

/**
 * Step FR.AK.01 — Pra-Asesmen & Persetujuan Asesmen.
 *
 * SCAFFOLD: data contoh (state lokal) — belum tersambung ke backend.
 */
export function StepAK01({ capabilities }: StepProps) {
  const readOnly = !capabilities.editable
  const [checklist, setChecklist] = useState<Record<string, boolean>>({})
  const [zoomLink, setZoomLink] = useState('')
  const [zoomDate, setZoomDate] = useState('')
  const [evidence, setEvidence] = useState<Record<string, boolean>>({})
  const [implementationDate, setImplementationDate] = useState('')
  const [implementationTime, setImplementationTime] = useState('')
  const [statements, setStatements] = useState<boolean[]>(AGREEMENT_STATEMENTS.map(() => false))

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pra-Asesmen</h2>
            <p className="text-sm text-slate-500">Centang item yang sudah dijelaskan/disepakati dengan asesi.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {PRE_ASSESSMENT_CHECKLIST.map((item) => (
              <PraCheckbox
                key={item.key}
                readOnly={readOnly}
                name={`checklist-${item.key}`}
                checked={Boolean(checklist[item.key])}
                onChange={(event) => setChecklist((prev) => ({ ...prev, [item.key]: event.target.checked }))}
                label={item.label}
              />
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <PraField readOnly={readOnly} value={zoomLink} label="Tautan Pertemuan (Zoom)" htmlFor="ak01-zoom-link">
              <Input
                id="ak01-zoom-link"
                type="url"
                placeholder="https://zoom.us/j/..."
                value={zoomLink}
                onChange={(event) => setZoomLink(event.target.value)}
              />
            </PraField>
            <PraField readOnly={readOnly} value={zoomDate} label="Tanggal Pertemuan" htmlFor="ak01-zoom-date">
              <Input
                id="ak01-zoom-date"
                type="date"
                value={zoomDate}
                onChange={(event) => setZoomDate(event.target.value)}
              />
            </PraField>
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
                <PraCheckbox
                  key={option.value}
                  readOnly={readOnly}
                  name={`evidence-${option.value}`}
                  checked={Boolean(evidence[option.value])}
                  onChange={(event) => setEvidence((prev) => ({ ...prev, [option.value]: event.target.checked }))}
                  label={option.label}
                />
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <PraField readOnly={readOnly} value={implementationDate} label="Tanggal Pelaksanaan" htmlFor="ak01-impl-date">
              <Input
                id="ak01-impl-date"
                type="date"
                value={implementationDate}
                onChange={(event) => setImplementationDate(event.target.value)}
              />
            </PraField>
            <PraField readOnly={readOnly} value={implementationTime} label="Waktu Pelaksanaan" htmlFor="ak01-impl-time">
              <Input
                id="ak01-impl-time"
                type="time"
                value={implementationTime}
                onChange={(event) => setImplementationTime(event.target.value)}
              />
            </PraField>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">Pernyataan Persetujuan</p>
            <div className="space-y-3">
              {AGREEMENT_STATEMENTS.map((statement, index) => (
                <PraCheckbox
                  key={statement}
                  readOnly={readOnly}
                  name={`statement-${index}`}
                  checked={statements[index]}
                  onChange={(event) =>
                    setStatements((prev) => prev.map((item, i) => (i === index ? event.target.checked : item)))
                  }
                  label={statement}
                />
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {capabilities.canSign ? <PraSignPanel title="Tanda Tangan Persetujuan" token="sample-fr-ak-01-token" /> : null}
    </div>
  )
}
