import { Field } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PURPOSE_OPTIONS } from '../-helpers'
import type { AssessmentPurpose, CertificationSchema, TukType } from '../-types'

export type StepCertificationProps = {
  schemas: CertificationSchema[]
  loading: boolean
  schemaId: string
  purpose: AssessmentPurpose | ''
  tukTypes: TukType[]
  tukTypesLoading: boolean
  tukTypeId: string
  errors: Record<string, string>
  onSchemaChange: (id: string) => void
  onPurposeChange: (purpose: AssessmentPurpose | '') => void
  onTukTypeChange: (id: string) => void
}

/** Step 2 — pilih skema sertifikasi + tujuan asesmen + jenis TUK. */
export function StepCertification({
  schemas,
  loading,
  schemaId,
  purpose,
  tukTypes,
  tukTypesLoading,
  tukTypeId,
  errors,
  onSchemaChange,
  onPurposeChange,
  onTukTypeChange,
}: StepCertificationProps) {
  return (
    <div className="space-y-4">
      <Field label="Skema Sertifikasi" htmlFor="certification-schema" required error={errors.schema_id}>
        <Select
          id="certification-schema"
          value={schemaId}
          disabled={loading}
          onValueChange={(value) => onSchemaChange(String(value ?? ''))}
          items={[
            { value: '', label: loading ? 'Memuat skema...' : '— Pilih skema —' },
            ...schemas.map((schema) => ({ value: schema.id, label: schema.name })),
          ]}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder={loading ? 'Memuat skema...' : '— Pilih skema —'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">{loading ? 'Memuat skema...' : '— Pilih skema —'}</SelectItem>
            {schemas.map((schema) => (
              <SelectItem key={schema.id} value={schema.id}>
                {schema.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field label="Tujuan Asesmen" htmlFor="assessment-purpose" required error={errors.purpose}>
        <Select
          id="assessment-purpose"
          value={purpose}
          onValueChange={(value) => onPurposeChange(String(value ?? '') as AssessmentPurpose | '')}
          items={[
            { value: '', label: '— Pilih tujuan —' },
            ...PURPOSE_OPTIONS.map((option) => ({ value: option.value, label: option.label })),
          ]}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="— Pilih tujuan —" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">— Pilih tujuan —</SelectItem>
            {PURPOSE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field label="Jenis TUK" htmlFor="tuk-type" required error={errors.tuk_type_id}>
        <Select
          id="tuk-type"
          value={tukTypeId}
          disabled={tukTypesLoading}
          onValueChange={(value) => onTukTypeChange(String(value ?? ''))}
          items={[
            { value: '', label: tukTypesLoading ? 'Memuat jenis TUK...' : '— Pilih jenis TUK —' },
            ...tukTypes.map((tukType) => ({ value: tukType.id, label: tukType.label })),
          ]}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder={tukTypesLoading ? 'Memuat jenis TUK...' : '— Pilih jenis TUK —'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">{tukTypesLoading ? 'Memuat jenis TUK...' : '— Pilih jenis TUK —'}</SelectItem>
            {tukTypes.map((tukType) => (
              <SelectItem key={tukType.id} value={tukType.id}>
                {tukType.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  )
}
