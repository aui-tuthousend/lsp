import { apiFetch } from './api'
import type { Session } from './auth/types'

/** Tujuan unggah, sesuai nama field dokumen di profil asesi / bukti APL-01 & APL-02. */
export type UploadPurpose = 'photo' | 'ktp_file' | 'cv_file' | 'npwp_file' | 'document' | 'evidence' | 'video' | 'batas' | 'signature_file'

type PresignResponse = {
  object_key: string
  upload_url: string
  expires_in: number
}

/**
 * Unggah file langsung ke object storage lewat presigned URL, lalu kembalikan
 * object key-nya. Backend hanya menyimpan key ini (bucket privat).
 * `documentTypeId` wajib untuk purpose `document` agar tipe berkas dibatasi
 * sesuai jenis dokumen (divalidasi backend saat presign).
 */
export async function uploadFile(
  file: File,
  purpose: UploadPurpose,
  documentTypeId?: string,
  session?: Session | null,
): Promise<string> {
  const presign = await apiFetch<PresignResponse>('/uploads/presign', session, {
    method: 'POST',
    body: JSON.stringify({
      purpose,
      content_type: file.type,
      ...(documentTypeId ? { document_type_id: documentTypeId } : {}),
    }),
  })

  const res = await fetch(presign.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  })
  if (!res.ok) throw new Error(`Upload gagal (${res.status})`)

  return presign.object_key
}
