#!/usr/bin/env bash
# Gexo Academy on macOS and Linux (Windows: start.bat).
# One server: the site for visitors at /, the panel at /admin/.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Gexo Academy needs Node.js 18 or newer: https://nodejs.org"
  exit 1
fi

if [ ! -d node_modules/typescript ]; then
  echo "Installing dependencies, first run only..."
  npm install --no-audit --no-fund
fi

npm run build
exec node panel/dist/server/index.js
