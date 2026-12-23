import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { AddressFields } from '@/components/ui/address-fields'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { Session } from '@/lib/auth/types'
import { useAsesiProfileByUser, useUpdateAsesiProfile } from '../-hooks'
import {
  EDUCATION_OPTIONS,
  EMPTY_FORM,
  GENDER_OPTIONS,
  controlClass,
  diffPatch,
  toForm,
  validate,
  type ProfileFormValues,
} from '../-store'
import type { EducationLevel } from '../-types'
import { SupportingFiles } from './supporting-files'

/** Tab "Data Profil" — atribut dari tabel `asesi_profiles` (partial update). */
export function ProfileTab({ session }: { session: Session | null }) {
  const profileQuery = useAsesiProfileByUser(session?.id ?? '', session)
  const update = useUpdateAsesiProfile(session)

  const [values, setValues] = useState<ProfileFormValues>(EMPTY_FORM)
  const [baseline, setBaseline] = useState<ProfileFormValues>(EMPTY_FORM)
  const [filesUploading, setFilesUploading] = useState(false)
  const hydratedProfileId = useRef<string | null>(null)
  const today = new Date().toISOString().slice(0, 10)

  // Hidrasi form sekali per profil (id) agar penggantian berkas tidak
  // mengembalikan perubahan field yang belum disimpan.
  useEffect(() => {
    const profile = profileQuery.data
    if (!profile || hydratedProfileId.current === profile.id) return
    hydratedProfileId.current = profile.id
    const form = toForm(profile)
    setValues(form)
    setBaseline(form)
  }, [profileQuery.data])

  const patch = diffPatch(values, baseline)
  const isDirty = Object.keys(patch).length > 0

  function set<K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = validate(values)
    if (message) {
      toast.error(message)
      return
    }
    const id = profileQuery.data?.id
    if (!id) {
      toast.error('Profil belum tersedia')
      return
    }
    if (!isDirty) {
      toast.info('Tidak ada perubahan untuk disimpan')
      return
    }
    update.mutate({ id, body: patch }, { onSuccess: () => setBaseline(values) })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Data Profil Asesi</CardTitle>
        <p className="text-xs text-slate-500">Berasal dari tabel asesi_profiles.</p>
      </CardHeader>
      <CardContent>
        {profileQuery.isLoading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat profil...
          </div>
        ) : !profileQuery.data ? (
          <p className="py-6 text-sm text-slate-500">Profil asesi belum tersedia.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Nama Lengkap" htmlFor="full_name" required className="sm:col-span-2">
                <Input id="full_name" maxLength={255} value={values.full_name} onChange={(e) => set('full_name', e.target.value)} />
              </Field>

              <Field label="NIK" htmlFor="nik" required hint="16 digit sesuai KTP">
                <Input
                  id="nik"
                  inputMode="numeric"
                  maxLength={16}
                  value={values.nik}
                  onChange={(e) => set('nik', e.target.value.replace(/\D/g, ''))}
                />
              </Field>

              <Field label="Nomor HP" htmlFor="phone" required>
                <Input id="phone" inputMode="tel" maxLength={20} value={values.phone} onChange={(e) => set('phone', e.target.value)} />
              </Field>

              <Field label="Jenis Kelamin" required className="sm:col-span-2">
                <div className="grid grid-cols-2 gap-2">
                  {GENDER_OPTIONS.map((option) => (
                    <button
                      key={String(option.value)}
                      type="button"
                      onClick={() => set('is_male', option.value)}
                      className={cn(
                        'flex items-center justify-center rounded-lg border px-3 py-2.5 text-sm font-medium transition',
                        values.is_male === option.value
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </Field>

              <Field label="Tempat Lahir" htmlFor="birth_place" required>
                <Input id="birth_place" value={values.birth_place} onChange={(e) => set('birth_place', e.target.value)} />
              </Field>

              <Field label="Tanggal Lahir" htmlFor="birth_date" required>
                <Input id="birth_date" type="date" max={today} value={values.birth_date} onChange={(e) => set('birth_date', e.target.value)} />
              </Field>

              <Field label="Kewarganegaraan" htmlFor="nationality" required>
                <Input id="nationality" value={values.nationality} onChange={(e) => set('nationality', e.target.value)} />
              </Field>

              <Field label="Pekerjaan" htmlFor="occupation" required>
                <Input id="occupation" value={values.occupation} onChange={(e) => set('occupation', e.target.value)} />
              </Field>

              <Field label="Pendidikan Terakhir" htmlFor="education_level" required className="sm:col-span-2">
                <Select
                  id="education_level"
                  value={values.education_level}
                  onValueChange={(value) => set('education_level', String(value ?? '') as EducationLevel | '')}
                  items={[
                    { value: '', label: 'Pilih pendidikan' },
                    ...EDUCATION_OPTIONS.map((option) => ({ value: option.value, label: option.label })),
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Pilih pendidikan" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Pilih pendidikan</SelectItem>
                    {EDUCATION_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Alamat sesuai KTP" htmlFor="ktp_address" required className="sm:col-span-2">
                <textarea
                  id="ktp_address"
                  rows={3}
                  value={values.ktp_address}
                  onChange={(e) => set('ktp_address', e.target.value)}
                  className={cn(controlClass, 'h-auto resize-none py-2')}
                />
              </Field>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 sm:col-span-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-700">Domisili sama dengan KTP</p>
                  <p className="text-xs text-slate-500">Matikan bila alamat tinggal berbeda dari KTP.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={values.domicile_same_as_ktp}
                  onClick={() => set('domicile_same_as_ktp', !values.domicile_same_as_ktp)}
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
                    values.domicile_same_as_ktp ? 'bg-emerald-500' : 'bg-slate-300',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
                      values.domicile_same_as_ktp ? 'translate-x-5' : 'translate-x-0.5',
                    )}
                  />
                </button>
              </div>

              {!values.domicile_same_as_ktp ? (
                <Field label="Alamat Domisili" htmlFor="domicile_address" required className="sm:col-span-2">
                  <textarea
                    id="domicile_address"
                    rows={3}
                    value={values.domicile_address}
                    onChange={(e) => set('domicile_address', e.target.value)}
                    className={cn(controlClass, 'h-auto resize-none py-2')}
                  />
                </Field>
              ) : null}

              <AddressFields values={values} onChange={(key, value) => set(key, value)} lockRegion className="sm:col-span-2" />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={update.isPending || !isDirty || filesUploading} className="gap-2">
                {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {update.isPending ? 'Menyimpan...' : 'Simpan'}
              </Button>
            </div>
          </form>
        )}

        {profileQuery.data ? (
          <div className="mt-6 border-t border-slate-200 pt-5">
            <h3 className="text-sm font-semibold text-slate-700">Berkas Pendukung</h3>
            <p className="mb-3 text-xs text-slate-500">
              Pas foto (JPG/PNG) dan dokumen lain (PDF). Mengganti berkas akan menghapus berkas lama.
            </p>
            <SupportingFiles session={session} profile={profileQuery.data} onBusyChange={setFilesUploading} />
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
