import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Session } from '@/lib/auth/types'
import type { AssessmentCriterion } from '../../asesi/asesmen-mandiri/-types'
import { useAssessment } from '../../asesi/asesmen-mandiri/-hooks'
import { useCriteriaScoresStore } from '../-stores/criteria-scores-store'

const SCORES = [1, 2, 3, 4, 5]

/**
 * Kontrol penilaian asesor 1..5 untuk satu KUK. Mengubah nilai hanya menulis ke
 * store zustand (tanpa panggilan API); penyimpanan dilakukan sekali lewat
 * tombol "Simpan penilaian KUK". Terkunci setelah keputusan asesor diambil
 * (status asesmen bukan SUBMITTED).
 */
export function AsesorCriteriaScore({
  assessmentId,
  session,
  criterion,
}: {
  assessmentId: string
  session: Session
  criterion: AssessmentCriterion
}) {
  const score = useCriteriaScoresStore((state) => state.values[criterion.id] ?? criterion.score ?? null)
  const setScore = useCriteriaScoresStore((state) => state.setScore)
  const assessmentQuery = useAssessment(assessmentId, session)
  const locked = assessmentQuery.data != null && assessmentQuery.data.assessment.status !== 'SUBMITTED'

  return (
    <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Nilai asesor KUK">
      {SCORES.map((value) => (
        <Button
          key={value}
          type="button"
          size="icon"
          variant={score === value ? 'default' : 'outline'}
          className={cn('h-7 w-7 text-xs', score === value && 'disabled:opacity-100')}
          disabled={locked}
          aria-pressed={score === value}
          onClick={() => setScore(criterion.id, value)}
        >
          {value}
        </Button>
      ))}
    </div>
  )
}
