import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { EVIDENCE_OPTIONS } from '@/lib/pra-asesmen'
import { PraCheckbox } from '../pra-checkbox'
import { PraField } from '../pra-field'
import { PraSignPanel } from '../pra-sign-panel'
import type { StepProps } from '../types'

// DUMMY: unit skema. Nanti diganti data dari backend
// (GET /pra-asesmen/assessment-records/{application_id}).
const DUMMY_UNITS = [
  { id: 'u1', code: 'J.620100.001.01', title: 'Menggunakan struktur data' },
  { id: 'u2', code: 'J.620100.002.02', title: 'Menerapkan pemrograman berorientasi objek' },
] as const

const RECOMMENDATION_LABELS: Record<'true' | 'false', string> = {
  true: 'Direkomendasikan (Kompeten)',
  false: 'Tidak Direkomendasikan (Belum Kompeten)',
}

/**
 * Step FR.AK.02 — Rekaman Asesmen Kompetensi.
 *
 * SCAFFOLD: data contoh (state lokal) — belum tersambung ke backend.
 */
export function StepAK02({ capabilities }: StepProps) {
  const readOnly = !capabilities.editable
  const [methods, setMethods] = useState<Record<string, boolean>>({})
  const [isRecommended, setIsRecommended] = useState(true)
  const [followUp, setFollowUp] = useState('')
  const [comment, setComment] = useState('')

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-5 p-4 sm:p-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">FR.AK.02 — Rekaman Asesmen</h2>
            <p className="text-sm text-slate-500">
              Catat bukti per unit kompetensi, rekomendasi, dan tindak lanjut hasil asesmen.
            </p>
          </div>

          <div className="space-y-3">
            {DUMMY_UNITS.map((unit) => (
              <div key={unit.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
                <p className="text-sm font-medium text-slate-800">
                  {unit.code} — {unit.title}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {EVIDENCE_OPTIONS.map((option) => {
                    const key = `${unit.id}:${option.value}`
                    return (
                      <PraCheckbox
                        key={key}
                        readOnly={readOnly}
                        name={`ak02-${key}`}
                        checked={Boolean(methods[key])}
                        onChange={(event) => setMethods((prev) => ({ ...prev, [key]: event.target.checked }))}
                        label={option.label}
                      />
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <PraField
              readOnly={readOnly}
              value={RECOMMENDATION_LABELS[String(isRecommended) as 'true' | 'false']}
              label="Rekomendasi Asesor"
              htmlFor="ak02-recommendation"
            >
              <Select
                id="ak02-recommendation"
                value={String(isRecommended)}
                onChange={(event) => setIsRecommended(event.target.value === 'true')}
              >
                <option value="true">Direkomendasikan (Kompeten)</option>
                <option value="false">Tidak Direkomendasikan (Belum Kompeten)</option>
              </Select>
            </PraField>
            <PraField readOnly={readOnly} value={followUp} label="Tindak Lanjut" htmlFor="ak02-follow-up">
              <Input
                id="ak02-follow-up"
                value={followUp}
                onChange={(event) => setFollowUp(event.target.value)}
                placeholder="—"
              />
            </PraField>
          </div>

          <PraField readOnly={readOnly} value={comment} label="Komentar" htmlFor="ak02-comment">
            <textarea
              id="ak02-comment"
              rows={3}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Catatan asesor..."
              className="flex min-h-[80px] w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-300"
            />
          </PraField>
        </CardContent>
      </Card>

      {capabilities.canSign ? <PraSignPanel title="Tanda Tangan Rekaman Asesmen" token="sample-fr-ak-02-token" /> : null}
    </div>
  )
}
