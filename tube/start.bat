@echo off
rem Windows: double-click. First run installs everything, later runs just start the app.
cd /d "%~dp0"
where python >nul 2>nul || (echo Install Python 3 from https://www.python.org/downloads/ ^(tick "Add to PATH"^) & pause & exit /b)
if not exist .venv python -m venv .venv
call .venv\Scripts\activate.bat
pip install -q -U -r requirements.txt
where deno >nul 2>nul || winget install -e --id DenoLand.Deno --accept-source-agreements --accept-package-agreements
start "" http://localhost:8787
python server.py
pause
