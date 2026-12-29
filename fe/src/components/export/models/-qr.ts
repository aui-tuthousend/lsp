// Helper QR untuk export: membangun URL verifikasi dan mengubah QR menjadi PNG
// data URL. @react-pdf/renderer membutuhkan gambar raster (bukan SVG), sedangkan
// pratinjau HTML memakai <QRCodeSVG> langsung (lihat *-form-view.tsx).
//
// verifyUrl juga dipakai ulang oleh panel ttd pra-asesmen; rasterisasi PNG hanya
// pada jalur export (modul PDF di-load dinamis oleh dialog).

import { createElement } from 'react'
import { QRCodeSVG } from 'qrcode.react'

/** URL yang dikodekan ke dalam QR: hasil scan membuka halaman /verify/{token}. */
export function verifyUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/verify/${token}`
}

/** Ukuran QR (px) untuk data URL PNG pada PDF. */
const QR_SIZE = 256

/** Cache per token: token yang sama (mis. ttd asesi lintas section) cukup sekali. */
const cache = new Map<string, Promise<string>>()

/** Ubah token verifikasi menjadi PNG data URL untuk dirender di PDF. */
export function qrPngDataUrl(token: string): Promise<string> {
  let promise = cache.get(token)
  if (!promise) {
    // Jangan cache promise yang gagal: hapus entri agar percobaan berikutnya
    // (mis. setelah render ulang) bisa mencoba lagi, bukan mengembalikan error selamanya.
    promise = rasterize(token).catch((e) => {
      cache.delete(token)
      throw e
    })
    cache.set(token, promise)
  }
  return promise
}

/**
 * Rasterisasi QR: serialisasi <QRCodeSVG> menjadi markup SVG (komponen ini tidak
 * memakai effect sehingga render-nya sinkron), lalu gambar markup tersebut ke
 * <canvas> dan ekspor sebagai PNG data URL.
 */
async function rasterize(token: string): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const markup = renderToStaticMarkup(
    createElement(QRCodeSVG, { value: verifyUrl(token), size: QR_SIZE, level: 'M' }),
  )
  const svg = markup.includes('xmlns=')
    ? markup
    : markup.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')

  const image = new Image()
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve()
    image.onerror = () => reject(new Error('Gagal merender QR'))
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })

  const canvas = document.createElement('canvas')
  canvas.width = QR_SIZE
  canvas.height = QR_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D tidak tersedia')
  ctx.drawImage(image, 0, 0, QR_SIZE, QR_SIZE)
  return canvas.toDataURL('image/png')
}
