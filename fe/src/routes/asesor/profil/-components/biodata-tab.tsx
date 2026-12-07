import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { AddressFields, type AddressFieldKey, type AddressValues } from '@/components/ui/address-fields'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Session } from '@/lib/auth/types'
import { useAsesorProfileByUser, useUpdateAsesorProfile } from '../-hooks'
import type { AsesorProfile, UpdateAsesorProfileBody } from '../-types'
import { SignatureSection } from './signature-section'

type BiodataValues = {
  province: string
  city: string
  daily_assignment_limit: number
}

function toForm(profile: AsesorProfile): BiodataValues {
  return {
    province: profile.province ?? '',
    city: profile.city ?? '',
    daily_assignment_limit: profile.daily_assignment_limit ?? 0,
  }
}

/** Bandingkan dengan nilai awal; kirim hanya field yang berubah (partial update). */
function diffPatch(values: BiodataValues, baseline: BiodataValues): UpdateAsesorProfileBody {
  const patch: UpdateAsesorProfileBody = {}
  if (values.province !== baseline.province) patch.province = values.province
  if (values.city !== baseline.city) patch.city = values.city
  if (values.daily_assignment_limit !== baseline.daily_assignment_limit) {
    patch.daily_assignment_limit = values.daily_assignment_limit
  }
  return patch
}

/** Tab "Biodata" — domisili & batas penugasan harian + tanda tangan digital. */
export function BiodataTab({ session }: { session: Session | null }) {
  const userId = session?.id ?? ''
  const profileQuery = useAsesorProfileByUser(userId, session)
  const update = useUpdateAsesorProfile(session)

  const [values, setValues] = useState<BiodataValues>({ province: '', city: '', daily_assignment_limit: 0 })
  const [baseline, setBaseline] = useState<BiodataValues>({ province: '', city: '', daily_assignment_limit: 0 })
  // Kode pos hanya pemicu autofill wilayah; tidak disimpan di asesor_profiles.
  const [postalCode, setPostalCode] = useState('')
  const hydratedId = useRef<string | null>(null)

  // Hidrasi form sekali per profil (user_id) agar penggantian ttd tidak
  // mengembalikan perubahan field yang belum disimpan.
  useEffect(() => {
    const profile = profileQuery.data
    if (!profile || hydratedId.current === profile.user_id) return
    hydratedId.current = profile.user_id
    const form = toForm(profile)
    setValues(form)
    setBaseline(form)
    setPostalCode('')
  }, [profileQuery.data])

  const patch = diffPatch(values, baseline)
  const isDirty = Object.keys(patch).length > 0

  const addressValues: AddressValues = {
    postal_code: postalCode,
    province: values.province,
    city: values.city,
    district: '',
  }

  function set<K extends keyof BiodataValues>(key: K, value: BiodataValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  function handleAddressChange(key: AddressFieldKey, value: string) {
    if (key === 'province') set('province', value)
    else if (key === 'city') set('city', value)
    else if (key === 'postal_code') setPostalCode(value)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!userId) return
    if (values.daily_assignment_limit < 0) {
      toast.error('Batas penugasan harian minimal 0')
      return
    }
    if (!isDirty) {
      toast.info('Tidak ada perubahan untuk disimpan')
      return
    }
    update.mutate({ userId, body: patch }, { onSuccess: () => setBaseline(values) })
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Biodata</CardTitle>
          <p className="text-xs text-slate-500">Berasal dari tabel asesor_profiles.</p>
        </CardHeader>
        <CardContent>
          {profileQuery.isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat profil...
            </div>
          ) : !profileQuery.data ? (
            <p className="py-6 text-sm text-slate-500">Profil asesor belum tersedia.</p>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <AddressFields
                values={addressValues}
                onChange={handleAddressChange}
                fields={['postal_code', 'province', 'city']}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  label="Batas Penugasan Harian"
                  htmlFor="daily_assignment_limit"
                  hint="0 = tanpa batas"
                  className="sm:col-span-2"
                >
                  <Input
                    id="daily_assignment_limit"
                    type="number"
                    min={0}
                    value={values.daily_assignment_limit}
                    onChange={(e) => set('daily_assignment_limit', Number(e.target.value))}
                  />
                </Field>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={update.isPending || !isDirty} className="gap-2">
                  {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {update.isPending ? 'Menyimpan...' : 'Simpan'}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <SignatureSection session={session} profile={profileQuery.data} />
    </div>
  )
}
