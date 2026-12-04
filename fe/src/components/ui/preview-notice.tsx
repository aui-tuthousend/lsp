import { Info } from 'lucide-react'

/** Banner penanda bahwa halaman masih pratinjau (belum tersambung backend). */
export function PreviewNotice({ text = 'Pratinjau tampilan — data masih contoh dan belum tersambung ke backend.' }) {
  return (
    <div></div>
    // <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
    //   <Info className="mt-0.5 h-4 w-4 shrink-0" />
    //   <p>{text}</p>
    // </div>
  )
}
