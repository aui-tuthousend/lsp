import { useState } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Field } from '@/components/ui/field'

/**
 * Panel keputusan akhir validator atas pengisian pra-asesmen (asesi & asesor).
 *
 * SCAFFOLD: aksi belum tersambung ke backend — tombol belum mengirim apa pun.
 */
export function ValidatorDecisionPanel() {
  const [note, setNote] = useState('')

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Keputusan Validator</h2>
          <p className="text-sm text-slate-500">
            Tinjau seluruh dokumen pra-asesmen, lalu tetapkan apakah data valid atau tidak.
          </p>
        </div>

        <Field label="Catatan (opsional)" htmlFor="validator-note">
          <textarea
            id="validator-note"
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Catatan hasil validasi..."
            className="flex min-h-[80px] w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-300"
          />
        </Field>

        <div className="flex flex-wrap gap-3">
          <Button type="button" className="gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            Valid
          </Button>
          <Button type="button" variant="outline" className="gap-1.5 text-rose-600">
            <XCircle className="h-4 w-4" />
            Tidak Valid
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
