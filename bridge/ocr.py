"""Offline OCR. Decode only a downscaled JPEG prepared by the app."""
import os
import subprocess
import shutil
import sys
import tempfile
from pathlib import Path

WINDOWS = r"""
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null=[Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime]
$awaiter=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Read-Operation($operation,[type]$kind) {
  $task=$awaiter.MakeGenericMethod($kind).Invoke($null,@($operation))
  $task.GetAwaiter().GetResult()
}
$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (!$engine) { throw 'OCR language missing' }
$file=Read-Operation ([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:IFVG_IMAGE)) ([Windows.Storage.StorageFile])
$stream=Read-Operation ($file.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
$decoder=Read-Operation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap=Read-Operation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$result=Read-Operation ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$result.Lines | ForEach-Object { $_.Text }
"""


def recognize(raw):
    if not raw.startswith(b'\xff\xd8\xff') or len(raw)>1600000:
        raise ValueError('JPEG')
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp)/'chart.jpg'
        path.write_bytes(raw)
        if sys.platform=='win32':
            shell = Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
            args = [str(shell),'-NoProfile','-NonInteractive','-Command',WINDOWS]
        else:
            args = [shutil.which('tesseract') or 'tesseract',str(path),'stdout','--psm','11']
        result = subprocess.run(args,capture_output=True,timeout=25,check=True,
                                env=dict(os.environ,IFVG_IMAGE=str(path)))
        return result.stdout.decode('utf-8-sig',errors='replace')[:12000]
