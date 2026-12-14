@echo off
rem Gexo Academy - open the project on this machine.
rem Everything this file prints is ASCII on purpose: a Windows console garbles
rem Arabic whatever the code page, and a script that prints nonsense looks broken
rem even when it worked.
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo Gexo Academy
echo.

rem --- 1. Node -------------------------------------------------------------
where node >nul 2>nul
if errorlevel 1 goto no_node
for /f "delims=." %%v in ('node -p "process.versions.node"') do set "NODE_MAJOR=%%v"
if not defined NODE_MAJOR goto no_node
if %NODE_MAJOR% LSS 22 goto old_node
echo [1/7] Node.js %NODE_MAJOR% found.

rem --- 2. Environment file -------------------------------------------------
node scripts\first-run.mjs
if errorlevel 1 goto failed

rem --- 3. Dependencies -----------------------------------------------------
node scripts\ensure-deps.mjs
if not errorlevel 3 goto deps_ok
echo [3/7] Installing dependencies, this takes a minute the first time...
call npm ci --no-audit --no-fund
if errorlevel 1 goto deps_failed
goto deps_done
:deps_ok
echo [3/7] Dependencies are current.
:deps_done

rem --- 4. Database ---------------------------------------------------------
node scripts\wait-for-db.mjs --check
if not errorlevel 1 goto db_up
echo [4/7] Starting the database in its own window...
start "Gexo Academy database" cmd /k "npx tsx scripts\db-server.ts"
node scripts\wait-for-db.mjs --timeout 90
if errorlevel 1 goto db_failed
goto db_ready
:db_up
echo [4/7] Database already running.
:db_ready

rem --- 5. Migrations and seed ---------------------------------------------
echo [5/7] Applying migrations...
call npx tsx scripts\migrate.ts
if errorlevel 1 goto migrate_failed
echo [6/7] Seeding the sample rows...
call npx tsx scripts\seed.ts
if errorlevel 1 goto migrate_failed

rem --- 6. Dev server -------------------------------------------------------
echo [7/7] Starting the app at http://127.0.0.1:3000/ar
start "" "http://127.0.0.1:3000/ar"
echo.
echo Running. Press Ctrl+C in this window to stop the app.
echo The database keeps running in its own window; close that window to stop it.
echo.
call npm run dev
if errorlevel 1 goto dev_failed
goto end

:no_node
echo [1/7] Node.js was not found.
echo       Install Node.js 22 or newer from https://nodejs.org, then run this file again.
goto failed
:old_node
echo [1/7] Node.js %NODE_MAJOR% is too old. This project needs 22 or newer.
echo       Install the current LTS from https://nodejs.org, then run this file again.
goto failed
:deps_failed
echo [3/7] Installing dependencies failed.
echo       Read the npm lines above. If they mention the network, check the connection
echo       and run this file again. If they mention a lockfile, run: git checkout package-lock.json
goto failed
:db_failed
echo [4/7] The database did not start.
echo       Look at the window titled "Gexo Academy database" for the reason.
echo       Then run this file again; it is safe to run twice.
goto failed
:migrate_failed
echo [5/7] Migrations or seed failed.
echo       Read the error above. If it says the database is not ready, run this file again.
goto failed
:dev_failed
echo [7/7] The app stopped with an error. The lines above say what failed.
goto failed
:failed
echo.
echo Stopped. Nothing was left half-written: running this file again continues from here.
pause
exit /b 1
:end
endlocal
