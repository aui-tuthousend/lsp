import { XCircle } from 'lucide-react'

export type RevisionNoticeProps = {
  /** Catatan validator saat menolak (opsional). */
  note?: string
  /** Waktu keputusan "tidak valid". */
  validatedAt?: string
}

function formatDateTime(value?: string): string {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('id-ID')
}

/**
 * Banner peringatan saat pra-asesmen ditolak validator: asesor cukup menyesuaikan
 * FR.AK.07 (potensi asesi) & FR.MAPA.01 (instrumen), lalu mengajukan &
 * menandatangani ulang keduanya. Asesi tidak perlu menandatangani ulang.
 */
export function RevisionNotice({ note, validatedAt }: RevisionNoticeProps) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
      <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="space-y-0.5">
        <p className="font-medium">Pra-asesmen ditolak — perlu revisi</p>
        <p className="text-xs opacity-80">
          Sesuaikan FR.AK.07 (potensi asesi) &amp; FR.MAPA.01 (instrumen), lalu ajukan &amp; tanda tangani ulang
          keduanya. Asesi tidak perlu menandatangani ulang.
        </p>
        {validatedAt ? <p className="text-xs opacity-80">Ditolak: {formatDateTime(validatedAt)}</p> : null}
        {note ? <p className="text-xs opacity-80">Catatan validator: {note}</p> : null}
      </div>
    </div>
  )
}
