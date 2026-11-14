#!/usr/bin/env bash
# Build the frontend (if needed) and serve API + UI on ONE port.
# Environment (venv/deps) is managed by the user — this script only uses
# whatever python is currently active. Activate your env before running.
# Usage: ./run.sh [port]        (default 8760)
set -euo pipefail
cd "$(dirname "$0")"

PORT="${1:-8760}"

PYTHON="${PYTHON:-python}"

if ! command -v "$PYTHON" >/dev/null; then
  echo "ERROR: $PYTHON not found — activate your environment first (e.g. conda activate hult-admission-finder.env)" >&2
  exit 1
fi
if ! "$PYTHON" -c "import uvicorn, fastapi, sqlalchemy" 2>/dev/null; then
  echo "ERROR: uvicorn/fastapi/sqlalchemy missing from the active environment — install requirements.txt yourself" >&2
  exit 1
fi

# 1. build the frontend (skip if dist is newer than src)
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

# 2. seed the database if it doesn't exist
if [ ! -f data/app.db ]; then
  echo "==> seeding database"
  "$PYTHON" -m app.seed.seed
else
  echo "==> database exists (skipping seed)"
fi

echo "==> serving on http://localhost:$PORT"
exec "$PYTHON" -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
