import { useEffect, useRef, useState } from 'react'
import { Check, Save, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { Session } from '@/lib/auth/types'
import type { Assessment, AssessmentElement, PreAssessment } from '../../asesi/asesmen-mandiri/-types'
import { usePutCriteriaScores } from '../../asesi/asesmen-mandiri/-hooks'
import { QrPanel } from '../../asesi/permohonan/-components/qr-panel'
import { formatDate, textareaClass } from '../../asesi/permohonan/-helpers'
import { readAsesorVerifyToken } from '../-helpers'
import { useReviewAssessment, useSaveAsesorElementVerdicts, useVerifyAssessment } from '../-hooks'
import { useCriteriaScoresStore } from '../-stores/criteria-scores-store'
import { useElementVerdictsStore } from '../-stores/element-verdicts-store'

/**
 * Footer keputusan akhir asesor pada laman Penugasan Saya: Setuju atau Tolak
 * (wajib catatan). Setuju sekaligus membuat draft pra-asesmen (FR.AK.01) di
 * backend; jadwal zoom pra-asesmen diatur Admin LSP setelahnya. Keputusan hanya
 * bisa diambil setelah seluruh elemen kompetensi dinilai.
 */
export function AsesorReviewPanel({
  assessmentId,
  session,
  assessment,
  elements,
  scheduledDate,
  isOnline,
  tukName,
  preAssessment,
}: {
  assessmentId: string
  session: Session
  assessment: Assessment
  elements: AssessmentElement[]
  scheduledDate?: string | null
  isOnline?: boolean | null
  tukName?: string
  preAssessment?: PreAssessment | null
}) {
  const review = useReviewAssessment(assessmentId, session)
  const verifyAssessment = useVerifyAssessment(assessmentId, session)
  const putScores = usePutCriteriaScores(assessmentId, session)
  const saveVerdicts = useSaveAsesorElementVerdicts(assessmentId, session)
  const criteriaValues = useCriteriaScoresStore((state) => state.values)
  const criteriaDirty = useCriteriaScoresStore((state) => state.isDirty)
  const resetCriteriaScores = useCriteriaScoresStore((state) => state.reset)
  const verdictValues = useElementVerdictsStore((state) => state.values)
  const verdictDirty = useElementVerdictsStore((state) => state.isDirty)
  const resetVerdicts = useElementVerdictsStore((state) => state.reset)
  const initializedRef = useRef<string | null>(null)
  const [isRecommended, setIsRecommended] = useState<boolean | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [storedToken, setStoredToken] = useState('')

  // Pulihkan token QR tersimpan (server hanya menyimpan hash) agar QR tetap sama.
  useEffect(() => {
    setStoredToken(readAsesorVerifyToken(assessmentId) ?? '')
  }, [assessmentId])

  // Inisialisasi store penilaian (verdict elemen + skor KUK) dari nilai server
  // (sekali per asesmen).
  useEffect(() => {
    if (initializedRef.current === assessmentId) return
    if (elements.length === 0) return
    const serverVerdicts: Record<string, boolean> = {}
    const serverScores: Record<string, number> = {}
    for (const element of elements) {
      if (element.asesor_is_verified != null) {
        serverVerdicts[element.competency_unit_element_id] = element.asesor_is_verified
      }
      for (const criteria of element.criteria) {
        if (criteria.score != null) serverScores[criteria.id] = criteria.score
      }
    }
    resetVerdicts(serverVerdicts)
    resetCriteriaScores(serverScores)
    initializedRef.current = assessmentId
  }, [assessmentId, elements, resetVerdicts, resetCriteriaScores])

  const dirty = verdictDirty || criteriaDirty
  const saving = saveVerdicts.isPending || putScores.isPending

  // Kirim seluruh penilaian berjalan sekali (batch): verdict elemen + skor KUK.
  function saveAll() {
    if (verdictDirty) {
      const items = Object.entries(verdictValues).map(([competency_unit_element_id, is_verified]) => ({
        competency_unit_element_id,
        is_verified,
      }))
      if (items.length > 0) {
        saveVerdicts.mutate({ items }, { onSuccess: () => resetVerdicts(verdictValues) })
      }
    }
    if (criteriaDirty) {
      const items = Object.entries(criteriaValues).map(([competency_unit_criteria_id, score]) => ({
        competency_unit_criteria_id,
        score,
      }))
      if (items.length > 0) {
        putScores.mutate({ items }, { onSuccess: () => resetCriteriaScores(criteriaValues) })
      }
    }
  }

  // Sudah ditinjau: tampilkan hasil + QR persetujuan asesor (bila Setuju).
  if (assessment.status !== 'SUBMITTED') {
    const signed = assessment.status === 'APPROVED'
    const verifyToken = review.data?.verify_token || storedToken
    return (
      <Card>
        <CardHeader>
          <CardTitle>Keputusan Asesor</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-600">
          <p>
            Keputusan:{' '}
            <span className="font-medium">
              {assessment.is_recommended ? 'Disetujui' : 'Ditolak'}
            </span>
          </p>
          <ScheduleHighlight scheduledDate={scheduledDate} tukName={tukName} isOnline={isOnline} />
          {assessment.asesor_note ? <p>Catatan: {assessment.asesor_note}</p> : null}
          {signed ? (
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <p className="flex items-center gap-1.5 font-medium text-emerald-600">
                <Check className="h-4 w-4" />
                Sudah ditandatangani asesor.
              </p>
              {preAssessment?.zoom_link ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <p className="text-xs font-medium text-slate-500">Link Zoom</p>
                    <a
                      href={preAssessment.zoom_link}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 block break-all text-sm font-medium text-blue-600 hover:underline"
                    >
                      {preAssessment.zoom_link}
                    </a>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Tanggal Pra Asesmen</p>
                    <p className="mt-0.5 text-sm font-medium text-slate-900">
                      {formatDate(preAssessment.zoom_date)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Jam</p>
                    <p className="mt-0.5 text-sm font-medium text-slate-900">
                      {preAssessment.zoom_time || '—'}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Zoom pra-asesmen dijadwalkan oleh Admin LSP.</p>
              )}
            </div>
          ) : verifyToken ? (
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <p className="text-center text-sm text-slate-500">
                Scan QR berikut untuk menandatangani persetujuan APL-02.
              </p>
              <QrPanel
                token={verifyToken}
                onVerify={() => verifyAssessment.mutate(verifyToken)}
                verifying={verifyAssessment.isPending}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>
    )
  }

  // Verdict efektif: nilai di store (belum disimpan) menang atas nilai server.
  const verdictOf = (element: AssessmentElement) =>
    verdictValues[element.competency_unit_element_id] ?? element.asesor_is_verified ?? null
  const assessedCount = elements.filter((element) => verdictOf(element) !== null).length
  const allAssessed = elements.every((element) => verdictOf(element) !== null)

  async function submit() {
    if (isRecommended === null) {
      setError('Pilih keputusan terlebih dahulu.')
      return
    }
    if (!isRecommended && !note.trim()) {
      setError('Catatan wajib diisi bila menolak.')
      return
    }
    setError(null)
    // Pastikan penilaian terbaru (verdict elemen + skor KUK) tersimpan lebih dulu.
    try {
      if (verdictDirty && Object.keys(verdictValues).length > 0) {
        await saveVerdicts.mutateAsync({
          items: Object.entries(verdictValues).map(([competency_unit_element_id, is_verified]) => ({
            competency_unit_element_id,
            is_verified,
          })),
        })
        resetVerdicts(verdictValues)
      }
      if (criteriaDirty && Object.keys(criteriaValues).length > 0) {
        await putScores.mutateAsync({
          items: Object.entries(criteriaValues).map(([competency_unit_criteria_id, score]) => ({
            competency_unit_criteria_id,
            score,
          })),
        })
        resetCriteriaScores(criteriaValues)
      }
    } catch {
      return
    }
    review.mutate({
      is_recommended: isRecommended,
      note: !isRecommended ? note.trim() : undefined,
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Keputusan Asesor</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-slate-500">
          Setujui permohonan, atau tolak dengan catatan. Jadwal zoom pra-asesmen diatur Admin LSP.
        </p>

        <ScheduleHighlight scheduledDate={scheduledDate} tukName={tukName} isOnline={isOnline} />

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs text-slate-500">
            Tandai Sesuai/Tidak Sesuai tiap elemen dan beri nilai 1–5 tiap KUK, lalu simpan sekaligus.
          </p>
          <Button type="button" size="sm" className="gap-1.5" disabled={!dirty || saving} onClick={saveAll}>
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan penilaian'}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={isRecommended === true ? 'default' : 'outline'}
            className="gap-1.5"
            disabled={review.isPending || !allAssessed}
            onClick={() => setIsRecommended(true)}
          >
            <Check className="h-4 w-4" />
            Setuju
          </Button>
          <Button
            type="button"
            variant="outline"
            className={cn(
              'gap-1.5',
              isRecommended === false &&
                'border-rose-600 bg-rose-600 text-white hover:bg-rose-600/90',
            )}
            disabled={review.isPending || !allAssessed}
            onClick={() => setIsRecommended(false)}
          >
            <X className="h-4 w-4" />
            Tolak
          </Button>
        </div>

        {!allAssessed ? (
          <p className="text-xs text-amber-600">
            Nilai dulu seluruh elemen kompetensi ({assessedCount}/{elements.length}) sebelum mengambil
            keputusan.
          </p>
        ) : null}

        {isRecommended === false ? (
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-500">Catatan (wajib)</span>
            <textarea
              className={textareaClass}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Alasan penolakan..."
            />
          </label>
        ) : null}

        {error ? <p className="text-sm text-rose-600">{error}</p> : null}

        <div className="flex justify-end">
          <Button
            className="gap-1.5"
            disabled={isRecommended === null || review.isPending || saving || !allAssessed}
            onClick={() => void submit()}
          >
            {review.isPending ? 'Menyimpan...' : 'Simpan Keputusan'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

/** Kotak highlight jadwal asesmen, lokasi TUK, dan metode. */
function ScheduleHighlight({
  scheduledDate,
  tukName,
  isOnline,
}: {
  scheduledDate?: string | null
  tukName?: string
  isOnline?: boolean | null
}) {
  return (
    <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
      <div>
        <p className="text-xs font-medium text-slate-500">Jadwal Asesmen</p>
        <p className="mt-0.5 text-sm font-medium text-slate-900">{formatDate(scheduledDate)}</p>
      </div>
      <div>
        <p className="text-xs font-medium text-slate-500">Lokasi TUK</p>
        <p className="mt-0.5 text-sm font-medium text-slate-900">{tukName || '—'}</p>
      </div>
      <div>
        <p className="text-xs font-medium text-slate-500">Metode</p>
        <p className="mt-0.5 text-sm font-medium text-slate-900">
          {isOnline == null ? '—' : isOnline ? 'Online' : 'Offline'}
        </p>
      </div>
    </div>
  )
}
