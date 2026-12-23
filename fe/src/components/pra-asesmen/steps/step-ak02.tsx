import { useEffect, useState } from 'react'
import { Loader2, Save, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useRecord, useSaveRecord, useSubmitRecord, useVerifyRecord, type RecordUnit } from '../-api'
import { FormHeader } from '../form-header'
import { PraCheckbox } from '../pra-checkbox'
import { PraField } from '../pra-field'
import { PraFormGuide, PraFormSection, PraFormTable } from '../form-table'
import { PraSignPairPanel } from '../pra-sign-pair'
import { StepError, StepLoading } from '../pra-step-state'
import type { StepProps } from '../types'

/** Nilai pilihan rekomendasi ('' = belum dipilih). */
type RecommendationValue = '' | 'true' | 'false'

type RecordFormState = {
  recommendation: RecommendationValue
  followUp: string
  comment: string
  methodsByUnit: Record<string, string[]>
}

/** Kunci pembanding isian agar tombol Simpan nonaktif saat tidak ada perubahan. */
function recordKey(units: RecordUnit[], values: RecordFormState): string {
  return JSON.stringify({
    recommendation: values.recommendation,
    follow_up: values.followUp,
    comment: values.comment,
    units: units.map((unit) => ({
      id: unit.competency_unit_id,
      methods: [...(values.methodsByUnit[unit.competency_unit_id] ?? [])].sort(),
    })),
  })
}

/**
 * Step FR.AK.02 — Rekaman Asesmen Kompetensi.
 *
 * Asesor mengisi bukti per unit + rekomendasi/tindak lanjut/komentar lalu
 * menyimpan draf. "Ajukan" mengunci form & menerbitkan QR asesor; setelah asesor
 * menandatangani, QR asesi muncul.
 */
export function StepAK02({ capabilities, applicationId, session }: StepProps) {
  const { data, isLoading, isError } = useRecord(applicationId, session)
  const saveRecord = useSaveRecord(applicationId, session)
  const submitRecord = useSubmitRecord(applicationId, session)
  const verifyAsesor = useVerifyRecord(applicationId, session)
  const readOnly = !capabilities.editable || Boolean(data?.locked)
  const viewerRole = session?.role === 'asesi' || session?.role === 'asesor' ? session.role : undefined
  const [confirmOpen, setConfirmOpen] = useState(false)

  const [recommendation, setRecommendation] = useState<RecommendationValue>('')
  const [followUp, setFollowUp] = useState('')
  const [comment, setComment] = useState('')
  const [methodsByUnit, setMethodsByUnit] = useState<Record<string, string[]>>({})
  // Snapshot isian terakhir yang tersimpan; null = data belum termuat.
  const [baseline, setBaseline] = useState<string | null>(null)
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
    const methods: Record<string, string[]> = {}
    for (const unit of data.units) {
      methods[unit.competency_unit_id] = [...unit.methods]
    }
    const form = data.form
    const next: RecordFormState = {
      recommendation: form?.is_recommended === undefined ? '' : form.is_recommended ? 'true' : 'false',
      followUp: form?.follow_up ?? '',
      comment: form?.comment ?? '',
      methodsByUnit: methods,
    }
    setRecommendation(next.recommendation)
    setFollowUp(next.followUp)
    setComment(next.comment)
    setMethodsByUnit(next.methodsByUnit)
    setBaseline(recordKey(data.units, next))
    if (!alreadyHydrated) setHydratedId(applicationId)
  }, [data, hydratedId, applicationId, readOnly])

  if (isLoading) {
    return <StepLoading />
  }

  if (isError || !data) {
    return <StepError message="Gagal memuat rekaman asesmen." />
  }

  const units = data.units
  const isDirty = baseline !== null && recordKey(units, { recommendation, followUp, comment, methodsByUnit }) !== baseline

  function toggleMethod(unitId: string, method: string, checked: boolean) {
    setMethodsByUnit((prev) => {
      const current = prev[unitId] ?? []
      return {
        ...prev,
        [unitId]: checked ? [...current, method] : current.filter((item) => item !== method),
      }
    })
  }

  function onSave() {
    saveRecord.mutate(
      {
        is_recommended: recommendation === '' ? undefined : recommendation === 'true',
        follow_up: followUp || undefined,
        comment: comment || undefined,
        units: units.map((unit) => ({
          competency_unit_id: unit.competency_unit_id,
          methods: methodsByUnit[unit.competency_unit_id] ?? [],
        })),
      },
      {
        // Perbarui baseline agar isDirty turun setelah tersimpan (Ajukan aktif, Simpan nonaktif).
        onSuccess: () => setBaseline(recordKey(units, { recommendation, followUp, comment, methodsByUnit })),
      },
    )
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-6 p-4 sm:p-6">
          <FormHeader
            code="FR.AK.02"
            title="Rekaman Asesmen Kompetensi"
            info={{
              schemaName: data.application.schema_name,
              schemaCode: data.application.schema_code,
              asesiName: data.application.asesi_name,
            }}
          />

          <PraFormGuide>
            Formulir ini digunakan asesor untuk mencatat jenis bukti yang dikumpulkan atau direncanakan untuk setiap
            unit kompetensi pada skema sertifikasi, beserta rekomendasi hasil asesmen.
          </PraFormGuide>

          {/* Matriks unit × metode bukti */}
          <section className="space-y-3">
            <PraFormSection
              title="Matriks Bukti per Unit Kompetensi"
              description="Centang metode bukti yang akan digunakan untuk setiap unit kompetensi."
            />
            <PraFormTable readOnly={readOnly}>
              <thead>
                <tr>
                  <th className="w-12">No</th>
                  <th className="min-w-[220px]">Unit Kompetensi</th>
                  {data.available_methods.map((method) => (
                    <th key={method.id} className="w-24 text-center">
                      {method.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {units.map((unit, index) => (
                  <tr key={unit.competency_unit_id}>
                    <td className="text-center align-top font-medium text-slate-500">{index + 1}</td>
                    <td className="align-top">
                      <p className="font-medium text-slate-800">{unit.unit_code}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{unit.unit_title}</p>
                    </td>
                    {data.available_methods.map((method) => {
                      const unitMethods = methodsByUnit[unit.competency_unit_id] ?? []
                      return (
                        <td key={method.id} className="text-center align-top">
                          <PraCheckbox
                            readOnly={readOnly}
                            name={`ak02-${unit.competency_unit_id}-${method.id}`}
                            checked={unitMethods.includes(method.id)}
                            onChange={(event) => toggleMethod(unit.competency_unit_id, method.id, event.target.checked)}
                          />
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </PraFormTable>
          </section>

          {/* Rekomendasi */}
          <section className="space-y-3">
            <PraFormSection title="Rekomendasi hasil asesmen" />
            <div className="grid gap-4 sm:grid-cols-2">
              <PraField readOnly={readOnly} label="Rekomendasi Asesor" htmlFor="ak02-recommendation">
                <Select
                  id="ak02-recommendation"
                  value={recommendation}
                  onValueChange={(value) => setRecommendation(String(value ?? '') as RecommendationValue)}
                  items={[
                    { value: '', label: '— Pilih —' },
                    { value: 'true', label: 'Direkomendasikan (Kompeten)' },
                    { value: 'false', label: 'Tidak Direkomendasikan (Belum Kompeten)' },
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="— Pilih —" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">— Pilih —</SelectItem>
                    <SelectItem value="true">Direkomendasikan (Kompeten)</SelectItem>
                    <SelectItem value="false">Tidak Direkomendasikan (Belum Kompeten)</SelectItem>
                  </SelectContent>
                </Select>
              </PraField>
              <PraField readOnly={readOnly} label="Tindak Lanjut" htmlFor="ak02-follow-up">
                <Input id="ak02-follow-up" value={followUp} onChange={(event) => setFollowUp(event.target.value)} />
              </PraField>
            </div>
            <PraField readOnly={readOnly} label="Komentar" htmlFor="ak02-comment">
              <textarea
                id="ak02-comment"
                rows={3}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Catatan asesor..."
                className="flex min-h-[80px] w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-300 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
              />
            </PraField>
          </section>

          {!readOnly ? (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" className="gap-2" disabled={saveRecord.isPending || !isDirty} onClick={onSave}>
                  {saveRecord.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {saveRecord.isPending ? 'Menyimpan...' : 'Simpan'}
                </Button>
                <Button
                  className="gap-2"
                  disabled={submitRecord.isPending || !data.form || isDirty}
                  onClick={() => setConfirmOpen(true)}
                >
                  {submitRecord.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {submitRecord.isPending ? 'Mengajukan...' : 'Ajukan'}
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
        title="Tanda Tangan Rekaman Asesmen"
        signatures={data.signatures}
        viewerRole={viewerRole}
        onVerifyAsesor={(token) => verifyAsesor.mutate(token)}
        verifyingAsesor={verifyAsesor.isPending}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Ajukan FR.AK.02?"
        description="Setelah diajukan, form akan terkunci dan tidak dapat diubah lagi. QR asesor terbit untuk ditandatangani, lalu dilanjutkan tanda tangan asesi."
        confirmLabel="Ajukan"
        pendingLabel="Mengajukan..."
        pending={submitRecord.isPending}
        onConfirm={() => submitRecord.mutate(undefined, { onSettled: () => setConfirmOpen(false) })}
      />
    </div>
  )
}
