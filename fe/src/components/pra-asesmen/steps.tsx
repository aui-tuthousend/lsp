import { Accessibility, ClipboardCheck, FileCheck2, Layers, MessageSquare, Scale } from 'lucide-react'
import type { PraAsesmenStep, PraAsesmenStepKey, StepCapabilities } from './types'
import { StepAK01 } from './steps/step-ak01'
import { StepAK02 } from './steps/step-ak02'
import { StepAK03 } from './steps/step-ak03'
import { StepAK04 } from './steps/step-ak04'
import { StepAK07 } from './steps/step-ak07'
import { StepMAPA } from './steps/step-mapa'

/** Urutan step pra-asesmen (mengikuti alur dokumen). */
export const PRA_ASESMEN_STEPS: readonly PraAsesmenStep[] = [
  { key: 'ak07', title: 'FR.AK.07', icon: Accessibility },
  { key: 'ak04', title: 'FR.AK.04', icon: Scale },
  { key: 'ak01', title: 'FR.AK.01', icon: ClipboardCheck },
  { key: 'mapa', title: 'MAPA.01–02', icon: Layers },
  { key: 'ak02', title: 'FR.AK.02', icon: FileCheck2 },
  { key: 'ak03', title: 'FR.AK.03', icon: MessageSquare },
]

export type PraAsesmenStepContentProps = {
  stepKey: PraAsesmenStepKey
  capabilities: StepCapabilities
}

/** Render komponen step sesuai kunci + kapabilitas role. */
export function PraAsesmenStepContent({ stepKey, capabilities }: PraAsesmenStepContentProps) {
  switch (stepKey) {
    case 'ak07':
      return <StepAK07 capabilities={capabilities} />
    case 'ak04':
      return <StepAK04 capabilities={capabilities} />
    case 'ak01':
      return <StepAK01 capabilities={capabilities} />
    case 'mapa':
      return <StepMAPA capabilities={capabilities} />
    case 'ak02':
      return <StepAK02 capabilities={capabilities} />
    case 'ak03':
      return <StepAK03 capabilities={capabilities} />
  }
}
