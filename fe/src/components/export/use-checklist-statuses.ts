// Hook bersama untuk menghitung status "Daftar Periksa Kelengkapan Dokumen
// Asesi" dari data permohonan + formulir pra-asesmen. Dipakai oleh kedua dialog
// export (Permohonan & Pra-Asesmen) agar ceklis terisi otomatis.
//
// Status hanya ditentukan setelah query selesai; bila masih memuat atau gagal,
// item dibiarkan kosong (undefined) agar tidak salah menandai 'TIDAK'.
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
import type { ChecklistStatus, ChecklistStatuses } from './models/-checklist'

/** 'ada'/'tidak' bila query selesai; undefined bila masih memuat atau gagal. */
function statusOf(isSuccess: boolean, hasValue: boolean): ChecklistStatus | undefined {
  if (!isSuccess) return undefined
  return hasValue ? 'ada' : 'tidak'
}

/**
 * Status tiap item ceklis. `base` berasal dari data yang sudah dimuat dialog
 * (keberadaan APL-02 dan kelengkapan berkas persyaratan wajib). Nilai
 * `undefined` = belum dapat ditentukan (data masih dimuat).
 */
export function useChecklistStatuses(
  applicationId: string,
  session: Session | null,
  base: { apl02Exists: boolean | undefined; requiredDocsComplete: boolean | undefined },
): ChecklistStatuses {
  const ak07 = useAK07(applicationId, session)
  const appeal = useAppeal(applicationId, session)
  const agreement = useAgreement(applicationId, session)
  const instruments = useApplicationInstruments(applicationId, session)
  const record = useRecord(applicationId, session)
  const feedback = useFeedback(applicationId, session)

  // Instrumen (FR.AI.01 / FR.IA.02 / FR.IA.03 / FR.IA.05-06) dianggap tersedia
  // bila peta instrumen (MAPA.02) sudah memiliki entri.
  const instrumentStatus = statusOf(instruments.isSuccess, (instruments.data?.entries?.length ?? 0) > 0)

  return {
    '1': 'ada', // FR.APL.01 — permohonan itu sendiri selalu ada
    '2': base.requiredDocsComplete === undefined ? undefined : base.requiredDocsComplete ? 'ada' : 'tidak',
    '3': base.apl02Exists === undefined ? undefined : base.apl02Exists ? 'ada' : 'tidak',
    '5': statusOf(ak07.isSuccess, Boolean(ak07.data?.form)), // FR.AK.07
    '6': statusOf(appeal.isSuccess, Boolean(appeal.data?.form)), // FR.AK.04
    '7': statusOf(agreement.isSuccess, Boolean(agreement.data?.form)), // FR.AK.01
    '8': instrumentStatus,
    '9': instrumentStatus,
    '10': instrumentStatus,
    '11': instrumentStatus,
    '12': statusOf(record.isSuccess, Boolean(record.data?.form)), // FR.AK.02
    '13': statusOf(feedback.isSuccess, Boolean(feedback.data?.form)), // FR.AK.03
  }
}
