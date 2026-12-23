import type { Session } from '@/lib/auth/types'
import { PRA_ASESMEN_CAPABILITIES } from './capabilities'
import { PraAsesmenStepContent } from './steps'
import type { PraAsesmenRole } from './types'

export type UmpanBalikDetailProps = {
  /** Peran pemanggil (asesi) — menentukan kapabilitas form. */
  role: PraAsesmenRole
  applicationId: string
  session: Session | null
}

/** Detail Umpan Balik Asesi: form FR.AK.03 sebuah permohonan. */
export function UmpanBalikDetail({ role, applicationId, session }: UmpanBalikDetailProps) {
  return (
    <PraAsesmenStepContent
      stepKey="ak03"
      capabilities={PRA_ASESMEN_CAPABILITIES[role].ak03}
      applicationId={applicationId}
      session={session}
    />
  )
}
