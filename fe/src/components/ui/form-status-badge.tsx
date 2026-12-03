import { FORM_STATUS_LABELS, type FormStatus } from '@/lib/pra-asesmen'
import { cn } from '@/lib/utils'

/** Badge status formulir FR.AK.01 (draf/disetujui/ditolak). */
export function FormStatusBadge({ status }: { status: FormStatus }) {
  const className =
    status === 'ACCEPTED'
      ? 'bg-emerald-50 text-emerald-700'
      : status === 'REJECTED'
        ? 'bg-rose-50 text-rose-700'
        : 'bg-amber-50 text-amber-700'
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', className)}>{FORM_STATUS_LABELS[status]}</span>
  )
}
