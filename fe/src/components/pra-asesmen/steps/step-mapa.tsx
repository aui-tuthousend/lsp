import { useEffect, useState } from 'react'
import { Loader2, Lock, Plus, Save, Send, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ApiError } from '@/lib/api'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  useApplicationPotentials,
  usePlan,
  useSaveApplicationInstruments,
  useSavePlan,
  useSubmitPlan,
  useVerifyPlan,
  type PlanUnit,
  type SaveApplicationInstrumentsPayload,
  type SavePlanPayload,
} from '../-api'
import { FormHeader } from '../form-header'
import { PraCheckbox } from '../pra-checkbox'
import { PraFormGuide, PraFormTable } from '../form-table'
import { PraSignPairPanel } from '../pra-sign-pair'
import { StepError, StepLoading } from '../pra-step-state'
import type { StepProps } from '../types'

/** Satu pasangan (metode asesmen + instrumen + bukti) pada sebuah unit. */
type PairRow = {
  key: string
  methodId: string
  instrumentId: string
  evidence: string
}

/** Isian MAPA.01: unit kompetensi -> daftar pasangan metode/instrumen/bukti. */
type PlanPairs = Record<string, PairRow[]>

/** Kunci pembanding isian MAPA.01 (pasangan per unit). */
function pairsKey(pairs: PlanPairs): string {
  return JSON.stringify(pairs)
}

/**
 * Turunkan baris MAPA.02 (peta instrumen × unit) dari isian MAPA.01: setiap
 * pasangan yang punya instrumen menjadi satu pemetaan (tanpa duplikat).
 */
function deriveInstrumentEntries(
  pairs: PlanPairs,
  schemaUnits: { id: string }[],
): SaveApplicationInstrumentsPayload['entries'] {
  const seen = new Set<string>()
  const entries: SaveApplicationInstrumentsPayload['entries'] = []
  for (const schemaUnit of schemaUnits) {
    for (const pair of pairs[schemaUnit.id] ?? []) {
      if (!pair.instrumentId) continue
      const dedupeKey = `${schemaUnit.id}:${pair.instrumentId}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      entries.push({ competency_unit_id: schemaUnit.id, instrument_id: pair.instrumentId })
    }
  }
  return entries
}

/**
 * Step FR.MAPA.01–02 — Rencana Asesmen & Peta Instrumen.
 *
 * MAPA.01: tiap unit kompetensi dapat dipetakan ke satu atau lebih pasangan
 * metode asesmen + instrumen (IA), beserta bukti pendukung.
 * MAPA.02: peta instrumen × unit — matriks centang read-only yang diturunkan
 * otomatis dari MAPA.01; ikut tersimpan saat "Simpan".
 * "Ajukan" mengunci form & menerbitkan QR asesor; setelah asesor menandatangani,
 * QR asesi muncul.
 */
export function StepMAPA({ capabilities, applicationId, session }: StepProps) {
  const { data, isLoading, isError, error } = usePlan(applicationId, session)
  const { data: potData } = useApplicationPotentials(applicationId, session)
  const savePlan = useSavePlan(applicationId, session)
  const saveInstruments = useSaveApplicationInstruments(applicationId, session)
  const submitPlan = useSubmitPlan(applicationId, session)
  const verifyAsesor = useVerifyPlan(applicationId, session)

  const readOnly = !capabilities.editable || Boolean(data?.locked)
  const viewerRole = session?.role === 'asesi' || session?.role === 'asesor' ? session.role : undefined
  const [confirmOpen, setConfirmOpen] = useState(false)

  const [pairs, setPairs] = useState<PlanPairs>({})
  const [planBaseline, setPlanBaseline] = useState<string | null>(null)
  const [hydratedId, setHydratedId] = useState<string | null>(null)

  // Seed MAPA.01: pasangan tersimpan bila ada, selain itu satu pasangan default per unit.
  // Hanya sekali per permohonan agar refetch latar tidak menimpa suntingan belum tersimpan.
  useEffect(() => {
    if (!data) return
    const alreadyHydrated = hydratedId === applicationId
    // Mode lihat (read-only): selalu ikut data terbaru agar perubahan dari pihak
    // lain (mis. lewat SSE) langsung tampil. Mode sunting: seed sekali agar
    // suntingan belum tersimpan tidak tertimpa refetch latar.
    if (alreadyHydrated && !readOnly) return
    const savedByUnit = new Map<string, PlanUnit[]>()
    for (const unit of data.units) {
      const list = savedByUnit.get(unit.competency_unit_id) ?? []
      list.push(unit)
      savedByUnit.set(unit.competency_unit_id, list)
    }
    const defaultMethodId = data.available_methods[0]?.id ?? ''
    const next: PlanPairs = {}
    for (const schemaUnit of data.schema_units) {
      const saved = savedByUnit.get(schemaUnit.id)
      next[schemaUnit.id] =
        saved && saved.length > 0
          ? saved.map((unit, index) => ({
              key: `${schemaUnit.id}-${index}`,
              methodId: unit.assessment_method_id,
              instrumentId: unit.instrument_id ?? '',
              evidence: unit.evidence ?? '',
            }))
          : [{ key: `${schemaUnit.id}-0`, methodId: defaultMethodId, instrumentId: '', evidence: '' }]
    }
    setPairs(next)
    setPlanBaseline(pairsKey(next))
    if (!alreadyHydrated) setHydratedId(applicationId)
  }, [data, hydratedId, applicationId, readOnly])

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
  const availableInstruments = data.available_instruments
  const availableMethods = data.available_methods
  const methodsById = new Map(availableMethods.map((method) => [method.id, method]))
  const defaultMethodId = availableMethods[0]?.id ?? ''

  /** Instrumen yang boleh dipilih untuk sebuah metode (fallback: semua instrumen). */
  function instrumentsForMethod(methodId: string) {
    const method = methodsById.get(methodId)
    if (!method || method.instrument_ids.length === 0) return availableInstruments
    return availableInstruments.filter((instrument) => method.instrument_ids.includes(instrument.id))
  }

  /** Instrumen terpakai per unit (diturunkan dari isian MAPA.01) untuk matriks MAPA.02. */
  function unitInstruments(unitId: string): Set<string> {
    return new Set((pairs[unitId] ?? []).map((pair) => pair.instrumentId).filter(Boolean))
  }

  const planPayload: SavePlanPayload = {
    units: schemaUnits.flatMap((schemaUnit) =>
      (pairs[schemaUnit.id] ?? [])
        .filter((pair) => pair.methodId)
        .map((pair) => ({
          competency_unit_id: schemaUnit.id,
          assessment_method_id: pair.methodId,
          instrument_id: pair.instrumentId || undefined,
          evidence: pair.evidence || undefined,
        })),
    ),
  }
  const dirty = planBaseline !== null && pairsKey(pairs) !== planBaseline
  const pending = savePlan.isPending || saveInstruments.isPending

  // Metode "disarankan": gabungan metode dari potensi asesi yang dipilih pada step FR.AK.07.
  const recommendedMethodIds = new Set(
    (potData?.available_potentials ?? [])
      .filter((potential) => potData?.selected_potential_ids.includes(potential.id))
      .flatMap((potential) => potential.method_ids),
  )
  // Instrumen "disarankan" diturunkan dari metode yang disarankan (via relasi metode→IA).
  const recommendedInstrumentIds = new Set(
    availableMethods
      .filter((method) => recommendedMethodIds.has(method.id))
      .flatMap((method) => method.instrument_ids),
  )

  function addPair(unitId: string) {
    setPairs((prev) => ({
      ...prev,
      [unitId]: [
        ...(prev[unitId] ?? []),
        { key: `${unitId}-${Date.now()}`, methodId: defaultMethodId, instrumentId: '', evidence: '' },
      ],
    }))
  }

  function updatePair(unitId: string, key: string, patch: Partial<PairRow>) {
    setPairs((prev) => ({
      ...prev,
      [unitId]: (prev[unitId] ?? []).map((pair) => (pair.key === key ? { ...pair, ...patch } : pair)),
    }))
  }

  function removePair(unitId: string, key: string) {
    setPairs((prev) => ({
      ...prev,
      [unitId]: (prev[unitId] ?? []).filter((pair) => pair.key !== key),
    }))
  }

  // Ganti metode: reset instrumen bila tidak lagi termasuk daftar metode baru.
  function changeMethod(unitId: string, pair: PairRow, methodId: string) {
    const allowed = instrumentsForMethod(methodId).map((instrument) => instrument.id)
    const instrumentId = pair.instrumentId && allowed.includes(pair.instrumentId) ? pair.instrumentId : ''
    updatePair(unitId, pair.key, { methodId, instrumentId })
  }

  // Simpan draf MAPA.01 + MAPA.02 (peta instrumen diturunkan otomatis dari MAPA.01).
  async function persistPlan() {
    const instrPayload: SaveApplicationInstrumentsPayload = {
      entries: deriveInstrumentEntries(pairs, schemaUnits),
    }
    await savePlan.mutateAsync(planPayload)
    await saveInstruments.mutateAsync(instrPayload)
    setPlanBaseline(pairsKey(pairs))
  }

  async function onSave() {
    try {
      await persistPlan()
    } catch {
      // Toast error sudah ditangani di masing-masing hook.
    }
  }

  // Ajukan: form MAPA di-generate otomatis, jadi simpan dulu (bila perlu) lalu ajukan.
  async function onSubmit() {
    try {
      await persistPlan()
      await submitPlan.mutateAsync()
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
            code="FR.MAPA.01"
            title="Rencana Asesmen"
            info={{
              schemaName: data.application.schema_name,
              schemaCode: data.application.schema_code,
              asesiName: data.application.asesi_name,
            }}
          />
          <PraFormGuide>
            Tiap unit kompetensi dapat dipetakan ke satu atau lebih pasangan metode asesmen + instrumen (IA), beserta
            bukti pendukung.
            {recommendedMethodIds.size > 0
              ? ' Metode bertanda "(Disarankan)" berasal dari potensi asesi yang dipilih.'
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
                  <th className="min-w-[180px]">Metode Asesmen</th>
                  <th className="min-w-[180px]">Instrumen</th>
                  <th className="min-w-[160px]">Bukti Pendukung</th>
                  {!readOnly ? <th className="w-12 text-center">Aksi</th> : null}
                </tr>
              </thead>
              <tbody>
                {data.schema_units.map((schemaUnit, unitIndex) => {
                  const unitPairs = pairs[schemaUnit.id] ?? []
                  return unitPairs.map((pair, pairIndex) => (
                    <tr key={pair.key}>
                      {pairIndex === 0 ? (
                        <>
                          <td
                            rowSpan={unitPairs.length}
                            className="text-center align-top font-medium text-slate-500"
                          >
                            {unitIndex + 1}
                          </td>
                          <td rowSpan={unitPairs.length} className="align-top">
                            <p className="font-mono text-xs text-slate-500">{schemaUnit.code}</p>
                            <p className="mt-0.5 text-sm leading-relaxed text-slate-800">{schemaUnit.title}</p>
                            {!readOnly ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="mt-2 gap-1"
                                onClick={() => addPair(schemaUnit.id)}
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Tambah Metode
                              </Button>
                            ) : null}
                          </td>
                        </>
                      ) : null}
                      <td className="align-top">
                        <Select
                          aria-label={`Metode asesmen unit ${unitIndex + 1} baris ${pairIndex + 1}`}
                          value={pair.methodId}
                          onChange={(event) => changeMethod(schemaUnit.id, pair, event.target.value)}
                        >
                          <option value="">— Pilih Metode —</option>
                          {data.available_methods.map((method) => (
                            <option key={method.id} value={method.id}>
                              {method.name}
                              {recommendedMethodIds.has(method.id) ? ' (Disarankan)' : ''}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="align-top">
                        <Select
                          aria-label={`Instrumen unit ${unitIndex + 1} baris ${pairIndex + 1}`}
                          value={pair.instrumentId}
                          onChange={(event) => updatePair(schemaUnit.id, pair.key, { instrumentId: event.target.value })}
                        >
                          <option value="">— Pilih —</option>
                          {instrumentsForMethod(pair.methodId).map((instrument) => (
                            <option key={instrument.id} value={instrument.id}>
                              {instrument.code} — {instrument.name}
                              {recommendedInstrumentIds.has(instrument.id) ? ' (Disarankan)' : ''}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="align-top">
                        <Input
                          aria-label={`Bukti pendukung unit ${unitIndex + 1} baris ${pairIndex + 1}`}
                          value={pair.evidence}
                          onChange={(event) => updatePair(schemaUnit.id, pair.key, { evidence: event.target.value })}
                        />
                      </td>
                      {!readOnly ? (
                        <td className="text-center align-top">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Hapus metode unit ${unitIndex + 1} baris ${pairIndex + 1}`}
                            className="text-rose-600 hover:bg-rose-50"
                            disabled={unitPairs.length <= 1}
                            onClick={() => removePair(schemaUnit.id, pair.key)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))
                })}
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
          <PraFormGuide>
            Peta instrumen (IA) per unit kompetensi. Terisi otomatis dari FR.MAPA.01 — centang menandakan instrumen
            dipakai pada unit tersebut.
          </PraFormGuide>

          {data.schema_units.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-400">
              Skema belum memiliki unit kompetensi.
            </p>
          ) : (
            <PraFormTable readOnly>
              <thead>
                <tr>
                  <th className="w-12">No</th>
                  <th className="min-w-[220px]">Unit Kompetensi</th>
                  {availableInstruments.map((instrument) => (
                    <th key={instrument.id} className="w-20 text-center" title={instrument.name}>
                      {instrument.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.schema_units.map((schemaUnit, unitIndex) => {
                  const used = unitInstruments(schemaUnit.id)
                  return (
                    <tr key={schemaUnit.id}>
                      <td className="text-center align-top font-medium text-slate-500">{unitIndex + 1}</td>
                      <td className="align-top">
                        <p className="font-medium text-slate-800">{schemaUnit.code}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{schemaUnit.title}</p>
                      </td>
                      {availableInstruments.map((instrument) => (
                        <td key={instrument.id} className="text-center align-top">
                          <PraCheckbox
                            readOnly
                            name={`mapa02-${schemaUnit.id}-${instrument.id}`}
                            checked={used.has(instrument.id)}
                          />
                        </td>
                      ))}
                    </tr>
                  )
                })}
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
              disabled={submitPlan.isPending || pending || dirty}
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
        onVerifyAsesor={(token) => verifyAsesor.mutate(token)}
        verifyingAsesor={verifyAsesor.isPending}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Ajukan FR.MAPA.01?"
        description="Setelah diajukan, form akan terkunci dan tidak dapat diubah lagi. QR asesor terbit untuk ditandatangani, lalu dilanjutkan tanda tangan asesi."
        confirmLabel="Ajukan"
        pendingLabel="Mengajukan..."
        pending={pending || submitPlan.isPending}
        onConfirm={onSubmit}
      />
    </div>
  )
}
