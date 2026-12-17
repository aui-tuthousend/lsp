import { useEffect, useState } from 'react'
import { Loader2, Save, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { cn } from '@/lib/utils'
import { useAppeal, useSaveAppeal, useSubmitAppeal, type AppealStatus } from '../-api'
import { FormHeader } from '../form-header'
import { PraCheckbox } from '../pra-checkbox'
import { PraFormGuide, PraFormSection } from '../form-table'
import { StepError, StepLoading } from '../pra-step-state'
import type { StepProps } from '../types'

const STATUS_LABEL: Record<AppealStatus, string> = {
  DRAFT: 'Draf',
  SUBMITTED: 'Diajukan',
  ACCEPTED: 'Diterima',
  REJECTED: 'Ditolak',
}

const STATUS_CLASS: Record<AppealStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-600',
  SUBMITTED: 'bg-amber-50 text-amber-700',
  ACCEPTED: 'bg-emerald-50 text-emerald-700',
  REJECTED: 'bg-rose-50 text-rose-700',
}

/**
 * Step FR.AK.04 — Banding Asesmen.
 *
 * Diisi asesi: 3 pernyataan (boolean) disimpan sebagai draf, lalu "Ajukan Banding"
 * (aksi merah) membuka dialog konfirmasi berisi alasan wajib sebelum banding
 * dikirim. Asesor/validator hanya membaca.
 */
export function StepAK04({ capabilities, applicationId, session }: StepProps) {
  const { data, isLoading, isError } = useAppeal(applicationId, session)
  const save = useSaveAppeal(applicationId, session)
  const submit = useSubmitAppeal(applicationId, session)
  const readOnly = !capabilities.editable || Boolean(data?.locked)

  const [processExplained, setProcessExplained] = useState(false)
  const [discussed, setDiscussed] = useState(false)
  const [thirdParty, setThirdParty] = useState(false)
  // Snapshot 3 boolean terakhir yang tersimpan; null = data belum termuat.
  const [baseline, setBaseline] = useState<string | null>(null)
  // Penjaga hidrasi: seed sekali per permohonan agar refetch latar tidak
  // menimpa suntingan belum tersimpan; reset saat permohonan berganti.
  const [hydratedId, setHydratedId] = useState<string | null>(null)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')

  useEffect(() => {
    if (!data) return
    const alreadyHydrated = hydratedId === applicationId
    // Mode lihat (read-only): selalu ikut data terbaru agar perubahan dari pihak
    // lain (mis. lewat SSE) langsung tampil. Mode sunting: seed sekali agar
    // suntingan belum tersimpan tidak tertimpa refetch latar.
    if (alreadyHydrated && !readOnly) return
    const form = data.form
    const next = {
      process_explained: form?.process_explained ?? false,
      discussed_with_asesor: form?.discussed_with_asesor ?? false,
      involves_third_party: form?.involves_third_party ?? false,
    }
    setProcessExplained(next.process_explained)
    setDiscussed(next.discussed_with_asesor)
    setThirdParty(next.involves_third_party)
    setBaseline(JSON.stringify(next))
    if (!alreadyHydrated) setHydratedId(applicationId)
  }, [data, hydratedId, applicationId, readOnly])

  if (isLoading) {
    return <StepLoading />
  }

  if (isError || !data) {
    return <StepError message="Gagal memuat banding asesmen." />
  }

  const answers = {
    process_explained: processExplained,
    discussed_with_asesor: discussed,
    involves_third_party: thirdParty,
  }
  const isDirty = baseline !== null && JSON.stringify(answers) !== baseline
  const pending = save.isPending || submit.isPending
  const status = data.form?.status

  function onSave() {
    save.mutate(answers, {
      // Perbarui baseline agar isDirty turun setelah tersimpan (Simpan nonaktif).
      onSuccess: () => setBaseline(JSON.stringify(answers)),
    })
  }

  function openDialog() {
    setReason(data?.form?.appeal_reason ?? '')
    setReasonError('')
    setDialogOpen(true)
  }

  async function onConfirmSubmit() {
    const trimmed = reason.trim()
    if (!trimmed) {
      setReasonError('Alasan banding wajib diisi')
      return
    }
    setReasonError('')
    try {
      // Alasan harus tersimpan lebih dulu karena backend mewajibkannya saat submit.
      await save.mutateAsync({ ...answers, appeal_reason: trimmed })
      await submit.mutateAsync()
      setDialogOpen(false)
      setReason('')
    } catch {
      // Toast error sudah ditangani di masing-masing hook.
    }
  }

  return (
    <Card>
      <CardContent className="space-y-6 p-4 sm:p-6">
        <FormHeader
          code="FR.AK.04"
          title="Banding Asesmen"
          info={{
            schemaName: data.application.schema_name,
            schemaCode: data.application.schema_code,
            asesiName: data.application.asesi_name,
          }}
          badge={
            status ? (
              <span
                className={cn(
                  'inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium',
                  STATUS_CLASS[status],
                )}
              >
                {STATUS_LABEL[status]}
              </span>
            ) : undefined
          }
        />

        <PraFormGuide>
          Formulir banding yang diajukan asesi bila tidak setuju dengan keputusan asesor. Berilah tanda centang pada
          pernyataan yang sesuai sebelum mengajukan banding.
        </PraFormGuide>

        <section className="space-y-3">
          <PraFormSection title="Pernyataan" />
          <div className="space-y-2.5 rounded-lg border border-slate-200 px-4 py-3.5">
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
              checked={discussed}
              onChange={(event) => setDiscussed(event.target.checked)}
              label="Sudah didiskusikan dengan asesor"
            />
            <PraCheckbox
              readOnly={readOnly}
              name="ak04-third-party"
              checked={thirdParty}
              onChange={(event) => setThirdParty(event.target.checked)}
              label="Melibatkan pihak lain"
            />
          </div>
        </section>

        {data.locked && data.form ? (
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
            {data.form.appeal_reason ? (
              <p className="leading-relaxed text-slate-700">
                <span className="font-medium">Alasan banding:</span> {data.form.appeal_reason}
              </p>
            ) : null}
            {data.form.admin_note ? (
              <p className="leading-relaxed text-slate-700">
                <span className="font-medium">Catatan admin:</span> {data.form.admin_note}
              </p>
            ) : null}
          </div>
        ) : null}

        {!readOnly ? (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="outline" className="gap-2" disabled={save.isPending || !isDirty} onClick={onSave}>
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {save.isPending ? 'Menyimpan...' : 'Simpan'}
            </Button>
            <Button className="gap-2 bg-rose-600 hover:bg-rose-700" disabled={pending} onClick={openDialog}>
              <Send className="h-4 w-4" />
              Ajukan Banding
            </Button>
          </div>
        ) : null}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ajukan Banding?</DialogTitle>
            <DialogDescription>
              Banding yang sudah diajukan tidak dapat diubah lagi dan akan diputuskan oleh admin.
            </DialogDescription>
          </DialogHeader>

          <Field label="Alasan Banding" htmlFor="ak04-reason" required error={reasonError}>
            <textarea
              id="ak04-reason"
              rows={4}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value)
                if (reasonError) setReasonError('')
              }}
              placeholder="Tuliskan alasan banding..."
              className="flex min-h-[80px] w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-300"
            />
          </Field>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={pending}>
              Batal
            </Button>
            <Button
              type="button"
              className="bg-rose-600 hover:bg-rose-700"
              disabled={pending}
              onClick={onConfirmSubmit}
            >
              {pending ? 'Mengajukan...' : 'Ajukan Banding'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
