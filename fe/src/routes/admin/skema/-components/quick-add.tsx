import { useRef, useState, type KeyboardEvent } from 'react'
import { Loader2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Baris tambah-cepat: ketik nilai lalu Enter (atau klik Tambah) untuk menambah.
 * Kolom tetap fokus setelah berhasil agar bisa menambah berturut-turut tanpa
 * membuka dialog. Untuk mode multiline, Enter membuat baris baru dan
 * Ctrl/Cmd+Enter yang men-submit.
 */
export function QuickAdd({
  placeholder,
  multiline = false,
  submitLabel = 'Tambah',
  onSubmit,
}: {
  placeholder: string
  multiline?: boolean
  submitLabel?: string
  onSubmit: (value: string) => Promise<unknown>
}) {
  const [value, setValue] = useState('')
  const [pending, setPending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  async function submit() {
    const trimmed = value.trim()
    if (!trimmed || pending) return
    setPending(true)
    try {
      await onSubmit(trimmed)
      setValue('')
      ;(multiline ? textareaRef.current : inputRef.current)?.focus()
    } catch {
      // Nilai dibiarkan agar bisa dicoba lagi; toast error ditangani hook.
    } finally {
      setPending(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (event.key !== 'Enter') return
    if (multiline && !(event.metaKey || event.ctrlKey)) return
    event.preventDefault()
    void submit()
  }

  const className =
    'w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-slate-300'

  return (
    <div className="flex items-start gap-2">
      {multiline ? (
        <textarea
          ref={textareaRef}
          rows={2}
          value={value}
          placeholder={placeholder}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          className={`${className} py-2`}
        />
      ) : (
        <input
          ref={inputRef}
          value={value}
          placeholder={placeholder}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          className={`${className} h-9`}
        />
      )}
      <Button
        type="button"
        size="sm"
        className="h-9 shrink-0 gap-1.5"
        disabled={pending || value.trim() === ''}
        onClick={() => void submit()}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        {submitLabel}
      </Button>
    </div>
  )
}
