@echo off
rem Double-click to start the Student Success Dashboard and open it in your browser.
rem Keep this window open while you use the app; close it to stop the app.
setlocal
cd /d "%~dp0"
title Student Success Dashboard
set "URL=http://localhost:3000"
rem Don't send Next.js's anonymous usage data from this local app.
set NEXT_TELEMETRY_DISABLED=1

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js isn't installed. Get the LTS version from https://nodejs.org, then run this again.
  pause
  exit /b 1
)

rem Already running (another launcher window is open): just open the browser.
netstat -ano | findstr /r /c:":3000 .*LISTENING" >nul
if not errorlevel 1 (
  echo The dashboard is already running. Opening %URL% ...
  start "" "%URL%"
  timeout /t 3 >nul
  exit /b 0
)

if not exist "node_modules\.bin\next.cmd" (
  echo First run: installing packages. This takes a minute or two...
  rem --ignore-scripts: the database driver ships a ready-made Windows build, but npm would
  rem otherwise try to compile it, which needs Visual Studio. esbuild's setup is run by hand.
  call npm install --ignore-scripts --no-audit --no-fund
  if errorlevel 1 goto :failed
  node node_modules\esbuild\install.js
  if errorlevel 1 goto :failed
)

if not exist "data\app.db" (
  echo Creating an empty dashboard...
  call npm run db:fresh
  if errorlevel 1 goto :failed
)

rem Open the browser once the app answers (the first page takes a few seconds to build).
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 90; $i++) { try { Invoke-WebRequest '%URL%' -UseBasicParsing -TimeoutSec 60 | Out-Null; Start-Process '%URL%'; break } catch { Start-Sleep -Seconds 1 } }"

echo.
echo Starting the dashboard at %URL%
echo Your browser opens when it's ready. Keep this window open; close it to stop the app.
echo.
call npm run dev
exit /b 0

:failed
echo.
echo Something went wrong (see above).
pause
exit /b 1
