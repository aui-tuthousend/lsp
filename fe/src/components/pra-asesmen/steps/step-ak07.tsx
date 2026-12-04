import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PraCheckbox } from '../pra-checkbox'
import { PraField } from '../pra-field'
import type { StepProps } from '../types'

// DUMMY: master Bagian A. Nanti diganti data dari backend
// (GET /pra-asesmen/reasonable-adjustments/{application_id}).
const DUMMY_ROWS = [
  { id: 'a1', code: 'A1', characteristic: 'Penglihatan', options: ['Teks diperbesar', 'Pencahayaan tambahan'] },
  { id: 'a2', code: 'A2', characteristic: 'Pendengaran', options: ['Penerjemah bahasa isyarat', 'Instruksi tertulis'] },
  { id: 'a3', code: 'A3', characteristic: 'Motorik', options: ['Waktu tambahan', 'Alat bantu khusus'] },
] as const

/**
 * Step FR.AK.07 — Ceklis Penyesuaian yang Wajar dan Beralasan.
 *
 * SCAFFOLD: data contoh (state lokal) — belum tersambung ke backend.
 */
export function StepAK07({ capabilities }: StepProps) {
  const readOnly = !capabilities.editable
  const [required, setRequired] = useState<Record<string, boolean>>({})
  const [hasLimitation, setHasLimitation] = useState(false)

  return (
    <Card>
      <CardContent className="space-y-5 p-4 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">FR.AK.07 — Ceklis Penyesuaian yang Wajar</h2>
          <p className="text-sm text-slate-500">
            Menilai apakah asesi memiliki keterbatasan dan penyesuaian apa yang diberikan.
          </p>
        </div>

        <div className="space-y-3">
          {DUMMY_ROWS.map((row) => (
            <div key={row.id} className="rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-800">
                  {row.code}. {row.characteristic}
                </p>
                <PraCheckbox
                  readOnly={readOnly}
                  name={`ak07-required-${row.id}`}
                  checked={Boolean(required[row.id])}
                  onChange={(event) => setRequired((prev) => ({ ...prev, [row.id]: event.target.checked }))}
                  label="Diperlukan penyesuaian?"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {row.options.map((option) => (
                  <span key={option} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                    {option}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <PraCheckbox
            readOnly={readOnly}
            name="ak07-has-limitation"
            checked={hasLimitation}
            onChange={(event) => setHasLimitation(event.target.checked)}
            label="Kesimpulan: asesi memiliki keterbatasan"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <PraField readOnly={readOnly} label="Referensi Standar Industri" htmlFor="ak07-industry">
            <Input id="ak07-industry" placeholder="—" />
          </PraField>
          <PraField readOnly={readOnly} label="Referensi SOP" htmlFor="ak07-sop">
            <Input id="ak07-sop" placeholder="—" />
          </PraField>
          <PraField readOnly={readOnly} label="Referensi Regulasi Teknis" htmlFor="ak07-tech" className="sm:col-span-2">
            <Input id="ak07-tech" placeholder="—" />
          </PraField>
        </div>
      </CardContent>
    </Card>
  )
}
