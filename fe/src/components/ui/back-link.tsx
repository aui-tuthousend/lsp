import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Tautan "kembali" di atas laman detail, dibungkus kotak merah membulat. Gaya
 * dipusatkan di sini agar perubahan tampilan cukup dilakukan pada satu berkas.
 */
export function BackLink({ to, label, className }: { to: string; label: string; className?: string }) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md bg-rose-600 px-2.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-rose-700',
        className,
      )}
    >
      <ArrowLeft className="h-4 w-4" />
      {label}
    </Link>
  )
}
