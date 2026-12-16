import { AlertTriangle, Bot, CheckCircle2, HelpCircle, Info } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { AISummary } from '@/lib/asesmen-jarak-jauh'
import {
  alasanTanpaSkorRubrik,
  fmtPersen,
  fmtSkorTeknis,
  hitungIndikator,
  labelStatusAI,
  labelStatusRubrikEngine,
  labelStatusRubrikLSP,
  sudahDipetakan,
} from '@/lib/hasil-ai'
import type { AIMovement } from '@/lib/asesmen-jarak-jauh'

/**
 * Ringkasan hasil analisis AI.
 *
 * Aturan yang menentukan bentuk komponen ini:
 *
 * 1. `rubric_status` (klaim engine Alumada) dan `lsp_rubric_status` (fakta DB
 *    LSP) ditampilkan di dua baris terpisah dengan label sistemnya masing-masing.
 *    Menggabungkannya menjadi satu "status rubrik" akan membuat pembaca melihat
 *    "disahkan" padahal yang disahkan adalah rubrik di sistem lain.
 * 2. `ai_technical_score` null ditampilkan "belum tersedia", tidak pernah 0.
 * 3. Blok pemetaan indikator selalu tampil, termasuk saat `belum_dipetakan` —
 *    justru saat itulah informasi paling penting: mengapa tidak ada skor rubrik.
 */
export function HasilAIRingkasan({
  ringkasan,
  movements,
}: {
  ringkasan: AISummary
  movements: AIMovement[]
}) {
  const ind = hitungIndikator(movements)
  const dipetakan = sudahDipetakan(ringkasan)
  const alasan = alasanTanpaSkorRubrik(ringkasan)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-slate-400" />
          Hasil Analisis AI
          <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-normal text-slate-600">
            mesin — bukan keputusan akhir
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Baris label="Status analisis" nilai={labelStatusAI(ringkasan.status)} />
          <Baris label="Coverage" nilai={fmtPersen(ringkasan.coverage)} />
          <Baris
            label="Ambang coverage"
            nilai={ringkasan.coverage_minimum != null ? fmtPersen(ringkasan.coverage_minimum) : 'tidak dilaporkan'}
          />
          <Baris
            label="Keyakinan penilaian"
            nilai={ringkasan.assessment_confidence != null ? fmtPersen(ringkasan.assessment_confidence) : 'tidak dilaporkan'}
          />
          <Baris label="Versi model" nilai={ringkasan.engine_version ?? 'tidak dilaporkan'} mono />
          <Baris
            label="Seri & versi rubrik engine"
            nilai={`${ringkasan.rubric_series ?? '—'} v${ringkasan.rubric_version ?? '—'}`}
          />
          <Baris
            label="Indikator terukur"
            nilai={`${ind.terukur} dari ${ind.total} (${ind.tidakTerukur} tidak dapat diamati)`}
          />
          <Baris
            label="Di luar toleransi"
            nilai={ind.perluPerbaikan > 0 ? `${ind.perluPerbaikan} indikator` : 'tidak ada'}
          />
        </div>

        {/* Coverage ringkasan (porsi gerakan yang layak dinilai) dan hitungan
            indikator terukur adalah dua ukuran BERBEDA. Coverage 0% dengan 4
            indikator terukur bukan kontradiksi: gerakan tidak memenuhi syarat
            skor rubrik, sementara sebagian indikatornya tetap terukur. Tanpa
            kalimat ini, angka 0% terbaca seolah tidak ada yang diukur. */}
        {ringkasan.coverage === 0 && ind.terukur > 0 && (
          <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Coverage 0% berarti tidak ada gerakan yang memenuhi syarat untuk skor rubrik — bukan berarti tidak ada yang
            diukur. Sebanyak {ind.terukur} indikator tetap terukur dan dapat diperiksa di bawah.
          </p>
        )}

        {/* Nilai teknis mesin. Selalu diberi konteks "bukan kelulusan". */}
        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Skor teknis AI (ringkasan mesin)</span>
            <span className="text-sm font-semibold text-slate-900">
              {fmtSkorTeknis(ringkasan.ai_technical_score)}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Angka ini hasil analisis mesin, bukan nilai rubrik LSP dan bukan keputusan kelulusan.
          </p>
        </div>

        {/* Dua status rubrik dari dua sistem berbeda. */}
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
            <p className="text-xs font-medium text-amber-900">Rubrik engine (Alumada)</p>
            <p className="mt-0.5 text-sm text-amber-900">{labelStatusRubrikEngine(ringkasan.rubric_status)}</p>
            <p className="mt-1 text-xs text-amber-800">
              Klaim engine atas rubriknya sendiri. Bukan status rubrik LSP.
            </p>
          </div>
          <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
            <p className="text-xs font-medium text-slate-600">Rubrik LSP</p>
            <p className="mt-0.5 text-sm text-slate-900">{labelStatusRubrikLSP(ringkasan.lsp_rubric_status)}</p>
            <p className="mt-1 break-all font-mono text-xs text-slate-500">
              {ringkasan.lsp_rubric_id ?? 'tidak ada rubrik LSP dirujuk'}
            </p>
            {/* Status dan identitas datang dari dua kolom terpisah. Bila status
                terisi tetapi id kosong, itu ketidakkonsistenan data yang harus
                terlihat: rubrik yang "disahkan" tanpa identitas tidak bisa
                ditunjuk, sehingga klaimnya tidak dapat diperiksa. */}
            {!ringkasan.lsp_rubric_id && ringkasan.lsp_rubric_status && (
              <p className="mt-1 text-xs text-amber-800">
                Status rubrik LSP terisi tetapi identitas rubrik tidak. Status tanpa identitas tidak dapat diverifikasi
                ke rubrik mana pun.
              </p>
            )}
          </div>
        </div>

        {/* Status pemetaan indikator -> kriteria LSP. */}
        <div
          className={`rounded-md border px-3 py-2 ${
            dipetakan ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
            {dipetakan ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <HelpCircle className="h-3.5 w-3.5 text-slate-500" />
            )}
            Pemetaan indikator AI ke kriteria LSP: {dipetakan ? 'dipetakan' : 'belum dipetakan'}
          </p>
          {alasan && <p className="mt-1 text-xs text-slate-600">{alasan}</p>}
          {!dipetakan && (
            <p className="mt-1 text-xs text-slate-500">
              Indikator di bawah tetap sah sebagai observasi teknis dan dapat diperiksa. Skor kriteria rubrik LSP tidak
              diterbitkan dari hasil AI selama pemetaan belum disahkan.
            </p>
          )}
        </div>

        {/* Penolakan lain dari backend (bila ada dan belum tercakup di atas). */}
        {ringkasan.penolakan.length > 0 && (
          <details className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
            <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-amber-900">
              <AlertTriangle className="h-3.5 w-3.5" />
              {ringkasan.penolakan.length} catatan penolakan dari backend
            </summary>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-amber-900">
              {ringkasan.penolakan.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </details>
        )}

        <p className="flex items-start gap-1.5 text-xs text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Keputusan akhir milik asesor. Hasil AI tidak menimpa validasi asesor, dan koreksi asesor tidak mengubah
            hasil AI asli.
          </span>
        </p>
      </CardContent>
    </Card>
  )
}

function Baris({ label, nilai, mono }: { label: string; nilai: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1">
      <span className="text-xs text-slate-500">{label}</span>
      <span className={`text-right text-sm text-slate-900 ${mono ? 'font-mono text-xs' : ''}`}>{nilai}</span>
    </div>
  )
}
