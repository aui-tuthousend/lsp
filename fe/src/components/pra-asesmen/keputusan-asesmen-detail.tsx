import type { Session } from '@/lib/auth/types'
import { PRA_ASESMEN_CAPABILITIES } from './capabilities'
import { PraAsesmenStepContent } from './steps'
import type { PraAsesmenRole } from './types'

export type KeputusanAsesmenDetailProps = {
  /** Peran pemanggil (asesi/asesor) — menentukan kapabilitas form. */
  role: PraAsesmenRole
  applicationId: string
  session: Session | null
}

/** Detail Keputusan Asesmen: form rekaman asesmen (FR.AK.02) sebuah permohonan. */
export function KeputusanAsesmenDetail({ role, applicationId, session }: KeputusanAsesmenDetailProps) {
  return (
    <PraAsesmenStepContent
      stepKey="ak02"
      capabilities={PRA_ASESMEN_CAPABILITIES[role].ak02}
      applicationId={applicationId}
      session={session}
    />
  )
}
