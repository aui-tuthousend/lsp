import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Session } from '@/lib/auth/types'
import { useCreateInstrument, useUpdateInstrument } from '../-hooks'
import { parseSortOrder, validateInstrumentForm, type InstrumentFormValues } from '../-schemas'
import type { CreateInstrumentBody, Instrument, UpdateInstrumentBody } from '../-types'

const EMPTY_FORM: InstrumentFormValues = {
  code: '',
  name: '',
  sort_order: '0',
  is_active: true,
}

function toForm(instrument: Instrument): InstrumentFormValues {
  return {
    code: instrument.code,
    name: instrument.name,
    sort_order: String(instrument.sort_order),
    is_active: instrument.is_active,
  }
}

function toPayload(values: InstrumentFormValues): CreateInstrumentBody {
  return {
    code: values.code,
    name: values.name,
    sort_order: parseSortOrder(values.sort_order),
    is_active: values.is_active,
  }
}

/** Bandingkan dengan nilai awal; kirim hanya field yang berubah (partial update). */
function diffPatch(values: InstrumentFormValues, baseline: InstrumentFormValues): UpdateInstrumentBody {
  const next = toPayload(values)
  const prev = toPayload(baseline)
  const patch: Record<string, unknown> = {}
  if (next.code !== prev.code) patch.code = next.code
  if (next.name !== prev.name) patch.name = next.name
  if (next.sort_order !== prev.sort_order) patch.sort_order = next.sort_order
  if (next.is_active !== prev.is_active) patch.is_active = next.is_active
  return patch as UpdateInstrumentBody
}

export function InstrumentFormDialog({
  open,
  onOpenChange,
  instrument,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  instrument?: Instrument | null
  session: Session | null
}) {
  const isEdit = Boolean(instrument)
  const create = useCreateInstrument(session)
  const update = useUpdateInstrument(session)
  const pending = create.isPending || update.isPending

  const [values, setValues] = useState<InstrumentFormValues>(EMPTY_FORM)
  const [baseline, setBaseline] = useState<InstrumentFormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const form = instrument ? toForm(instrument) : EMPTY_FORM
    setValues(form)
    setBaseline(form)
    setErrors({})
  }, [open, instrument])

  function set<K extends keyof InstrumentFormValues>(key: K, value: InstrumentFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => {
      if (!(key in prev)) return prev
      const next = { ...prev }
      delete next[key as string]
      return next
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validateInstrumentForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      toast.error('Lengkapi data yang belum valid')
      return
    }

    if (instrument) {
      const patch = diffPatch(result.data, baseline)
      if (Object.keys(patch).length === 0) {
        toast.info('Tidak ada perubahan untuk disimpan')
        return
      }
      update.mutate({ id: instrument.id, body: patch }, { onSuccess: () => onOpenChange(false) })
      return
    }

    create.mutate(toPayload(result.data), { onSuccess: () => onOpenChange(false) })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Ubah Instrumen Asesmen' : 'Tambah Instrumen Asesmen'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Perbarui master instrumen asesmen (IA).'
              : 'Lengkapi master instrumen asesmen (IA) yang dipakai pada MAPA.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Kode" htmlFor="code" required error={errors.code} hint="mis. IA.01">
              <Input
                id="code"
                maxLength={20}
                value={values.code}
                onChange={(e) => set('code', e.target.value)}
                placeholder="IA.01"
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

          <Field label="Nama" htmlFor="name" required error={errors.name}>
            <Input
              id="name"
              value={values.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="mis. Ceklis Observasi"
            />
          </Field>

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
