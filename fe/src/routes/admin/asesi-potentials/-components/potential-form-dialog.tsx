import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Session } from '@/lib/auth/types'
import { useCreatePotential, useInstruments, useUpdatePotential } from '../-hooks'
import { parseSortOrder, validatePotentialForm, type PotentialFormValues } from '../-schemas'
import type { AsesiPotential, CreatePotentialBody, UpdatePotentialBody } from '../-types'

const EMPTY_FORM: PotentialFormValues = {
  code: '',
  label: '',
  sort_order: '0',
  is_active: true,
  instrument_ids: [],
}

function toForm(potential: AsesiPotential): PotentialFormValues {
  return {
    code: potential.code,
    label: potential.label,
    sort_order: String(potential.sort_order),
    is_active: potential.is_active,
    instrument_ids: [...potential.instrument_ids],
  }
}

function toPayload(values: PotentialFormValues): CreatePotentialBody {
  return {
    code: values.code,
    label: values.label,
    sort_order: parseSortOrder(values.sort_order),
    is_active: values.is_active,
    instrument_ids: values.instrument_ids,
  }
}

/** Bandingkan dengan nilai awal; kirim hanya field yang berubah (partial update). */
function diffPatch(values: PotentialFormValues, baseline: PotentialFormValues): UpdatePotentialBody {
  const next = toPayload(values)
  const prev = toPayload(baseline)
  const patch: Record<string, unknown> = {}
  if (next.code !== prev.code) patch.code = next.code
  if (next.label !== prev.label) patch.label = next.label
  if (next.sort_order !== prev.sort_order) patch.sort_order = next.sort_order
  if (next.is_active !== prev.is_active) patch.is_active = next.is_active
  if (JSON.stringify([...next.instrument_ids].sort()) !== JSON.stringify([...prev.instrument_ids].sort())) {
    patch.instrument_ids = next.instrument_ids
  }
  return patch as UpdatePotentialBody
}

export function PotentialFormDialog({
  open,
  onOpenChange,
  potential,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  potential?: AsesiPotential | null
  session: Session | null
}) {
  const isEdit = Boolean(potential)
  const create = useCreatePotential(session)
  const update = useUpdatePotential(session)
  const { data: instrumentsData } = useInstruments(session)
  const instruments = instrumentsData?.data ?? []
  const pending = create.isPending || update.isPending

  const [values, setValues] = useState<PotentialFormValues>(EMPTY_FORM)
  const [baseline, setBaseline] = useState<PotentialFormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const form = potential ? toForm(potential) : EMPTY_FORM
    setValues(form)
    setBaseline(form)
    setErrors({})
  }, [open, potential])

  function set<K extends keyof PotentialFormValues>(key: K, value: PotentialFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => {
      if (!(key in prev)) return prev
      const next = { ...prev }
      delete next[key as string]
      return next
    })
  }

  function toggleInstrument(id: string, checked: boolean) {
    setValues((prev) => ({
      ...prev,
      instrument_ids: checked ? [...prev.instrument_ids, id] : prev.instrument_ids.filter((item) => item !== id),
    }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validatePotentialForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      toast.error('Lengkapi data yang belum valid')
      return
    }

    if (potential) {
      const patch = diffPatch(result.data, baseline)
      if (Object.keys(patch).length === 0) {
        toast.info('Tidak ada perubahan untuk disimpan')
        return
      }
      update.mutate({ id: potential.id, body: patch }, { onSuccess: () => onOpenChange(false) })
      return
    }

    create.mutate(toPayload(result.data), { onSuccess: () => onOpenChange(false) })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Ubah Potensi Asesi' : 'Tambah Potensi Asesi'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Perbarui master potensi asesi beserta instrumen terkait.'
              : 'Lengkapi master potensi asesi beserta instrumen terkait.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Kode" htmlFor="code" required error={errors.code} hint="mis. pelatihan_telusur">
              <Input
                id="code"
                maxLength={50}
                value={values.code}
                onChange={(e) => set('code', e.target.value)}
                placeholder="pelatihan_telusur"
              />
            </Field>

            <Field label="Urutan" htmlFor="sort_order" error={errors.sort_order} hint="Opsional">
              <Input
                id="sort_order"
                inputMode="numeric"
                value={values.sort_order}
                onChange={(e) => set('sort_order', e.target.value)}
              />
            </Field>

            <Field label="Status" htmlFor="is_active" hint="Nonaktifkan untuk menyembunyikan dari form">
              <div className="flex h-10 items-center">
                <Checkbox
                  id="is_active"
                  label={values.is_active ? 'Aktif' : 'Nonaktif'}
                  checked={values.is_active}
                  onChange={(e) => set('is_active', e.target.checked)}
                />
              </div>
            </Field>
          </div>

          <Field label="Label" htmlFor="label" required error={errors.label}>
            <Input
              id="label"
              value={values.label}
              onChange={(e) => set('label', e.target.value)}
              placeholder="mis. Melalui pelatihan telusur"
            />
          </Field>

          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">Instrumen Asesmen (IA)</p>
            {errors.instrument_ids ? (
              <p className="text-xs font-medium text-rose-600">{errors.instrument_ids}</p>
            ) : null}

            {instruments.length === 0 ? (
              <p className="rounded-md border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">
                Belum ada master instrumen asesmen.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {instruments.map((instrument) => (
                  <Checkbox
                    key={instrument.id}
                    name={`instrument-${instrument.id}`}
                    label={`${instrument.code} — ${instrument.name}`}
                    checked={values.instrument_ids.includes(instrument.id)}
                    onChange={(e) => toggleInstrument(instrument.id, e.target.checked)}
                  />
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Batal
            </Button>
            <Button type="submit" disabled={pending} className="gap-2">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {pending ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
