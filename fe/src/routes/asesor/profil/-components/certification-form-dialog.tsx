import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Session } from '@/lib/auth/types'
import { useCreateCertification, useUpdateCertification } from '../-hooks'
import type { AsesorCertification, CreateCertificationBody } from '../-types'

type CertificationFormValues = {
  name: string
  issuer: string
  number: string
  issued_at: string
  expired_at: string
}

const EMPTY_FORM: CertificationFormValues = { name: '', issuer: '', number: '', issued_at: '', expired_at: '' }

function toForm(cert: AsesorCertification | null): CertificationFormValues {
  return {
    name: cert?.name ?? '',
    issuer: cert?.issuer ?? '',
    number: cert?.number ?? '',
    issued_at: cert?.issued_at ?? '',
    expired_at: cert?.expired_at ?? '',
  }
}

/** Dialog tambah/ubah satu sertifikasi asesor. */
export function CertificationFormDialog({
  open,
  onOpenChange,
  userId,
  certification,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId: string
  certification?: AsesorCertification | null
  session: Session | null
}) {
  const isEdit = Boolean(certification)
  const create = useCreateCertification(session)
  const update = useUpdateCertification(session)
  const pending = create.isPending || update.isPending

  const [values, setValues] = useState<CertificationFormValues>(EMPTY_FORM)

  useEffect(() => {
    if (!open) return
    setValues(toForm(certification ?? null))
  }, [open, certification])

  function set<K extends keyof CertificationFormValues>(key: K, value: CertificationFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = values.name.trim()
    const issuer = values.issuer.trim()
    if (!name) {
      toast.error('Nama sertifikasi wajib diisi')
      return
    }
    if (!issuer) {
      toast.error('Lembaga penerbit wajib diisi')
      return
    }
    if (values.issued_at && values.expired_at && values.expired_at < values.issued_at) {
      toast.error('Tanggal kadaluarsa tidak boleh sebelum tanggal terbit')
      return
    }
    const body: CreateCertificationBody = {
      name,
      issuer,
      number: values.number.trim() || undefined,
      issued_at: values.issued_at || undefined,
      expired_at: values.expired_at || undefined,
    }
    if (certification) {
      update.mutate({ userId, certId: certification.id, body }, { onSuccess: () => onOpenChange(false) })
    } else {
      create.mutate({ userId, body }, { onSuccess: () => onOpenChange(false) })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Ubah Sertifikasi' : 'Tambah Sertifikasi'}</DialogTitle>
          <DialogDescription>Data sertifikasi/skema yang Anda miliki.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Nama Sertifikasi" htmlFor="name" required className="sm:col-span-2">
              <Input
                id="name"
                maxLength={255}
                value={values.name}
                onChange={(e) => set('name', e.target.value)}
                placeholder="mis. Skema Junior Web Developer"
              />
            </Field>

            <Field label="Lembaga Penerbit" htmlFor="issuer" required className="sm:col-span-2">
              <Input
                id="issuer"
                maxLength={255}
                value={values.issuer}
                onChange={(e) => set('issuer', e.target.value)}
                placeholder="mis. BNSP"
              />
            </Field>

            <Field label="Nomor Sertifikat" htmlFor="number" hint="Opsional" className="sm:col-span-2">
              <Input id="number" maxLength={120} value={values.number} onChange={(e) => set('number', e.target.value)} />
            </Field>

            <Field label="Tanggal Terbit" htmlFor="issued_at" hint="Opsional">
              <Input
                id="issued_at"
                type="date"
                value={values.issued_at}
                onChange={(e) => set('issued_at', e.target.value)}
              />
            </Field>

            <Field label="Tanggal Kadaluarsa" htmlFor="expired_at" hint="Opsional">
              <Input
                id="expired_at"
                type="date"
                value={values.expired_at}
                onChange={(e) => set('expired_at', e.target.value)}
              />
            </Field>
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
