import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { MODE_OPTIONS } from '../-helpers'
import type { TUK } from '../-types'

export type StepScheduleProps = {
  isOnline: boolean | null
  scheduledDate: string
  minDate: string
  tukId: string
  tuks: TUK[]
  tuksLoading: boolean
  errors: Record<string, string>
  onOnlineChange: (isOnline: boolean | null) => void
  onDateChange: (date: string) => void
  onTukChange: (tukId: string) => void
}

/** Step 4 — pilih jadwal asesmen (metode, tanggal, dan lokasi TUK). */
export function StepSchedule({
  isOnline,
  scheduledDate,
  minDate,
  tukId,
  tuks,
  tuksLoading,
  errors,
  onOnlineChange,
  onDateChange,
  onTukChange,
}: StepScheduleProps) {
  return (
    <div className="space-y-4">
      <Field label="Metode Pelaksanaan" htmlFor="assessment-mode" required error={errors.is_online}>
        <Select
          id="assessment-mode"
          value={isOnline === null ? '' : String(isOnline)}
          onChange={(event) => onOnlineChange(event.target.value === '' ? null : event.target.value === 'true')}
        >
          <option value="">— Pilih metode —</option>
          {MODE_OPTIONS.map((option) => (
            <option key={String(option.value)} value={String(option.value)}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label="Tempat Uji Kompetensi (TUK)"
        htmlFor="tuk"
        required
        error={errors.tuk_id}
        hint="Pilih TUK; untuk asesmen online, TUK menjadi lokasi asesor yang ditugaskan."
      >
        <Select id="tuk" value={tukId} disabled={tuksLoading} onChange={(event) => onTukChange(event.target.value)}>
          <option value="">{tuksLoading ? 'Memuat TUK...' : '— Pilih TUK —'}</option>
          {tuks.map((tuk) => (
            <option key={tuk.id} value={tuk.id}>{`${tuk.name} - ${tuk.province}`}</option>
          ))}
        </Select>
      </Field>

      <Field
        label="Tanggal yang Diajukan"
        htmlFor="scheduled-date"
        required
        error={errors.scheduled_date}
        hint="Pilih tanggal rencana pelaksanaan asesmen."
      >
        <Input
          id="scheduled-date"
          type="date"
          value={scheduledDate}
          min={minDate}
          onChange={(event) => onDateChange(event.target.value)}
        />
      </Field>
    </div>
  )
}
