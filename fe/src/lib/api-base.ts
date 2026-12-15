// Base URL API untuk request yang dijalankan di browser (fetch data & SSE).
//
// Prioritas:
// 1. VITE_API_BASE_URL bila di-set (vite, import.meta.env).
// 2. process.env.VITE_API_BASE_URL untuk SSR/Cloudflare worker dev.
// 3. process.env.API_BASE_URL (fallback env umum).
// 4. Turunkan dari host yang sedang dibuka (hostname:8080) supaya saat dev server
//    diakses dari device lain (mis. via IP LAN) request tetap mengarah ke mesin dev.
// 5. Fallback localhost untuk SSR/lingkungan tanpa window.
function resolveApiBaseUrl(): string {
  const fromEnv =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
    (typeof process !== 'undefined' && process.env?.VITE_API_BASE_URL) ||
    (typeof process !== 'undefined' && process.env?.API_BASE_URL)
  if (fromEnv) return fromEnv
  if (typeof window !== 'undefined') {
    // Dev lokal: FE berjalan di 3010, API di 8096. Fallback bawaan 8080 adalah
    // warisan konfigurasi LAN; deteksi port dev ini supaya dev lokal tetap jalan
    // walau env VITE belum ter-inject oleh plugin Cloudflare.
    if (window.location.hostname === '127.0.0.1' && window.location.port === '3010') {
      return `${window.location.protocol}//127.0.0.1:8096`
    }
    return `${window.location.protocol}//${window.location.hostname}:8080`
  }
  return 'http://localhost:8080'
}

export const API_BASE_URL = resolveApiBaseUrl()
