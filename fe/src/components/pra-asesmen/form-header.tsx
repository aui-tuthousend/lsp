import type { ReactNode } from 'react'

/** Info permohonan read-only yang muncul di header setiap form PDF. */
export type FormHeaderInfo = {
  schemaName?: string
  schemaCode?: string
  asesiName?: string
  /** TUK: Sewaktu / Tempat Kerja / Mandiri. */
  tuk?: string
  /** Nama asesor. */
  asesorName?: string
  /** Tanggal asesmen. */
  date?: string
}

export type FormHeaderProps = {
  /** Kode & judul formulir, mis. "FR.AK.07" dan "Ceklis Penyesuaian yang Wajar". */
  code: string
  title: string
  /** Info permohonan read-only (dari `ApplicationInfo` backend). */
  info?: FormHeaderInfo
  /** Badge status (opsional, mis. draf/diajukan/diterima). */
  badge?: ReactNode
  /** Catatan kaki / footer instruksi singkat (opsional). */
  footnote?: ReactNode
  children?: ReactNode
}

/**
 * Header formulir gaya dokumen PDF: kode + judul, lalu grid info read-only
 * (skema, nomor, TUK, nama asesor/asesi, tanggal), lalu badge/footnote.
 */
export function FormHeader({ code, title, info, badge, footnote, children }: FormHeaderProps) {
  const fields: { label: string; value?: string }[] = [
    { label: 'Skema Sertifikasi', value: info?.schemaName },
    { label: 'Nomor Skema', value: info?.schemaCode },
    { label: 'TUK', value: info?.tuk },
    { label: 'Nama Asesor', value: info?.asesorName },
    { label: 'Nama Asesi', value: info?.asesiName },
    { label: 'Tanggal', value: info?.date },
  ]
  const visible = fields.filter((f) => f.value)

  return (
    <div className="space-y-3 border-b border-slate-200 pb-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold uppercase tracking-wide text-slate-900">{code}</h2>
          <p className="text-sm font-medium text-slate-600">{title}</p>
        </div>
        {badge}
      </div>
      {visible.length > 0 ? (
        <dl className="grid gap-x-6 gap-y-2 rounded-md border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{f.label}</dt>
              <dd className="mt-0.5 break-words font-medium text-slate-700">{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {children}
      {footnote ? <p className="text-xs text-slate-400">{footnote}</p> : null}
    </div>
  )
}
