#!/usr/bin/env bash
# تشغيل اللوحة على ماك أو لينكس (ويندوز: start.bat)
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "اللوحة تحتاج Node.js 18 أو أحدث: https://nodejs.org"
  exit 1
fi

if [ ! -d node_modules/typescript ]; then
  echo "أثبّت الحِزم أول مرة..."
  npm install --no-audit --no-fund
fi

npm run build
exec node dist/server/index.js
