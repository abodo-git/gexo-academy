@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo.
echo   لوحة إنتاج Gexo Academy
echo   ----------------------
echo.

where node >nul 2>nul
if errorlevel 1 goto nonode

for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODEMAJOR=%%v
if %NODEMAJOR% LSS 18 goto oldnode

if not exist "node_modules\typescript" (
  echo   أثبّت الحِزم أول مرة، وقد يأخذ دقيقة...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto installfailed
)

echo   أبني الواجهة والخادم من TypeScript...
call npm run build
if errorlevel 1 goto buildfailed

echo   أشغّل اللوحة، وسيفتح المتصفح وحده.
echo   لإيقافها: أغلق هذه النافذة أو اضغط Ctrl+C.
echo.
node dist\server\index.js
goto end

:nonode
echo   لم أجد Node.js على هذا الجهاز.
echo   اللوحة تحتاج Node.js مرة واحدة فقط، وبعدها لا تحتاج إنترنت.
echo.
echo   نزّله من: https://nodejs.org  (نسخة LTS لويندوز)
echo   ثم افتح هذا الملف مرة أخرى.
echo.
pause
exit /b 1

:oldnode
echo   نسخة Node.js عندك أقدم من 18، واللوحة تحتاج 18 أو أحدث.
echo   نزّل النسخة الحالية من: https://nodejs.org
echo.
pause
exit /b 1

:installfailed
echo.
echo   فشل تثبيت الحِزم. تأكد من اتصال الإنترنت، ثم جرّب:
echo       npm install
echo   في هذه النافذة نفسها.
echo.
pause
exit /b 1

:buildfailed
echo.
echo   فشل بناء TypeScript. الرسالة أعلاه تقول السطر.
echo.
pause
exit /b 1

:end
pause
