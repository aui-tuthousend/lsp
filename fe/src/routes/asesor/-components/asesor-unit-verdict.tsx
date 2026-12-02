import { Check, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Session } from '@/lib/auth/types'
import type { AssessmentUnit } from '../../asesi/asesmen-mandiri/-types'
import { useAssessment } from '../../asesi/asesmen-mandiri/-hooks'
import { useSaveAsesorVerdicts } from '../-hooks'

/** Label status penilaian asesor untuk satu unit. */
function verdictLabel(verdict: boolean | null): string {
  if (verdict === null) return 'Belum dinilai'
  return verdict ? 'Sesuai' : 'Tidak Sesuai'
}

/**
 * Penilaian asesor per unit kompetensi: menandai apakah jawaban mandiri asesi
 * sesuai dengan dokumen/bukti yang dicantumkan. Nilai tersimpan langsung
 * (auto-save) saat tombol Sesuai / Tidak Sesuai diklik. Terkunci setelah
 * keputusan asesor diambil (status asesmen bukan SUBMITTED).
 */
export function AsesorUnitVerdict({
  assessmentId,
  session,
  unit,
}: {
  assessmentId: string
  session: Session
  unit: AssessmentUnit
}) {
  const assessmentQuery = useAssessment(assessmentId, session)
  const save = useSaveAsesorVerdicts(assessmentId, session)
  const locked = assessmentQuery.data != null && assessmentQuery.data.assessment.status !== 'SUBMITTED'
  const disabled = save.isPending || locked
  const verdict = unit.asesor_is_verified ?? null
  // Nilai yang sedang disimpan (untuk indikator spinner pada tombol yang diklik).
  const pendingValue = save.isPending ? (save.variables?.items[0]?.is_verified ?? null) : null

  function setVerdict(value: boolean) {
    save.mutate({ items: [{ competency_unit_id: unit.competency_unit_id, is_verified: value }] })
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-medium text-slate-500">
        Penilaian asesor: {verdictLabel(verdict)}
      </span>
      <div className="flex gap-1.5">
        <Button
          type="button"
          size="sm"
          variant={verdict === true ? 'default' : 'outline'}
          className={cn('h-8 gap-1', verdict === true && 'disabled:opacity-100')}
          disabled={disabled || verdict === true}
          onClick={() => setVerdict(true)}
        >
          {pendingValue === true ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Check className="h-3.5 w-3.5" />
          )}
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
          disabled={disabled || verdict === false}
          onClick={() => setVerdict(false)}
        >
          {pendingValue === false ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <X className="h-3.5 w-3.5" />
          )}
          Tidak Sesuai
        </Button>
      </div>
    </div>
  )
}
