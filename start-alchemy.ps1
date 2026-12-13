param(
  [switch]$Quiet
)
$ErrorActionPreference = 'Stop'

# All paths derive from this script's own location, so the folder can be moved
# anywhere (or copied to another machine) without editing this file.
$ROOT = Join-Path $PSScriptRoot 'game'
if (-not (Test-Path (Join-Path $ROOT 'src\server.mjs'))) {
  # Fallback: this script copied into game/ itself.
  $ROOT = $PSScriptRoot
}

# Port must match what the core actually reads (config.local.json), otherwise
# the wait loop looks at the wrong port on a fresh install (default 3103).
$PORT = 3103
if ($env:COTTAGE_PORT) { $PORT = [int]$env:COTTAGE_PORT }
$cfgFile = Join-Path $ROOT 'config.local.json'
if (Test-Path $cfgFile) {
  try {
    $raw = [System.Text.Encoding]::UTF8.GetString([System.IO.File]::ReadAllBytes($cfgFile))
    $cfg = $raw | ConvertFrom-Json
    if ($cfg.port) { $PORT = [int]$cfg.port }
  } catch {
    Write-Host "[warn] config.local.json unreadable, falling back to port $PORT"
  }
}

# Node: use COTTAGE_NODE if set, else `node` from PATH, else the DSH runtime copy.
$NODE = $env:COTTAGE_NODE
if (-not $NODE) {
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { $NODE = $cmd.Source }
}
if (-not $NODE) {
  $guess = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
  if (Test-Path $guess) { $NODE = $guess }
}
if (-not $NODE -or -not (Test-Path $NODE)) {
  Write-Host "[fail] node not found. Install Node.js 24+ or set COTTAGE_NODE to node.exe"
  exit 1
}

function Test-Listening {
  $hit = netstat -ano | Select-String ":$PORT\s" | Select-String 'LISTENING'
  return [bool]$hit
}

if (Test-Listening) {
  Write-Host "[skip] port $PORT already listening"
  exit 0
}

if (-not (Test-Path (Join-Path $ROOT 'src\server.mjs'))) {
  Write-Host "[fail] server.mjs not found under $ROOT"
  exit 1
}

# No dist yet means /room returns 404 even though the core starts fine.
if (-not (Test-Path (Join-Path $ROOT 'dist\index.html'))) {
  Write-Host "[warn] dist not built yet - /room will be 404. Run: npm run build"
}

$out = Join-Path $ROOT 'state\core.out.log'
$err = Join-Path $ROOT 'state\core.err.log'
New-Item -ItemType Directory -Force -Path (Join-Path $ROOT 'state') | Out-Null

# Only the standalone adapter talks to us, not the upstream stage patch.
$env:COTTAGE_ADAPTER = '1'

Start-Process -FilePath $NODE -ArgumentList 'src/server.mjs' `
  -WorkingDirectory $ROOT -WindowStyle Hidden `
  -RedirectStandardOutput $out -RedirectStandardError $err | Out-Null

for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 500
  if (Test-Listening) { break }
}

if (Test-Listening) {
  Write-Host "[ok] alchemy cottage started: http://127.0.0.1:$PORT/room"
  exit 0
} else {
  Write-Host "[fail] port $PORT not listening, see $err"
  exit 1
}
