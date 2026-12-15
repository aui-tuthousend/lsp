import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import tsConfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  server: {
    port: 3000,
  },
  define: {
    // Dev lokal: env VITE_API_BASE_URL mesti tersedia di browser walaupun
    // @cloudflare/vite-plugin tidak meng-inject import.meta.env VITE_*.
    'import.meta.env.VITE_API_BASE_URL': JSON.stringify(
      process.env.VITE_API_BASE_URL ?? process.env.API_BASE_URL ?? 'http://127.0.0.1:8090',
    ),
    'process.env.VITE_API_BASE_URL': JSON.stringify(
      process.env.VITE_API_BASE_URL ?? process.env.API_BASE_URL ?? 'http://127.0.0.1:8090',
    ),
    'process.env.API_BASE_URL': JSON.stringify(
      process.env.API_BASE_URL ?? process.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8090',
    ),
  },
  plugins: [
    // Target deploy: Cloudflare Workers (lihat wrangler.jsonc).
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tsConfigPaths(),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})
