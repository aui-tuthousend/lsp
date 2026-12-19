import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CheckCircle2, Loader2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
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
                onChange={(e) => set('asesiId', e.target.value)}
                disabled={asesi.isLoading}
              >
                <option value="">{asesi.isLoading ? 'Memuat...' : '— Pilih asesi —'}</option>
                {asesiOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} ({option.email})
                  </option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Skema Sertifikasi" htmlFor="dev-schema" required error={errors.schemaId}>
                <Select
                  id="dev-schema"
                  value={values.schemaId}
                  onChange={(e) => set('schemaId', e.target.value)}
                  disabled={schemas.isLoading}
                >
                  <option value="">{schemas.isLoading ? 'Memuat...' : '— Pilih skema —'}</option>
                  {schemaOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Tujuan Asesmen" htmlFor="dev-purpose" required>
                <Select id="dev-purpose" value={values.purpose} onChange={(e) => set('purpose', e.target.value)}>
                  {PURPOSE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Jenis TUK" htmlFor="dev-tuk-type" required error={errors.tukTypeId}>
                <Select
                  id="dev-tuk-type"
                  value={values.tukTypeId}
                  onChange={(e) => set('tukTypeId', e.target.value)}
                  disabled={tukTypes.isLoading}
                >
                  <option value="">{tukTypes.isLoading ? 'Memuat...' : '— Pilih jenis TUK —'}</option>
                  {tukTypeOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="TUK (Tempat Uji)" htmlFor="dev-tuk" required error={errors.tukId}>
                <Select
                  id="dev-tuk"
                  value={values.tukId}
                  onChange={(e) => set('tukId', e.target.value)}
                  disabled={tuks.isLoading}
                >
                  <option value="">{tuks.isLoading ? 'Memuat...' : '— Pilih TUK —'}</option>
                  {tukOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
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
                  onChange={(e) => set('asesorId', e.target.value)}
                  disabled={!values.tukId || asesorCandidates.isLoading}
                >
                  <option value="">
                    {!values.tukId
                      ? '— Pilih TUK lebih dulu —'
                      : asesorCandidates.isLoading
                        ? 'Memuat...'
                        : asesorOptions.length === 0
                          ? 'Tidak ada kandidat untuk TUK ini'
                          : '— Pilih asesor —'}
                  </option>
                  {asesorOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name} ({option.email})
                    </option>
                  ))}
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
                onChange={(e) => set('target', e.target.value as DevGenerateTarget)}
              >
                {TARGET_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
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
