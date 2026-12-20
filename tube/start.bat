@echo off
rem Windows: double-click. First run installs everything, later runs just start the app.
setlocal
cd /d "%~dp0"
title TubeLite

rem --- find a real Python (the Microsoft Store shortcut "python" does not count)
set "PY="
py -3 -c "import sys" >nul 2>nul && set "PY=py -3"
if not defined PY python -c "import sys" >nul 2>nul && set "PY=python"
if not defined PY (
  echo.
  echo  [X] Python is not installed.
  echo      1. Download it from https://www.python.org/downloads/
  echo      2. In the installer, tick "Add python.exe to PATH"
  echo      3. Run start.bat again
  start "" https://www.python.org/downloads/
  goto :fail
)
echo  [OK] Python found

if not exist ".venv\Scripts\python.exe" (
  echo  Creating environment - first run only...
  %PY% -m venv .venv || (echo  [X] Could not create .venv & goto :fail)
)

echo  Installing / updating yt-dlp...
".venv\Scripts\python.exe" -m pip install -q -U -r requirements.txt || (echo  [X] Install failed - check the internet connection & goto :fail)
echo  [OK] Ready

where deno >nul 2>nul || (
  echo  Installing Deno - needed for full video quality - first run only...
  winget install -e --id DenoLand.Deno --accept-source-agreements --accept-package-agreements >nul 2>nul
)

echo.
".venv\Scripts\python.exe" server.py
echo.
echo  The server stopped. Copy the text above and send it if you need help.
:fail
echo.
pause
