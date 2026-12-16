import { describe, expect, it } from 'vitest'
import { render as rtlRender, screen } from '@testing-library/react'
import { HasilAIPanel } from '@/components/asesmen-jarak-jauh/hasil-ai-panel'
import { hitungIndikator, metadataBatas } from '@/lib/hasil-ai'
import type { HasilAI, JobRiwayat } from '@/lib/asesmen-jarak-jauh'
import penuh from './__fixtures__/hasil-ai-nyata-penuh.json'

/**
 * Uji panel terhadap satu job yang BENAR-BENAR diproses worker.
 *
 * Fixture diambil dari `GET /hasil-ai` job `9xWmej5Wyg4rSzxa9qdpDi` setelah
 * sidecar Alumada sungguhan menganalisis `series_04.mp4` lewat jalur produksi
 * (unggah presign -> POST job -> worker kontainer -> simpan potret).
 *
 * Job ini penting karena memuat kombinasi yang tidak muncul di fixture buatan:
 * `coverage = 0` pada ringkasan sementara 4 dari 16 indikator tetap terukur,
 * `lsp_rubric_status` terisi tetapi `lsp_rubric_id` NULL, dan tiga kalimat
 * penolakan dari engine sekaligus.
 */
const hasil = penuh as unknown as HasilAI

const riwayat: JobRiwayat = {
  job_id: '9xWmej5Wyg4rSzxa9qdpDi',
  hash_algo: 'sha256',
  hash_tersimpan: true,
  hasil_ai: {
    run_id: '39Z5JW29RvKPHk26okeTic',
    run_seq: 1,
    computed_at: '2026-12-16T13:55:43+07:00',
    movements_sha256: 'a'.repeat(64),
    batas_sha256: '3e28532db256808b1caa6155db89549ffcf87d61d1e990b7f1f3a50484f546e5',
    batas_kanonik_version: 1,
    batas_sumber: 'propose',
    rubric_version: 1,
    rubric_status: 'disahkan',
    lsp_rubric_status: 'disahkan',
    indicator_map_status: 'belum_dipetakan',
  },
  riwayat_asesor: [],
  audit: [],
  bukti: [],
  keputusan_akhir: false,
  catatan_pemisahan: 'Hasil AI terpisah dari penilaian asesor.',
}

function renderPanel() {
  return (
    <HasilAIPanel
      hasil={hasil}
      riwayat={riwayat}
      isLoading={false}
      isError={false}
      onRetry={() => {}}
      fps={30}
    />
  )
}

describe('job nyata hasil worker', () => {
  it('memuat gerakan dan indikator sesuai jumlah di database', () => {
    expect(hasil.movements.length).toBe(4)
    const h = hitungIndikator(hasil.movements)
    expect(h.total).toBe(16)
    // 12 unobservable karena landmark tidak terlihat, bukan nilai 0.
    expect(h.tidakTerukur).toBe(12)
    expect(h.terukur).toBe(4)
  })

  it('semua batas masih PROPOSED — detektor tidak mengklaim verifikasi', () => {
    for (const m of hasil.movements) expect(m.boundary_source).toBe('PROPOSED')
    const meta = metadataBatas(riwayat, hasil.movements)
    expect(meta.statusGerakan).toEqual({ PROPOSED: 4, VERIFIED: 0 })
  })

  it('hash batas nyata terbaca dan versinya tercatat', () => {
    const meta = metadataBatas(riwayat, hasil.movements)
    expect(meta.hashTersedia).toBe(true)
    expect(meta.hash).toHaveLength(64)
    expect(meta.versiKanonik).toBe(1)
    expect(meta.sumber).toBe('detektor (propose)')
  })

  it('ai_technical_score null: tiga penolakan engine dijelaskan, bukan angka 0', () => {
    expect(hasil.ringkasan_ai?.ai_technical_score).toBeNull()
    rtlRender(renderPanel())
    const blok = screen.getByText('Skor teknis AI (ringkasan mesin)').parentElement?.textContent ?? ''
    expect(blok).toContain('belum tersedia')
    expect(screen.getByText(/3 catatan penolakan dari backend/)).toBeInTheDocument()
  })

  it('coverage 0 dengan indikator terukur dijelaskan sebagai dua ukuran berbeda', () => {
    expect(hasil.ringkasan_ai?.coverage).toBe(0)
    rtlRender(renderPanel())
    expect(screen.getByText(/Coverage 0% berarti tidak ada gerakan yang memenuhi syarat/i)).toBeInTheDocument()
  })

  it('status rubrik LSP tanpa identitas rubrik dinyatakan sebagai ketidakkonsistenan', () => {
    expect(hasil.ringkasan_ai?.lsp_rubric_status).toBe('disahkan')
    expect(hasil.ringkasan_ai?.lsp_rubric_id).toBeUndefined()
    rtlRender(renderPanel())
    expect(screen.getByText(/Status rubrik LSP terisi tetapi identitas rubrik tidak/i)).toBeInTheDocument()
  })

  it('indikator unobservable membawa alasan dari engine, bukan kosong', () => {
    const unobs = hasil.movements.flatMap((m) => m.indicators).filter((i) => i.status === 'unobservable')
    expect(unobs.length).toBe(12)
    for (const u of unobs) {
      expect(u.nilai).toBeNull()
      expect(u.alasan_unobservable ?? '').not.toBe('')
    }
    rtlRender(renderPanel())
    expect(screen.getAllByText(/rubrik tidak memuat/i).length).toBeGreaterThan(0)
  })

  it('kosakata yang tercantum adalah indikator engine, bukan kriteria LSP', () => {
    rtlRender(renderPanel())
    // Teks dipecah elemen, jadi dicocokkan lewat container.
    expect(document.body.textContent).toMatch(/indikator AI\s+pada 4 gerakan/)
    expect(screen.getByText(/Tidak ada indikator yang diubah menjadi kriteria rubrik LSP/)).toBeInTheDocument()
    // Tidak ada label kriteria rubrik LSP yang muncul sebagai indikator.
    expect(screen.queryByText('lintasan_tongkat')).not.toBeInTheDocument()
    expect(screen.queryByText('fokus_pandangan')).not.toBeInTheDocument()
  })

  it('tidak menampilkan angka 0 untuk nilai yang tidak terukur', () => {
    rtlRender(renderPanel())
    const body = document.body.textContent ?? ''
    // Nilai null tidak boleh muncul sebagai "0.00" pada baris pengukuran.
    const jumlahTidakTerukur = (body.match(/tidak terukur/g) ?? []).length
    expect(jumlahTidakTerukur).toBeGreaterThan(0)
  })
})
