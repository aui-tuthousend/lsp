import { FORM_STATUS_LABELS, type FormStatus } from '@/lib/pra-asesmen'
import { cn } from '@/lib/utils'

/** Badge status formulir (draf/menunggu validasi/tervalidasi/ditolak). */
export function FormStatusBadge({ status, label }: { status: FormStatus; label?: string }) {
  const className =
    status === 'VALIDATED'
      ? 'bg-emerald-50 text-emerald-700'
      : status === 'ACCEPTED'
        ? 'bg-sky-50 text-sky-700'
        : status === 'REJECTED'
          ? 'bg-rose-50 text-rose-700'
          : 'bg-amber-50 text-amber-700'
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', className)}>
      {label ?? FORM_STATUS_LABELS[status]}
    </span>
  )
}
