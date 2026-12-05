import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Session } from '@/lib/auth/types'
import { useCreateMaster, useUpdateMaster } from '../-hooks'
import { parseSortOrder, validateMasterForm, type MasterFormValues, type MasterOptionFormValues } from '../-schemas'
import type { CreateMasterBody, MasterOptionBody, ReasonableAdjustment, UpdateMasterBody } from '../-types'

const EMPTY_FORM: MasterFormValues = {
  code: '',
  characteristic: '',
  sort_order: '0',
  is_active: true,
  options: [],
}

function toForm(master: ReasonableAdjustment): MasterFormValues {
  return {
    code: master.code,
    characteristic: master.characteristic,
    sort_order: String(master.sort_order),
    is_active: master.is_active,
    options: master.options.map((option) => ({
      id: option.id,
      option: option.option,
      sort_order: String(option.sort_order),
      is_active: option.is_active,
    })),
  }
}

/** Bentuk payload yang siap dikirim ke backend (id opsi dipertahankan bila ada). */
function toOptionBody(option: MasterOptionFormValues): MasterOptionBody {
  return {
    ...(option.id ? { id: option.id } : {}),
    option: option.option,
    sort_order: parseSortOrder(option.sort_order),
    is_active: option.is_active,
  }
}

function toPayload(values: MasterFormValues): CreateMasterBody {
  return {
    code: values.code,
    characteristic: values.characteristic,
    sort_order: parseSortOrder(values.sort_order),
    is_active: values.is_active,
    options: values.options.map(toOptionBody),
  }
}

/** Bandingkan dengan nilai awal; kirim hanya field yang berubah (partial update). */
function diffPatch(values: MasterFormValues, baseline: MasterFormValues): UpdateMasterBody {
  const next = toPayload(values)
  const prev = toPayload(baseline)
  const patch: Record<string, unknown> = {}
  if (next.code !== prev.code) patch.code = next.code
  if (next.characteristic !== prev.characteristic) patch.characteristic = next.characteristic
  if (next.sort_order !== prev.sort_order) patch.sort_order = next.sort_order
  if (next.is_active !== prev.is_active) patch.is_active = next.is_active
  if (JSON.stringify(next.options) !== JSON.stringify(prev.options)) patch.options = next.options
  return patch as UpdateMasterBody
}

export function MasterFormDialog({
  open,
  onOpenChange,
  master,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  master?: ReasonableAdjustment | null
  session: Session | null
}) {
  const isEdit = Boolean(master)
  const create = useCreateMaster(session)
  const update = useUpdateMaster(session)
  const pending = create.isPending || update.isPending

  const [values, setValues] = useState<MasterFormValues>(EMPTY_FORM)
  const [baseline, setBaseline] = useState<MasterFormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const form = master ? toForm(master) : EMPTY_FORM
    setValues(form)
    setBaseline(form)
    setErrors({})
  }, [open, master])

  function set<K extends keyof MasterFormValues>(key: K, value: MasterFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => {
      if (!(key in prev)) return prev
      const next = { ...prev }
      delete next[key as string]
      return next
    })
  }

  function setOption<K extends keyof MasterOptionFormValues>(index: number, key: K, value: MasterOptionFormValues[K]) {
    setValues((prev) => ({
      ...prev,
      options: prev.options.map((option, i) => (i === index ? { ...option, [key]: value } : option)),
    }))
  }

  function addOption() {
    setValues((prev) => ({
      ...prev,
      options: [...prev.options, { option: '', sort_order: String(prev.options.length), is_active: true }],
    }))
  }

  function removeOption(index: number) {
    setValues((prev) => ({ ...prev, options: prev.options.filter((_, i) => i !== index) }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validateMasterForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      toast.error('Lengkapi data yang belum valid')
      return
    }

    if (master) {
      const patch = diffPatch(result.data, baseline)
      if (Object.keys(patch).length === 0) {
        toast.info('Tidak ada perubahan untuk disimpan')
        return
      }
      update.mutate({ id: master.id, body: patch }, { onSuccess: () => onOpenChange(false) })
      return
    }

    create.mutate(toPayload(result.data), { onSuccess: () => onOpenChange(false) })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Ubah Penyesuaian Wajar' : 'Tambah Penyesuaian Wajar'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Perbarui baris master Bagian A FR.AK.07 beserta opsinya.'
              : 'Lengkapi baris master Bagian A FR.AK.07 beserta opsinya.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Kode" htmlFor="code" required error={errors.code} hint="mis. keterbatasan_bahasa">
              <Input
                id="code"
                maxLength={50}
                value={values.code}
                onChange={(e) => set('code', e.target.value)}
                placeholder="keterbatasan_bahasa"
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

          <Field label="Karakteristik" htmlFor="characteristic" required error={errors.characteristic}>
            <textarea
              id="characteristic"
              rows={2}
              value={values.characteristic}
              onChange={(e) => set('characteristic', e.target.value)}
              className="flex w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-300"
            />
          </Field>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-700">Opsi Penyesuaian</p>
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={addOption}>
                <Plus className="h-4 w-4" />
                Tambah Opsi
              </Button>
            </div>

            {errors.options ? <p className="text-xs font-medium text-rose-600">{errors.options}</p> : null}

            {values.options.length === 0 ? (
              <p className="rounded-md border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">
                Belum ada opsi. Tambahkan opsi checkbox untuk baris ini.
              </p>
            ) : (
              <ul className="space-y-2">
                {values.options.map((option, index) => (
                  <li key={option.id ?? `new-${index}`} className="flex items-start gap-2">
                    <Input
                      aria-label={`Opsi ${index + 1}`}
                      value={option.option}
                      onChange={(e) => setOption(index, 'option', e.target.value)}
                      placeholder="mis. Menggunakan ceklis observasi/demonstrasi"
                      className="flex-1"
                    />
                    <Input
                      aria-label={`Urutan opsi ${index + 1}`}
                      inputMode="numeric"
                      value={option.sort_order}
                      onChange={(e) => setOption(index, 'sort_order', e.target.value)}
                      className="w-20"
                    />
                    <div className="flex h-10 items-center px-1">
                      <Checkbox
                        aria-label={`Opsi ${index + 1} aktif`}
                        checked={option.is_active}
                        onChange={(e) => setOption(index, 'is_active', e.target.checked)}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus opsi ${index + 1}`}
                      className="mt-1 text-rose-600 hover:bg-rose-50"
                      onClick={() => removeOption(index)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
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
