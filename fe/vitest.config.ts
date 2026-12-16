import viteReact from '@vitejs/plugin-react'
import tsConfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'

/**
 * Konfigurasi uji terpisah dari `vite.config.ts` dengan sengaja.
 *
 * `vite.config.ts` memuat plugin Cloudflare Workers dan TanStack Start yang
 * mengubah lingkungan build untuk SSR. Keduanya tidak dibutuhkan (dan gagal)
 * saat menjalankan komponen di jsdom, jadi konfigurasi uji hanya memakai yang
 * diperlukan: alias path dan transformasi JSX.
 */
export default defineConfig({
  // vite-tsconfig-paths mengetikkan plugin terhadap versi Vite milik root
  // proyek, sementara vitest membawa Vite-nya sendiri; cast ini hanya soal
  // tipe, plugin-nya identik saat runtime.
  plugins: [tsConfigPaths() as never, viteReact() as never],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
})
