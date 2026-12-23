import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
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
          onValueChange={(value) => onOnlineChange(value === '' ? null : value === 'true')}
          items={[
            { value: '', label: '— Pilih metode —' },
            ...MODE_OPTIONS.map((option) => ({ value: String(option.value), label: option.label })),
          ]}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="— Pilih metode —" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">— Pilih metode —</SelectItem>
            {MODE_OPTIONS.map((option) => (
              <SelectItem key={String(option.value)} value={String(option.value)}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field
        label="Tempat Uji Kompetensi (TUK)"
        htmlFor="tuk"
        required
        error={errors.tuk_id}
        hint="Pilih TUK; untuk asesmen online, TUK menjadi lokasi asesor yang ditugaskan."
      >
        <Select
          id="tuk"
          value={tukId}
          disabled={tuksLoading}
          onValueChange={(value) => onTukChange(String(value ?? ''))}
          items={[
            { value: '', label: tuksLoading ? 'Memuat TUK...' : '— Pilih TUK —' },
            ...tuks.map((tuk) => ({ value: tuk.id, label: `${tuk.name} - ${tuk.province}` })),
          ]}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder={tuksLoading ? 'Memuat TUK...' : '— Pilih TUK —'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">{tuksLoading ? 'Memuat TUK...' : '— Pilih TUK —'}</SelectItem>
            {tuks.map((tuk) => (
              <SelectItem key={tuk.id} value={tuk.id}>{`${tuk.name} - ${tuk.province}`}</SelectItem>
            ))}
          </SelectContent>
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
