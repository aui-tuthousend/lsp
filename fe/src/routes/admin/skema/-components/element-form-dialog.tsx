import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Session } from '@/lib/auth/types'
import { useUpdateElement } from '../-hooks'
import { validateElementForm, type ElementFormValues } from '../-schemas'
import type { CompetencyUnitElement, UpdateElementBody } from '../-types'

function toForm(element: CompetencyUnitElement): ElementFormValues {
  return { title: element.title ?? '' }
}

/** Bandingkan dengan nilai awal; kirim hanya field yang berubah (partial update). */
function diffPatch(values: ElementFormValues, baseline: ElementFormValues): UpdateElementBody {
  const patch: UpdateElementBody = {}
  if (values.title !== baseline.title) patch.title = values.title
  return patch
}

/** Dialog ubah elemen (penambahan elemen dilakukan lewat input cepat inline). */
export function ElementFormDialog({
  open,
  onOpenChange,
  schemaId,
  element,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  schemaId: string
  element: CompetencyUnitElement
  session: Session | null
}) {
  const update = useUpdateElement(schemaId, session)
  const pending = update.isPending

  const [values, setValues] = useState<ElementFormValues>(() => toForm(element))
  const [baseline, setBaseline] = useState<ElementFormValues>(() => toForm(element))
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const form = toForm(element)
    setValues(form)
    setBaseline(form)
    setErrors({})
  }, [open, element])

  function set<K extends keyof ElementFormValues>(key: K, value: ElementFormValues[K]) {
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
    const result = validateElementForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      toast.error('Lengkapi data yang belum valid')
      return
    }

    const patch = diffPatch(result.data, baseline)
    if (Object.keys(patch).length === 0) {
      toast.info('Tidak ada perubahan untuk disimpan')
      return
    }
    update.mutate({ id: element.id, body: patch }, { onSuccess: () => onOpenChange(false) })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ubah Elemen</DialogTitle>
          <DialogDescription>Perbarui elemen unit kompetensi.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <Field label="Judul Elemen" htmlFor="title" error={errors.title} hint="Opsional">
            <Input id="title" maxLength={255} value={values.title} onChange={(e) => set('title', e.target.value)} />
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
