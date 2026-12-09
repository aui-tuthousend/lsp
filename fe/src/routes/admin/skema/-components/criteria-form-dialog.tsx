import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import type { Session } from '@/lib/auth/types'
import { useUpdateCriteria } from '../-hooks'
import { validateCriteriaForm, type CriteriaFormValues } from '../-schemas'
import type { CompetencyUnitCriteria, UpdateCriteriaBody } from '../-types'

function toForm(criteria: CompetencyUnitCriteria): CriteriaFormValues {
  return { content: criteria.content }
}

/** Bandingkan dengan nilai awal; kirim hanya field yang berubah (partial update). */
function diffPatch(values: CriteriaFormValues, baseline: CriteriaFormValues): UpdateCriteriaBody {
  const patch: UpdateCriteriaBody = {}
  if (values.content !== baseline.content) patch.content = values.content
  return patch
}

/** Dialog ubah KUK (penambahan KUK dilakukan lewat input cepat inline). */
export function CriteriaFormDialog({
  open,
  onOpenChange,
  schemaId,
  criteria,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  schemaId: string
  criteria: CompetencyUnitCriteria
  session: Session | null
}) {
  const update = useUpdateCriteria(schemaId, session)
  const pending = update.isPending

  const [values, setValues] = useState<CriteriaFormValues>(() => toForm(criteria))
  const [baseline, setBaseline] = useState<CriteriaFormValues>(() => toForm(criteria))
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const form = toForm(criteria)
    setValues(form)
    setBaseline(form)
    setErrors({})
  }, [open, criteria])

  function set<K extends keyof CriteriaFormValues>(key: K, value: CriteriaFormValues[K]) {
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
    const result = validateCriteriaForm(values)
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
    update.mutate({ id: criteria.id, body: patch }, { onSuccess: () => onOpenChange(false) })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ubah KUK</DialogTitle>
          <DialogDescription>Perbarui kriteria unjuk kerja (KUK).</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <Field label="Isi KUK" htmlFor="content" required error={errors.content}>
            <textarea
              id="content"
              rows={3}
              value={values.content}
              onChange={(e) => set('content', e.target.value)}
              className="flex w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-300"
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
