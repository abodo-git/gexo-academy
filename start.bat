@echo off
rem Gexo Academy - Windows launcher.
rem One server: the site for visitors at /, the panel at /admin/.
rem English only, on purpose: Arabic inside a .bat file is mangled by the
rem console codepage, so a message meant to help turns into noise. The Arabic
rem explanation lives in README.md, and both interfaces stay Arabic.
setlocal
cd /d "%~dp0"

rem The map file name is Arabic, so keep the console on UTF-8 for its path.
chcp 65001 >nul

echo.
echo   Gexo Academy
echo   ------------
echo.

where node >nul 2>nul
if errorlevel 1 goto nonode

for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODEMAJOR=%%v
if %NODEMAJOR% LSS 18 goto oldnode

if not exist "node_modules\typescript" (
  echo   Installing dependencies, first run only. This can take a minute...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto installfailed
)

echo   Building the panel and the site...
call npm run build
if errorlevel 1 goto buildfailed

echo.
echo   Starting.
echo   Site for visitors: http://127.0.0.1:4173/
echo   Panel:             http://127.0.0.1:4173/admin/
echo   Prices:            http://127.0.0.1:4173/admin/#/settings
echo   To stop: close this window, or press Ctrl+C.
echo.
node panel\dist\server\index.js
goto end

:nonode
echo   Node.js was not found on this machine.
echo   Gexo Academy needs Node.js once; after that it needs no internet.
echo.
echo   Download the LTS version for Windows from: https://nodejs.org
echo   Then run this file again.
echo.
pause
exit /b 1

:oldnode
echo   Your Node.js is older than version 18. Gexo Academy needs 18 or newer.
echo   Download the current version from: https://nodejs.org
echo.
pause
exit /b 1

:installfailed
echo.
echo   Could not install dependencies. Check the internet connection, then run:
echo       npm install
echo   in this window, and start this file again.
echo.
pause
exit /b 1

:buildfailed
echo.
echo   The TypeScript build failed. The message above names the line.
echo.
pause
exit /b 1

:end
pause
