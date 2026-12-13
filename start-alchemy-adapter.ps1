param(
  [string]$Targets = '',
  [string]$At = '',
  [string]$BridgeDir = '',
  [string]$BulletinTargets = '',
  [switch]$Quiet
)
$ErrorActionPreference = 'Stop'

# All paths derive from this script's own location (see start-alchemy.ps1).
$ROOT = Join-Path $PSScriptRoot 'game'
if (-not (Test-Path (Join-Path $ROOT 'bridge-adapter.mjs'))) {
  $ROOT = $PSScriptRoot
}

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

# Every identity value comes from parameters or environment variables.
# Nothing about a specific person/group is baked in: a fresh copy configured
# with nothing simply runs without sending QQ messages.
#
# LOCAL FALLBACK (2026-11-13): startup used to depend on COTTAGE_* being set in
# the parent shell. Anything launching this script in a clean environment --
# qq-bridge\start-all.ps1 does exactly that -- therefore started an adapter
# that ran the logic and silently sent nothing. Reboot after reboot the only
# visible symptom was "the bot is home, doing nothing" in the group.
# So: still env-first, but read game\config.local.adapter.json when an env
# value is missing. That file holds this machine's own paths and ids and is
# excluded from the shared package (name matches config.local), so a fresh
# copy elsewhere still runs without QQ.
$localAdapter = Join-Path $ROOT 'config.local.adapter.json'
if (Test-Path $localAdapter) {
  try {
    $rawA = [System.Text.Encoding]::UTF8.GetString([System.IO.File]::ReadAllBytes($localAdapter))
    $la = $rawA | ConvertFrom-Json
    if (-not $BridgeDir -and $la.bridgeDir) { $BridgeDir = [string]$la.bridgeDir }
    if (-not $Targets -and $la.targets) { $Targets = [string]$la.targets }
    if (-not $BulletinTargets -and $la.bulletinTargets) { $BulletinTargets = [string]$la.bulletinTargets }
    if (-not $At -and $la.at) { $At = [string]$la.at }
    if (-not $env:COTTAGE_GATEWAY_KEY_FILE -and $la.gatewayKeyFile) {
      $env:COTTAGE_GATEWAY_KEY_FILE = [string]$la.gatewayKeyFile
    }
  } catch {
    Write-Host "[warn] config.local.adapter.json is not valid JSON, ignoring it"
  }
}

if (-not $BridgeDir) { $BridgeDir = $env:COTTAGE_BRIDGE_DIR }
if (-not $Targets) { $Targets = $env:COTTAGE_TARGETS }
if (-not $BulletinTargets) { $BulletinTargets = $env:COTTAGE_BULLETIN_TARGETS }
if (-not $At) { $At = $env:COTTAGE_AT }

# Core port comes from the same config.local.json the adapter reads.
$CORE_PORT = 3103
$cfgFile = Join-Path $ROOT 'config.local.json'
if (Test-Path $cfgFile) {
  try {
    $raw = [System.Text.Encoding]::UTF8.GetString([System.IO.File]::ReadAllBytes($cfgFile))
    $cfg = $raw | ConvertFrom-Json
    if ($cfg.port) { $CORE_PORT = [int]$cfg.port }
  } catch {}
}

function Get-AdapterPid {
  # The --alchemy flag is a harmless marker: Win32_Process cannot report the
  # working directory, and the original adapter runs as plain
  # "bridge-adapter.mjs", so the flag is the only reliable way to tell them apart.
  $procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue
  foreach ($p in $procs) {
    if ($p.CommandLine -match 'bridge-adapter\.mjs' -and $p.CommandLine -match '--alchemy') {
      return [int]$p.ProcessId
    }
  }
  return 0
}

$existing = Get-AdapterPid
if ($existing -gt 0) {
  if (-not $Quiet) {
    Write-Host "[skip] alchemy adapter already running (pid $existing)"
  }
  exit 0
}

$stateDir = Join-Path $ROOT 'state'
New-Item -ItemType Directory -Force -Path $stateDir | Out-Null
$out = Join-Path $stateDir 'adapter.out.log'
$err = Join-Path $stateDir 'adapter.err.log'

if ($BridgeDir) { $env:COTTAGE_BRIDGE_DIR = $BridgeDir }
if ($Targets) { $env:COTTAGE_TARGETS = $Targets }
if ($BulletinTargets) { $env:COTTAGE_BULLETIN_TARGETS = $BulletinTargets }
if ($At) { $env:COTTAGE_AT = $At }

Start-Process -FilePath $NODE -ArgumentList 'bridge-adapter.mjs','--alchemy' -WorkingDirectory $ROOT -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err | Out-Null

# node takes a couple of seconds to boot; poll up to 15s before calling it a failure
$found = 0
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 500
  $found = Get-AdapterPid
  if ($found -gt 0) { break }
}

if ($found -gt 0) {
  Write-Host "[ok] alchemy adapter started (pid $found)"
  Write-Host "     core=http://127.0.0.1:$CORE_PORT  bridge=$BridgeDir"
  Write-Host "     targets=$Targets"
  Write-Host "     log=$out"
  exit 0
}

Write-Host "[fail] adapter did not start, see $err"
exit 1
