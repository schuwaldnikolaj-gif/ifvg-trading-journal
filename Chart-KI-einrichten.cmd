@echo off
setlocal
where ollama >nul 2>nul
if errorlevel 1 (
  echo Bitte zuerst Ollama fuer Windows von https://ollama.com/download/windows installieren.
  echo Danach dieses Fenster schliessen und die Datei erneut starten.
  pause
  exit /b 1
)
echo Dieses optionale Update laedt das lokale Bildmodell gemma3:4b herunter.
echo Mehrere Gigabyte Speicherplatz und Internet erforderlich.
echo Es werden keine Screenshots uebertragen.
choice /C JN /M "Modell jetzt herunterladen"
if errorlevel 2 exit /b 0
ollama pull gemma3:4b
if errorlevel 1 (
  echo Download fehlgeschlagen. Bitte Ollama starten und erneut versuchen.
) else (
  echo Fertig. Ollama muss fuer die Chart-Analyse laufen.
)
pause
