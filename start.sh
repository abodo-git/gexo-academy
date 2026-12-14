#!/usr/bin/env bash
# Gexo Academy - open the project on this machine.
# ASCII output on purpose: it is read in terminals where the locale may not be UTF-8.
set -u
cd "$(dirname "$0")"

echo "Gexo Academy"
echo

# --- 1. Node ---------------------------------------------------------------
if ! command -v node >/dev/null 2>&1; then
  echo "[1/7] Node.js was not found."
  echo "      Install Node.js 22 or newer from https://nodejs.org, then run ./start.sh again."
  exit 1
fi
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "${NODE_MAJOR:-0}" -lt 22 ]; then
  echo "[1/7] Node.js ${NODE_MAJOR} is too old. This project needs 22 or newer."
  echo "      Install the current LTS from https://nodejs.org, then run ./start.sh again."
  exit 1
fi
echo "[1/7] Node.js ${NODE_MAJOR} found."

# --- 2. Environment file ---------------------------------------------------
node scripts/first-run.mjs || exit 1

# --- 3. Dependencies -------------------------------------------------------
node scripts/ensure-deps.mjs
if [ $? -eq 3 ]; then
  echo "[3/7] Installing dependencies, this takes a minute the first time..."
  if ! npm ci --no-audit --no-fund; then
    echo "[3/7] Installing dependencies failed. Read the npm lines above, then run ./start.sh again."
    exit 1
  fi
else
  echo "[3/7] Dependencies are current."
fi

# --- 4. Database -----------------------------------------------------------
if node scripts/wait-for-db.mjs --check; then
  echo "[4/7] Database already running."
  DB_STARTED=0
else
  echo "[4/7] Starting the database in the background..."
  mkdir -p .dev
  npx tsx scripts/db-server.ts > .dev/db.log 2>&1 &
  DB_PID=$!
  DB_STARTED=1
  if ! node scripts/wait-for-db.mjs --timeout 90; then
    echo "[4/7] The database did not start. Its log is .dev/db.log; the last lines are:"
    tail -n 15 .dev/db.log 2>/dev/null
    exit 1
  fi
fi

# --- 5. Migrations and seed ------------------------------------------------
echo "[5/7] Applying migrations..."
if ! npx tsx scripts/migrate.ts; then
  echo "[5/7] Migrations failed. Read the error above, then run ./start.sh again."
  exit 1
fi
echo "[6/7] Seeding the sample rows..."
if ! npx tsx scripts/seed.ts; then
  echo "[5/7] The seed failed. Read the error above, then run ./start.sh again."
  exit 1
fi

# --- 6. Dev server ---------------------------------------------------------
echo "[7/7] Starting the app at http://127.0.0.1:3000/ar"
if command -v xdg-open >/dev/null 2>&1; then xdg-open "http://127.0.0.1:3000/ar" >/dev/null 2>&1 &
elif command -v open >/dev/null 2>&1; then open "http://127.0.0.1:3000/ar" >/dev/null 2>&1 &
fi
echo
echo "Running. Press Ctrl+C to stop the app."
if [ "${DB_STARTED:-0}" = "1" ]; then
  echo "The database keeps running in the background; its log is .dev/db.log."
fi
echo
exec npm run dev
