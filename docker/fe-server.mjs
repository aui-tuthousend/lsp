// Server SSR Node untuk image FE.
//
// Kenapa bukan `vite preview`: preview menjalankan SSR di dalam `workerd`
// (runtime Cloudflare). Workerd MEMBLOKIR fetch ke alamat loopback/privat
// ("connecting to 127.0.0.1:8090 is not allowed") sebagai proteksi SSRF, dan
// stack dev ini memang memanggil API di 127.0.0.1:8090. Server fn login jadi
// gagal dengan "Network connection lost" / "fetch failed" walau API sehat.
//
// Bundle `dist/server/index.js` yang dihasilkan Vite tidak bergantung pada
// workerd (tidak ada import cloudflare:sockets / binding), jadi bisa dijalankan
// langsung di Node. Berkas ini menyajikan aset statis `dist/client` dan
// meneruskan sisanya ke handler SSR.

import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const PORT = Number(process.env.PORT ?? 3010)
const HOST = process.env.HOST ?? '0.0.0.0'
const ROOT = process.env.FE_ROOT ?? '/app'
const CLIENT_DIR = path.join(ROOT, 'dist/client')
const SERVER_ENTRY = path.join(ROOT, 'dist/server/index.js')

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

const mod = await import(SERVER_ENTRY)
const ssrHandler = mod.default ?? mod

if (typeof ssrHandler?.fetch !== 'function') {
  throw new Error(`entry SSR tidak mengekspor fetch(): ${SERVER_ENTRY}`)
}

/** Kirim aset statis bila path cocok; kembalikan true bila sudah ditangani. */
function serveStatic(pathname, res) {
  if (!pathname.startsWith('/assets/') && !MIME[path.extname(pathname)]) return false

  const filePath = path.join(CLIENT_DIR, decodeURIComponent(pathname))
  // Cegah path traversal: hasil resolve wajib tetap di dalam CLIENT_DIR.
  if (!filePath.startsWith(CLIENT_DIR + path.sep)) return false
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return false

  res.setHeader('content-type', MIME[path.extname(filePath)] ?? 'application/octet-stream')
  res.setHeader('cache-control', 'public, max-age=31536000, immutable')
  fs.createReadStream(filePath).pipe(res)
  return true
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? `127.0.0.1:${PORT}`}`)

    if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(url.pathname, res)) return

    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const hasBody = !['GET', 'HEAD'].includes(req.method ?? 'GET') && chunks.length > 0

    const headers = new Headers()
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue
      headers.set(key, Array.isArray(value) ? value.join(', ') : value)
    }

    const request = new Request(url.href, {
      method: req.method,
      headers,
      body: hasBody ? Buffer.concat(chunks) : undefined,
    })

    const response = await ssrHandler.fetch(request, {}, {})
    res.statusCode = response.status

    // Set-Cookie harus diset satu per satu; header lain cukup disalin.
    const cookies = response.headers.getSetCookie?.() ?? []
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() !== 'set-cookie') res.setHeader(key, value)
    })
    if (cookies.length > 0) res.setHeader('set-cookie', cookies)

    res.end(Buffer.from(await response.arrayBuffer()))
  } catch (error) {
    console.error('SSR error:', error)
    if (!res.headersSent) res.statusCode = 500
    res.end('Internal Server Error')
  }
})

server.listen(PORT, HOST, () => {
  console.log(`FE SSR (node) listening on http://${HOST}:${PORT}`)
})
