#!/usr/bin/env bash
# Mac / Linux: first run installs everything, later runs just start the app.
cd "$(dirname "$0")"
command -v python3 >/dev/null || { echo "Install Python 3 first: https://www.python.org/downloads/"; exit 1; }
[ -d .venv ] || python3 -m venv .venv
. .venv/bin/activate
pip install -q -U -r requirements.txt
command -v deno >/dev/null || echo "Tip: install Deno for full video quality: curl -fsSL https://deno.land/install.sh | sh"
( sleep 2; (command -v open && open http://localhost:8787) || (command -v xdg-open && xdg-open http://localhost:8787) ) >/dev/null 2>&1 &
python server.py
