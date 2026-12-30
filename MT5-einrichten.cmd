@echo off
setlocal
echo Installiert das kostenlose Python-Paket MetaTrader5 und seine Abhaengigkeiten fuer das lokale Journal.
echo Ziel: %LOCALAPPDATA%\IFVG-MT5\packages
pause
where py >nul 2>nul
if errorlevel 1 (
  python -I -m pip install --only-binary=:all: --target "%LOCALAPPDATA%\IFVG-MT5\packages" MetaTrader5
) else (
  py -3 -I -m pip install --only-binary=:all: --target "%LOCALAPPDATA%\IFVG-MT5\packages" MetaTrader5
)
if errorlevel 1 (
  echo Installation fehlgeschlagen. Python-Version und Internetverbindung pruefen.
) else (
  echo Fertig. MetaTrader 5 anmelden und lokales Journal neu starten.
)
pause
