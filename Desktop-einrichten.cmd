@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python -I desktop_setup.py
) else (
  py -3 -I desktop_setup.py
)
if errorlevel 1 (
  echo Installation nicht abgeschlossen. Bitte beide Dateien zusammen entpacken und Python 3 pruefen.
  pause
)
