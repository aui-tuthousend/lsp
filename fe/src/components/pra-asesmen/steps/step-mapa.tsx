import { useState } from 'react'
import { Loader2, Lock } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ApiError } from '@/lib/api'
import { EVIDENCE_OPTIONS, evidenceOptionLabel, type EvidenceOption } from '@/lib/pra-asesmen'
import { usePlan } from '../-api'
import { PraField } from '../pra-field'
import { PraSignPairPanel } from '../pra-sign-pair'
import type { StepProps } from '../types'

// DUMMY: unit skema & instrumen untuk badan form (belum tersambung penuh).
const DUMMY_UNITS = [
  { id: 'u1', code: 'J.620100.001.01', title: 'Menggunakan struktur data' },
  { id: 'u2', code: 'J.620100.002.02', title: 'Menerapkan pemrograman berorientasi objek' },
] as const

const DUMMY_INSTRUMENTS = [
  { id: 'ia01', code: 'IA.01', name: 'Ceklis Observasi' },
  { id: 'ia03', code: 'IA.03', name: 'Pertanyaan Tertulis' },
  { id: 'ia04', code: 'IA.04', name: 'Pertanyaan Lisan' },
] as const

const DUMMY_MAPS = [
  { id: 'm1', instrument: 'IA.01', unit: 'Menggunakan struktur data', criteria: 'KUK 1.1' },
  { id: 'm2', instrument: 'IA.03', unit: 'Menerapkan pemrograman berorientasi objek', criteria: '—' },
] as const

/**
 * Step FR.MAPA.01–02 — Rencana Asesmen & Peta Instrumen.
 *
 * QR berpasangan diterbitkan saat asesor membuka step ini (butuh FR.AK.01
 * selesai lebih dulu). Badan form masih contoh — integrasi penuh menyusul.
 */
export function StepMAPA({ capabilities, applicationId, session }: StepProps) {
  const readOnly = !capabilities.editable
  const viewerRole = session?.role === 'asesi' || session?.role === 'asesor' ? session.role : undefined
  const { data, isLoading, isError, error } = usePlan(applicationId, session, capabilities.editable)

  const [methods, setMethods] = useState<Record<string, EvidenceOption>>(() =>
    Object.fromEntries(DUMMY_UNITS.map((unit) => [unit.id, EVIDENCE_OPTIONS[0].value])),
  )
  const [instruments, setInstruments] = useState<Record<string, string>>(() =>
    Object.fromEntries(DUMMY_UNITS.map((unit) => [unit.id, DUMMY_INSTRUMENTS[0].id])),
  )

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat...
      </div>
    )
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
    return <p className="p-6 text-sm text-rose-600">Gagal memuat rencana asesmen.</p>
  }

  if (!data) {
    return <p className="p-6 text-sm text-rose-600">Gagal memuat rencana asesmen.</p>
  }

  const instrumentLabel = (id: string) => {
    const found = DUMMY_INSTRUMENTS.find((instrument) => instrument.id === id)
    return found ? `${found.code} — ${found.name}` : '—'
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">FR.MAPA.01 — Rencana Asesmen</h2>
            <p className="text-sm text-slate-500">
              Tiap unit kompetensi dipetakan ke metode asesmen, instrumen, dan bukti pendukung.
            </p>
          </div>

          <div className="space-y-3">
            {DUMMY_UNITS.map((unit) => (
              <div key={unit.id} className="space-y-3 rounded-lg border border-slate-200 p-3">
                <p className="text-sm font-medium text-slate-800">
                  {unit.code} — {unit.title}
                </p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <PraField
                    readOnly={readOnly}
                    value={evidenceOptionLabel(methods[unit.id])}
                    label="Metode Asesmen"
                    htmlFor={`metode-${unit.id}`}
                  >
                    <Select
                      id={`metode-${unit.id}`}
                      value={methods[unit.id]}
                      onChange={(event) =>
                        setMethods((prev) => ({ ...prev, [unit.id]: event.target.value as EvidenceOption }))
                      }
                    >
                      {EVIDENCE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  </PraField>
                  <PraField
                    readOnly={readOnly}
                    value={instrumentLabel(instruments[unit.id])}
                    label="Instrumen"
                    htmlFor={`instrumen-${unit.id}`}
                  >
                    <Select
                      id={`instrumen-${unit.id}`}
                      value={instruments[unit.id]}
                      onChange={(event) => setInstruments((prev) => ({ ...prev, [unit.id]: event.target.value }))}
                    >
                      {DUMMY_INSTRUMENTS.map((instrument) => (
                        <option key={instrument.id} value={instrument.id}>
                          {instrument.code} — {instrument.name}
                        </option>
                      ))}
                    </Select>
                  </PraField>
                  <PraField readOnly={readOnly} label="Bukti Pendukung" htmlFor={`bukti-${unit.id}`}>
                    <Input id={`bukti-${unit.id}`} placeholder="—" />
                  </PraField>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">FR.MAPA.02 — Peta Instrumen</h2>
            <p className="text-sm text-slate-500">Matriks instrumen (IA) × unit kompetensi (opsional per KUK).</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                  <th className="px-3 py-2">Instrumen</th>
                  <th className="px-3 py-2">Unit Kompetensi</th>
                  <th className="px-3 py-2">KUK</th>
                </tr>
              </thead>
              <tbody>
                {DUMMY_MAPS.map((map) => (
                  <tr key={map.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-3 py-2 font-medium text-slate-800">{map.instrument}</td>
                    <td className="px-3 py-2 text-slate-700">{map.unit}</td>
                    <td className="px-3 py-2 text-slate-500">{map.criteria}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <PraSignPairPanel
        title="Tanda Tangan Rencana & Peta Instrumen"
        signatures={data.signatures}
        viewerRole={viewerRole}
      />
    </div>
  )
}
