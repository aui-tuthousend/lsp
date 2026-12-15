#!/usr/bin/env bash
# Wrapper untuk systemd service alumada-server.
#
# systemd memecah argumen ExecStart pada spasi, sehingga path
# "/home/farharzl/Alumada/Machine Learning Project/..." pecah jadi dua argumen.
# Wrapper ini memakai variable bercetak sehingga path ber-spasi aman, lalu
# mengeksekusi server Go dengan flag yang sama seperti proses dev.

set -euo pipefail

ALUMADA=/home/farharzl/Alumada/Machine\ Learning\ Project
export MPSTICK_SRC="$ALUMADA/action-recognition"
export PYTHONUNBUFFERED=1

cd "$ALUMADA/web/backend"

exec /home/farharzl/.local/bin/go run ./cmd/server \
  -addr 127.0.0.1:8081 \
  -frontend ../frontend/dist \
  -infer real \
  -python "$ALUMADA/.venv/bin/python" \
  -infer-script ../sidecar/analyze.py \
  -infer-model ../sidecar/model/lstm_body.pt \
  -ffmpeg /home/farharzl/.hermes/tools/ffmpeg-9.0.1-linux-x64/bin/ffmpeg \
  -ffprobe /home/farharzl/.hermes/tools/ffmpeg-9.0.1-linux-x64/bin/ffprobe