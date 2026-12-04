import { useEffect, useState } from 'react'
import { CheckCircle2, Info, XCircle } from 'lucide-react'
import type { Session } from '@/lib/auth/types'
import { FORM_STATUS_LABELS } from '@/lib/pra-asesmen'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Field } from '@/components/ui/field'
import { usePraAssessmentDetail, useValidatePraAssessment } from '../../../asesi/pra-asesmen/-hooks'

export type ValidatorDecisionPanelProps = {
  applicationId: string
  session: Session | null
}

function formatDateTime(value?: string): string {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('id-ID')
}

/**
 * Panel keputusan akhir validator atas pengisian pra-asesmen (asesi & asesor).
 * Aktif hanya saat status ACCEPTED (kedua pihak selesai tanda tangan); setelah
 * diputuskan, status menjadi VALIDATED atau REJECTED beserta catatan.
 */
export function ValidatorDecisionPanel({ applicationId, session }: ValidatorDecisionPanelProps) {
  const { data, isLoading, isError } = usePraAssessmentDetail(applicationId, session)
  const validate = useValidatePraAssessment(applicationId, session)
  const [note, setNote] = useState('')
  const [decision, setDecision] = useState<boolean | null>(null)

  useEffect(() => {
    setNote(data?.validation_note ?? '')
  }, [data?.validation_note])

  const status = data?.status
  const canDecide = status === 'ACCEPTED'
  const decided = status === 'VALIDATED' || status === 'REJECTED'

  function confirmDecision() {
    if (decision === null) return
    validate.mutate({ valid: decision, note }, { onSuccess: () => setDecision(null) })
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Keputusan Validator</h2>
          <p className="text-sm text-slate-500">
            Tinjau seluruh dokumen pra-asesmen, lalu tetapkan apakah data valid atau tidak.
          </p>
        </div>

        {isLoading ? <p className="text-sm text-slate-500">Memuat status validasi...</p> : null}
        {isError ? <p className="text-sm text-rose-600">Gagal memuat status validasi.</p> : null}

        {decided ? (
          <div
            className={
              status === 'VALIDATED'
                ? 'flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700'
                : 'flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700'
            }
          >
            {status === 'VALIDATED' ? <CheckCircle2 className="mt-0.5 h-4 w-4" /> : <XCircle className="mt-0.5 h-4 w-4" />}
            <div className="space-y-0.5">
              <p className="font-medium">{FORM_STATUS_LABELS[status!]}</p>
              {data?.validated_at ? <p className="text-xs opacity-80">Divalidasi: {formatDateTime(data.validated_at)}</p> : null}
              {data?.validation_note ? <p className="text-xs opacity-80">Catatan: {data.validation_note}</p> : null}
            </div>
          </div>
        ) : null}

        {status === 'DRAFT' ? (
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-700">
            <Info className="mt-0.5 h-4 w-4" />
            <p>Belum siap divalidasi — menunggu kedua pihak (asesor & asesi) menyelesaikan tanda tangan.</p>
          </div>
        ) : null}

        {canDecide ? (
          <>
            <Field label="Catatan (opsional)" htmlFor="validator-note">
              <textarea
                id="validator-note"
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Catatan hasil validasi..."
                className="flex min-h-[80px] w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-300"
              />
            </Field>

            {validate.isError ? <p className="text-sm text-rose-600">Gagal menyimpan keputusan. Coba lagi.</p> : null}

            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                className="gap-1.5"
                disabled={validate.isPending}
                onClick={() => setDecision(true)}
              >
                <CheckCircle2 className="h-4 w-4" />
                Valid
              </Button>
              <Button
                type="button"
                variant="outline"
                className="gap-1.5 text-rose-600"
                disabled={validate.isPending}
                onClick={() => setDecision(false)}
              >
                <XCircle className="h-4 w-4" />
                Tidak Valid
              </Button>
            </div>
          </>
        ) : null}

        <ConfirmDialog
          open={decision !== null}
          onOpenChange={(open) => {
            if (!open && !validate.isPending) setDecision(null)
          }}
          title={decision ? 'Tandai pra-asesmen valid?' : 'Tandai pra-asesmen tidak valid?'}
          description={
            decision
              ? 'Pra-asesmen akan ditandai VALID. Pastikan seluruh dokumen sudah sesuai.'
              : 'Pra-asesmen akan ditandai TIDAK VALID dan dikembalikan untuk perbaikan.'
          }
          confirmLabel={decision ? 'Valid' : 'Tidak Valid'}
          destructive={decision === false}
          pending={validate.isPending}
          onConfirm={confirmDecision}
        />
      </CardContent>
    </Card>
  )
}
