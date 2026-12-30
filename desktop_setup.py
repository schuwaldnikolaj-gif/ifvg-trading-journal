"""Install a per-user shortcut for an existing local IFVG installation."""
import ctypes
import http.client
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import webbrowser

URL = 'http://127.0.0.1:8765/'
NAME = 'Live Up Club - IFVG Journal (Lokal)'
REQUIRED = ('Journal-Lokal.cmd','index.html','bridge/local_server.py','bridge/local.js','bridge/sync.py','bridge/ocr.py','bridge/mt_local.py','bridge/mt_clock.py','bridge/chart_tools.py','chart-tools.js','Chart-KI-einrichten.cmd','MT5-einrichten.cmd','replay.js','replay.css')


def complete(root):
    return all((root/p).is_file() for p in REQUIRED)


def prepare(base, source):
    """Reuse a full installation or stage the packaged files in a fresh directory."""
    root = base/'LiveUpClub'
    if root.is_dir():
        for candidate in [root, root/'Journal-Chart-v2', *root.glob('ifvg-trading-journal*')]:
            if complete(candidate):
                return candidate.resolve()
    if not complete(source):
        missing = ', '.join(p for p in REQUIRED if not (source/p).is_file())
        raise RuntimeError('Bitte das gesamte GitHub-ZIP entpacken. Im Startordner fehlt: '+missing)
    root.mkdir(exist_ok=True)
    target = root/'Journal-Chart-v2'
    if target.exists():
        target = root/'Journal-Chart-v2-Reparatur'
        if complete(target):
            return target.resolve()
        if target.exists():
            raise RuntimeError('Zielordner unvollstaendig: '+str(target))
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        stage = Path(tmp)/'App'
        stage.mkdir()
        files = set(REQUIRED) | {'Screenshot-Ordner.cmd','manifest.json'}
        files.update(p.name for p in source.iterdir() if p.suffix in ('.js','.css'))
        for name in sorted(files):
            dest = stage/name
            dest.parent.mkdir(exist_ok=True)
            shutil.copyfile(source/name,dest)
        shutil.copytree(source/'assets',stage/'assets')
        stage.rename(target)
    return target.resolve()


def running():
    conn = http.client.HTTPConnection('127.0.0.1',8765,timeout=3)
    try:
        try:
            conn.connect()
        except ConnectionRefusedError:
            return False
        conn.request('GET','/')
        response = conn.getresponse()
        if (response.status!=200 or not response.getheader('X-Journal-Revision')
                or b'src="/local.js"' not in response.read(2000000)):
            raise RuntimeError('Port 8765 ist durch ein anderes Programm belegt.')
        return True
    finally:
        conn.close()


def open_window():
    # Keep the Edge profile used to configure the local journal.
    for path in ('Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe'):
        for env in ('ProgramFiles(x86)','ProgramFiles','LOCALAPPDATA'):
            if os.environ.get(env):
                exe = Path(os.environ[env])/path
                if exe.is_file():
                    subprocess.Popen([str(exe),'--app='+URL])
                    return
    webbrowser.open(URL)


def start(root,base):
    if running():
        open_window()
        return
    sys.path.insert(0,str(root/'bridge'))
    from local_server import serve
    with serve(base/'IFVG') as server:
        print('Live Up Club lokal - zum Beenden Strg+C',flush=True)
        open_window()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def app_icon(root):
    png = root/'assets/app-icon-192.png'
    if not png.is_file():
        return ''
    raw = png.read_bytes()
    if raw[:8]!=b'\x89PNG\r\n\x1a\n' or raw[16:24]!=struct.pack('>II',192,192):
        return ''
    target = root/'IFVG-Desktop.ico'
    header = struct.pack('<HHHBBBBHHII',0,1,1,192,192,0,0,1,32,len(raw),22)
    target.write_bytes(header+raw)
    return str(target)


SHORTCUT = r"""
$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('DesktopDirectory')
if (-not $desktop) { throw 'Desktop nicht gefunden' }
$shell = New-Object -ComObject WScript.Shell
$dest = Join-Path $desktop ($env:IFVG_LINK_NAME + '.lnk')
$backup = Join-Path $env:IFVG_APP_ROOT 'Verknuepfungen'
$icon = $null
foreach ($file in Get-ChildItem -LiteralPath $desktop -Filter 'Live Up Club*IFVG*Journal*.lnk' -File) {
    [IO.Directory]::CreateDirectory($backup) | Out-Null
    $copy = Join-Path $backup $file.Name
    if (!(Test-Path -LiteralPath $copy)) { Copy-Item -LiteralPath $file.FullName -Destination $copy }
    if ($file.FullName -ne $dest) {
        $old = $shell.CreateShortcut($file.FullName)
        $path = [Environment]::ExpandEnvironmentVariables(($old.IconLocation -replace ',\s*-?\d+$','').Trim('"'))
        if ($path -match '^[A-Za-z]:\\.*\.ico$' -and (Test-Path -LiteralPath $path -PathType Leaf)) {
            $icon = Join-Path $env:IFVG_APP_ROOT 'LiveUp-Original.ico'
            Copy-Item -LiteralPath $path -Destination $icon -Force
        }
    }
}
if (!$icon) { $icon = $env:IFVG_LOCAL_ICON }
$link = $shell.CreateShortcut($dest)
if ((Test-Path -LiteralPath $dest) -and $link.Description -ne 'IFVG local desktop v1') {
    throw 'Eine andere Verknuepfung mit diesem Namen existiert bereits.'
}
$link.TargetPath = $env:IFVG_PYTHON_EXE
$link.Arguments = '-I "' + $env:IFVG_LOCAL_SCRIPT + '" --start'
$link.WorkingDirectory = $env:IFVG_APP_ROOT
$link.Description = 'IFVG local desktop v1'
$link.WindowStyle = 7
if ($icon) { $link.IconLocation = $icon + ',0' }
$link.Save()
if (!(Test-Path -LiteralPath $dest)) { throw 'Verknuepfung fehlt' }
Start-Process -FilePath $dest
"""


def install(root):
    script = root/'IFVG-Desktop.py'
    if Path(__file__).resolve()!=script.resolve():
        shutil.copyfile(__file__,script)
    env = dict(os.environ,IFVG_PYTHON_EXE=sys.executable,IFVG_APP_ROOT=str(root),
               IFVG_LOCAL_SCRIPT=str(script),IFVG_LOCAL_ICON=app_icon(root),IFVG_LINK_NAME=NAME)
    powershell = Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    subprocess.run([str(powershell),'-NoProfile','-NonInteractive','-Command',SHORTCUT],
                   env=env,check=True)


if __name__=='__main__':
    try:
        base = Path(os.environ['LOCALAPPDATA'])
        source = Path(__file__).resolve().parent
        if sys.argv[1:]==['--start']:
            if not complete(source):
                raise RuntimeError("App unvollstaendig. Bitte Desktop-einrichten.cmd erneut starten.")
            start(source,base)
        else:
            install(prepare(base,source))
    except Exception as exc:
        ctypes.windll.user32.MessageBoxW(None,str(exc)[:400],NAME,16)
        sys.exit(1)
