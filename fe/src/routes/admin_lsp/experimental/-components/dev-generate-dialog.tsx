import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CheckCircle2, Loader2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Session } from '@/lib/auth/types'
import {
  useDevAsesi,
  useDevAsesorCandidates,
  useDevSchemas,
  useDevTukTypes,
  useDevTuks,
  useGenerateApplication,
} from '../-hooks'
import { PURPOSE_OPTIONS, TARGET_OPTIONS, type DevGenerateResult, type DevGenerateTarget } from '../-types'

type FormValues = {
  asesiId: string
  schemaId: string
  purpose: string
  tukTypeId: string
  tukId: string
  asesorId: string
  target: DevGenerateTarget
}

const EMPTY_FORM: FormValues = {
  asesiId: '',
  schemaId: '',
  purpose: 'SERTIFIKASI',
  tukTypeId: '',
  tukId: '',
  asesorId: '',
  target: 'asesor_assigned',
}

/**
 * Dialog generator permohonan (dev): membuat permohonan asesmen lengkap secara
 * otomatis. Skema, jenis TUK, TUK, asesi, dan asesor dipilih manual.
 */
export function DevGenerateDialog({
  open,
  onOpenChange,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: Session | null
}) {
  const asesi = useDevAsesi(session)
  const schemas = useDevSchemas(session)
  const tukTypes = useDevTukTypes(session)
  const tuks = useDevTuks(session)
  const generate = useGenerateApplication(session)

  const [values, setValues] = useState<FormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [result, setResult] = useState<DevGenerateResult | null>(null)

  const asesorCandidates = useDevAsesorCandidates(values.tukId, session)

  const asesiOptions = useMemo(() => asesi.data?.data ?? [], [asesi.data])
  const schemaOptions = useMemo(() => schemas.data?.data ?? [], [schemas.data])
  const tukTypeOptions = useMemo(() => tukTypes.data?.data ?? [], [tukTypes.data])
  const tukOptions = useMemo(() => tuks.data?.data ?? [], [tuks.data])
  const asesorOptions = useMemo(() => asesorCandidates.data?.data ?? [], [asesorCandidates.data])

  useEffect(() => {
    if (!open) return
    setValues(EMPTY_FORM)
    setErrors({})
    setResult(null)
  }, [open])

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((prev) => {
      const next = { ...prev, [key]: value }
      // Ganti TUK -> reset pilihan asesor (kandidat mengikuti TUK).
      if (key === 'tukId' && prev.tukId !== value) next.asesorId = ''
      return next
    })
    setErrors((prev) => {
      if (!(key in prev)) return prev
      const next = { ...prev }
      delete next[key as string]
      return next
    })
  }

  function reset() {
    setValues(EMPTY_FORM)
    setErrors({})
    setResult(null)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!values.asesiId) nextErrors.asesiId = 'Pilih asesi'
    if (!values.schemaId) nextErrors.schemaId = 'Pilih skema'
    if (!values.tukTypeId) nextErrors.tukTypeId = 'Pilih jenis TUK'
    if (!values.tukId) nextErrors.tukId = 'Pilih TUK'
    // Asesor hanya wajib untuk target pra-asesmen (asesor ditugaskan agar bisa
    // langsung mengisi pra-asesmen; draf pra-asesmen tidak dibuat otomatis).
    if (values.target === 'pra_asesmen' && !values.asesorId) nextErrors.asesorId = 'Pilih asesor'
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    generate.mutate(
      {
        asesi_id: values.asesiId,
        certification_schema_id: values.schemaId,
        purpose: values.purpose,
        tuk_type_id: values.tukTypeId,
        tuk_id: values.tukId,
        asesor_id: values.target === 'pra_asesmen' ? values.asesorId : '',
        target: values.target,
      },
      { onSuccess: (data) => setResult(data) },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Buat Permohonan Otomatis</DialogTitle>
          <DialogDescription>
            Membuat permohonan asesmen lengkap secara otomatis (development). QR diverifikasi otomatis dan
            dokumen diisi dummy.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <ResultPanel result={result} onReset={reset} onClose={() => onOpenChange(false)} />
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Field label="Asesi" htmlFor="dev-asesi" required error={errors.asesiId}>
              <Select
                id="dev-asesi"
                value={values.asesiId}
                onValueChange={(value) => set('asesiId', String(value ?? ''))}
                disabled={asesi.isLoading}
                items={[
                  { value: '', label: asesi.isLoading ? 'Memuat...' : '— Pilih asesi —' },
                  ...asesiOptions.map((option) => ({ value: option.id, label: `${option.name} (${option.email})` })),
                ]}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={asesi.isLoading ? 'Memuat...' : '— Pilih asesi —'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">{asesi.isLoading ? 'Memuat...' : '— Pilih asesi —'}</SelectItem>
                  {asesiOptions.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.name} ({option.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Skema Sertifikasi" htmlFor="dev-schema" required error={errors.schemaId}>
                <Select
                  id="dev-schema"
                  value={values.schemaId}
                  onValueChange={(value) => set('schemaId', String(value ?? ''))}
                  disabled={schemas.isLoading}
                  items={[
                    { value: '', label: schemas.isLoading ? 'Memuat...' : '— Pilih skema —' },
                    ...schemaOptions.map((option) => ({ value: option.id, label: option.name })),
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={schemas.isLoading ? 'Memuat...' : '— Pilih skema —'} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">{schemas.isLoading ? 'Memuat...' : '— Pilih skema —'}</SelectItem>
                    {schemaOptions.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Tujuan Asesmen" htmlFor="dev-purpose" required>
                <Select
                  id="dev-purpose"
                  value={values.purpose}
                  onValueChange={(value) => set('purpose', String(value ?? ''))}
                  items={PURPOSE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PURPOSE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Jenis TUK" htmlFor="dev-tuk-type" required error={errors.tukTypeId}>
                <Select
                  id="dev-tuk-type"
                  value={values.tukTypeId}
                  onValueChange={(value) => set('tukTypeId', String(value ?? ''))}
                  disabled={tukTypes.isLoading}
                  items={[
                    { value: '', label: tukTypes.isLoading ? 'Memuat...' : '— Pilih jenis TUK —' },
                    ...tukTypeOptions.map((option) => ({ value: option.id, label: option.label })),
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={tukTypes.isLoading ? 'Memuat...' : '— Pilih jenis TUK —'} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">{tukTypes.isLoading ? 'Memuat...' : '— Pilih jenis TUK —'}</SelectItem>
                    {tukTypeOptions.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="TUK (Tempat Uji)" htmlFor="dev-tuk" required error={errors.tukId}>
                <Select
                  id="dev-tuk"
                  value={values.tukId}
                  onValueChange={(value) => set('tukId', String(value ?? ''))}
                  disabled={tuks.isLoading}
                  items={[
                    { value: '', label: tuks.isLoading ? 'Memuat...' : '— Pilih TUK —' },
                    ...tukOptions.map((option) => ({ value: option.id, label: option.name })),
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={tuks.isLoading ? 'Memuat...' : '— Pilih TUK —'} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">{tuks.isLoading ? 'Memuat...' : '— Pilih TUK —'}</SelectItem>
                    {tukOptions.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            {values.target === 'pra_asesmen' && (
              <Field
                label="Asesor"
                htmlFor="dev-asesor"
                required
                error={errors.asesorId}
                hint={values.tukId ? 'Kandidat mengikuti TUK terpilih' : 'Pilih TUK lebih dulu'}
              >
                <Select
                  id="dev-asesor"
                  value={values.asesorId}
                  onValueChange={(value) => set('asesorId', String(value ?? ''))}
                  disabled={!values.tukId || asesorCandidates.isLoading}
                  items={[
                    {
                      value: '',
                      label: !values.tukId
                        ? '— Pilih TUK lebih dulu —'
                        : asesorCandidates.isLoading
                          ? 'Memuat...'
                          : asesorOptions.length === 0
                            ? 'Tidak ada kandidat untuk TUK ini'
                            : '— Pilih asesor —',
                    },
                    ...asesorOptions.map((option) => ({ value: option.id, label: `${option.name} (${option.email})` })),
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue
                      placeholder={
                        !values.tukId
                          ? '— Pilih TUK lebih dulu —'
                          : asesorCandidates.isLoading
                            ? 'Memuat...'
                            : asesorOptions.length === 0
                              ? 'Tidak ada kandidat untuk TUK ini'
                              : '— Pilih asesor —'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">
                      {!values.tukId
                        ? '— Pilih TUK lebih dulu —'
                        : asesorCandidates.isLoading
                          ? 'Memuat...'
                          : asesorOptions.length === 0
                            ? 'Tidak ada kandidat untuk TUK ini'
                            : '— Pilih asesor —'}
                    </SelectItem>
                    {asesorOptions.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.name} ({option.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            <Field
              label="Target Akhir"
              htmlFor="dev-target"
              required
              hint="Seberapa jauh alur permohonan dibuat otomatis"
            >
              <Select
                id="dev-target"
                value={values.target}
                onValueChange={(value) => set('target', value as DevGenerateTarget)}
                items={TARGET_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TARGET_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={generate.isPending}>
                Batal
              </Button>
              <Button type="submit" disabled={generate.isPending} className="gap-2">
                {generate.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {generate.isPending ? 'Membuat...' : 'Buat Permohonan'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ResultPanel({
  result,
  onReset,
  onClose,
}: {
  result: DevGenerateResult
  onReset: () => void
  onClose: () => void
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-medium">Permohonan berhasil dibuat</p>
          <p className="text-emerald-700">
            Permohonan <span className="font-mono">{result.code}</span> kini berstatus{' '}
            <span className="font-medium">{result.status}</span>.
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 p-3 text-sm sm:grid-cols-2">
        <Detail label="Kode" value={result.code} />
        <Detail label="Status" value={result.status} />
        <Detail label="ID Asesor" value={result.asesor_id ?? '—'} mono />
        <Detail label="Status Penugasan" value={result.assignment_status ?? '—'} />
        <Detail label="ID Permohonan" value={result.application_id} mono />
      </dl>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Tutup
        </Button>
        <Button type="button" onClick={onReset} className="gap-2">
          <Sparkles className="h-4 w-4" />
          Buat Lagi
        </Button>
      </DialogFooter>
    </div>
  )
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={mono ? 'font-mono text-xs text-slate-700' : 'text-slate-700'}>{value}</dd>
    </div>
  )
}
