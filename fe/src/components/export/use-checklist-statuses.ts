// Hook bersama untuk menghitung status "Daftar Periksa Kelengkapan Dokumen
// Asesi" dari data permohonan + formulir pra-asesmen. Dipakai oleh kedua dialog
// export (Permohonan & Pra-Asesmen) agar ceklis terisi otomatis.
//
// Status hanya ditentukan setelah query selesai; bila masih memuat atau gagal,
// item dibiarkan kosong (undefined) agar tidak salah menandai 'TIDAK'.
//
// Bagian INSTRUMEN ASESMEN dihitung dinamis: daftar instrumen (FR.MAPA.02)
// hanya muncul setelah FR.AK.07 disetujui KEDUA pihak (asesi & asesor). Status
// dipetakan lewat id item yang stabil (bukan nomor urut).
//
// Modul ini TIDAK memuat @react-pdf/renderer.

import type { Session } from '@/lib/auth/types'
import {
  useAK07,
  useAgreement,
  useAppeal,
  useApplicationInstruments,
  useFeedback,
  useRecord,
} from '@/components/pra-asesmen/-api'
import type { ChecklistInstrument, ChecklistStatus, ChecklistStatuses } from './models/-checklist'

/** 'ada'/'tidak' bila query selesai; undefined bila masih memuat atau gagal. */
function statusOf(isSuccess: boolean, hasValue: boolean): ChecklistStatus | undefined {
  if (!isSuccess) return undefined
  return hasValue ? 'ada' : 'tidak'
}

/** Daftar instrumen unik (dedup per kode) & terurut deterministik per kode. */
function dedupeInstruments(
  entries: { instrument_code: string; instrument_name: string }[] | undefined,
): ChecklistInstrument[] {
  const seen = new Set<string>()
  const list: ChecklistInstrument[] = []
  for (const entry of entries ?? []) {
    if (seen.has(entry.instrument_code)) continue
    seen.add(entry.instrument_code)
    list.push({ code: entry.instrument_code, name: entry.instrument_name })
  }
  list.sort((a, b) => a.code.localeCompare(b.code))
  return list
}

/** Hasil hook: peta status (per id) + daftar instrumen (bila AK.07 disetujui). */
export type ChecklistResult = {
  statuses: ChecklistStatuses
  /** Daftar instrumen; `undefined` bila FR.AK.07 belum disetujui kedua pihak. */
  instruments: ChecklistInstrument[] | undefined
}

/**
 * Status tiap item ceklis + daftar instrumen. `base` berasal dari data yang
 * sudah dimuat dialog (keberadaan APL-02 dan kelengkapan berkas persyaratan
 * wajib). Nilai `undefined` = belum dapat ditentukan (data masih dimuat).
 */
export function useChecklistStatuses(
  applicationId: string,
  session: Session | null,
  base: { apl02Exists: boolean | undefined; requiredDocsComplete: boolean | undefined },
): ChecklistResult {
  const ak07 = useAK07(applicationId, session)
  const appeal = useAppeal(applicationId, session)
  const agreement = useAgreement(applicationId, session)
  const instruments = useApplicationInstruments(applicationId, session)
  const record = useRecord(applicationId, session)
  const feedback = useFeedback(applicationId, session)

  // Instrumen baru ditentukan setelah FR.AK.07 disetujui asesi & asesor.
  const ak07ApprovedByBoth =
    ak07.data?.signatures.asesi_scanned === true && ak07.data?.signatures.asesor_scanned === true
  const instrumentList = ak07ApprovedByBoth ? dedupeInstruments(instruments.data?.entries) : undefined

  const statuses: ChecklistStatuses = {
    apl01: 'ada', // FR.APL.01 — permohonan itu sendiri selalu ada
    docs: base.requiredDocsComplete === undefined ? undefined : base.requiredDocsComplete ? 'ada' : 'tidak',
    apl02: base.apl02Exists === undefined ? undefined : base.apl02Exists ? 'ada' : 'tidak',
    ak07: statusOf(ak07.isSuccess, Boolean(ak07.data?.form)), // FR.AK.07
    ak04: statusOf(appeal.isSuccess, Boolean(appeal.data?.form)), // FR.AK.04
    ak01: statusOf(agreement.isSuccess, Boolean(agreement.data?.form)), // FR.AK.01
    ak02: statusOf(record.isSuccess, Boolean(record.data?.form)), // FR.AK.02
    ak03: statusOf(feedback.isSuccess, Boolean(feedback.data?.form)), // FR.AK.03
  }
  // Tiap baris instrumen tersedia ('ada') saat daftar instrumen muncul.
  for (const instrument of instrumentList ?? []) {
    statuses[`instr:${instrument.code}`] = 'ada'
  }

  return { statuses, instruments: instrumentList }
}
