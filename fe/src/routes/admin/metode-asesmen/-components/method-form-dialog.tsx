import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Session } from '@/lib/auth/types'
import { useCreateMethod, useInstruments, useUpdateMethod } from '../-hooks'
import { validateMethodForm, type MethodFormValues } from '../-schemas'
import type { AssessmentMethod, CreateMethodBody, UpdateMethodBody } from '../-types'

const EMPTY_FORM: MethodFormValues = {
  code: '',
  name: '',
  is_active: true,
  instrument_ids: [],
}

function toForm(method: AssessmentMethod): MethodFormValues {
  return {
    code: method.code,
    name: method.name,
    is_active: method.is_active,
    instrument_ids: [...method.instrument_ids],
  }
}

function toPayload(values: MethodFormValues): CreateMethodBody {
  return {
    code: values.code,
    name: values.name,
    is_active: values.is_active,
    instrument_ids: values.instrument_ids,
  }
}

/** Bandingkan dengan nilai awal; kirim hanya field yang berubah (partial update). */
function diffPatch(values: MethodFormValues, baseline: MethodFormValues): UpdateMethodBody {
  const next = toPayload(values)
  const prev = toPayload(baseline)
  const patch: Record<string, unknown> = {}
  if (next.code !== prev.code) patch.code = next.code
  if (next.name !== prev.name) patch.name = next.name
  if (next.is_active !== prev.is_active) patch.is_active = next.is_active
  if (JSON.stringify([...next.instrument_ids].sort()) !== JSON.stringify([...prev.instrument_ids].sort())) {
    patch.instrument_ids = next.instrument_ids
  }
  return patch as UpdateMethodBody
}

export function MethodFormDialog({
  open,
  onOpenChange,
  method,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  method?: AssessmentMethod | null
  session: Session | null
}) {
  const isEdit = Boolean(method)
  const create = useCreateMethod(session)
  const update = useUpdateMethod(session)
  const { data: instrumentsData } = useInstruments(session)
  const instruments = instrumentsData?.data ?? []
  const pending = create.isPending || update.isPending

  const [values, setValues] = useState<MethodFormValues>(EMPTY_FORM)
  const [baseline, setBaseline] = useState<MethodFormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const form = method ? toForm(method) : EMPTY_FORM
    setValues(form)
    setBaseline(form)
    setErrors({})
  }, [open, method])

  function set<K extends keyof MethodFormValues>(key: K, value: MethodFormValues[K]) {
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
    const result = validateMethodForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      toast.error('Lengkapi data yang belum valid')
      return
    }

    if (method) {
      const patch = diffPatch(result.data, baseline)
      if (Object.keys(patch).length === 0) {
        toast.info('Tidak ada perubahan untuk disimpan')
        return
      }
      update.mutate({ id: method.id, body: patch }, { onSuccess: () => onOpenChange(false) })
      return
    }

    create.mutate(toPayload(result.data), { onSuccess: () => onOpenChange(false) })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Ubah Metode Asesmen' : 'Tambah Metode Asesmen'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Perbarui master metode asesmen beserta instrumen terkait.'
              : 'Lengkapi master metode asesmen beserta instrumen terkait.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Kode" htmlFor="code" required error={errors.code} hint="mis. OBSERVASI_DEMONSTRASI">
              <Input
                id="code"
                maxLength={50}
                value={values.code}
                onChange={(e) => set('code', e.target.value)}
                placeholder="OBSERVASI_DEMONSTRASI"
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
              placeholder="mis. Observasi/Demonstrasi"
            />
          </Field>

          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">Instrumen Asesmen (IA)</p>
            <p className="text-xs text-slate-500">
              Instrumen yang terkait dengan metode ini. Pada MAPA.01, instrumen dipilih dari daftar ini.
            </p>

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
