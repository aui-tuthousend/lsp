import { useEffect, useState } from 'react'
import { Loader2, Lock, Plus, RefreshCw, Save, Send, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ApiError } from '@/lib/api'
import { EVIDENCE_OPTIONS, type EvidenceOption } from '@/lib/pra-asesmen'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  useApplicationInstruments,
  useApplicationPotentials,
  usePlan,
  useSaveApplicationInstruments,
  useSaveApplicationPotentials,
  useSavePlan,
  useSubmitPlan,
  type SaveApplicationInstrumentsPayload,
  type SaveApplicationPotentialsPayload,
  type SavePlanPayload,
} from '../-api'
import { PraCheckbox } from '../pra-checkbox'
import { FormHeader } from '../form-header'
import { PraFormGuide, PraFormSection, PraFormTable } from '../form-table'
import { PraSignPairPanel } from '../pra-sign-pair'
import { StepError, StepLoading } from '../pra-step-state'
import type { StepProps } from '../types'

type EntryRow = {
  key: string
  instrument_id: string
  competency_unit_id: string
}

/** Kunci pembanding isian MAPA.01 (metode/instrumen/bukti per unit). */
function planKey(
  methods: Record<string, string>,
  instruments: Record<string, string>,
  evidences: Record<string, string>,
): string {
  return JSON.stringify({ methods, instruments, evidences })
}

/** Kunci pembanding baris MAPA.02 (instrumen × unit). */
function entriesKey(rows: EntryRow[]): string {
  return JSON.stringify(
    rows.map((row) => ({
      instrument_id: row.instrument_id,
      competency_unit_id: row.competency_unit_id,
    })),
  )
}

/** Kunci pembanding pilihan potensi asesi (id, urutan diabaikan). */
function potentialsKey(ids: string[]): string {
  return JSON.stringify([...ids].sort())
}

/** Turunkan baris MAPA.02 dari baris MAPA.01 (unit yang sudah punya instrumen). */
function deriveEntries(units: { competency_unit_id: string; instrument_id?: string }[]): EntryRow[] {
  return units
    .filter((unit) => unit.instrument_id)
    .map((unit, index) => ({
      key: `derived-${unit.competency_unit_id}-${index}`,
      instrument_id: unit.instrument_id as string,
      competency_unit_id: unit.competency_unit_id,
    }))
}

/**
 * Step FR.MAPA.01–02 — Rencana Asesmen & Peta Instrumen.
 *
 * MAPA.01: satu baris per unit kompetensi skema (metode + instrumen + bukti).
 * MAPA.02: peta instrumen × unit — di-seed otomatis dari MAPA.01 lalu bisa diedit.
 * "Ajukan" mengunci form & menerbitkan QR asesor; setelah asesor menandatangani,
 * QR asesi muncul.
 */
export function StepMAPA({ capabilities, applicationId, session }: StepProps) {
  const { data, isLoading, isError, error } = usePlan(applicationId, session)
  const { data: instrData } = useApplicationInstruments(applicationId, session)
  const { data: potData } = useApplicationPotentials(applicationId, session)
  const savePlan = useSavePlan(applicationId, session)
  const saveInstruments = useSaveApplicationInstruments(applicationId, session)
  const savePotentials = useSaveApplicationPotentials(applicationId, session)
  const submitPlan = useSubmitPlan(applicationId, session)

  const readOnly = !capabilities.editable || Boolean(data?.locked)
  const viewerRole = session?.role === 'asesi' || session?.role === 'asesor' ? session.role : undefined
  const [confirmOpen, setConfirmOpen] = useState(false)

  const [methods, setMethods] = useState<Record<string, EvidenceOption>>({})
  const [instruments, setInstruments] = useState<Record<string, string>>({})
  const [evidences, setEvidences] = useState<Record<string, string>>({})
  const [planBaseline, setPlanBaseline] = useState<string | null>(null)

  const [entries, setEntries] = useState<EntryRow[]>([])
  const [entriesBaseline, setEntriesBaseline] = useState<string | null>(null)

  const [selectedPotentials, setSelectedPotentials] = useState<string[]>([])
  const [potentialsBaseline, setPotentialsBaseline] = useState<string | null>(null)

  // Seed MAPA.01: baris tersimpan bila ada, selain itu default per unit skema.
  useEffect(() => {
    if (!data) return
    const savedByUnit = new Map(data.units.map((unit) => [unit.competency_unit_id, unit]))
    const nextMethods: Record<string, EvidenceOption> = {}
    const nextInstruments: Record<string, string> = {}
    const nextEvidences: Record<string, string> = {}
    for (const schemaUnit of data.schema_units) {
      const saved = savedByUnit.get(schemaUnit.id)
      nextMethods[schemaUnit.id] = (saved?.evidence_method as EvidenceOption) ?? EVIDENCE_OPTIONS[0].value
      nextInstruments[schemaUnit.id] = saved?.instrument_id ?? ''
      nextEvidences[schemaUnit.id] = saved?.evidence ?? ''
    }
    setMethods(nextMethods)
    setInstruments(nextInstruments)
    setEvidences(nextEvidences)
    setPlanBaseline(planKey(nextMethods, nextInstruments, nextEvidences))
  }, [data])

  // Segarkan MAPA.02 dari server saat data berubah (termasuk via SSE), kecuali
  // ada editan lokal yang belum disimpan — agar tidak menimpa pekerjaan asesor.
  useEffect(() => {
    if (!data || !instrData) return
    const pristine = entriesBaseline === null || entriesKey(entries) === entriesBaseline
    if (!pristine) return
    const rows =
      instrData.entries.length > 0
        ? instrData.entries.map((entry, index) => ({
            key: entry.id || `saved-${index}`,
            instrument_id: entry.instrument_id,
            competency_unit_id: entry.competency_unit_id,
          }))
        : deriveEntries(data.units)
    const nextKey = entriesKey(rows)
    if (nextKey === entriesBaseline) return
    setEntries(rows)
    setEntriesBaseline(nextKey)
  }, [data, instrData, entries, entriesBaseline])

  // Seed pilihan potensi asesi tersimpan.
  useEffect(() => {
    if (!potData) return
    setSelectedPotentials(potData.selected_potential_ids)
    setPotentialsBaseline(potentialsKey(potData.selected_potential_ids))
  }, [potData])

  if (isLoading) {
    return <StepLoading />
  }

  if (isError) {
    if (error instanceof ApiError && error.status === 409) {
      return (
        <Card>
          <CardContent className="flex items-center gap-3 p-6 text-sm text-amber-700">
            <Lock className="h-5 w-5 shrink-0" />
            Selesaikan dulu FR.AK.01 (persetujuan asesmen) hingga ditandatangani kedua pihak sebelum membuka step ini.
          </CardContent>
        </Card>
      )
    }
    return <StepError message="Gagal memuat rencana asesmen." />
  }

  if (!data) {
    return <StepError message="Gagal memuat rencana asesmen." />
  }

  const schemaUnits = data.schema_units
  const planPayload: SavePlanPayload = {
    units: schemaUnits.map((schemaUnit) => ({
      competency_unit_id: schemaUnit.id,
      evidence_method: methods[schemaUnit.id] ?? EVIDENCE_OPTIONS[0].value,
      instrument_id: instruments[schemaUnit.id] || undefined,
      evidence: evidences[schemaUnit.id] || undefined,
    })),
  }
  const planDirty = planBaseline !== null && planKey(methods, instruments, evidences) !== planBaseline
  const entriesDirty = entriesBaseline !== null && entriesKey(entries) !== entriesBaseline
  const potentialsDirty = potentialsBaseline !== null && potentialsKey(selectedPotentials) !== potentialsBaseline
  const dirty = planDirty || entriesDirty || potentialsDirty
  const pending = savePlan.isPending || saveInstruments.isPending || savePotentials.isPending

  // Instrumen "disarankan": gabungan IA dari potensi asesi yang dipilih.
  const recommendedInstrumentIds = new Set(
    (potData?.available_potentials ?? [])
      .filter((potential) => selectedPotentials.includes(potential.id))
      .flatMap((potential) => potential.instrument_ids),
  )

  function updateEntry(key: string, field: 'instrument_id' | 'competency_unit_id', value: string) {
    setEntries((prev) => prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)))
  }

  function addEntry() {
    setEntries((prev) => [...prev, { key: `new-${Date.now()}`, instrument_id: '', competency_unit_id: '' }])
  }

  function removeEntry(key: string) {
    setEntries((prev) => prev.filter((row) => row.key !== key))
  }

  // Selaraskan MAPA.02 dengan isian MAPA.01 saat ini.
  function syncFromPlan() {
    setEntries(
      deriveEntries(
        schemaUnits.map((schemaUnit) => ({
          competency_unit_id: schemaUnit.id,
          instrument_id: instruments[schemaUnit.id],
        })),
      ),
    )
  }

  function togglePotential(id: string, checked: boolean) {
    setSelectedPotentials((prev) => (checked ? [...prev, id] : prev.filter((item) => item !== id)))
  }

  async function onSave() {
    const instrPayload: SaveApplicationInstrumentsPayload = {
      entries: entries
        .filter((row) => row.instrument_id && row.competency_unit_id)
        .map((row) => ({
          instrument_id: row.instrument_id,
          competency_unit_id: row.competency_unit_id,
        })),
    }
    const potPayload: SaveApplicationPotentialsPayload = {
      potential_ids: [...selectedPotentials].sort(),
    }
    try {
      if (planDirty) await savePlan.mutateAsync(planPayload)
      if (entriesDirty) await saveInstruments.mutateAsync(instrPayload)
      if (potentialsDirty) await savePotentials.mutateAsync(potPayload)
      setPlanBaseline(planKey(methods, instruments, evidences))
      setEntriesBaseline(entriesKey(entries))
      setPotentialsBaseline(potentialsKey(selectedPotentials))
    } catch {
      // Toast error sudah ditangani di masing-masing hook.
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-6 p-4 sm:p-6">
          <PraFormSection
            title="Potensi Asesi"
            description="Tetapkan potensi/karakteristik asesi untuk permohonan ini sebagai dasar perencanaan asesmen."
          />

          {potData && potData.available_potentials.length > 0 ? (
            <div className="grid gap-x-6 gap-y-2.5 text-sm text-slate-700 sm:grid-cols-2">
              {potData.available_potentials.map((potential) => (
                <PraCheckbox
                  key={potential.id}
                  readOnly={readOnly}
                  name={`potensi-${potential.id}`}
                  checked={selectedPotentials.includes(potential.id)}
                  onChange={(event) => togglePotential(potential.id, event.target.checked)}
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
            code="FR.MAPA.01"
            title="Rencana Asesmen"
            info={{
              schemaName: data.application.schema_name,
              schemaCode: data.application.schema_code,
              asesiName: data.application.asesi_name,
            }}
          />
          <PraFormGuide>
            Tiap unit kompetensi dipetakan ke metode asesmen, instrumen, dan bukti pendukung.
            {recommendedInstrumentIds.size > 0
              ? ' Instrumen bertanda "(Disarankan)" berasal dari potensi asesi yang dipilih.'
              : ''}
          </PraFormGuide>

          {data.schema_units.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-400">
              Skema belum memiliki unit kompetensi.
            </p>
          ) : (
            <PraFormTable readOnly={readOnly}>
              <thead>
                <tr>
                  <th className="w-12">No</th>
                  <th className="min-w-[220px]">Unit Kompetensi</th>
                  <th className="min-w-[160px]">Metode Asesmen</th>
                  <th className="min-w-[180px]">Instrumen</th>
                  <th className="min-w-[160px]">Bukti Pendukung</th>
                </tr>
              </thead>
              <tbody>
                {data.schema_units.map((schemaUnit, index) => (
                  <tr key={schemaUnit.id}>
                    <td className="text-center align-top font-medium text-slate-500">{index + 1}</td>
                    <td className="align-top">
                      <p className="font-mono text-xs text-slate-500">{schemaUnit.code}</p>
                      <p className="mt-0.5 text-sm leading-relaxed text-slate-800">{schemaUnit.title}</p>
                    </td>
                    <td className="align-top">
                      <Select
                        aria-label={`Metode asesmen unit ${index + 1}`}
                        value={methods[schemaUnit.id] ?? ''}
                        onChange={(event) =>
                          setMethods((prev) => ({
                            ...prev,
                            [schemaUnit.id]: event.target.value as EvidenceOption,
                          }))
                        }
                      >
                        {EVIDENCE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="align-top">
                      <Select
                        aria-label={`Instrumen unit ${index + 1}`}
                        value={instruments[schemaUnit.id] ?? ''}
                        onChange={(event) =>
                          setInstruments((prev) => ({
                            ...prev,
                            [schemaUnit.id]: event.target.value,
                          }))
                        }
                      >
                        <option value="">— Pilih —</option>
                        {data.available_instruments.map((instrument) => (
                          <option key={instrument.id} value={instrument.id}>
                            {instrument.code} — {instrument.name}
                            {recommendedInstrumentIds.has(instrument.id) ? ' (Disarankan)' : ''}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="align-top">
                      <Input
                        aria-label={`Bukti pendukung unit ${index + 1}`}
                        value={evidences[schemaUnit.id] ?? ''}
                        onChange={(event) =>
                          setEvidences((prev) => ({
                            ...prev,
                            [schemaUnit.id]: event.target.value,
                          }))
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </PraFormTable>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-6 p-4 sm:p-6">
          <FormHeader
            code="FR.MAPA.02"
            title="Peta Instrumen Asesmen"
            info={{
              schemaName: data.application.schema_name,
              schemaCode: data.application.schema_code,
              asesiName: data.application.asesi_name,
            }}
          />
          {!readOnly ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={syncFromPlan}>
                <RefreshCw className="h-4 w-4" />
                Selaraskan dari Rencana
              </Button>
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={addEntry}>
                <Plus className="h-4 w-4" />
                Tambah Baris
              </Button>
            </div>
          ) : null}

          {entries.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-400">
              Belum ada baris. Isi instrumen di FR.MAPA.01 lalu klik "Selaraskan dari Rencana", atau tambah baris manual.
            </p>
          ) : (
            <PraFormTable readOnly={readOnly}>
              <thead>
                <tr>
                  <th className="w-12">No</th>
                  <th>Instrumen</th>
                  <th>Unit Kompetensi</th>
                  {!readOnly ? <th className="w-12 text-center">Aksi</th> : null}
                </tr>
              </thead>
              <tbody>
                {entries.map((row, index) => (
                  <tr key={row.key}>
                    <td className="text-center align-top font-medium text-slate-500">{index + 1}</td>
                    <td className="align-top">
                      <Select
                        aria-label={`Instrumen baris ${index + 1}`}
                        value={row.instrument_id}
                        onChange={(event) => updateEntry(row.key, 'instrument_id', event.target.value)}
                      >
                        <option value="">— Pilih Instrumen —</option>
                        {data.available_instruments.map((instrument) => (
                          <option key={instrument.id} value={instrument.id}>
                            {instrument.code} — {instrument.name}
                            {recommendedInstrumentIds.has(instrument.id) ? ' (Disarankan)' : ''}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="align-top">
                      <Select
                        aria-label={`Unit kompetensi baris ${index + 1}`}
                        value={row.competency_unit_id}
                        onChange={(event) => updateEntry(row.key, 'competency_unit_id', event.target.value)}
                      >
                        <option value="">— Pilih Unit —</option>
                        {data.schema_units.map((schemaUnit) => (
                          <option key={schemaUnit.id} value={schemaUnit.id}>
                            {schemaUnit.code} — {schemaUnit.title}
                          </option>
                        ))}
                      </Select>
                    </td>
                    {!readOnly ? (
                      <td className="text-center align-top">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Hapus baris ${index + 1}`}
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={() => removeEntry(row.key)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </PraFormTable>
          )}
        </CardContent>
      </Card>

      {!readOnly ? (
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" className="gap-2" disabled={pending || !dirty} onClick={onSave}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {pending ? 'Menyimpan...' : 'Simpan'}
            </Button>
            <Button
              className="gap-2"
              disabled={submitPlan.isPending || !data.form || dirty}
              onClick={() => setConfirmOpen(true)}
            >
              {submitPlan.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {submitPlan.isPending ? 'Mengajukan...' : 'Ajukan'}
            </Button>
          </div>
          <p className="text-right text-xs text-slate-400">
            Setelah diajukan, data tidak dapat diubah lagi dan menunggu tanda tangan kedua pihak.
          </p>
        </div>
      ) : null}

      <PraSignPairPanel
        title="Tanda Tangan Rencana & Peta Instrumen"
        signatures={data.signatures}
        viewerRole={viewerRole}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Ajukan FR.MAPA.01?"
        description="Setelah diajukan, form akan terkunci dan tidak dapat diubah lagi. QR asesor terbit untuk ditandatangani, lalu dilanjutkan tanda tangan asesi."
        confirmLabel="Ajukan"
        pendingLabel="Mengajukan..."
        pending={submitPlan.isPending}
        onConfirm={() =>
          submitPlan.mutate(undefined, {
            onSettled: () => setConfirmOpen(false),
          })
        }
      />
    </div>
  )
}
