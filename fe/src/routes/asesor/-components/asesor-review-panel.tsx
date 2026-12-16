import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { Session } from '@/lib/auth/types'
import type { Assessment, AssessmentUnit, PreAssessment } from '../../asesi/asesmen-mandiri/-types'
import { QrPanel } from '../../asesi/permohonan/-components/qr-panel'
import { formatDate, textareaClass } from '../../asesi/permohonan/-helpers'
import { readAsesorVerifyToken } from '../-helpers'
import { useReviewAssessment, useUpdateZoom, useVerifyAssessment } from '../-hooks'

/**
 * Footer keputusan akhir asesor pada laman Penugasan Saya: Setuju (wajib link
 * zoom + tanggal asesmen dapat diubah) atau Tolak (wajib catatan). Setuju
 * sekaligus membuat draft pra-asesmen (FR.AK.01) di backend. Keputusan hanya
 * bisa diambil setelah seluruh unit kompetensi dinilai.
 */
export function AsesorReviewPanel({
  assessmentId,
  session,
  assessment,
  units,
  scheduledDate,
  isOnline,
  tukName,
  preAssessment,
}: {
  assessmentId: string
  session: Session
  assessment: Assessment
  units: AssessmentUnit[]
  scheduledDate?: string | null
  isOnline?: boolean | null
  tukName?: string
  preAssessment?: PreAssessment | null
}) {
  const review = useReviewAssessment(assessmentId, session)
  const updateZoom = useUpdateZoom(assessmentId, session)
  const verifyAssessment = useVerifyAssessment(assessmentId, session)
  const [isRecommended, setIsRecommended] = useState<boolean | null>(null)
  const [zoomLink, setZoomLink] = useState('')
  const [zoomDate, setZoomDate] = useState(scheduledDate ?? '')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [storedToken, setStoredToken] = useState('')
  const [zoomDraft, setZoomDraft] = useState('')

  // Pulihkan token QR tersimpan (server hanya menyimpan hash) agar QR tetap sama.
  useEffect(() => {
    setStoredToken(readAsesorVerifyToken(assessmentId) ?? '')
  }, [assessmentId])

  // Pra-asesmen bisa termuat belakangan; sinkronkan draf link zoom darinya.
  useEffect(() => {
    setZoomDraft(preAssessment?.zoom_link ?? '')
  }, [preAssessment?.zoom_link])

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
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium text-slate-500">Link Zoom</span>
                  <Input
                    value={zoomDraft}
                    onChange={(event) => setZoomDraft(event.target.value)}
                    placeholder="https://zoom.us/j/..."
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-medium text-slate-500">Tanggal Pra Asesmen</span>
                  <Input
                    value={formatDate(preAssessment?.zoom_date)}
                    readOnly
                    className="bg-slate-50 text-slate-500"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <Button
                  className="gap-1.5"
                  disabled={
                    updateZoom.isPending ||
                    !zoomDraft.trim() ||
                    zoomDraft.trim() === (preAssessment?.zoom_link ?? '')
                  }
                  onClick={() => updateZoom.mutate(zoomDraft.trim())}
                >
                  {updateZoom.isPending ? 'Menyimpan...' : 'Simpan Link Zoom'}
                </Button>
              </div>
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

  const assessedCount = units.filter((unit) => unit.asesor_is_verified !== null).length
  const allAssessed = units.every((unit) => unit.asesor_is_verified !== null)

  function submit() {
    if (isRecommended === null) {
      setError('Pilih keputusan terlebih dahulu.')
      return
    }
    if (isRecommended && !zoomLink.trim()) {
      setError('Link zoom wajib diisi bila menyetujui.')
      return
    }
    if (!isRecommended && !note.trim()) {
      setError('Catatan wajib diisi bila menolak.')
      return
    }
    setError(null)
    review.mutate({
      is_recommended: isRecommended,
      zoom_link: isRecommended ? zoomLink.trim() : undefined,
      zoom_date: isRecommended ? zoomDate || undefined : undefined,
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
          Setujui permohonan beserta jadwal zoom, atau tolak dengan catatan.
        </p>

        <ScheduleHighlight scheduledDate={scheduledDate} tukName={tukName} isOnline={isOnline} />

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
            Nilai dulu seluruh unit kompetensi ({assessedCount}/{units.length}) sebelum mengambil
            keputusan.
          </p>
        ) : null}

        {isRecommended === true ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-500">Link Zoom (wajib)</span>
              <Input
                value={zoomLink}
                onChange={(event) => setZoomLink(event.target.value)}
                placeholder="https://zoom.us/j/..."
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-500">Tanggal Pra Asesmen</span>
              <Input type="date" value={zoomDate} onChange={(event) => setZoomDate(event.target.value)} />
            </label>
          </div>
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
            disabled={isRecommended === null || review.isPending || !allAssessed}
            onClick={submit}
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
