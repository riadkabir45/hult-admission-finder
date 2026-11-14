#!/usr/bin/env bash
# Build the frontend (if needed) and serve API + UI on ONE port.
# Usage: ./run.sh [port]        (default 8760)
set -euo pipefail
cd "$(dirname "$0")"

PORT="${1:-8760}"
VENV=".venv/bin"

# 1. virtualenv + deps (first run only, or when requirements changed)
if [ ! -x "$VENV/python" ]; then
  echo "==> creating virtualenv"
  python3 -m venv .venv
fi
if ! "$VENV/bin/pip" show -q uvicorn >/dev/null 2>&1 || [ requirements.txt -nt .venv/.req-hash ] 2>/dev/null; then
  echo "==> installing python deps"
  "$VENV/pip" install -q -r requirements.txt
  touch .venv/.req-hash 2>/dev/null || true
fi

# 2. build the frontend (skip if dist is newer than src)
NEED_BUILD=0
if [ ! -f web/dist/index.html ]; then
  NEED_BUILD=1
elif [ -n "$(find web/src web/public web/index.html web/vite.config.js -newer web/dist/index.html -print -quit 2>/dev/null)" ]; then
  NEED_BUILD=1
fi
if [ "$NEED_BUILD" = 1 ]; then
  echo "==> building frontend"
  (cd web && npm install --silent && npm run build --silent)
else
  echo "==> frontend up to date (skipping build)"
fi

# 3. seed the database if it doesn't exist
if [ ! -f data/app.db ]; then
  echo "==> seeding database"
  "$VENV/python" -m app.seed.seed
else
  echo "==> database exists (skipping seed)"
fi

echo "==> serving on http://localhost:$PORT"
exec "$VENV/uvicorn" app.main:app --host 0.0.0.0 --port "$PORT"
