import { useEffect, useState } from 'react'
import { Loader2, Save, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { useFeedback, useSaveFeedback, useSubmitFeedback, type FeedbackRow, type SaveFeedbackPayload } from '../-api'
import { FormHeader } from '../form-header'
import { PraField } from '../pra-field'
import { PraFormGuide, PraFormSection, PraFormTable, PraYaTidak } from '../form-table'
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
  const [confirmOpen, setConfirmOpen] = useState(false)
  // Penjaga hidrasi: seed sekali per permohonan agar refetch latar tidak
  // menimpa suntingan belum tersimpan; reset saat permohonan berganti.
  const [hydratedId, setHydratedId] = useState<string | null>(null)

  useEffect(() => {
    if (!data) return
    const alreadyHydrated = hydratedId === applicationId
    // Mode lihat (read-only): selalu ikut data terbaru agar perubahan dari pihak
    // lain (mis. lewat SSE) langsung tampil. Mode sunting: seed sekali agar
    // suntingan belum tersimpan tidak tertimpa refetch latar.
    if (alreadyHydrated && !readOnly) return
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
    if (!alreadyHydrated) setHydratedId(applicationId)
  }, [data, hydratedId, applicationId, readOnly])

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
    save.mutate(buildPayload(rows, current), {
      // Perbarui baseline agar isDirty turun setelah tersimpan (Simpan nonaktif).
      onSuccess: () => setBaseline(JSON.stringify(buildPayload(rows, current))),
    })
  }

  async function onSubmit() {
    try {
      // Pastikan draf tersimpan lebih dulu (backend mewajibkan ada jawaban).
      if (isDirty) await save.mutateAsync(buildPayload(rows, current))
      await submit.mutateAsync()
    } catch {
      // Toast error sudah ditangani di masing-masing hook.
    } finally {
      setConfirmOpen(false)
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-6 p-4 sm:p-6">
          <FormHeader
            code="FR.AK.03"
            title="Umpan Balik Asesi"
            info={{
              schemaName: data.application.schema_name,
              schemaCode: data.application.schema_code,
              asesiName: data.application.asesi_name,
            }}
          />

          <PraFormGuide>
            Formulir ini berisi pernyataan yang harus diisi oleh asesi setelah proses asesmen selesai. Berilah tanda Ya
            atau Tidak pada setiap pernyataan, beserta catatan jika diperlukan.
          </PraFormGuide>

          {rows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-400">
              Master komponen umpan balik belum diisi admin.
            </p>
          ) : (
            <section className="space-y-3">
              <PraFormSection title="Komponen Umpan Balik" />
              <PraFormTable readOnly={readOnly}>
                <thead>
                  <tr>
                    <th className="w-12">No</th>
                    <th>Komponen</th>
                    <th className="w-36 text-center">Ya / Tidak</th>
                    <th className="min-w-[200px]">Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={row.component.id}>
                      <td className="text-center align-top font-medium text-slate-500">{index + 1}</td>
                      <td className="align-top text-slate-700">{row.component.component}</td>
                      <td className="align-top">
                        <PraYaTidak
                          name={`ak03-answer-${row.component.id}`}
                          value={answers[row.component.id]}
                          onChange={(value) => setAnswers((prev) => ({ ...prev, [row.component.id]: value }))}
                          readOnly={readOnly}
                        />
                      </td>
                      <td className="align-top">
                        <Input
                          aria-label={`Catatan baris ${index + 1}`}
                          value={notes[row.component.id] ?? ''}
                          onChange={(event) =>
                            setNotes((prev) => ({ ...prev, [row.component.id]: event.target.value }))
                          }
                          placeholder="Catatan (opsional)"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </PraFormTable>
            </section>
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
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" className="gap-2" disabled={pending || !isDirty} onClick={onSave}>
                  {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {save.isPending ? 'Menyimpan...' : 'Simpan'}
                </Button>
                <Button className="gap-2" disabled={pending} onClick={() => setConfirmOpen(true)}>
                  {submit.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {submit.isPending ? 'Mengajukan...' : 'Ajukan'}
                </Button>
              </div>
              <p className="text-right text-xs text-slate-400">
                Setelah diajukan, data tidak dapat diubah lagi dan menunggu tanda tangan asesi.
              </p>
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

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Ajukan FR.AK.03?"
        description="Setelah diajukan, form akan terkunci dan tidak dapat diubah lagi. QR tanda tangan asesi akan terbit untuk dipindai."
        confirmLabel="Ajukan"
        pendingLabel="Mengajukan..."
        pending={pending}
        onConfirm={() => void onSubmit()}
      />
    </div>
  )
}
