import { Accessibility, ClipboardCheck, FileCheck2, Layers, MessageSquare, Scale } from 'lucide-react'
import type { Session } from '@/lib/auth/types'
import type { PraAsesmenStep, PraAsesmenStepKey, StepCapabilities } from './types'
import { StepAK01 } from './steps/step-ak01'
import { StepAK02 } from './steps/step-ak02'
import { StepAK03 } from './steps/step-ak03'
import { StepAK04 } from './steps/step-ak04'
import { StepAK07 } from './steps/step-ak07'
import { StepMAPA } from './steps/step-mapa'

/** Satu fase dokumen: judul tab + daftar step di dalamnya. */
export type PraAsesmenPhase = {
  key: 'pra-asesmen' | 'pelaksanaan'
  title: string
  steps: readonly PraAsesmenStep[]
}

/**
 * Fase dokumen (urut sesuai alur).
 * - `pra-asesmen`: perencanaan & persetujuan (AK.07, AK.04, AK.01, MAPA.01–02).
 * - `pelaksanaan`: pelaksanaan & pasca asesmen (AK.02 rekaman, AK.03 umpan balik).
 */
export const PRA_ASESMEN_PHASES: readonly PraAsesmenPhase[] = [
  {
    key: 'pra-asesmen',
    title: 'Pra-Asesmen',
    steps: [
      { key: 'ak07', title: 'FR.AK.07', icon: Accessibility },
      { key: 'ak04', title: 'FR.AK.04', icon: Scale },
      { key: 'ak01', title: 'FR.AK.01', icon: ClipboardCheck },
      { key: 'mapa', title: 'MAPA.01–02', icon: Layers },
    ],
  },
  {
    key: 'pelaksanaan',
    title: 'Pelaksanaan & Pasca Asesmen',
    steps: [
      { key: 'ak02', title: 'FR.AK.02', icon: FileCheck2 },
      { key: 'ak03', title: 'FR.AK.03', icon: MessageSquare },
    ],
  },
]

export type PraAsesmenStepContentProps = {
  stepKey: PraAsesmenStepKey
  capabilities: StepCapabilities
  applicationId: string
  session: Session | null
}

/** Render komponen step sesuai kunci + kapabilitas role. */
export function PraAsesmenStepContent({ stepKey, capabilities, applicationId, session }: PraAsesmenStepContentProps) {
  const common = { capabilities, applicationId, session }
  switch (stepKey) {
    case 'ak07':
      return <StepAK07 {...common} />
    case 'ak04':
      return <StepAK04 {...common} />
    case 'ak01':
      return <StepAK01 {...common} />
    case 'mapa':
      return <StepMAPA {...common} />
    case 'ak02':
      return <StepAK02 {...common} />
    case 'ak03':
      return <StepAK03 {...common} />
  }
}
