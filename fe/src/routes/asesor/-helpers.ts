// Token QR persetujuan APL-02 oleh asesor disimpan di browser karena server
// hanya menyimpan hash-nya, sehingga QR yang sama bisa ditampilkan lagi setelah
// refresh. Dipisah dari token asesi (prefix berbeda) agar tidak saling menimpa.
const ASESOR_VERIFY_TOKEN_PREFIX = 'apl02:asesor-verify-token:'

/** Token QR persetujuan asesor terakhir yang diketahui browser. */
export function readAsesorVerifyToken(assessmentId: string): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(ASESOR_VERIFY_TOKEN_PREFIX + assessmentId)
}

export function writeAsesorVerifyToken(assessmentId: string, token: string): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(ASESOR_VERIFY_TOKEN_PREFIX + assessmentId, token)
}
