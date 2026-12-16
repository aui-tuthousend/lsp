import { ChevronDown, Film, EyeOff } from 'lucide-react'
import { useState } from 'react'
import type { AIIndicator, AIMovement } from '@/lib/asesmen-jarak-jauh'
import {
  alasanTidakTerukur,
  coverageGerakan,
  daftarIndikatorUnik,
  fmtPersen,
  fmtSkor01,
  fmtUkur,
  hitungIndikator,
  indikatorTerukur,
  kelasStatusIndikator,
  kelompokkanPerSeri,
  labelStatusAI,
  labelStatusIndikator,
  namaIndikator,
  punyaBukti,
} from '@/lib/hasil-ai'

/**
 * Tampilan hasil per seri, gerakan, dan indikator.
 *
 * Struktur mengikuti identitas asli: seri -> gerakan -> indikator. Indikator
 * TIDAK dipetakan ke kriteria rubrik LSP di sini; daftar ID yang muncul adalah
 * kosakata engine apa adanya, dan itu ditampilkan eksplisit di bagian atas
 * supaya perbedaan kosakata terlihat, bukan tersembunyi.
 */
export function HasilAIIndikator({
  movements,
  onLihatBukti,
}: {
  movements: AIMovement[]
  /** Membuka bukti video; menerima rentang detik/frame dari data, bukan karangan. */
  onLihatBukti: (m: AIMovement, ind?: AIIndicator) => void
}) {
  const [buka, setBuka] = useState<Record<string, boolean>>({})
  const perSeri = kelompokkanPerSeri(movements)
  const kosakata = daftarIndikatorUnik(movements)
  const total = hitungIndikator(movements)

  if (movements.length === 0) {
    return (
      <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-6 text-center text-sm text-slate-500">
        Belum ada gerakan yang dianalisis untuk job ini.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
        <p className="text-xs text-slate-600">
          <span className="font-medium">{kosakata.length} indikator AI</span> pada {movements.length} gerakan:{' '}
          {total.terukur} terukur, {total.tidakTerukur} tidak dapat diamati.
        </p>
        <p className="mt-1 break-words font-mono text-[11px] leading-relaxed text-slate-500">
          {kosakata.join(' · ')}
        </p>
        <p className="mt-1 text-[11px] text-slate-400">
          Ini kosakata indikator Alumada. Tidak ada indikator yang diubah menjadi kriteria rubrik LSP.
        </p>
      </div>

      {perSeri.map(({ seri, gerakan }) => (
        <div key={seri} className="space-y-2">
          <p className="text-sm font-semibold text-slate-800">{seri === 'tanpa-seri' ? 'Tanpa seri' : seri}</p>
          {gerakan.map(({ idx, movementID, gerakan: mv }, posisi) => {
            const key = `${seri}:${idx}`
            // Default terbuka memakai POSISI dalam daftar, bukan `idx === 0`:
            // idx dari backend dimulai dari 1, sehingga syarat idx===0 tidak
            // pernah benar dan semua gerakan tampak kosong sampai diklik.
            const terbuka = buka[key] ?? posisi === 0
            const perluPerhatian = mv.indicators.filter((i) => i.status === 'needs_improvement').length
            return (
              <div key={key} className="rounded-lg border border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={() => setBuka((p) => ({ ...p, [key]: !terbuka }))}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm text-slate-900">
                      <span className="text-xs text-slate-400">#{idx}</span>
                      <span className="font-medium">{movementID ?? '—'}</span>
                      <StatusBatas sumber={mv.boundary_source} />
                      <span className={`rounded px-1.5 py-0.5 text-[11px] ${kelasStatusAI(mv.status)}`}>
                        {labelStatusAI(mv.status)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      coverage {coverageGerakan(mv)} •{' '}
                      {mv.start_s != null && mv.end_s != null
                        ? `${mv.start_s.toFixed(2)}s – ${mv.end_s.toFixed(2)}s`
                        : 'rentang waktu tidak dilaporkan'}
                      {mv.start_frame != null && mv.end_frame != null
                        ? ` • frame ${mv.start_frame}–${mv.end_frame}`
                        : ''}
                      {perluPerhatian > 0 ? ` • ${perluPerhatian} di luar toleransi` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-slate-500">
                      {mv.ai_score != null ? `skor teknis ${mv.ai_score.toFixed(2)}` : 'skor rubrik belum diterbitkan'}
                    </span>
                    <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${terbuka ? 'rotate-180' : ''}`} />
                  </div>
                </button>

                {terbuka && (
                  <div className="space-y-2 border-t border-slate-100 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-600">Indikator ({mv.indicators.length})</p>
                      {mv.start_s != null && mv.end_s != null && (
                        <button
                          type="button"
                          onClick={() => onLihatBukti(mv)}
                          className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline"
                        >
                          <Film className="h-3.5 w-3.5" />
                          Lihat segmen gerakan
                        </button>
                      )}
                    </div>
                    {mv.indicators.length === 0 ? (
                      <p className="text-xs text-slate-500">Tidak ada indikator untuk gerakan ini.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {mv.indicators.map((ind) => (
                          <IndikatorBaris key={ind.indicator_id} ind={ind} onLihatBukti={() => onLihatBukti(mv, ind)} />
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function IndikatorBaris({ ind, onLihatBukti }: { ind: AIIndicator; onLihatBukti: () => void }) {
  const terukur = indikatorTerukur(ind)
  const alasan = alasanTidakTerukur(ind)
  const adaBukti = punyaBukti(ind)

  return (
    <li className="rounded border border-slate-100 bg-slate-50/60 px-2.5 py-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-800">{namaIndikator(ind)}</span>
            <span className={`rounded px-1.5 py-0.5 text-[11px] ${kelasStatusIndikator(ind.status)}`}>
              {labelStatusIndikator(ind.status)}
            </span>
          </p>
          <p className="mt-0.5 break-all font-mono text-[10px] text-slate-400">{ind.indicator_id}</p>

          <div className="mt-1 grid gap-x-4 gap-y-0.5 text-xs text-slate-600 sm:grid-cols-2">
            <span>
              Pengukuran:{' '}
              <span className={terukur ? 'text-slate-900' : 'italic text-slate-500'}>
                {fmtUkur(ind.nilai, ind.satuan)}
              </span>
            </span>
            <span>
              skor_0_1:{' '}
              <span className={terukur ? 'text-slate-900' : 'italic text-slate-500'}>{fmtSkor01(ind.skor_0_1)}</span>
            </span>
            <span>observability: {fmtPersen(ind.observability)}</span>
            <span>
              frame teramati: {ind.n_frames_observed} / {ind.n_frames_total}
            </span>
          </div>

          {alasan && (
            <p className="mt-1 flex items-start gap-1 rounded bg-slate-100 px-1.5 py-1 text-[11px] text-slate-600">
              <EyeOff className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{alasan}</span>
            </p>
          )}
          {ind.risiko_observasi && (
            <p className="mt-1 text-[11px] text-slate-500">Risiko observasi: {ind.risiko_observasi}</p>
          )}
          {ind.rekomendasi && <p className="mt-1 text-[11px] text-slate-600">Catatan engine: {ind.rekomendasi}</p>}
        </div>

        <div className="shrink-0 text-right">
          {adaBukti ? (
            <button type="button" onClick={onLihatBukti} className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline">
              <Film className="h-3.5 w-3.5" />
              Bukti
            </button>
          ) : (
            <span className="text-[11px] italic text-slate-400">tanpa bukti klip</span>
          )}
        </div>
      </div>
    </li>
  )
}

function StatusBatas({ sumber }: { sumber: 'PROPOSED' | 'VERIFIED' }) {
  // PROPOSED dan VERIFIED dibedakan tegas: hanya VERIFIED yang menyatakan batas
  // sudah diperiksa manusia. Menampilkannya sama akan menghapus beda itu.
  return sumber === 'VERIFIED' ? (
    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] text-emerald-800">batas terverifikasi</span>
  ) : (
    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">batas usulan</span>
  )
}

function kelasStatusAI(status: string): string {
  switch (status) {
    case 'completed':
      return 'bg-emerald-50 text-emerald-700'
    case 'incomplete':
      return 'bg-amber-50 text-amber-700'
    case 'low_quality':
      return 'bg-orange-50 text-orange-700'
    case 'series_mismatch':
      return 'bg-red-50 text-red-700'
    default:
      return 'bg-slate-100 text-slate-600'
  }
}
