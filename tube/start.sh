#!/usr/bin/env bash
# Mac / Linux: first run installs everything, later runs just start the app.
cd "$(dirname "$0")" || exit 1
command -v python3 >/dev/null || { echo "Install Python 3 first: https://www.python.org/downloads/"; exit 1; }
[ -x .venv/bin/python ] || python3 -m venv .venv || { echo "Could not create .venv"; exit 1; }
.venv/bin/python -m pip install -q -U -r requirements.txt || { echo "Install failed - check the internet connection"; exit 1; }
command -v deno >/dev/null || echo "Tip: install Deno for full video quality: brew install deno"
exec .venv/bin/python server.py
