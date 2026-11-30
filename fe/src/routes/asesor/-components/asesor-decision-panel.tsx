import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { Session } from '@/lib/auth/types'
import { formatDateTime, textareaClass } from '../../asesi/permohonan/-helpers'
import type { Application, AsesorAssignment } from '../../asesi/permohonan/-types'
import { AssignmentStatusBadge } from '../../manager/-components/assignment-status-badge'
import { useAcceptAssignment, useRejectAssignment } from '../-hooks'
import { useNavigate } from '@tanstack/react-router'

/**
 * Panel keputusan asesor: menerima penugasan, atau mengajukannya ke asesor lain
 * (tolak). Hanya tersedia selama penugasan masih PENDING.
 */
export function AsesorDecisionPanel({
  application,
  assignment,
  session,
}: {
  application: Application
  assignment: AsesorAssignment | null
  session: Session
}) {
  const navigate = useNavigate()
  const accept = useAcceptAssignment(application.id, session)
  const reject = useRejectAssignment(application.id, session)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [note, setNote] = useState('')

  if (!assignment) {
    return (
      <Card>
        <CardContent className="p-4 text-sm text-slate-500">
          Tidak ada penugasan aktif untuk permohonan ini.
        </CardContent>
      </Card>
    )
  }

  if (assignment.status !== 'PENDING') {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Keputusan Asesor</CardTitle>
          <AssignmentStatusBadge status={assignment.status} />
        </CardHeader>
        <CardContent className="text-sm text-slate-500">
          {assignment.status === 'ACCEPTED'
            ? 'Anda telah menerima penugasan ini.'
            : 'Penugasan ini sudah tidak aktif.'}
        </CardContent>
      </Card>
    )
  }

  const pending = accept.isPending || reject.isPending
  const assignmentId = assignment.id

  function submitAccept() {
    accept.mutate(assignmentId)
    void navigate({ to: `/asesor/assignments/${assignmentId}`, replace: true })
  }

  function submitReject() {
    reject.mutate(
      { assignmentId, note: note.trim() || undefined },
      {
        onSuccess: () => {
          setRejectOpen(false)
          setNote('')
        },
      },
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Keputusan Asesor</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <AssignmentStatusBadge status={assignment.status} />
          <span className="text-xs text-slate-400">Ditugaskan {formatDateTime(assignment.assigned_at)}</span>
        </div>
        <p className="text-sm text-slate-500">
          Tinjau data APL-01 &amp; APL-02. Terima penugasan, atau ajukan ke asesor lain bila berhalangan.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button className="gap-1.5" disabled={pending} onClick={submitAccept}>
            <Check className="h-4 w-4" />
            {accept.isPending ? 'Memproses...' : 'Terima'}
          </Button>
          <Button
            variant="outline"
            className="gap-1.5 text-rose-600 hover:bg-rose-50"
            disabled={pending}
            onClick={() => {
              setNote('')
              setRejectOpen(true)
            }}
          >
            <X className="h-4 w-4" />
            Ajukan ke asesor lain
          </Button>
        </div>
      </CardContent>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ajukan ke Asesor Lain</DialogTitle>
            <DialogDescription>
              Penugasan ini akan ditolak dan dikembalikan ke manager untuk dipilihkan asesor lain.
              Sertakan alasan bila perlu.
            </DialogDescription>
          </DialogHeader>
          <textarea
            className={textareaClass}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Alasan (opsional)"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Batal
            </Button>
            <Button
              className="gap-1.5 bg-rose-600 hover:bg-rose-700"
              disabled={reject.isPending}
              onClick={submitReject}
            >
              <X className="h-4 w-4" />
              {reject.isPending ? 'Memproses...' : 'Ajukan ke Asesor Lain'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
