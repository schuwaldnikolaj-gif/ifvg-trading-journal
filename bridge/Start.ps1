# Session-only settings. No credentials in this file or command history.
$ErrorActionPreference = 'Stop'
if (-not $env:IFVG_URL) {
    $env:IFVG_URL = (Read-Host 'Supabase Project URL (https://...supabase.co)').Trim().TrimEnd('/')
}
if (-not $env:IFVG_PUBLIC_KEY) {
    $env:IFVG_PUBLIC_KEY = (Read-Host 'Supabase Publishable Key (kein Secret oder Service Key)').Trim()
}
if (Get-Command py -ErrorAction SilentlyContinue) {
    py -3 (Join-Path $PSScriptRoot 'sync.py')
} else {
    python (Join-Path $PSScriptRoot 'sync.py')
}
