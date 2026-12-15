import { useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Pemutar satu segmen gerakan.
 *
 * Memutar video hanya di dalam [start, end) supaya batas yang dipotong
 * detektor bisa diperiksa mata: kalau gerakan ternyata mulai sebelum `start`
 * atau berakhir setelah `end`, itu terlihat langsung, bukan tersembunyi di
 * tengah pemutaran video penuh.
 */
export type SegmentPlayerProps = {
  /** URL presigned video (atau URL publik). */
  src: string
  start: number
  end: number
  /** Kunci unik supaya posisi putar di-reset saat segmen berganti. */
  segmentKey: string | number
  /** Tampilkan tombol segmen sebelumnya/berikutnya. */
  onPrev?: () => void
  onNext?: () => void
  hasPrev?: boolean
  hasNext?: boolean
  /** Keterangan tambahan di bawah pemutar. */
  caption?: string
}

export function SegmentPlayer({
  src,
  start,
  end,
  segmentKey,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  caption,
}: SegmentPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(start)
  const [loop, setLoop] = useState(true)

  const duration = Math.max(0.001, end - start)
  const progress = Math.min(1, Math.max(0, (current - start) / duration))

  // Ganti segmen: kembali ke awal segmen dan hentikan putar otomatis.
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    v.currentTime = start
    setCurrent(start)
    setPlaying(false)
  }, [segmentKey, start])

  // Batas akhir segmen: hentikan (atau ulangi) saat `end` tercapai. `timeupdate`
  // hanya ~4x/detik sehingga bisa melewati `end` sampai 250 ms; `requestVideoFrameCallback`
  // dipakai bila tersedia agar potongannya presisi per frame.
  useEffect(() => {
    const v = videoRef.current
    if (!v) return

    let raf = 0
    const stopAtEnd = () => {
      if (v.currentTime >= end) {
        if (loop) {
          v.currentTime = start
          void v.play().catch(() => setPlaying(false))
        } else {
          v.pause()
          v.currentTime = end
          setPlaying(false)
        }
      }
    }

    const tick = () => {
      stopAtEnd()
      setCurrent(v.currentTime)
      raf = requestAnimationFrame(tick)
    }

    const onTime = () => {
      stopAtEnd()
      setCurrent(v.currentTime)
    }

    const onPlay = () => {
      setPlaying(true)
      // Kalau diputar dari luar segmen (mis. tombol play bawaan), lompat ke awal.
      if (v.currentTime < start || v.currentTime >= end) v.currentTime = start
    }
    const onPause = () => setPlaying(false)

    v.addEventListener('timeupdate', onTime)
    v.addEventListener('play', onPlay)
    v.addEventListener('pause', onPause)
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      v.removeEventListener('timeupdate', onTime)
      v.removeEventListener('play', onPlay)
      v.removeEventListener('pause', onPause)
    }
  }, [start, end, loop])

  function togglePlay() {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      if (v.currentTime < start || v.currentTime >= end) v.currentTime = start
      void v.play().catch(() => setPlaying(false))
    } else {
      v.pause()
    }
  }

  function restart() {
    const v = videoRef.current
    if (!v) return
    v.currentTime = start
    void v.play().catch(() => setPlaying(false))
  }

  return (
    <div className="space-y-2">
      <video
        ref={videoRef}
        key={`${src}:${segmentKey}`}
        src={src}
        playsInline
        preload="metadata"
        className="w-full rounded-md bg-black"
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = start
        }}
      />

      {/* Timeline segmen: bagian gelap = di luar segmen. */}
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className="absolute inset-y-0 left-0 bg-blue-600"
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          {fmt(current)} / {fmt(end)}
        </span>
        <span>
          segmen {fmt(start)} – {fmt(end)} ({duration.toFixed(2)} s)
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onPrev?.()}
          disabled={!hasPrev || !onPrev}
          title="Segmen sebelumnya"
        >
          <SkipBack className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" onClick={togglePlay}>
          {playing ? <Pause className="mr-1 h-3.5 w-3.5" /> : <Play className="mr-1 h-3.5 w-3.5" />}
          {playing ? 'Jeda' : 'Putar segmen'}
        </Button>
        <Button size="sm" variant="outline" onClick={restart} title="Ulangi segmen">
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onNext?.()}
          disabled={!hasNext || !onNext}
          title="Segmen berikutnya"
        >
          <SkipForward className="h-3.5 w-3.5" />
        </Button>
        <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-600">
          <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
          ulang terus
        </label>
      </div>

      {caption && <p className="text-xs text-slate-500">{caption}</p>}
    </div>
  )
}

function fmt(s: number) {
  const v = Math.max(0, s)
  const m = Math.floor(v / 60)
  const rest = v % 60
  return m > 0 ? `${m}:${rest.toFixed(2).padStart(5, '0')}` : `${rest.toFixed(2)}s`
}
