import { useEffect, useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Loader2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Select } from '@/components/ui/select'
import { ListState } from '@/components/ui/list-state'
import { useSaveUnitMethods, useSchemas, useUnitMethods } from './-hooks'

export const Route = createFileRoute('/admin_lsp/pemetaan-metode/')({
  component: PemetaanMetodePage,
})

/**
 * Pemetaan default unit kompetensi -> metode asesmen (Admin LSP).
 *
 * Menentukan metode mana yang berlaku untuk tiap unit; dipakai generator
 * FR.MAPA.01: metode(U) = (potensi asesi ∪ bukti FR.AK.01) ∩ metode terdaftar unit.
 */
function PemetaanMetodePage() {
  const { auth } = Route.useRouteContext()
  const { data: schemaData } = useSchemas(auth)
  const schemas = useMemo(() => schemaData?.data ?? [], [schemaData])
  const [schemaId, setSchemaId] = useState('')

  useEffect(() => {
    if (!schemaId && schemas.length > 0) setSchemaId(schemas[0].id)
  }, [schemas, schemaId])

  const { data, isLoading, isError } = useUnitMethods(schemaId || undefined, auth)
  const save = useSaveUnitMethods(schemaId, auth)

  const [methodIdsByUnit, setMethodIdsByUnit] = useState<Record<string, string[]>>({})
  const [baseline, setBaseline] = useState<string | null>(null)

  useEffect(() => {
    if (!data) return
    const next: Record<string, string[]> = {}
    for (const unit of data.units) next[unit.competency_unit_id] = [...unit.method_ids]
    setMethodIdsByUnit(next)
    setBaseline(JSON.stringify(next))
  }, [data])

  const units = data?.units ?? []
  const methods = data?.available_methods ?? []
  const dirty = baseline !== null && JSON.stringify(methodIdsByUnit) !== baseline

  function toggle(unitId: string, methodId: string, checked: boolean) {
    setMethodIdsByUnit((prev) => {
      const current = prev[unitId] ?? []
      return { ...prev, [unitId]: checked ? [...current, methodId] : current.filter((id) => id !== methodId) }
    })
  }

  function onSave() {
    save.mutate({
      units: units.map((unit) => ({
        competency_unit_id: unit.competency_unit_id,
        method_ids: methodIdsByUnit[unit.competency_unit_id] ?? [],
      })),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Pemetaan Metode Asesmen</h1>
          <p className="text-sm text-slate-500">
            Tetapkan metode asesmen default tiap unit kompetensi. Dipakai menyusun FR.MAPA.01 otomatis: metode(U) =
            (potensi asesi ∪ bukti FR.AK.01) ∩ metode terdaftar unit.
          </p>
        </div>
        <div className="w-full max-w-xs">
          <label className="mb-1 block text-xs font-medium text-slate-500">Skema Sertifikasi</label>
          <Select value={schemaId} onChange={(event) => setSchemaId(event.target.value)}>
            <option value="">— Pilih Skema —</option>
            {schemas.map((schema) => (
              <option key={schema.id} value={schema.id}>
                {schema.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          {!schemaId ? (
            <p className="py-6 text-center text-sm text-slate-400">Pilih skema untuk mengatur pemetaan.</p>
          ) : (
            <ListState
              isLoading={isLoading}
              isError={isError}
              isEmpty={units.length === 0}
              loadingText="Memuat pemetaan..."
              errorText="Gagal memuat pemetaan metode asesmen."
              emptyText="Skema ini belum memiliki unit kompetensi."
            >
              {methods.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">Belum ada master metode asesmen.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="w-12 px-3 py-2">No</th>
                        <th className="min-w-[240px] px-3 py-2">Unit Kompetensi</th>
                        {methods.map((method) => (
                          <th key={method.id} className="px-3 py-2 text-center">
                            {method.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {units.map((unit, index) => (
                        <tr key={unit.competency_unit_id} className="border-b border-slate-100 last:border-0">
                          <td className="px-3 py-3 text-center align-top text-slate-500">{index + 1}</td>
                          <td className="px-3 py-3 align-top">
                            <p className="font-mono text-xs text-slate-500">{unit.code}</p>
                            <p className="mt-0.5 text-slate-800">{unit.title}</p>
                          </td>
                          {methods.map((method) => (
                            <td key={method.id} className="px-3 py-3 text-center align-top">
                              <Checkbox
                                name={`map-${unit.competency_unit_id}-${method.id}`}
                                checked={(methodIdsByUnit[unit.competency_unit_id] ?? []).includes(method.id)}
                                onChange={(event) => toggle(unit.competency_unit_id, method.id, event.target.checked)}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </ListState>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button className="gap-2" disabled={!schemaId || save.isPending || !dirty} onClick={onSave}>
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {save.isPending ? 'Menyimpan...' : 'Simpan Pemetaan'}
        </Button>
      </div>
    </div>
  )
}
