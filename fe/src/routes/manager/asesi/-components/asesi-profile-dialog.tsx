import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EDUCATION_OPTIONS, GENDER_OPTIONS } from '@/routes/asesi/profil/-store'
import type { Session } from '@/lib/auth/types'
import { formatDate } from '../../../asesi/permohonan/-helpers'
import { useAsesiOccupation } from '../-hooks'
import type { AsesiOccupation, AsesiProfile } from '../-types'

/** Satu pasangan label–nilai read-only. */
function Info({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{value || '—'}</dd>
    </div>
  )
}

/** Tab Biodata — atribut dari tabel `asesi_profiles`. */
function BiodataTab({ profile }: { profile: AsesiProfile }) {
  const gender = GENDER_OPTIONS.find((option) => option.value === profile.is_male)?.label ?? ''
  const education =
    EDUCATION_OPTIONS.find((option) => option.value === profile.education_level)?.label ?? profile.education_level
  const domicile = profile.domicile_same_as_ktp ? profile.ktp_address : profile.domicile_address ?? ''
  const region = [profile.village, profile.district, profile.city, profile.province, profile.postal_code]
    .filter(Boolean)
    .join(', ')

  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      <Info label="Nama Lengkap" value={profile.full_name} />
      <Info label="NIK" value={profile.nik} />
      <Info label="Nomor HP" value={profile.phone} />
      <Info label="Jenis Kelamin" value={gender} />
      <Info label="Tempat Lahir" value={profile.birth_place} />
      <Info label="Tanggal Lahir" value={profile.birth_date ? formatDate(profile.birth_date) : ''} />
      <Info label="Kewarganegaraan" value={profile.nationality} />
      <Info label="Pendidikan Terakhir" value={education} />
      <Info label="Pekerjaan" value={profile.occupation} />
      <Info label="Alamat sesuai KTP" value={profile.ktp_address} />
      {!profile.domicile_same_as_ktp ? <Info label="Alamat Domisili" value={profile.domicile_address} /> : null}
      <Info label="Wilayah" value={region} />
    </dl>
  )
}

/** Tab Pekerjaan — atribut dari tabel `asesi_occupations`. */
function OccupationTab({
  occupation,
  isLoading,
  isError,
}: {
  occupation: AsesiOccupation | null
  isLoading: boolean
  isError: boolean
}) {
  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat data pekerjaan...
      </div>
    )
  }
  if (isError) {
    return <p className="py-6 text-sm text-rose-600">Gagal memuat data pekerjaan.</p>
  }
  if (!occupation) {
    return <p className="py-6 text-sm text-slate-400">Belum ada data pekerjaan.</p>
  }

  const region = [occupation.district, occupation.city, occupation.province, occupation.postal_code]
    .filter(Boolean)
    .join(', ')

  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      <Info label="Nama Perusahaan" value={occupation.company_name} />
      <Info label="Jabatan" value={occupation.position} />
      <Info label="Lama Bekerja (bulan)" value={occupation.tenure_months != null ? String(occupation.tenure_months) : ''} />
      <Info label="Jumlah Bawahan" value={occupation.subordinates_count != null ? String(occupation.subordinates_count) : ''} />
      <Info label="Alamat" value={occupation.address} />
      <Info label="Wilayah" value={region} />
      <Info label="Email Kantor" value={occupation.office_email} />
      <Info label="Telepon Kantor" value={occupation.office_phone} />
    </dl>
  )
}

/**
 * Dialog profil asesi (read-only), dipisah dua tab: Biodata (asesi_profiles) dan
 * Pekerjaan (asesi_occupations, dimuat saat dibuka).
 */
export function AsesiProfileDialog({
  open,
  onOpenChange,
  asesi,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  asesi: AsesiProfile | null
  session: Session | null
}) {
  const occupation = useAsesiOccupation(asesi?.user_id, session)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Profil Asesi</DialogTitle>
          <DialogDescription>{asesi?.full_name ?? 'Asesi'}</DialogDescription>
        </DialogHeader>
        {asesi ? (
          <Tabs defaultValue="biodata">
            <TabsList>
              <TabsTrigger value="biodata">Biodata</TabsTrigger>
              <TabsTrigger value="occupation">Pekerjaan</TabsTrigger>
            </TabsList>
            <TabsContent value="biodata" className="max-h-[60vh] overflow-y-auto">
              <BiodataTab profile={asesi} />
            </TabsContent>
            <TabsContent value="occupation" className="max-h-[60vh] overflow-y-auto">
              <OccupationTab
                occupation={occupation.data ?? null}
                isLoading={occupation.isLoading}
                isError={occupation.isError}
              />
            </TabsContent>
          </Tabs>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
