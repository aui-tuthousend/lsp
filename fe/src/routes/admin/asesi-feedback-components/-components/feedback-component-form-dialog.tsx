import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Session } from '@/lib/auth/types'
import { useCreateFeedbackComponent, useUpdateFeedbackComponent } from '../-hooks'
import { parseSortOrder, validateFeedbackComponentForm, type FeedbackComponentFormValues } from '../-schemas'
import type { CreateFeedbackComponentBody, FeedbackComponent, UpdateFeedbackComponentBody } from '../-types'

const EMPTY_FORM: FeedbackComponentFormValues = {
  code: '',
  component: '',
  sort_order: '0',
  is_active: true,
}

function toForm(component: FeedbackComponent): FeedbackComponentFormValues {
  return {
    code: component.code,
    component: component.component,
    sort_order: String(component.sort_order),
    is_active: component.is_active,
  }
}

function toPayload(values: FeedbackComponentFormValues): CreateFeedbackComponentBody {
  return {
    code: values.code,
    component: values.component,
    sort_order: parseSortOrder(values.sort_order),
    is_active: values.is_active,
  }
}

/** Bandingkan dengan nilai awal; kirim hanya field yang berubah (partial update). */
function diffPatch(values: FeedbackComponentFormValues, baseline: FeedbackComponentFormValues): UpdateFeedbackComponentBody {
  const next = toPayload(values)
  const prev = toPayload(baseline)
  const patch: Record<string, unknown> = {}
  if (next.code !== prev.code) patch.code = next.code
  if (next.component !== prev.component) patch.component = next.component
  if (next.sort_order !== prev.sort_order) patch.sort_order = next.sort_order
  if (next.is_active !== prev.is_active) patch.is_active = next.is_active
  return patch as UpdateFeedbackComponentBody
}

export function FeedbackComponentFormDialog({
  open,
  onOpenChange,
  component,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  component?: FeedbackComponent | null
  session: Session | null
}) {
  const isEdit = Boolean(component)
  const create = useCreateFeedbackComponent(session)
  const update = useUpdateFeedbackComponent(session)
  const pending = create.isPending || update.isPending

  const [values, setValues] = useState<FeedbackComponentFormValues>(EMPTY_FORM)
  const [baseline, setBaseline] = useState<FeedbackComponentFormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const form = component ? toForm(component) : EMPTY_FORM
    setValues(form)
    setBaseline(form)
    setErrors({})
  }, [open, component])

  function set<K extends keyof FeedbackComponentFormValues>(key: K, value: FeedbackComponentFormValues[K]) {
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
    const result = validateFeedbackComponentForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      toast.error('Lengkapi data yang belum valid')
      return
    }

    if (component) {
      const patch = diffPatch(result.data, baseline)
      if (Object.keys(patch).length === 0) {
        toast.info('Tidak ada perubahan untuk disimpan')
        return
      }
      update.mutate({ id: component.id, body: patch }, { onSuccess: () => onOpenChange(false) })
      return
    }

    create.mutate(toPayload(result.data), { onSuccess: () => onOpenChange(false) })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Ubah Komponen Umpan Balik' : 'Tambah Komponen Umpan Balik'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Perbarui master komponen umpan balik asesi (FR.AK.03).'
              : 'Lengkapi master komponen umpan balik asesi (FR.AK.03).'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Kode" htmlFor="code" required error={errors.code} hint="mis. penjelasan_proses">
              <Input
                id="code"
                maxLength={50}
                value={values.code}
                onChange={(e) => set('code', e.target.value)}
                placeholder="penjelasan_proses"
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

          <Field label="Pernyataan Komponen" htmlFor="component" required error={errors.component}>
            <Input
              id="component"
              value={values.component}
              onChange={(e) => set('component', e.target.value)}
              placeholder="mis. Penjelasan tentang proses asesmen"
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
