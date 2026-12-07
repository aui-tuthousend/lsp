import { useRef, useState } from 'react'
import { Eye, Loader2, PenLine, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { Session } from '@/lib/auth/types'
import { useReplaceAsesorSignature } from '../-hooks'
import type { AsesorProfile } from '../-types'

const MAX_FILE_BYTES = 2 * 1024 * 1024 // 2MB
const ACCEPTED_MIME = ['image/jpeg', 'image/png']
const LINK_CLASS =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium transition-colors hover:bg-slate-50'

/** Section unggah/ganti tanda tangan digital asesor (JPG/PNG). */
export function SignatureSection({ session, profile }: { session: Session | null; profile?: AsesorProfile }) {
  const replace = useReplaceAsesorSignature(session)
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  const userId = session?.id ?? ''
  const url = profile?.signature_file ?? null
  const busy = replace.isPending

  function handlePick(file: File | null) {
    if (!file || busy) return
    if (file.size > MAX_FILE_BYTES) {
      toast.error('Tanda tangan maksimal 2MB')
      return
    }
    if (!ACCEPTED_MIME.includes(file.type)) {
      toast.error('Tanda tangan harus JPG/PNG')
      return
    }
    setUploading(true)
    replace.mutate({ userId, file }, { onSettled: () => setUploading(false) })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Tanda Tangan Digital</CardTitle>
        <p className="text-xs text-slate-500">
          Unggah foto tanda tangan (JPG/PNG). Tanda tangan ini otomatis tercetak pada area tanda tangan Anda di export
          PDF setelah Anda menandatangani form.
        </p>
      </CardHeader>
      <CardContent>
        {!profile ? (
          <p className="py-6 text-sm text-slate-500">Profil asesor belum tersedia.</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-4 py-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-32 shrink-0 items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50">
                {url ? (
                  <img src={url} alt="Tanda tangan digital" className="max-h-14 max-w-28 object-contain" />
                ) : (
                  <PenLine className="h-5 w-5 text-slate-300" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-700">Tanda Tangan</p>
                <p className="mt-0.5 text-xs text-slate-500">{url ? 'Sudah diunggah' : 'JPG/PNG, maks 2MB'}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  aria-disabled={busy}
                  className={cn(LINK_CLASS, busy && 'pointer-events-none opacity-50')}
                >
                  <Eye className="h-4 w-4" />
                  Lihat
                </a>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
              >
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {uploading ? 'Mengunggah...' : url ? 'Ganti' : 'Unggah'}
              </Button>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg"
              className="hidden"
              onChange={(event) => {
                handlePick(event.target.files?.[0] ?? null)
                event.target.value = ''
              }}
            />
          </div>
        )}
      </CardContent>
    </Card>
  )
}
