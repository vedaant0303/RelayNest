#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Starting RelayNest development environment..."

if [[ "${1:-}" == "--with-signaling" ]]; then
  echo "Starting signaling server on 127.0.0.1:8787..."
  (cd "$ROOT_DIR" && cargo run -p relaynest-signaling-server) &
  SIGNALING_PID=$!
  trap 'kill "$SIGNALING_PID" 2>/dev/null || true' EXIT
fi

FRONTEND_DIR="$ROOT_DIR/apps/desktop/frontend"
if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
  echo "Installing frontend dependencies..."
  (cd "$FRONTEND_DIR" && npm install)
fi

echo "Starting Vite frontend dev server..."
cd "$FRONTEND_DIR"
npm run dev
