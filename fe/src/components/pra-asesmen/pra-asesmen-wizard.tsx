import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Stepper } from '@/components/ui/stepper'
import type { PraAsesmenStep } from './types'

export type PraAsesmenWizardProps = {
  steps: readonly PraAsesmenStep[]
  activeIndex: number
  onNavigate: (index: number) => void
  /** Panel aksi khas role (mis. scan QR / keputusan), ditampilkan di bawah step. */
  panel?: ReactNode
  /** Konten step yang sedang aktif. */
  children: ReactNode
}

/** Shell wizard pra-asesmen: stepper + konten step aktif + navigasi. */
export function PraAsesmenWizard({ steps, activeIndex, onNavigate, panel, children }: PraAsesmenWizardProps) {
  const lastIndex = steps.length - 1

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="overflow-x-auto p-4 sm:p-6">
          <Stepper steps={steps} current={activeIndex} />
        </CardContent>
      </Card>

      {children}

      {panel}

      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          className="gap-1.5"
          disabled={activeIndex === 0}
          onClick={() => onNavigate(Math.max(0, activeIndex - 1))}
        >
          <ChevronLeft className="h-4 w-4" />
          Sebelumnya
        </Button>
        <Button
          type="button"
          className="gap-1.5"
          disabled={activeIndex === lastIndex}
          onClick={() => onNavigate(Math.min(lastIndex, activeIndex + 1))}
        >
          Selanjutnya
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
