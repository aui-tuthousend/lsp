import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Session } from '@/lib/auth/types'
import { useCreateMUK, useUpdateMUK } from '../-hooks'
import { validateMUKForm, type MUKFormValues } from '../-schemas'
import type { CreateMUKBody, MUK, UpdateMUKBody } from '../-types'

const EMPTY_FORM: MUKFormValues = {
  code: '',
}

function toForm(muk: MUK): MUKFormValues {
  return {
    code: muk.code,
  }
}

function toPayload(values: MUKFormValues): CreateMUKBody {
  return {
    code: values.code,
  }
}

/** Bandingkan dengan nilai awal; kirim hanya field yang berubah (partial update). */
function diffPatch(values: MUKFormValues, baseline: MUKFormValues): UpdateMUKBody {
  const next = toPayload(values)
  const prev = toPayload(baseline)
  const patch: Record<string, unknown> = {}
  if (next.code !== prev.code) patch.code = next.code
  return patch as UpdateMUKBody
}

export function MUKFormDialog({
  open,
  onOpenChange,
  muk,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  muk?: MUK | null
  session: Session | null
}) {
  const isEdit = Boolean(muk)
  const create = useCreateMUK(session)
  const update = useUpdateMUK(session)
  const pending = create.isPending || update.isPending

  const [values, setValues] = useState<MUKFormValues>(EMPTY_FORM)
  const [baseline, setBaseline] = useState<MUKFormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const form = muk ? toForm(muk) : EMPTY_FORM
    setValues(form)
    setBaseline(form)
    setErrors({})
  }, [open, muk])

  function set<K extends keyof MUKFormValues>(key: K, value: MUKFormValues[K]) {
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
    const result = validateMUKForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      toast.error('Lengkapi data yang belum valid')
      return
    }

    if (muk) {
      const patch = diffPatch(result.data, baseline)
      if (Object.keys(patch).length === 0) {
        toast.info('Tidak ada perubahan untuk disimpan')
        return
      }
      update.mutate({ id: muk.id, body: patch }, { onSuccess: () => onOpenChange(false) })
      return
    }

    create.mutate(toPayload(result.data), { onSuccess: () => onOpenChange(false) })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Ubah MUK' : 'Tambah MUK'}</DialogTitle>
          <DialogDescription>
            {isEdit ? 'Perbarui master MUK (Materi Uji Kompetensi).' : 'Lengkapi master MUK (Materi Uji Kompetensi).'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <Field label="Kode" htmlFor="code" required error={errors.code} hint="mis. MUK-2024-01">
            <Input
              id="code"
              maxLength={50}
              value={values.code}
              onChange={(e) => set('code', e.target.value)}
              placeholder="MUK-2024-01"
            />
          </Field>

          <p className="text-xs text-slate-500">
            MUK baru dibuat nonaktif. Aktifkan lewat toggle pada daftar — hanya satu MUK yang boleh aktif.
          </p>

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
