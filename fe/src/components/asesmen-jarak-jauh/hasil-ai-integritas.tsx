import { Check, Copy, ShieldCheck, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import type { JobRiwayat, AIMovement } from '@/lib/asesmen-jarak-jauh'
import { metadataBatas } from '@/lib/hasil-ai'

/**
 * Metadata integritas batas gerakan (T18).
 *
 * Komponen ini menampilkan `batas_sha256` sebagai metadata audit, dan secara
 * eksplisit menyatakan bahwa hash TIDAK membuktikan batas sudah diverifikasi.
 * Hash membuktikan identitas data yang di-hash — batas yang salah tetap punya
 * hash sah. Tanpa kalimat itu, hash akan terbaca sebagai cap "sudah benar".
 */
export function HasilAIIntegritas({
  riwayat,
  movements,
  riwayatError,
}: {
  riwayat?: JobRiwayat
  movements: AIMovement[]
  riwayatError?: boolean
}) {
  const [tersalin, setTersalin] = useState(false)
  const meta = metadataBatas(riwayat, movements)

  async function salin() {
    if (!meta.hash) return
    try {
      await navigator.clipboard.writeText(meta.hash)
      setTersalin(true)
      setTimeout(() => setTersalin(false), 1500)
    } catch {
      // Clipboard bisa ditolak browser (izin/konteks tidak aman). Hash tetap
      // terlihat di layar, jadi kegagalan salin bukan kegagalan informasi.
      setTersalin(false)
    }
  }

  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
        {meta.hashTersedia ? (
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
        ) : (
          <ShieldAlert className="h-4 w-4 text-slate-400" />
        )}
        Integritas batas gerakan
      </p>

      {riwayatError ? (
        <p className="mt-1 text-xs text-slate-500">
          Riwayat integritas tidak dapat dimuat. Hash batas tidak tersedia untuk ditampilkan.
        </p>
      ) : meta.hashTersedia ? (
        <>
          <div className="mt-2 flex items-start gap-2">
            <code className="min-w-0 flex-1 break-all rounded bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700">
              {meta.hash}
            </code>
            <button
              type="button"
              onClick={salin}
              title="Salin hash"
              className="shrink-0 rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-50"
            >
              {tersalin ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
          <div className="mt-2 grid gap-x-4 gap-y-0.5 text-xs text-slate-600 sm:grid-cols-2">
            <span>
              Versi kanonik: <span className="text-slate-900">{meta.versiKanonik ?? 'tidak dilaporkan'}</span>
            </span>
            <span>
              Sumber batas: <span className="text-slate-900">{meta.sumber}</span>
            </span>
            <span>
              Run: <span className="font-mono text-[11px] text-slate-900">{meta.runID ?? '—'}</span>
              {meta.runSeq != null ? ` (#${meta.runSeq})` : ''}
            </span>
            <span>
              Versi model: <span className="text-slate-900">{meta.modelVersion ?? 'tidak dilaporkan'}</span>
            </span>
            <span>
              Versi rubrik: <span className="text-slate-900">{meta.rubricVersi ?? 'tidak dilaporkan'}</span>
            </span>
            <span>
              Status batas:{' '}
              {meta.statusGerakan ? (
                <span className="text-slate-900">
                  {meta.statusGerakan.VERIFIED} terverifikasi, {meta.statusGerakan.PROPOSED} usulan
                </span>
              ) : (
                <span className="text-slate-500">tidak ada gerakan</span>
              )}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            SHA-256 ini membuktikan identitas data batas yang dipakai analisis, bukan bahwa batas tersebut benar atau
            sudah diverifikasi. Verifikasi batas dilakukan asesor dan tercatat terpisah.
          </p>
        </>
      ) : (
        <p className="mt-1 text-xs text-slate-500">
          Hash batas belum tersedia untuk run ini. Tanpa hash, versi batas yang dipakai tidak dapat ditelusuri.
        </p>
      )}
    </div>
  )
}
