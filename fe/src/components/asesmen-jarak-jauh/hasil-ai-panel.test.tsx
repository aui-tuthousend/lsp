import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HasilAIPanel } from '@/components/asesmen-jarak-jauh/hasil-ai-panel'
import type { AISummary, AIMovement, JobRiwayat } from '@/lib/asesmen-jarak-jauh'

/**
 * Uji komponen panel hasil AI.
 *
 * Fixture di sini meniru bentuk respons `/hasil-ai` yang sebenarnya: indikator
 * dengan nilai null, status unobservable, `ai_technical_score` null, rubrik LSP
 * `disahkan` sementara rubrik engine `draft`, dan `indicator_map_status`
 * `belum_dipetakan`. Kombinasi itulah yang paling mudah salah tampil.
 */

// `segment-player` memakai elemen <video> dan API media yang tidak ada di
// jsdom; diganti stub supaya uji fokus pada isi panel, bukan pemutaran.
vi.mock('@/components/asesmen-jarak-jauh/segment-player', () => ({
  SegmentPlayer: ({ src, start, end }: { src: string; start: number; end: number }) => (
    <div data-testid="segment-player">
      {src} @ {start}–{end}
    </div>
  ),
}))

const ringkasan: AISummary = {
  rubric_series: 'seri4',
  rubric_version: 2,
  rubric_status: 'draft',
  lsp_rubric_id: 'rb04s4g4000000000000000004',
  lsp_rubric_status: 'disahkan',
  indicator_map_status: 'belum_dipetakan',
  status: 'completed',
  ai_technical_score: null,
  coverage: 0.81,
  assessment_confidence: 0.72,
  coverage_minimum: 0.6,
  penolakan: [],
  engine_version: 'posecore-1.4',
  computed_at: '2026-12-16T10:00:00Z',
  keputusan_akhir: false,
}

const movements: AIMovement[] = [
  {
    idx: 0,
    movement_id: 's4_g1',
    ai_score: null,
    coverage: 0.85,
    status: 'completed',
    boundary_source: 'PROPOSED',
    start_s: 1.2,
    end_s: 3.4,
    start_frame: 36,
    end_frame: 102,
    indicators: [
      {
        indicator_id: 'jarak_kedua_tangan',
        nama: 'Jarak kedua tangan',
        satuan: 'cm',
        nilai: 42.5,
        status: 'compliant',
        skor_0_1: 0.91,
        observability: 0.97,
        n_frames_total: 66,
        n_frames_observed: 64,
        frame_start: 40,
        frame_end: 90,
        clip_ref: 'clip_s4_g1',
      },
      {
        indicator_id: 'tinggi_loncatan',
        nama: 'Tinggi loncatan',
        satuan: 'cm',
        nilai: null,
        status: 'unobservable',
        skor_0_1: null,
        observability: 0.1,
        n_frames_total: 66,
        n_frames_observed: 7,
        alasan_unobservable: 'kaki terhalang meja',
      },
    ],
  },
  {
    idx: 1,
    movement_id: 's4_g2',
    ai_score: null,
    coverage: 0.78,
    status: 'incomplete',
    boundary_source: 'VERIFIED',
    start_s: 5.0,
    end_s: 7.5,
    indicators: [
      {
        indicator_id: 'kecepatan',
        nama: 'Kecepatan gerak',
        satuan: 'm/s',
        nilai: 1.1,
        status: 'needs_improvement',
        skor_0_1: 0.3,
        observability: 0.9,
        n_frames_total: 75,
        n_frames_observed: 68,
      },
    ],
  },
]

const riwayat: JobRiwayat = {
  job_id: 'job-1',
  hash_algo: 'sha256',
  hash_tersimpan: true,
  hasil_ai: {
    run_id: 'run-abc',
    run_seq: 3,
    computed_at: '2026-12-16T10:00:00Z',
    movements_sha256: 'a'.repeat(64),
    batas_sha256: 'f'.repeat(64),
    batas_kanonik_version: 1,
    batas_sumber: 'propose',
    model_version: 'mpstick-v3',
    rubric_version: 2,
    indicator_map_status: 'belum_dipetakan',
  },
  riwayat_asesor: [],
  audit: [],
  bukti: [],
  keputusan_akhir: false,
  catatan_pemisahan: 'Hasil AI terpisah dari penilaian asesor.',
}

function renderPanel(over: Partial<Parameters<typeof HasilAIPanel>[0]> = {}) {
  const props = {
    hasil: { ringkasan_ai: ringkasan, movements, catatan_pemisahan: 'Hasil AI terpisah dari penilaian asesor.' },
    riwayat,
    isLoading: false,
    isError: false,
    riwayatError: false,
    onRetry: () => {},
    videoURL: 'https://example.test/video.mp4',
    fps: 30,
    ...over,
  }
  return render(<HasilAIPanel {...props} />)
}

describe('panel hasil AI — keadaan', () => {
  it('menampilkan indikator loading', () => {
    renderPanel({ isLoading: true })
    expect(screen.getByText(/Memuat hasil analisis AI/i)).toBeInTheDocument()
  })

  it('403 dibedakan dari galat lain dan tidak menawarkan "coba lagi"', () => {
    renderPanel({ isError: true, errorStatus: 403 })
    expect(screen.getByText(/tidak berwenang/i)).toBeInTheDocument()
    expect(screen.queryByText(/Coba lagi/i)).not.toBeInTheDocument()
  })

  it('galat 500 menawarkan coba lagi', () => {
    renderPanel({ isError: true, errorStatus: 500 })
    expect(screen.getByText(/Gagal memuat/i)).toBeInTheDocument()
    expect(screen.getByText(/Coba lagi/i)).toBeInTheDocument()
  })

  it('ringkasan_ai null adalah kondisi kosong yang sah, bukan error', () => {
    renderPanel({ hasil: { ringkasan_ai: null, movements: [], catatan_pemisahan: '' } })
    expect(screen.getByText(/Belum ada hasil analisis AI tersimpan/i)).toBeInTheDocument()
    expect(screen.queryByText(/Gagal memuat/i)).not.toBeInTheDocument()
  })
})

describe('panel hasil AI — ringkasan', () => {
  it('ai_technical_score null ditampilkan belum tersedia, bukan 0', () => {
    renderPanel()
    const teks = screen.getByText('Skor teknis AI (ringkasan mesin)').parentElement?.textContent ?? ''
    expect(teks).toContain('belum tersedia')
    expect(teks).not.toMatch(/\b0\.00\b/)
  })

  it('status rubrik engine dan status rubrik LSP tampil terpisah dengan label sistemnya', () => {
    renderPanel()
    expect(screen.getByText('Rubrik engine (Alumada)')).toBeInTheDocument()
    expect(screen.getByText('Rubrik LSP')).toBeInTheDocument()
    // Klaim engine 'draft' tidak boleh menyamarkan fakta LSP 'disahkan'.
    const blokLSP = screen.getByText('Rubrik LSP').parentElement
    expect(within(blokLSP as HTMLElement).getByText('disahkan')).toBeInTheDocument()
    expect(within(blokLSP as HTMLElement).queryByText('draft')).not.toBeInTheDocument()
  })

  it('lsp_rubric_id ditampilkan sebagai identitas', () => {
    renderPanel()
    expect(screen.getByText('rb04s4g4000000000000000004')).toBeInTheDocument()
  })

  it('status pemetaan belum_dipetakan dinyatakan eksplisit beserta alasannya', () => {
    renderPanel()
    expect(screen.getByText(/belum dipetakan/i)).toBeInTheDocument()
    expect(screen.getByText(/Skor kriteria rubrik LSP tidak diterbitkan/i)).toBeInTheDocument()
  })

  it('coverage dan ambangnya ditampilkan', () => {
    renderPanel()
    expect(screen.getByText('Coverage')).toBeInTheDocument()
    expect(screen.getByText('81%')).toBeInTheDocument()
    expect(screen.getByText('60%')).toBeInTheDocument()
  })
})

describe('panel hasil AI — indikator', () => {
  it('indikator ditampilkan per seri dan gerakan', () => {
    renderPanel()
    expect(screen.getByText('seri4')).toBeInTheDocument()
    expect(screen.getByText('s4_g1')).toBeInTheDocument()
    expect(screen.getByText('s4_g2')).toBeInTheDocument()
  })

  it('kosakata indikator AI dinyatakan sebagai kosakata Alumada', () => {
    renderPanel()
    expect(screen.getByText(/3 indikator AI/i)).toBeInTheDocument()
    expect(screen.getByText(/Tidak ada indikator yang diubah menjadi kriteria rubrik LSP/i)).toBeInTheDocument()
  })

  it('nilai terukur dan satuan tampil', () => {
    renderPanel()
    expect(screen.getByText('42.50 cm')).toBeInTheDocument()
  })

  it('indikator unobservable menampilkan alasan dan bukan 0', () => {
    renderPanel()
    expect(screen.getByText('kaki terhalang meja')).toBeInTheDocument()
    expect(screen.getByText('tidak dapat diamati')).toBeInTheDocument()
    // Nilai null tidak boleh muncul sebagai 0.00 pada baris pengukuran.
    const baris = screen.getByText('kaki terhalang meja').closest('li')
    expect(baris?.textContent).toContain('tidak terukur')
    expect(baris?.textContent).not.toContain('0.00 cm')
  })

  it('PROPOSED dan VERIFIED dibedakan', () => {
    renderPanel()
    expect(screen.getByText('batas usulan')).toBeInTheDocument()
    expect(screen.getByText('batas terverifikasi')).toBeInTheDocument()
  })

  it('skor rubrik yang tidak diterbitkan dinyatakan, bukan ditampilkan 0', () => {
    renderPanel()
    expect(screen.getAllByText(/skor rubrik belum diterbitkan/i).length).toBeGreaterThan(0)
  })
})

describe('panel hasil AI — bukti', () => {
  it('membuka bukti memakai rentang yang dilaporkan backend', async () => {
    const user = userEvent.setup()
    const { container } = renderPanel()
    // Gerakan #0 terbuka secara default; tombol segmen gerakan memakai start_s/end_s.
    await user.click(screen.getByText('Lihat segmen gerakan'))
    const player = await screen.findByTestId('segment-player')
    expect(player.textContent).toContain('1.2–3.4')
    expect(container.textContent).toContain('dilaporkan engine')
  })

  it('tanpa rentang waktu dan tanpa fps, tidak ada tombol bukti', () => {
    renderPanel({
      fps: undefined,
      hasil: {
        ringkasan_ai: ringkasan,
        movements: [{ ...movements[0], start_s: undefined, end_s: undefined, start_frame: undefined, end_frame: undefined, indicators: [] }],
        catatan_pemisahan: '',
      },
    })
    expect(screen.queryByText('Lihat segmen gerakan')).not.toBeInTheDocument()
    expect(screen.getByText(/Bukti video tidak dapat diputar/i)).toBeInTheDocument()
  })
})

describe('panel hasil AI — integritas batas', () => {
  it('batas_sha256 ditampilkan sebagai metadata audit', () => {
    renderPanel()
    expect(screen.getByText('f'.repeat(64))).toBeInTheDocument()
    expect(screen.getByText(/membuktikan identitas data batas/i)).toBeInTheDocument()
    expect(screen.getByText(/bukan bahwa batas tersebut benar atau sudah diverifikasi/i)).toBeInTheDocument()
  })

  it('hash tidak tersedia dinyatakan, bukan dikosongkan', () => {
    renderPanel({ riwayat: { ...riwayat, hasil_ai: undefined } })
    expect(screen.getByText(/Hash batas belum tersedia/i)).toBeInTheDocument()
  })

  it('riwayat gagal dimuat tidak menggagalkan hasil AI', () => {
    renderPanel({ riwayat: undefined, riwayatError: true })
    // Hasil AI tetap tampil penuh.
    expect(screen.getByText('jarak_kedua_tangan')).toBeInTheDocument()
    expect(screen.getByText(/Riwayat integritas tidak dapat dimuat/i)).toBeInTheDocument()
  })

  it('jumlah PROPOSED dan VERIFIED dilaporkan terpisah', () => {
    renderPanel()
    expect(screen.getByText(/1 terverifikasi, 1 usulan/i)).toBeInTheDocument()
  })
})

describe('panel hasil AI — pemisahan lapisan', () => {
  it('menyatakan hasil AI bukan keputusan akhir dan asesor tidak ditimpa', () => {
    renderPanel()
    expect(screen.getByText(/mesin — bukan keputusan akhir/i)).toBeInTheDocument()
    expect(screen.getByText(/Keputusan akhir milik asesor/i)).toBeInTheDocument()
  })

  it('catatan pemisahan dari backend ditampilkan', () => {
    renderPanel()
    expect(screen.getByText(/Hasil AI terpisah dari penilaian asesor/i)).toBeInTheDocument()
  })
})
