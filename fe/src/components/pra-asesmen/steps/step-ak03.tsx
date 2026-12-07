import { useEffect, useState } from 'react'
import { Loader2, Save, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useFeedback, useSaveFeedback, useSubmitFeedback, type FeedbackRow, type SaveFeedbackPayload } from '../-api'
import { PraCheckbox } from '../pra-checkbox'
import { PraField } from '../pra-field'
import { PraSignPanel } from '../pra-sign-panel'
import { StepError, StepLoading } from '../pra-step-state'
import type { StepProps } from '../types'

type FeedbackFormState = {
  otherNotes: string
  /** Jawaban per komponen: true = Ya, false = Tidak, undefined = belum dijawab. */
  answers: Record<string, boolean | undefined>
  notes: Record<string, string>
}

/** Susun payload simpan dari state form (dipakai juga untuk deteksi perubahan). */
function buildPayload(rows: FeedbackRow[], values: FeedbackFormState): SaveFeedbackPayload {
  return {
    other_notes: values.otherNotes || undefined,
    rows: rows.map((row) => ({
      component_id: row.component.id,
      result: values.answers[row.component.id],
      note: values.notes[row.component.id] || undefined,
    })),
  }
}

/**
 * Step FR.AK.03 — Umpan Balik Asesi.
 *
 * Menampilkan komponen baku (master) beserta jawaban (Ya/Tidak + catatan) untuk
 * permohonan ini. Asesi mengisi & menyimpan draf, lalu "Ajukan" menerbitkan QR
 * tanda tangan asesi. Asesor/validator hanya membaca.
 */
export function StepAK03({ capabilities, applicationId, session }: StepProps) {
  const { data, isLoading, isError } = useFeedback(applicationId, session)
  const save = useSaveFeedback(applicationId, session)
  const submit = useSubmitFeedback(applicationId, session)
  const readOnly = !capabilities.editable || Boolean(data?.locked)
  const viewerRole = session?.role === 'asesi' || session?.role === 'asesor' ? session.role : undefined

  const [otherNotes, setOtherNotes] = useState('')
  const [answers, setAnswers] = useState<Record<string, boolean | undefined>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  // Snapshot payload terakhir yang tersimpan; null = data belum termuat.
  const [baseline, setBaseline] = useState<string | null>(null)

  useEffect(() => {
    if (!data) return
    const answerMap: Record<string, boolean | undefined> = {}
    const noteMap: Record<string, string> = {}
    for (const row of data.rows) {
      answerMap[row.component.id] = row.answer?.result
      noteMap[row.component.id] = row.answer?.note ?? ''
    }
    const next: FeedbackFormState = { otherNotes: data.form?.other_notes ?? '', answers: answerMap, notes: noteMap }
    setOtherNotes(next.otherNotes)
    setAnswers(next.answers)
    setNotes(next.notes)
    setBaseline(JSON.stringify(buildPayload(data.rows, next)))
  }, [data])

  if (isLoading) {
    return <StepLoading />
  }

  if (isError || !data) {
    return <StepError message="Gagal memuat umpan balik asesi." />
  }

  const rows = data.rows
  const current: FeedbackFormState = { otherNotes, answers, notes }
  const isDirty = baseline !== null && JSON.stringify(buildPayload(rows, current)) !== baseline
  const pending = save.isPending || submit.isPending

  function onSave() {
    save.mutate(buildPayload(rows, current))
  }

  async function onSubmit() {
    try {
      // Pastikan draf tersimpan lebih dulu (backend mewajibkan ada jawaban).
      if (isDirty) await save.mutateAsync(buildPayload(rows, current))
      await submit.mutateAsync()
    } catch {
      // Toast error sudah ditangani di masing-masing hook.
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-5 p-4 sm:p-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">FR.AK.03 — Umpan Balik Asesi</h2>
            <p className="text-sm text-slate-500">
              Penilaian asesi terhadap proses asesmen (Ya/Tidak) beserta catatan.
            </p>
          </div>

          {rows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-400">
              Master komponen umpan balik belum diisi admin.
            </p>
          ) : (
            <div className="space-y-3">
              {rows.map((row) => (
                <div
                  key={row.component.id}
                  className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_auto] sm:items-end"
                >
                  <p className="text-sm text-slate-700">{row.component.component}</p>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="flex h-10 items-center gap-4 sm:w-32">
                      <PraCheckbox
                        readOnly={readOnly}
                        name={`ak03-answer-ya-${row.component.id}`}
                        checked={answers[row.component.id] === true}
                        onChange={(event) =>
                          setAnswers((prev) => ({ ...prev, [row.component.id]: event.target.checked ? true : undefined }))
                        }
                        label="Ya"
                      />
                      <PraCheckbox
                        readOnly={readOnly}
                        name={`ak03-answer-tidak-${row.component.id}`}
                        checked={answers[row.component.id] === false}
                        onChange={(event) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [row.component.id]: event.target.checked ? false : undefined,
                          }))
                        }
                        label="Tidak"
                      />
                    </div>
                    <PraField
                      readOnly={readOnly}
                      label="Catatan"
                      htmlFor={`ak03-note-${row.component.id}`}
                      className="sm:w-64"
                    >
                      <Input
                        id={`ak03-note-${row.component.id}`}
                        value={notes[row.component.id] ?? ''}
                        onChange={(event) => setNotes((prev) => ({ ...prev, [row.component.id]: event.target.value }))}
                        placeholder="Catatan (opsional)"
                      />
                    </PraField>
                  </div>
                </div>
              ))}
            </div>
          )}

          <PraField readOnly={readOnly} label="Catatan/Komentar Lainnya" htmlFor="ak03-other-notes">
            <textarea
              id="ak03-other-notes"
              rows={3}
              value={otherNotes}
              onChange={(event) => setOtherNotes(event.target.value)}
              className="flex min-h-[80px] w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-300 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
            />
          </PraField>

          {!readOnly ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" className="gap-2" disabled={pending || !isDirty} onClick={onSave}>
                {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {save.isPending ? 'Menyimpan...' : 'Simpan'}
              </Button>
              <Button className="gap-2" disabled={pending} onClick={onSubmit}>
                {submit.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {submit.isPending ? 'Mengajukan...' : 'Ajukan'}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <PraSignPanel
        title="Tanda Tangan Umpan Balik"
        role="asesi"
        signatures={data.signatures}
        viewerRole={viewerRole}
      />
    </div>
  )
}
