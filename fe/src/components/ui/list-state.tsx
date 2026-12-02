import type { ReactNode } from 'react'
import { Inbox, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type ListStateProps = {
  /** Query sedang memuat. */
  isLoading: boolean
  /** Query gagal. */
  isError: boolean
  /** Data kosong (dievaluasi hanya saat tidak memuat/gagal). */
  isEmpty: boolean
  loadingText?: string
  errorText?: string
  /** Teks untuk kondisi kosong bawaan. */
  emptyText?: string
  /** Tampilan kosong kustom; bila diisi, menimpa ikon + teks bawaan. */
  empty?: ReactNode
  /** Kelas padding blok memuat/gagal/kosong (default `py-6`). */
  className?: string
  children: ReactNode
}

/**
 * Pembungkus keadaan daftar: memuat → gagal → kosong → data. Menghindari rantai
 * ternary berlapis yang sebelumnya terduplikasi di banyak halaman daftar.
 */
export function ListState({
  isLoading,
  isError,
  isEmpty,
  loadingText = 'Memuat data...',
  errorText = 'Gagal memuat data.',
  emptyText = 'Belum ada data.',
  empty,
  className = 'py-6',
  children,
}: ListStateProps) {
  if (isLoading) {
    return (
      <div className={cn('flex items-center gap-2 text-sm text-slate-500', className)}>
        <Loader2 className="h-4 w-4 animate-spin" />
        {loadingText}
      </div>
    )
  }

  if (isError) {
    return <p className={cn('text-sm text-rose-600', className)}>{errorText}</p>
  }

  if (isEmpty) {
    return (
      <>
        {empty ?? (
          <div className={cn('flex flex-col items-center gap-2 text-center', className, 'py-8')}>
            <Inbox className="h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">{emptyText}</p>
          </div>
        )}
      </>
    )
  }

  return <>{children}</>
}
