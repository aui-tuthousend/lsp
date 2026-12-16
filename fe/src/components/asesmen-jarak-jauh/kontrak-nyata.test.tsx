import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { HasilAIPanel } from '@/components/asesmen-jarak-jauh/hasil-ai-panel'
import { adaHasilAI, alasanTanpaSkorRubrik, hitungIndikator, sudahDipetakan } from '@/lib/hasil-ai'
import type { HasilAI } from '@/lib/asesmen-jarak-jauh'
import nyata from './__fixtures__/hasil-ai-nyata.json'

/**
 * Uji terhadap respons API SUNGGUHAN.
 *
 * Fixture ini diambil dari `GET /hasil-ai` job `5H9csuVBroWuqhLTQBHGWx` apa
 * adanya, bukan dikarang. Gunanya menangkap kelas kesalahan yang tidak terlihat
 * dari fixture buatan: nama field yang berbeda dari dugaan, nilai yang dikirim
 * sebagai float32 (0.44999998807907104), `penolakan` berisi kalimat panjang dari
 * backend, dan `rubric_status` berisi `disahkan_instruktur` — nilai yang tidak
 * ada di daftar yang saya bayangkan.
 */
const hasil = nyata as unknown as HasilAI

describe('kontrak respons nyata', () => {
  it('bentuk respons sesuai tipe HasilAI', () => {
    expect(hasil.job_id).toBeTruthy()
    expect(Array.isArray(hasil.movements)).toBe(true)
    expect(hasil.keputusan_akhir).toBe(false)
    expect(typeof hasil.catatan_pemisahan).toBe('string')
  })

  it('setiap gerakan memuat field yang dipakai UI', () => {
    for (const mv of hasil.movements) {
      expect(typeof mv.idx).toBe('number')
      expect(typeof mv.coverage).toBe('number')
      expect(['PROPOSED', 'VERIFIED']).toContain(mv.boundary_source)
      expect(Array.isArray(mv.indicators)).toBe(true)
      // ai_score null adalah nilai sah: skor rubrik tidak diterbitkan.
      expect(mv.ai_score === null || typeof mv.ai_score === 'number').toBe(true)
    }
  })

  it('setiap indikator memuat kunci yang dibaca UI', () => {
    const wajib = [
      'indicator_id',
      'nilai',
      'status',
      'observability',
      'n_frames_total',
      'n_frames_observed',
    ] as const
    for (const mv of hasil.movements) {
      for (const ind of mv.indicators) {
        for (const k of wajib) expect(ind).toHaveProperty(k)
        // `nilai` dan `skor_0_1` selalu ada sebagai key, boleh null.
        expect('nilai' in ind).toBe(true)
        expect('skor_0_1' in ind).toBe(true)
      }
    }
  })

  it('ringkasan memuat dua status rubrik yang berbeda sistemnya', () => {
    const r = hasil.ringkasan_ai
    expect(r).not.toBeNull()
    expect(r!.rubric_status).toBe('disahkan_instruktur')
    expect(r!.lsp_rubric_status).toBe('disahkan')
    expect(r!.lsp_rubric_id).toBeTruthy()
    expect(r!.indicator_map_status).toBe('belum_dipetakan')
  })
})

describe('aturan turunan berlaku pada data nyata', () => {
  it('ai_technical_score null dan pemetaan belum ada', () => {
    const r = hasil.ringkasan_ai!
    expect(r.ai_technical_score).toBeNull()
    expect(sudahDipetakan(r)).toBe(false)
    expect(alasanTanpaSkorRubrik(r)).toBeTruthy()
  })

  it('indikator terhitung dan kosakata tetap kosakata engine', () => {
    const h = hitungIndikator(hasil.movements)
    expect(h.total).toBeGreaterThan(0)
    const ids = hasil.movements.flatMap((m) => m.indicators.map((i) => i.indicator_id))
    // Tidak ada ID yang berupa nama kriteria rubrik LSP.
    const kriteriaLSP = [
      'fokus_pandangan',
      'kecepatan',
      'keseimbangan',
      'kontrol_tongkat',
      'lintasan_tongkat',
      'posisi_tangan',
      'sudut_tongkat',
    ]
    for (const id of ids) {
      // `kecepatan` ada di kedua kosakata sebagai string identik; itu justru
      // alasan T19 harus memutuskan pemetaan, bukan frontend.
      expect(kriteriaLSP.includes(id)).toBe(id === 'kecepatan')
    }
  })

  it('adaHasilAI membedakan null dari objek', () => {
    expect(adaHasilAI(hasil.ringkasan_ai)).toBe(true)
    expect(adaHasilAI(null)).toBe(false)
  })
})

describe('render data nyata', () => {
  it('panel merender tanpa jatuh dan menampilkan hash/status yang benar', () => {
    render(
      <HasilAIPanel
        hasil={hasil}
        isLoading={false}
        isError={false}
        onRetry={() => {}}
        fps={30}
      />,
    )
    expect(screen.getByText('Hasil Analisis AI')).toBeInTheDocument()
    expect(screen.getByText(/belum dipetakan/i)).toBeInTheDocument()
    expect(screen.getByText('disahkan')).toBeInTheDocument()
    // Label engine menampilkan nilai apa adanya, termasuk yang tidak saya duga.
    expect(screen.getByText('disahkan_instruktur')).toBeInTheDocument()
    // Tanpa riwayat: hash dinyatakan tidak tersedia, bukan dikarang.
    expect(screen.getByText(/Hash batas belum tersedia/i)).toBeInTheDocument()
  })

  it('penolakan dari backend ditampilkan sebagai catatan', () => {
    render(<HasilAIPanel hasil={hasil} isLoading={false} isError={false} onRetry={() => {}} fps={30} />)
    expect(screen.getByText(/1 catatan penolakan dari backend/i)).toBeInTheDocument()
  })
})
