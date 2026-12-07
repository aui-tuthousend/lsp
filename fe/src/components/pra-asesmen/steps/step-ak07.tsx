import { useEffect, useState } from 'react'
import { Loader2, Save, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useAK07, useSaveAK07, useSubmitAK07, type AK07Row, type SaveAK07Payload } from '../-api'
import { PraCheckbox } from '../pra-checkbox'
import { PraField } from '../pra-field'
import { PraSignPairPanel } from '../pra-sign-pair'
import { StepError, StepLoading } from '../pra-step-state'
import type { StepProps } from '../types'

/** Bentuk payload simpan dari state form (dipakai juga untuk deteksi perubahan). */
function buildPayload(
  rows: AK07Row[],
  answers: { required: Record<string, boolean>; selected: Record<string, string[]> },
  form: { hasLimitation: boolean; industry: string; sop: string; tech: string },
): SaveAK07Payload {
  return {
    has_limitation: form.hasLimitation,
    industry_standard_reference: form.industry || undefined,
    sop_reference: form.sop || undefined,
    technical_regulation_reference: form.tech || undefined,
    rows: rows.map((row) => ({
      reasonable_adjustment_id: row.reasonable_adjustment_id,
      is_required: answers.required[row.reasonable_adjustment_id] ?? false,
      option_ids: [...(answers.selected[row.reasonable_adjustment_id] ?? [])].sort(),
    })),
  }
}

/**
 * Step FR.AK.07 — Ceklis Penyesuaian yang Wajar dan Beralasan.
 *
 * Menampilkan baris master Bagian A beserta jawaban (per baris) untuk permohonan
 * ini dari `GET /pra-asesmen/reasonable-adjustments/{application_id}`. Asesor
 * dapat mengisi & menyimpan draf (PUT); asesi/validator hanya membaca.
 */
export function StepAK07({ capabilities, applicationId, session }: StepProps) {
  const { data, isLoading, isError } = useAK07(applicationId, session)
  const save = useSaveAK07(applicationId, session)
  const submit = useSubmitAK07(applicationId, session)
  const readOnly = !capabilities.editable || Boolean(data?.locked)
  const viewerRole = session?.role === 'asesi' || session?.role === 'asesor' ? session.role : undefined
  const [confirmOpen, setConfirmOpen] = useState(false)

  const [required, setRequired] = useState<Record<string, boolean>>({})
  const [selected, setSelected] = useState<Record<string, string[]>>({})
  const [hasLimitation, setHasLimitation] = useState(false)
  const [industry, setIndustry] = useState('')
  const [sop, setSop] = useState('')
  const [tech, setTech] = useState('')
  // Snapshot payload terakhir yang tersimpan; null = belum siap (data belum termuat).
  const [baseline, setBaseline] = useState<string | null>(null)

  useEffect(() => {
    if (!data) return
    const requiredMap: Record<string, boolean> = {}
    const selectedMap: Record<string, string[]> = {}
    for (const row of data.rows) {
      requiredMap[row.reasonable_adjustment_id] = row.is_required ?? false
      selectedMap[row.reasonable_adjustment_id] = row.selected_option_ids ?? []
    }
    const form = {
      hasLimitation: data.form?.has_limitation ?? false,
      industry: data.form?.industry_standard_reference ?? '',
      sop: data.form?.sop_reference ?? '',
      tech: data.form?.technical_regulation_reference ?? '',
    }
    setRequired(requiredMap)
    setSelected(selectedMap)
    setHasLimitation(form.hasLimitation)
    setIndustry(form.industry)
    setSop(form.sop)
    setTech(form.tech)
    setBaseline(JSON.stringify(buildPayload(data.rows, { required: requiredMap, selected: selectedMap }, form)))
  }, [data])

  if (isLoading) {
    return <StepLoading />
  }

  if (isError || !data) {
    return <StepError message="Gagal memuat ceklis penyesuaian wajar." />
  }

  const rows = data.rows
  const payload = buildPayload(rows, { required, selected }, { hasLimitation, industry, sop, tech })
  const isDirty = baseline !== null && JSON.stringify(payload) !== baseline

  function onSave() {
    save.mutate(payload)
  }

  function toggleOption(rowId: string, optionId: string, checked: boolean) {
    setSelected((prev) => {
      const current = prev[rowId] ?? []
      return { ...prev, [rowId]: checked ? [...current, optionId] : current.filter((id) => id !== optionId) }
    })
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-5 p-4 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">FR.AK.07 — Ceklis Penyesuaian yang Wajar</h2>
          <p className="text-sm text-slate-500">
            Menilai apakah asesi memiliki keterbatasan dan penyesuaian apa yang diberikan.
          </p>
        </div>

        {rows.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-400">
            Master penyesuaian Bagian A belum diisi admin.
          </p>
        ) : (
          <div className="space-y-3">
            {rows.map((row) => {
              const selectedIds = selected[row.reasonable_adjustment_id] ?? []
              return (
                <div key={row.reasonable_adjustment_id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-800">
                      {row.code}. {row.characteristic}
                    </p>
                    <PraCheckbox
                      readOnly={readOnly}
                      name={`ak07-required-${row.reasonable_adjustment_id}`}
                      checked={Boolean(required[row.reasonable_adjustment_id])}
                      onChange={(event) =>
                        setRequired((prev) => ({ ...prev, [row.reasonable_adjustment_id]: event.target.checked }))
                      }
                      label="Diperlukan penyesuaian?"
                    />
                  </div>
                  {row.options.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {row.options.map((option) => {
                        const active = selectedIds.includes(option.id)
                        if (readOnly) {
                          return (
                            <span
                              key={option.id}
                              className={cn(
                                'rounded-full px-2.5 py-1 text-xs font-medium',
                                active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-400',
                              )}
                            >
                              {option.option}
                            </span>
                          )
                        }
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => toggleOption(row.reasonable_adjustment_id, option.id, !active)}
                            className={cn(
                              'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                              active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                            )}
                          >
                            {option.option}
                          </button>
                        )
                      })}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}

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
            <Input
              id="ak07-industry"
              value={industry}
              onChange={(event) => setIndustry(event.target.value)}
            />
          </PraField>
          <PraField readOnly={readOnly} label="Referensi SOP" htmlFor="ak07-sop">
            <Input id="ak07-sop" value={sop} onChange={(event) => setSop(event.target.value)} />
          </PraField>
          <PraField readOnly={readOnly} label="Referensi Regulasi Teknis" htmlFor="ak07-tech" className="sm:col-span-2">
            <Input id="ak07-tech" value={tech} onChange={(event) => setTech(event.target.value)} />
          </PraField>
        </div>

        {!readOnly ? (
          <div className="space-y-2">
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" className="gap-2" disabled={save.isPending || !isDirty} onClick={onSave}>
                {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {save.isPending ? 'Menyimpan...' : 'Simpan'}
              </Button>
              <Button
                className="gap-2"
                disabled={submit.isPending || !data.form || isDirty}
                onClick={() => setConfirmOpen(true)}
              >
                {submit.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {submit.isPending ? 'Mengajukan...' : 'Ajukan'}
              </Button>
            </div>
            <p className="text-right text-xs text-slate-400">
              Setelah diajukan, data tidak dapat diubah lagi dan menunggu tanda tangan kedua pihak.
            </p>
          </div>
        ) : null}
        </CardContent>
      </Card>

      <PraSignPairPanel
        title="Tanda Tangan Ceklis Penyesuaian"
        signatures={data.signatures}
        viewerRole={viewerRole}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Ajukan FR.AK.07?"
        description="Setelah diajukan, form akan terkunci dan tidak dapat diubah lagi. QR asesor terbit untuk ditandatangani, lalu dilanjutkan tanda tangan asesi."
        confirmLabel="Ajukan"
        pendingLabel="Mengajukan..."
        pending={submit.isPending}
        onConfirm={() => submit.mutate(undefined, { onSettled: () => setConfirmOpen(false) })}
      />
    </div>
  )
}
