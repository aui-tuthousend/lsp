import { describe, expect, it } from 'vitest'
import type { AIMovement, AISummary, JobRiwayat } from './asesmen-jarak-jauh'
import {
  alasanTanpaSkorRubrik,
  alasanTidakTerukur,
  daftarIndikatorUnik,
  fmtPersen,
  fmtSkor01,
  fmtSkorTeknis,
  fmtUkur,
  hitungIndikator,
  indikatorTerukur,
  kelompokkanPerSeri,
  labelStatusRubrikLSP,
  metadataBatas,
  punyaBukti,
  seriDariLabel,
  sudahDipetakan,
} from './hasil-ai'

function ind(over: Partial<import('./asesmen-jarak-jauh').AIIndicator> = {}) {
  return {
    indicator_id: 'jarak_kedua_tangan',
    nilai: 0.42,
    status: 'observed',
    observability: 0.9,
    n_frames_total: 30,
    n_frames_observed: 27,
    ...over,
  } as import('./asesmen-jarak-jauh').AIIndicator
}

function gerakan(over: Partial<AIMovement> = {}): AIMovement {
  return {
    idx: 0,
    movement_id: 's4_g1',
    ai_score: null,
    coverage: 0.8,
    status: 'completed',
    boundary_source: 'PROPOSED',
    indicators: [ind()],
    ...over,
  }
}

function summary(over: Partial<AISummary> = {}): AISummary {
  return {
    indicator_map_status: 'belum_dipetakan',
    status: 'completed',
    ai_technical_score: null,
    coverage: 0.8,
    penolakan: [],
    keputusan_akhir: false,
    ...over,
  }
}

describe('format: null tidak boleh menjadi nol', () => {
  it('fmtUkur membedakan null dari 0', () => {
    expect(fmtUkur(null)).toBe('tidak terukur')
    expect(fmtUkur(undefined)).toBe('tidak terukur')
    expect(fmtUkur(0)).toBe('0.00')
    expect(fmtUkur(1.234, 'cm')).toBe('1.23 cm')
  })

  it('fmtSkor01 membedakan null dari 0', () => {
    expect(fmtSkor01(null)).toBe('tidak tersedia')
    expect(fmtSkor01(0)).toBe('0.00')
    expect(fmtSkor01(0.5)).toBe('0.50')
    // Skor 0 sah: indikator jauh di luar toleransi.
    expect(fmtSkor01(0)).not.toBe(fmtSkor01(null))
  })

  it('fmtPersen dan fmtSkorTeknis memakai label "belum tersedia" untuk null', () => {
    expect(fmtPersen(null)).toBe('tidak diketahui')
    expect(fmtPersen(0.855)).toBe('86%')
    expect(fmtSkorTeknis(null)).toBe('belum tersedia')
    expect(fmtSkorTeknis(0)).toBe('0.00')
  })
})

describe('observabilitas indikator', () => {
  it('indikator unobservable tidak dianggap terukur meski nilai ada', () => {
    const i = ind({ status: 'unobservable', nilai: 0.1 })
    expect(indikatorTerukur(i)).toBe(false)
  })

  it('indikator tanpa nilai tidak dianggap terukur', () => {
    expect(indikatorTerukur(ind({ nilai: null }))).toBe(false)
  })

  it('alasan eksplisit dipakai bila ada', () => {
    const i = ind({ status: 'unobservable', nilai: null, alasan_unobservable: 'tangan tertutup badan' })
    expect(alasanTidakTerukur(i)).toBe('tangan tertutup badan')
  })

  it('unobservable tanpa alasan tetap diberi penjelasan, bukan string kosong', () => {
    const i = ind({ status: 'unobservable', nilai: null })
    const a = alasanTidakTerukur(i)
    expect(a).toBeTruthy()
    expect(a).toContain('tidak dapat diamati')
  })

  it('indikator terukur tidak punya alasan', () => {
    expect(alasanTidakTerukur(ind())).toBeNull()
  })
})

describe('bukti', () => {
  it('punyaBukti butuh klip atau rentang frame lengkap', () => {
    expect(punyaBukti(ind())).toBe(false)
    expect(punyaBukti(ind({ clip_ref: 's4_g1_0001' }))).toBe(true)
    expect(punyaBukti(ind({ frame_start: 10, frame_end: 20 }))).toBe(true)
    // Rentang setengah tidak dianggap bukti: tidak bisa dimainkan.
    expect(punyaBukti(ind({ frame_start: 10 }))).toBe(false)
  })
})

describe('pemetaan indikator vs kriteria LSP', () => {
  it('sudahDipetakan hanya benar untuk status dipetakan', () => {
    expect(sudahDipetakan(summary())).toBe(false)
    expect(sudahDipetakan(summary({ indicator_map_status: 'dipetakan' }))).toBe(true)
    expect(sudahDipetakan(null)).toBe(false)
  })

  it('belum_dipetakan menghasilkan alasan tanpa skor rubrik', () => {
    const a = alasanTanpaSkorRubrik(summary())
    expect(a).toBeTruthy()
    expect(a).toContain('belum ada')
  })

  it('alasan dari backend dipakai lebih dulu bila ada', () => {
    const a = alasanTanpaSkorRubrik(summary({ penolakan: ['coverage 0.42 di bawah ambang 0.60'] }))
    expect(a).toBe('coverage 0.42 di bawah ambang 0.60')
  })

  it('status rubrik LSP null berarti tidak diketahui, bukan draf', () => {
    expect(labelStatusRubrikLSP(null)).toBe('tidak diketahui')
    expect(labelStatusRubrikLSP(undefined)).toBe('tidak diketahui')
    expect(labelStatusRubrikLSP('draf')).toBe('draf')
    expect(labelStatusRubrikLSP('disahkan')).toBe('disahkan')
  })
})

describe('pengelompokan seri', () => {
  it('seriDariLabel membaca prefix sN_gM', () => {
    expect(seriDariLabel('s4_g1')).toBe('seri4')
    expect(seriDariLabel('s12_g3')).toBe('seri12')
    expect(seriDariLabel('gerakan_1')).toBeNull()
    expect(seriDariLabel(null)).toBeNull()
  })

  it('seri diurutkan numerik, bukan leksikografis', () => {
    const ms = [
      gerakan({ idx: 0, movement_id: 's10_g1' }),
      gerakan({ idx: 1, movement_id: 's2_g1' }),
      gerakan({ idx: 2, movement_id: 's1_g1' }),
    ]
    const hasil = kelompokkanPerSeri(ms)
    expect(hasil.map((g) => g.seri)).toEqual(['seri1', 'seri2', 'seri10'])
  })

  it('gerakan dalam seri tetap urut idx', () => {
    const ms = [
      gerakan({ idx: 5, movement_id: 's4_g2' }),
      gerakan({ idx: 2, movement_id: 's4_g1' }),
    ]
    const hasil = kelompokkanPerSeri(ms)
    expect(hasil[0].gerakan.map((g) => g.idx)).toEqual([2, 5])
  })

  it('label tanpa pola masuk ke kelompok tanpa-seri', () => {
    const hasil = kelompokkanPerSeri([gerakan({ movement_id: 'lain' })])
    expect(hasil[0].seri).toBe('tanpa-seri')
  })
})

describe('identitas indikator tidak dicampur dengan kriteria LSP', () => {
  it('daftarIndikatorUnik memakai ID engine apa adanya', () => {
    const ms = [
      gerakan({ indicators: [ind({ indicator_id: 'postur_torso_tegak' }), ind({ indicator_id: 'tinggi_loncatan' })] }),
      gerakan({ idx: 1, indicators: [ind({ indicator_id: 'postur_torso_tegak' })] }),
    ]
    expect(daftarIndikatorUnik(ms)).toEqual(['postur_torso_tegak', 'tinggi_loncatan'])
  })

  it('hitungIndikator memisahkan terukur, tidak terukur, dan di luar toleransi', () => {
    const ms = [
      gerakan({
        indicators: [
          ind({ status: 'compliant', nilai: 0.9 }),
          ind({ status: 'needs_improvement', nilai: 0.2, skor_0_1: 0.2 }),
          ind({ status: 'unobservable', nilai: null }),
        ],
      }),
    ]
    const h = hitungIndikator(ms)
    expect(h.total).toBe(3)
    expect(h.terukur).toBe(2)
    expect(h.tidakTerukur).toBe(1)
    expect(h.perluPerbaikan).toBe(1)
  })
})

describe('metadata integritas batas', () => {
  const riwayat = (over: Partial<JobRiwayat> = {}): JobRiwayat => ({
    job_id: 'j1',
    hash_algo: 'sha256',
    hash_tersimpan: true,
    riwayat_asesor: [],
    audit: [],
    bukti: [],
    keputusan_akhir: false,
    catatan_pemisahan: 'x',
    ...over,
  })

  it('hash tersedia dari potret run', () => {
    const m = metadataBatas(
      riwayat({
        hasil_ai: {
          run_id: 'run-1',
          run_seq: 2,
          computed_at: '2026-12-16T00:00:00Z',
          movements_sha256: 'aa',
          batas_sha256: 'b'.repeat(64),
          batas_kanonik_version: 1,
          batas_sumber: 'propose',
          model_version: 'm1',
          indicator_map_status: 'belum_dipetakan',
        },
      }),
      [gerakan()],
    )
    expect(m.hashTersedia).toBe(true)
    expect(m.hash).toBe('b'.repeat(64))
    expect(m.versiKanonik).toBe(1)
    expect(m.sumber).toBe('detektor (propose)')
    expect(m.runID).toBe('run-1')
    expect(m.runSeq).toBe(2)
  })

  it('tanpa riwayat berarti hash tidak tersedia, bukan hash kosong', () => {
    const m = metadataBatas(undefined, [gerakan()])
    expect(m.hashTersedia).toBe(false)
    expect(m.hash).toBeNull()
  })

  it('status batas tidak disimpulkan VERIFIED tanpa data', () => {
    const m = metadataBatas(undefined, [gerakan({ boundary_source: 'PROPOSED' })])
    expect(m.statusGerakan).toEqual({ PROPOSED: 1, VERIFIED: 0 })
  })

  it('hitung PROPOSED dan VERIFIED terpisah', () => {
    const m = metadataBatas(undefined, [
      gerakan({ idx: 0, boundary_source: 'PROPOSED' }),
      gerakan({ idx: 1, boundary_source: 'VERIFIED' }),
      gerakan({ idx: 2, boundary_source: 'VERIFIED' }),
    ])
    expect(m.statusGerakan).toEqual({ PROPOSED: 1, VERIFIED: 2 })
  })

  it('tanpa gerakan, statusGerakan null (bukan 0/0 yang tampak terukur)', () => {
    expect(metadataBatas(undefined, []).statusGerakan).toBeNull()
  })

  it('sumber manual dibedakan dari propose', () => {
    const m = metadataBatas(
      riwayat({
        hasil_ai: {
          run_id: 'r',
          run_seq: 1,
          computed_at: '2026-12-16T00:00:00Z',
          movements_sha256: 'aa',
          batas_sumber: 'manual',
          indicator_map_status: 'belum_dipetakan',
        },
      }),
      [],
    )
    expect(m.sumber).toBe('CSV asesor (manual)')
  })
})
