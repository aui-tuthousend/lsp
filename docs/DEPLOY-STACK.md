# Menjalankan LSP sebagai Stack Permanen (tanpa run manual)

Sebelumnya project hanya jalan lewat `make dev` / `make worker` di terminal — mati
saat terminal ditutup dan tidak kembali setelah reboot. Sekarang seluruh stack
berjalan sebagai service yang naik otomatis.

## Arsitektur

| Komponen | Cara jalan | Port | Auto-start |
|---|---|---|---|
| Postgres | container `lsp-postgres` | 5432 | `restart: unless-stopped` |
| Dragonfly (Redis) | container `lsp-dragonfly` | **6380** → 6379 | `restart: unless-stopped` |
| API (Go) | container `lsp-api` | 8090 | `restart: unless-stopped` |
| Worker (Go) | container `lsp-worker` | — | `restart: unless-stopped` |
| FE (TanStack SSR) | container `lsp-fe` | 3010 | `restart: unless-stopped` |
| Server ML Alumada | systemd **user** service | 8081 | `systemctl --user enable` + linger |

Alumada sengaja **tidak** dikontainerisasi: image torch+mediapipe+model ±2,5 GB
tidak muat di disk host (sisa ±2,4 GB saat setup). Ia dikelola systemd user
service karena butuh venv Python dan ffmpeg dari host.

## Perintah harian

```bash
make stack-ps      # status seluruh stack
make stack-logs    # ikuti log
make stack-up      # build + naikkan (setelah ubah kode)
make stack-down    # hentikan (data tetap)

make alumada-start # nyalakan server ML
make alumada-stop  # hentikan server ML
```

Setelah reboot semua naik sendiri — tidak perlu perintah apa pun.

## Prasyarat auto-start setelah reboot

```bash
sudo systemctl enable docker          # daemon Docker
loginctl enable-linger farharzl       # systemd user service tanpa login
```

Keduanya sudah diaktifkan di mesin ini (`Linger=yes`, docker `enabled`).

## Keputusan teknis yang tidak boleh dibalik tanpa alasan

- **`network_mode: host` untuk api/worker/fe.** Endpoint dev memakai `127.0.0.1`
  untuk Postgres, Redis, dan Alumada. Mode bridge akan memutus ketiganya.
- **Dragonfly di port host 6380.** `6379` sudah dipakai container `okegarden-redis`;
  API/worker karena itu memakai `REDIS_ADDR=127.0.0.1:6380`.
- **FE di port 3010.** `3000` dipakai container `virtual-office`.
- **SSR FE dijalankan di Node, bukan `vite preview`/workerd.** `vite preview`
  menjalankan SSR di dalam `workerd` (runtime Cloudflare) yang memblokir fetch
  ke alamat loopback/privat ("connecting to 127.0.0.1:8090 is not allowed") —
  proteksi SSRF bawaan. Karena server fn (login, register, dll.) memanggil API
  di `127.0.0.1:8090`, login gagal dengan "fetch failed" walau API sehat. Image
  runtime memakai `docker/fe-server.mjs` yang menyajikan `dist/client` dan
  meneruskan sisanya ke handler SSR `dist/server/index.js` di Node polos.
- **`.env.local` tidak boleh masuk build context.** Vite membaca `fe/.env.local`
  saat build dan membakar `API_BASE_URL` (port 8096) ke bundle server. Pattern
  `**/.env.*` di `docker/fe.Dockerfile.dockerignore` mencegahnya.
- **Storage lokal lewat bind-mount `./.data/storage`.** Container berjalan sebagai
  uid 1000 sehingga named volume milik root tidak bisa ditulis. Bind-mount juga
  membuat berkas unggahan terlihat dari host.
- **Alumada dijalankan lewat `scripts/alumada-server.sh`, bukan ExecStart langsung.**
  systemd memecah ExecStart pada spasi sehingga path
  `.../Machine Learning Project/.venv/bin/python` terpotong menjadi
  `.../Machine`. Server **tidak** gagal start — ia diam-diam jatuh ke analyzer
  mock (`is_demo: true`, kelas `dribble`/`rest`) dan LSP melaporkan
  `alumada response has no segmentation block`. Wrapper memakai variabel
  bercetak agar path ber-spasi aman.

## Verifikasi yang sudah dilakukan

Uji end-to-end lewat container penuh (bukan proses host):

```
POST /asesmen-jarak-jauh/jobs/{application_id}  → job PENDING
worker cycle                                    → PENDING → PROCESSING → DONE (~30 s)
hasil                                           → dominant s2_g3, 7 movements, fps 29,87
```

Model yang dipakai terkonfirmasi asli: `is_demo: false`, `model.name: lstm_body`,
`source: pytorch`, 16 kelas `s1_g1..s4_g4`, geometri window 128/16.

Restart policy diuji dengan `kill -9` pada PID 1 container worker: container naik
sendiri dalam hitungan detik.

## Yang belum

- Semua movement masih `boundary_source = PROPOSED`. Skor teknik baru dihitung
  setelah asesor memverifikasi batas (F3: editor verifikasi batas, belum ada di FE).
- Rubrik (F4) masih kosong; `INSERT` rubrik belum punya UI.
- `docker-compose.prod.yml` (VPS) belum punya service worker dan FE.
