// Helper export PDF: ubah URL gambar tanda tangan (mis. presigned R2) menjadi
// data URL sebelum diserahkan ke @react-pdf/renderer.
//
// @react-pdf memuat gambar via fetch (tunduk CORS), berbeda dari <img> di
// pratinjau HTML yang tampil tanpa CORS. Meng-inline gambar sebagai data URL
// membuat render PDF tidak lagi bergantung pada CORS bucket.

import type { Apl01FormData } from './-apl01'
import type { Apl02FormData } from './-apl02'
import type { PraSectionData, PraSigner } from './-pra-sections'

/** Ambil gambar dari URL lalu ubah menjadi data URL; fallback ke URL asal bila gagal. */
async function toDataUrl(url: string): Promise<string> {
  try {
    const response = await fetch(url)
    if (!response.ok) return url
    const blob = await response.blob()
    return await new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : url)
      reader.onerror = () => resolve(url)
      reader.readAsDataURL(blob)
    })
  } catch {
    return url
  }
}

/** Resolver ber-cache: gambar yang sama (mis. ttd asesi) hanya di-fetch sekali. */
function makeResolver() {
  const cache = new Map<string, Promise<string>>()
  return (url?: string): Promise<string | undefined> => {
    if (!url) return Promise.resolve(undefined)
    if (url.startsWith('data:')) return Promise.resolve(url)
    let promise = cache.get(url)
    if (!promise) {
      promise = toDataUrl(url)
      cache.set(url, promise)
    }
    return promise
  }
}

/**
 * Ganti seluruh URL ttd (APL-01/APL-02 + section pra-asesmen) dengan data URL
 * agar dapat dirender di PDF tanpa terhalang CORS.
 */
export async function inlineSignatureImages({
  apl01,
  apl02,
  sections,
}: {
  apl01?: Apl01FormData | null
  apl02?: Apl02FormData | null
  sections?: PraSectionData[]
}) {
  const resolve = makeResolver()

  const nextApl01 = apl01 ? { ...apl01, signatureUrl: await resolve(apl01.signatureUrl) } : apl01
  const nextApl02 = apl02
    ? {
        ...apl02,
        asesiSignatureUrl: await resolve(apl02.asesiSignatureUrl),
        asesorSignatureUrl: await resolve(apl02.asesorSignatureUrl),
      }
    : apl02
  const nextSections = sections
    ? await Promise.all(
        sections.map(async (section) =>
          section.signers
            ? {
                ...section,
                signers: await Promise.all(
                  section.signers.map(
                    async (signer): Promise<PraSigner> => ({
                      ...signer,
                      signatureUrl: await resolve(signer.signatureUrl),
                    }),
                  ),
                ),
              }
            : section,
        ),
      )
    : sections

  return { apl01: nextApl01, apl02: nextApl02, sections: nextSections }
}
