import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Session } from '@/lib/auth/types'
import { useCreateTukType, useUpdateTukType } from '../-hooks'
import { validateTukTypeForm, type TukTypeFormValues } from '../-schemas'
import type { CreateTukTypeBody, TukType, UpdateTukTypeBody } from '../-types'

const EMPTY_FORM: TukTypeFormValues = {
  code: '',
  label: '',
  is_active: true,
}

function toForm(tukType: TukType): TukTypeFormValues {
  return {
    code: tukType.code,
    label: tukType.label,
    is_active: tukType.is_active,
  }
}

function toPayload(values: TukTypeFormValues): CreateTukTypeBody {
  return {
    code: values.code,
    label: values.label,
    is_active: values.is_active,
  }
}

/** Bandingkan dengan nilai awal; kirim hanya field yang berubah (partial update). */
function diffPatch(values: TukTypeFormValues, baseline: TukTypeFormValues): UpdateTukTypeBody {
  const next = toPayload(values)
  const prev = toPayload(baseline)
  const patch: Record<string, unknown> = {}
  if (next.code !== prev.code) patch.code = next.code
  if (next.label !== prev.label) patch.label = next.label
  if (next.is_active !== prev.is_active) patch.is_active = next.is_active
  return patch as UpdateTukTypeBody
}

export function TukTypeFormDialog({
  open,
  onOpenChange,
  tukType,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  tukType?: TukType | null
  session: Session | null
}) {
  const isEdit = Boolean(tukType)
  const create = useCreateTukType(session)
  const update = useUpdateTukType(session)
  const pending = create.isPending || update.isPending

  const [values, setValues] = useState<TukTypeFormValues>(EMPTY_FORM)
  const [baseline, setBaseline] = useState<TukTypeFormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const form = tukType ? toForm(tukType) : EMPTY_FORM
    setValues(form)
    setBaseline(form)
    setErrors({})
  }, [open, tukType])

  function set<K extends keyof TukTypeFormValues>(key: K, value: TukTypeFormValues[K]) {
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
    const result = validateTukTypeForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      toast.error('Lengkapi data yang belum valid')
      return
    }

    if (tukType) {
      const patch = diffPatch(result.data, baseline)
      if (Object.keys(patch).length === 0) {
        toast.info('Tidak ada perubahan untuk disimpan')
        return
      }
      update.mutate({ id: tukType.id, body: patch }, { onSuccess: () => onOpenChange(false) })
      return
    }

    create.mutate(toPayload(result.data), { onSuccess: () => onOpenChange(false) })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Ubah Jenis TUK' : 'Tambah Jenis TUK'}</DialogTitle>
          <DialogDescription>
            {isEdit ? 'Perbarui master jenis TUK.' : 'Lengkapi master jenis TUK (mis. Mandiri, Sewaktu, Tempat Kerja).'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Kode" htmlFor="code" required error={errors.code} hint="mis. MANDIRI">
              <Input
                id="code"
                maxLength={50}
                value={values.code}
                onChange={(e) => set('code', e.target.value)}
                placeholder="MANDIRI"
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
              placeholder="mis. Mandiri"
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
