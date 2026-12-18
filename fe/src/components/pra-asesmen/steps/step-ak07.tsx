import { useEffect, useState } from 'react'
import { Loader2, Save, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  useAK07,
  useApplicationPotentials,
  useSaveAK07,
  useSaveApplicationPotentials,
  useSubmitAK07,
  useVerifyAK07,
  type AK07Row,
  type SaveAK07Payload,
} from '../-api'
import { FormHeader } from '../form-header'
import { PraCheckbox } from '../pra-checkbox'
import { PraRadio } from '../pra-radio'
import { PraField } from '../pra-field'
import { PraFormGuide, PraFormSection, PraFormTable, PraYaTidak } from '../form-table'
import { PraSignPairPanel } from '../pra-sign-pair'
import { StepError, StepLoading } from '../pra-step-state'
import type { StepProps } from '../types'

/** Dua pertanyaan Bagian B sesuai dokumen FR.AK.07. */
const BAGIAN_B_QUESTIONS = [
  {
    key: 'standar',
    label:
      'Apakah rekaman rencana asesmen tervalidasi dibuat menggunakan acuan pembanding, minimal standar kompetensi kerja?',
  },
  {
    key: 'konteks',
    label:
      'Apakah rekaman rencana asesmen tervalidasi sudah sesuai dengan konteks asesi (berdasarkan rekaman APL.01 tervalidasi LSP dan rekaman APL.02 tervalidasi asesi)?',
  },
] as const

/** State isian FR.AK.07. */
type AK07FormState = {
  /** Diperlukan penyesuaian? undefined = belum dijawab (tampil kosong). */
  required: Record<string, boolean | undefined>
  selected: Record<string, string[]>
  /** Jawaban Bagian B (2 pertanyaan); undefined = belum dijawab. */
  bagianB: (boolean | undefined)[]
  hasLimitation: boolean
  industry: string
  sop: string
  tech: string
}

/** Bentuk payload simpan dari state form (dipakai juga untuk deteksi perubahan). */
function buildPayload(rows: AK07Row[], values: AK07FormState): SaveAK07Payload {
  return {
    has_limitation: values.hasLimitation,
    answers: [values.bagianB[0] ?? false, values.bagianB[1] ?? false],
    industry_standard_reference: values.industry || undefined,
    sop_reference: values.sop || undefined,
    technical_regulation_reference: values.tech || undefined,
    rows: rows.map((row) => ({
      reasonable_adjustment_id: row.reasonable_adjustment_id,
      // Belum dijawab dikirim tanpa field (backend menyimpannya NULL).
      is_required: values.required[row.reasonable_adjustment_id],
      option_ids: [...(values.selected[row.reasonable_adjustment_id] ?? [])].sort(),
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
  const { data: potData } = useApplicationPotentials(applicationId, session)
  const save = useSaveAK07(applicationId, session)
  const savePotentials = useSaveApplicationPotentials(applicationId, session)
  const submit = useSubmitAK07(applicationId, session)
  const verifyAsesor = useVerifyAK07(applicationId, session)
  const readOnly = !capabilities.editable || Boolean(data?.locked)
  const viewerRole = session?.role === 'asesi' || session?.role === 'asesor' ? session.role : undefined
  const [confirmOpen, setConfirmOpen] = useState(false)

  const [required, setRequired] = useState<Record<string, boolean | undefined>>({})
  const [selected, setSelected] = useState<Record<string, string[]>>({})
  const [bagianB, setBagianB] = useState<(boolean | undefined)[]>([undefined, undefined])
  const [hasLimitation, setHasLimitation] = useState(false)
  const [industry, setIndustry] = useState('')
  const [sop, setSop] = useState('')
  const [tech, setTech] = useState('')
  // Snapshot payload terakhir yang tersimpan; null = belum siap (data belum termuat).
  const [baseline, setBaseline] = useState<string | null>(null)

  // Potensi asesi dipilih asesor (pilihan tunggal); null = belum dipilih.
  const [selectedPotential, setSelectedPotential] = useState<string | null>(null)
  const [potentialsBaseline, setPotentialsBaseline] = useState<string | null>(null)
  // Penjaga hidrasi: seed sekali per permohonan agar refetch latar tidak
  // menimpa suntingan belum tersimpan; reset saat permohonan berganti.
  const [hydratedId, setHydratedId] = useState<string | null>(null)
  const [hydratedPotentialsId, setHydratedPotentialsId] = useState<string | null>(null)

  useEffect(() => {
    if (!data) return
    const alreadyHydrated = hydratedId === applicationId
    // Mode lihat (read-only): selalu ikut data terbaru agar perubahan dari pihak
    // lain (mis. lewat SSE) langsung tampil. Mode sunting: seed sekali agar
    // suntingan belum tersimpan tidak tertimpa refetch latar.
    if (alreadyHydrated && !readOnly) return
    const requiredMap: Record<string, boolean | undefined> = {}
    const selectedMap: Record<string, string[]> = {}
    for (const row of data.rows) {
      requiredMap[row.reasonable_adjustment_id] = row.is_required ?? undefined
      selectedMap[row.reasonable_adjustment_id] = row.selected_option_ids ?? []
    }
    const next: AK07FormState = {
      required: requiredMap,
      selected: selectedMap,
      bagianB: [data.form?.answers?.[0], data.form?.answers?.[1]],
      hasLimitation: data.form?.has_limitation ?? false,
      industry: data.form?.industry_standard_reference ?? '',
      sop: data.form?.sop_reference ?? '',
      tech: data.form?.technical_regulation_reference ?? '',
    }
    setRequired(next.required)
    setSelected(next.selected)
    setBagianB(next.bagianB)
    setHasLimitation(next.hasLimitation)
    setIndustry(next.industry)
    setSop(next.sop)
    setTech(next.tech)
    setBaseline(JSON.stringify(buildPayload(data.rows, next)))
    if (!alreadyHydrated) setHydratedId(applicationId)
  }, [data, hydratedId, applicationId, readOnly])

  // Seed potensi asesi tersimpan (pilihan tunggal); sekali per permohonan.
  useEffect(() => {
    if (!potData) return
    const alreadyHydrated = hydratedPotentialsId === applicationId
    if (alreadyHydrated && !readOnly) return
    const selected = potData.selected_potential_ids[0] ?? null
    setSelectedPotential(selected)
    setPotentialsBaseline(selected ?? '')
    if (!alreadyHydrated) setHydratedPotentialsId(applicationId)
  }, [potData, hydratedPotentialsId, applicationId, readOnly])

  if (isLoading) {
    return <StepLoading />
  }

  if (isError || !data) {
    return <StepError message="Gagal memuat ceklis penyesuaian wajar." />
  }

  const rows = data.rows
  const values: AK07FormState = {
    required,
    selected,
    bagianB,
    hasLimitation,
    industry,
    sop,
    tech,
  }
  const payload = buildPayload(rows, values)
  const isDirty = baseline !== null && JSON.stringify(payload) !== baseline
  const potentialsDirty = potentialsBaseline !== null && (selectedPotential ?? '') !== potentialsBaseline
  const dirty = isDirty || potentialsDirty

  // Syarat ajukan: potensi asesi wajib sudah dipilih.
  const canSubmit = selectedPotential !== null

  async function onSave() {
    try {
      // Simpan header/jawaban AK.07 juga saat form belum pernah dibuat (mis. asesor
      // hanya mengubah pilihan potensi) agar draf form tersedia untuk diajukan.
      if (isDirty || !data?.form) {
        await save.mutateAsync(payload)
        // Perbarui baseline agar isDirty ikut turun setelah tersimpan.
        setBaseline(JSON.stringify(payload))
      }
      if (potentialsDirty) {
        await savePotentials.mutateAsync({ potential_ids: selectedPotential ? [selectedPotential] : [] })
        // Perbarui baseline potensi agar dirty tidak tersangkut "true".
        setPotentialsBaseline(selectedPotential ?? '')
      }
    } catch {
      // Toast error sudah ditangani di masing-masing hook.
    }
  }

  function toggleOption(rowId: string, optionId: string, checked: boolean) {
    setSelected((prev) => {
      const current = prev[rowId] ?? []
      return {
        ...prev,
        [rowId]: checked ? [...current, optionId] : current.filter((id) => id !== optionId),
      }
    })
  }

  function setBagianBAnswer(index: number, value: boolean | undefined) {
    setBagianB((prev) => prev.map((item, i) => (i === index ? value : item)))
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <PraFormSection
            title="Potensi Asesi"
            description="Pilih satu potensi/karakteristik asesi untuk permohonan ini sebagai dasar perencanaan asesmen."
          />
          {potData && potData.available_potentials.length > 0 ? (
            <div className="grid gap-x-6 gap-y-2.5 text-sm text-slate-700 sm:grid-cols-2">
              {potData.available_potentials.map((potential) => (
                <PraRadio
                  key={potential.id}
                  id={`potensi-${potential.id}`}
                  name="potensi-asesi"
                  readOnly={readOnly}
                  checked={selectedPotential === potential.id}
                  onChange={() => setSelectedPotential(potential.id)}
                  label={potential.label}
                />
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-400">
              Belum ada master potensi asesi.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-6 p-4 sm:p-6">
          <FormHeader
            code="FR.AK.07"
            title="Ceklis Penyesuaian yang Wajar dan Beralasan"
            info={{
              schemaName: data.application.schema_name,
              schemaCode: data.application.schema_code,
              asesiName: data.application.asesi_name,
            }}
          />

          <PraFormGuide>
            Formulir ini digunakan pada saat pelaksanaan pra asesmen, jika ada asesi yang mempunyai keterbatasan sesuai
            karakteristik yang dimilikinya sehingga diperlukan penyesuaian yang wajar dan beralasan dan/atau ada
            penyesuaian rencana asesmen. Berilah tanda Ya atau Tidak sesuai pilihan; jika jawaban Ya, berilah tanda pada
            kotak keterangan yang tersedia (pilihan boleh lebih dari satu).
          </PraFormGuide>

          {/* Bagian A */}
          <section className="space-y-3">
            <PraFormSection
              title="Bagian A. Penyesuaian sesuai karakteristik asesi"
              description="Mengidentifikasi persyaratan modifikasi dan kontekstualisasi."
            />
            {rows.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-400">
                Master penyesuaian Bagian A belum diisi admin.
              </p>
            ) : (
              <PraFormTable readOnly={readOnly}>
                <thead>
                  <tr>
                    <th className="w-12">No</th>
                    <th>Karakteristik Asesi</th>
                    <th className="w-36 text-center">Diperlukan?</th>
                    <th className="min-w-[240px]">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => {
                    const rowId = row.reasonable_adjustment_id
                    const selectedIds = selected[rowId] ?? []
                    return (
                      <tr key={rowId}>
                        <td className="text-center align-top font-medium text-slate-500">{index + 1}</td>
                        <td className="align-top text-slate-700">{row.characteristic}</td>
                        <td className="align-top">
                          <PraYaTidak
                            name={`ak07-required-${rowId}`}
                            value={required[rowId]}
                            onChange={(value) =>
                              setRequired((prev) => ({
                                ...prev,
                                [rowId]: value,
                              }))
                            }
                            readOnly={readOnly}
                          />
                        </td>
                        <td className="align-top">
                          {row.options.length > 0 ? (
                            <div className="grid gap-2 sm:grid-cols-2">
                              {row.options.map((option) => {
                                const active = selectedIds.includes(option.id)
                                if (readOnly) {
                                  return (
                                    <span
                                      key={option.id}
                                      className={cn(
                                        'inline-flex items-center rounded-md border px-3 py-1.5 text-sm font-medium',
                                        active
                                          ? 'border-slate-900 bg-slate-900 text-white'
                                          : 'border-slate-200 bg-slate-50 text-slate-400',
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
                                    onClick={() => toggleOption(rowId, option.id, !active)}
                                    className={cn(
                                      'inline-flex items-center rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
                                      active
                                        ? 'border-slate-900 bg-slate-900 text-white'
                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100',
                                    )}
                                  >
                                    {option.option}
                                  </button>
                                )
                              })}
                            </div>
                          ) : (
                            <span className="text-sm text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </PraFormTable>
            )}
          </section>

          {/* Bagian B */}
          <section className="space-y-3">
            <PraFormSection
              title="Bagian B. Penyesuaian rencana asesmen"
              description="Sesuai acuan pembanding, potensi asesi, dan konteks asesi."
            />
            <PraFormTable readOnly={readOnly}>
              <thead>
                <tr>
                  <th className="w-12">No</th>
                  <th>Rekaman Rencana Asesmen</th>
                  <th className="w-36 text-center">Ya / Tidak</th>
                </tr>
              </thead>
              <tbody>
                {BAGIAN_B_QUESTIONS.map((question, index) => (
                  <tr key={question.key}>
                    <td className="text-center align-top font-medium text-slate-500">{index + 1}</td>
                    <td className="align-top text-slate-700">{question.label}</td>
                    <td className="align-top">
                      <PraYaTidak
                        name={`ak07-bagian-b-${question.key}`}
                        value={bagianB[index]}
                        onChange={(value) => setBagianBAnswer(index, value)}
                        readOnly={readOnly}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </PraFormTable>

            {/* Acuan pembanding Bagian B — input berpasangan dengan tabel di atas. */}
            <div className="grid gap-4 sm:grid-cols-3">
              <PraField readOnly={readOnly} label="Standar Industri" htmlFor="ak07-industry">
                <Input id="ak07-industry" value={industry} onChange={(event) => setIndustry(event.target.value)} />
              </PraField>
              <PraField readOnly={readOnly} label="SOP (jika ada)" htmlFor="ak07-sop">
                <Input id="ak07-sop" value={sop} onChange={(event) => setSop(event.target.value)} />
              </PraField>
              <PraField readOnly={readOnly} label="Regulasi Teknis" htmlFor="ak07-tech">
                <Input id="ak07-tech" value={tech} onChange={(event) => setTech(event.target.value)} />
              </PraField>
            </div>
          </section>

          {/* Kesimpulan (wajib untuk submit) */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <PraCheckbox
              readOnly={readOnly}
              name="ak07-has-limitation"
              checked={hasLimitation}
              onChange={(event) => setHasLimitation(event.target.checked)}
              label="Kesimpulan: asesi memiliki keterbatasan sesuai karakteristiknya"
            />
          </div>

          {!readOnly ? (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="outline"
                  className="gap-2"
                  disabled={save.isPending || savePotentials.isPending || !dirty}
                  onClick={onSave}
                >
                  {save.isPending || savePotentials.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {save.isPending || savePotentials.isPending ? 'Menyimpan...' : 'Simpan'}
                </Button>
                <Button
                  className="gap-2"
                  disabled={submit.isPending || !data.form || dirty || !canSubmit}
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
        onVerifyAsesor={(token) => verifyAsesor.mutate(token)}
        verifyingAsesor={verifyAsesor.isPending}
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
