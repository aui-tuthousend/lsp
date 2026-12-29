import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Session } from '@/lib/auth/types'
import type { AssessmentElement } from '../../asesi/asesmen-mandiri/-types'
import { useAssessment } from '../../asesi/asesmen-mandiri/-hooks'
import { useElementVerdictsStore } from '../-stores/element-verdicts-store'

/** Label status penilaian asesor untuk satu elemen. */
function verdictLabel(verdict: boolean | null): string {
  if (verdict === null) return 'Belum dinilai'
  return verdict ? 'Sesuai' : 'Tidak Sesuai'
}

/**
 * Penilaian asesor per elemen kompetensi: menandai apakah jawaban mandiri asesi
 * sesuai dengan bukti yang relevan. Setiap klik hanya menulis ke store (tanpa
 * panggilan API); nilai dikirim sekaligus lewat tombol "Simpan penilaian" pada
 * panel keputusan. Terkunci setelah keputusan asesor diambil (status bukan
 * SUBMITTED).
 */
export function AsesorElementVerdict({
  assessmentId,
  session,
  element,
}: {
  assessmentId: string
  session: Session
  element: AssessmentElement
}) {
  const assessmentQuery = useAssessment(assessmentId, session)
  const setVerdict = useElementVerdictsStore((state) => state.setVerdict)
  const storedVerdict = useElementVerdictsStore((state) => state.values[element.competency_unit_element_id])
  const locked = assessmentQuery.data != null && assessmentQuery.data.assessment.status !== 'SUBMITTED'
  const verdict = storedVerdict ?? element.asesor_is_verified ?? null

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-medium text-slate-500">Penilaian asesor: {verdictLabel(verdict)}</span>
      <div className="flex gap-1.5">
        <Button
          type="button"
          size="sm"
          variant={verdict === true ? 'default' : 'outline'}
          className={cn('h-8 gap-1', verdict === true && 'disabled:opacity-100')}
          disabled={locked || verdict === true}
          onClick={() => setVerdict(element.competency_unit_element_id, true)}
        >
          <Check className="h-3.5 w-3.5" />
          Sesuai
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={cn(
            'h-8 gap-1',
            verdict === false &&
              'border-rose-600 bg-rose-600 text-white hover:bg-rose-600/90 disabled:opacity-100',
          )}
          disabled={locked || verdict === false}
          onClick={() => setVerdict(element.competency_unit_element_id, false)}
        >
          <X className="h-3.5 w-3.5" />
          Tidak Sesuai
        </Button>
      </div>
    </div>
  )
}
