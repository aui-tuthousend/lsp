import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { PraCheckbox } from '../pra-checkbox'
import { PraField } from '../pra-field'
import type { StepProps } from '../types'

// DUMMY: komponen umpan balik. Nanti diganti data dari backend
// (GET /pra-asesmen/asesi-feedbacks/{application_id}).
const DUMMY_COMPONENTS = [
  'Penjelasan tentang proses asesmen',
  'Kesempatan mengajukan pertanyaan',
  'Keramahan dan komunikasi asesor',
  'Kejelasan instruksi asesmen',
  'Ketersediaan waktu yang memadai',
] as const

/**
 * Step FR.AK.03 — Umpan Balik Asesi.
 *
 * SCAFFOLD: data contoh (state lokal) — belum tersambung ke backend.
 */
export function StepAK03({ capabilities }: StepProps) {
  const readOnly = !capabilities.editable
  const [answers, setAnswers] = useState<Record<string, boolean>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [otherNotes, setOtherNotes] = useState('')

  return (
    <Card>
      <CardContent className="space-y-5 p-4 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">FR.AK.03 — Umpan Balik Asesi</h2>
          <p className="text-sm text-slate-500">Penilaian asesi terhadap proses asesmen (Ya/Tidak) beserta catatan.</p>
        </div>

        <div className="space-y-3">
          {DUMMY_COMPONENTS.map((component, index) => {
            const key = `c${index}`
            return (
              <div
                key={key}
                className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <p className="text-sm text-slate-700">{component}</p>
                <div className="flex flex-col gap-2 sm:items-end">
                  <PraCheckbox
                    readOnly={readOnly}
                    name={`ak03-${key}`}
                    checked={Boolean(answers[key])}
                    onChange={(event) => setAnswers((prev) => ({ ...prev, [key]: event.target.checked }))}
                    label="Ya"
                  />
                  <PraField readOnly={readOnly} label="Catatan" htmlFor={`ak03-note-${key}`} className="sm:w-64">
                    <Input
                      id={`ak03-note-${key}`}
                      value={notes[key] ?? ''}
                      onChange={(event) => setNotes((prev) => ({ ...prev, [key]: event.target.value }))}
                      placeholder="Catatan (opsional)"
                      className="h-9"
                    />
                  </PraField>
                </div>
              </div>
            )
          })}
        </div>

        <PraField readOnly={readOnly} label="Catatan/Komentar Lainnya" htmlFor="ak03-other-notes">
          <textarea
            id="ak03-other-notes"
            rows={3}
            value={otherNotes}
            onChange={(event) => setOtherNotes(event.target.value)}
            className="flex min-h-[80px] w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-300 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
          />
        </PraField>
      </CardContent>
    </Card>
  )
}
