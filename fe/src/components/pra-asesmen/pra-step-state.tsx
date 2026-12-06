import { Loader2 } from 'lucide-react'

/** Blok loading standar seluruh step pra-asesmen (bentuk seragam). */
export function StepLoading() {
  return (
    <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" />
      Memuat...
    </div>
  )
}

/** Blok error standar seluruh step pra-asesmen (bentuk seragam). */
export function StepError({ message }: { message: string }) {
  return <p className="p-6 text-sm text-rose-600">{message}</p>
}
