import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { PraCheckbox } from './pra-checkbox'

export type PraFormTableProps = {
  /** Judul tabel (opsional) ditampilkan di atas grid. */
  caption?: ReactNode
  /** Mode lihat: seluruh kontrol di dalam tabel dinonaktifkan lewat fieldset. */
  readOnly?: boolean
  children: ReactNode
  className?: string
}

/**
 * Kerangka tabel gaya dokumen PDF: border penuh, header abu-abu, sel rapat.
 * Bungkus `<thead>/<tbody>`/`<tr>`/`<td>` biasa di dalamnya.
 */
export function PraFormTable({ caption, readOnly, children, className }: PraFormTableProps) {
  const table = (
    <div className="overflow-x-auto rounded-lg border border-slate-300">
      <table className="w-full border-collapse text-sm [&_td]:border-t [&_td]:border-slate-200 [&_td]:p-2.5 [&_th]:border-b [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2.5 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-slate-600">
        {children}
      </table>
    </div>
  )

  return (
    <div className={cn('space-y-2', className)}>
      {caption ? <div className="text-sm font-medium text-slate-700">{caption}</div> : null}
      {readOnly ? (
        <fieldset disabled className="m-0 min-w-0 border-0 p-0">
          {table}
        </fieldset>
      ) : (
        table
      )}
    </div>
  )
}

export type PraYaTidakProps = {
  /** Nama field unik; dipakai untuk id input Ya/Tidak. */
  name: string
  /** `true` = Ya, `false` = Tidak, `undefined` = belum dijawab. */
  value: boolean | undefined
  onChange: (value: boolean | undefined) => void
  readOnly: boolean
  /** Sembunyikan label teks (kolom sempit). */
  compact?: boolean
}

/**
 * Pasangan kotak centang Ya/Tidak untuk tabel form PDF. Memilih salah satu
 * otomatis mengosongkan yang lain (pilihan saling eksklusif).
 */
export function PraYaTidak({ name, value, onChange, readOnly, compact }: PraYaTidakProps) {
  return (
    <div className="flex items-center justify-center gap-3">
      <PraCheckbox
        readOnly={readOnly}
        name={`${name}-ya`}
        checked={value === true}
        label={compact ? undefined : 'Ya'}
        onChange={(event) => onChange(event.target.checked ? true : undefined)}
      />
      <PraCheckbox
        readOnly={readOnly}
        name={`${name}-tidak`}
        checked={value === false}
        label={compact ? undefined : 'Tidak'}
        onChange={(event) => onChange(event.target.checked ? false : undefined)}
      />
    </div>
  )
}

/** Label seksi bergaris (mis. "Bagian A. Penyesuaian sesuai karakteristik asesi"). */
export function PraFormSection({ title, description }: { title: string; description?: string }) {
  return (
    <div className="border-l-4 border-slate-900 pl-3">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description ? <p className="text-xs text-slate-500">{description}</p> : null}
    </div>
  )
}

/** Blok petunjuk/instruksi di awal form (kotak kuning lembut). */
export function PraFormGuide({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
      {children}
    </div>
  )
}
