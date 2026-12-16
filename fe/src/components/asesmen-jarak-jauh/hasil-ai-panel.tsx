import { AlertCircle, Film, Loader2, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { SegmentPlayer } from '@/components/asesmen-jarak-jauh/segment-player'
import type { AIIndicator, AIMovement, JobRiwayat } from '@/lib/asesmen-jarak-jauh'
import { HasilAIRingkasan } from './hasil-ai-ringkasan'
import { HasilAIIndikator } from './hasil-ai-indikator'
import { HasilAIIntegritas } from './hasil-ai-integritas'

/**
 * Panel hasil AI untuk halaman detail asesmen jarak jauh.
 *
 * Batas tanggung jawab panel ini: ia menampilkan hasil MESIN. Ia tidak memuat
 * kontrol untuk memverifikasi batas atau menilai gerakan — tindakan asesor
 * memakai endpoint dan komponen yang sudah ada, supaya tidak ada dua jalur
 * penulisan yang bisa menyimpang.
 */

/** Rentang bukti yang dipakai pemutar, selalu berasal dari data backend. */
type BuktiRentang = {
  idx: number
  movementID: string | null
  startS: number
  endS: number
  /** Dari mana detik berasal: dilaporkan langsung, atau dikonversi dari frame. */
  sumber: 'dilaporkan' | 'konversi-frame'
  clipRef?: string
  indicatorID?: string
}

export function HasilAIPanel({
  hasil,
  riwayat,
  isLoading,
  isError,
  errorStatus,
  riwayatError,
  onRetry,
  videoURL,
  fps,
}: {
  hasil?: { ringkasan_ai: import('@/lib/asesmen-jarak-jauh').AISummary | null; movements: AIMovement[]; catatan_pemisahan: string }
  riwayat?: JobRiwayat
  isLoading: boolean
  isError: boolean
  /** Status HTTP dari galat, untuk membedakan 403 dari 404/500. */
  errorStatus?: number
  riwayatError?: boolean
  onRetry: () => void
  videoURL?: string
  /** FPS efektif dari backend; dipakai HANYA untuk mengonversi frame ke detik. */
  fps?: number
}) {
  const [bukti, setBukti] = useState<BuktiRentang | null>(null)

  const movements = hasil?.movements ?? []
  const ringkasan = hasil?.ringkasan_ai ?? null

  /**
   * Membuka bukti untuk satu gerakan/indikator.
   *
   * Detik diambil dari field yang dilaporkan backend lebih dulu. Konversi dari
   * frame hanya dilakukan bila detik tidak ada DAN fps diketahui, lalu hasilnya
   * ditandai "konversi-frame" supaya tidak tampak seperti nilai yang dilaporkan.
   * Tidak ada timestamp yang dikarang: bila keduanya tidak tersedia, tombol bukti
   * tidak ditampilkan.
   */
  function bukaBukti(mv: AIMovement, ind?: AIIndicator) {
    const fpsEfektif = fps && fps > 0 ? fps : undefined

    if (ind && ind.timestamp_start != null && ind.timestamp_end != null) {
      setBukti({
        idx: mv.idx,
        movementID: mv.movement_id ?? null,
        startS: ind.timestamp_start,
        endS: ind.timestamp_end,
        sumber: 'dilaporkan',
        clipRef: ind.clip_ref,
        indicatorID: ind.indicator_id,
      })
      return
    }
    if (ind && ind.frame_start != null && ind.frame_end != null && fpsEfektif) {
      setBukti({
        idx: mv.idx,
        movementID: mv.movement_id ?? null,
        startS: ind.frame_start / fpsEfektif,
        endS: ind.frame_end / fpsEfektif,
        sumber: 'konversi-frame',
        clipRef: ind.clip_ref,
        indicatorID: ind.indicator_id,
      })
      return
    }
    if (mv.start_s != null && mv.end_s != null) {
      setBukti({
        idx: mv.idx,
        movementID: mv.movement_id ?? null,
        startS: mv.start_s,
        endS: mv.end_s,
        sumber: 'dilaporkan',
      })
      return
    }
    if (mv.start_frame != null && mv.end_frame != null && fpsEfektif) {
      setBukti({
        idx: mv.idx,
        movementID: mv.movement_id ?? null,
        startS: mv.start_frame / fpsEfektif,
        endS: mv.end_frame / fpsEfektif,
        sumber: 'konversi-frame',
      })
    }
  }

  const bisaBukti = useMemo(
    () => Boolean(videoURL) && (movements.some((m) => m.start_s != null) || Boolean(fps)),
    [videoURL, movements, fps],
  )

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 py-10 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Memuat hasil analisis AI…
        </CardContent>
      </Card>
    )
  }

  if (isError) {
    // 403 dibedakan dari galat lain: untuk asesor, itu berarti job ini bukan
    // penugasannya. Menyebutnya "gagal memuat" akan menyamarkan sebabnya.
    const pesan =
      errorStatus === 403
        ? 'Anda tidak berwenang melihat hasil AI untuk job ini. Job hanya dapat diakses asesor yang ditugaskan.'
        : errorStatus === 401
          ? 'Sesi berakhir. Silakan masuk kembali.'
          : 'Gagal memuat hasil analisis AI.'
    return (
      <Card>
        <CardContent className="space-y-2 py-6">
          <p className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" /> {pesan}
          </p>
          {errorStatus !== 403 && errorStatus !== 401 && (
            <Button size="sm" variant="outline" onClick={onRetry}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Coba lagi
            </Button>
          )}
        </CardContent>
      </Card>
    )
  }

  if (!ringkasan) {
    // Kondisi kosong yang SAH: worker belum menyimpan potret untuk job ini.
    // Bukan error, dan bukan "nilai 0".
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Film className="h-4 w-4 text-slate-400" /> Hasil Analisis AI
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 py-2">
          <p className="text-sm text-slate-600">Belum ada hasil analisis AI tersimpan untuk job ini.</p>
          <p className="text-xs text-slate-500">
            Hasil muncul setelah worker menyelesaikan analisis. Job yang masih menunggu atau gagal tidak memiliki
            potret AI.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      <HasilAIRingkasan ringkasan={ringkasan} movements={movements} />

      <HasilAIIntegritas riwayat={riwayat} movements={movements} riwayatError={riwayatError} />

      <Card>
        <CardHeader>
          <CardTitle>Hasil per Seri, Gerakan, dan Indikator</CardTitle>
        </CardHeader>
        <CardContent>
          <HasilAIIndikator movements={movements} onLihatBukti={bukaBukti} />
        </CardContent>
      </Card>

      {bukti && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Film className="h-4 w-4" /> Bukti hasil analisis AI — gerakan #{bukti.idx}{' '}
              {bukti.movementID ? `(${bukti.movementID})` : ''}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-xs text-slate-500">
              Rentang {bukti.startS.toFixed(2)}s – {bukti.endS.toFixed(2)}s
              {bukti.sumber === 'konversi-frame' ? ' (dikonversi dari nomor frame)' : ' (dilaporkan engine)'}
              {bukti.indicatorID ? ` • indikator ${bukti.indicatorID}` : ''}
              {bukti.clipRef ? ` • klip ${bukti.clipRef}` : ''}
            </p>
            {videoURL ? (
              <SegmentPlayer
                src={videoURL}
                start={bukti.startS}
                end={bukti.endS}
                segmentKey={`ai-${bukti.idx}-${bukti.indicatorID ?? 'gerakan'}`}
                caption="Bukti dari engine Alumada. Ini rentang yang dipakai mesin, bukan koreksi asesor."
              />
            ) : (
              <p className="text-sm text-slate-500">URL video belum tersedia.</p>
            )}
            <p className="text-[11px] text-slate-400">
              Bukti ini berasal dari hasil analisis AI. Koreksi atau catatan asesor tercatat terpisah dan tidak mengubah
              rentang di atas.
            </p>
            <Button size="sm" variant="outline" onClick={() => setBukti(null)}>
              Tutup bukti
            </Button>
          </CardContent>
        </Card>
      )}

      {!bisaBukti && movements.length > 0 && (
        <p className="text-xs text-slate-500">
          Bukti video tidak dapat diputar karena rentang waktu atau FPS tidak dilaporkan backend.
        </p>
      )}

      <p className="text-xs text-slate-400">{hasil?.catatan_pemisahan}</p>
    </div>
  )
}
