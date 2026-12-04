import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { PraCheckbox } from '../pra-checkbox'
import { PraField } from '../pra-field'
import type { StepProps } from '../types'

/**
 * Step FR.AK.04 — Banding Asesmen.
 *
 * SCAFFOLD: data contoh (state lokal) — belum tersambung ke backend
 * (GET /pra-asesmen/assessment-appeals/{application_id}).
 */
export function StepAK04({ capabilities }: StepProps) {
  const readOnly = !capabilities.editable
  const [processExplained, setProcessExplained] = useState(false)
  const [discussedWithAsesor, setDiscussedWithAsesor] = useState(false)
  const [involvesThirdParty, setInvolvesThirdParty] = useState(false)
  const [appealReason, setAppealReason] = useState('')

  return (
    <Card>
      <CardContent className="space-y-5 p-4 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">FR.AK.04 — Banding Asesmen</h2>
          <p className="text-sm text-slate-500">
            Formulir banding yang diajukan asesi bila tidak setuju dengan keputusan asesor.
          </p>
        </div>

        <div className="space-y-3">
          <PraCheckbox
            readOnly={readOnly}
            name="ak04-process-explained"
            checked={processExplained}
            onChange={(event) => setProcessExplained(event.target.checked)}
            label="Proses banding sudah dijelaskan kepada asesi"
          />
          <PraCheckbox
            readOnly={readOnly}
            name="ak04-discussed"
            checked={discussedWithAsesor}
            onChange={(event) => setDiscussedWithAsesor(event.target.checked)}
            label="Sudah didiskusikan dengan asesor"
          />
          <PraCheckbox
            readOnly={readOnly}
            name="ak04-third-party"
            checked={involvesThirdParty}
            onChange={(event) => setInvolvesThirdParty(event.target.checked)}
            label="Melibatkan pihak lain"
          />
        </div>

        <PraField readOnly={readOnly} value={appealReason} label="Alasan Banding" htmlFor="ak04-reason">
          <textarea
            id="ak04-reason"
            rows={4}
            value={appealReason}
            onChange={(event) => setAppealReason(event.target.value)}
            placeholder="Tuliskan alasan banding asesi..."
            className="flex min-h-[80px] w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-300"
          />
        </PraField>
      </CardContent>
    </Card>
  )
}
