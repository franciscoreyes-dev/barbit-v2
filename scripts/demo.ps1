param([switch]$Verify)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
function Invoke-BarbitStep([string]$Program, [string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Program failed ($LASTEXITCODE)" }
}
# Only the server binaries are cached. Every invocation creates a new cluster.
$cache = Join-Path (Get-Location) '.local'
$bin = Join-Path $cache 'node_modules/@embedded-postgres/windows-x64/native/bin'
if (!(Test-Path "$bin/pg_ctl.exe")) {
  New-Item -Path $cache -ItemType Directory -Force | Out-Null
  Invoke-BarbitStep npm.cmd @('install','--prefix',$cache,'--no-save','--ignore-scripts','--no-audit','--no-fund','@embedded-postgres/windows-x64@17.12.0-beta.19')
}
$env:VITE_DEMO_MODE = 'true'
$env:VITE_API_URL = 'http://127.0.0.1:53002'
$env:FRONTEND_URL = 'http://127.0.0.1:54173'
$env:HOST = '127.0.0.1'
$env:PORT = '53002'
$env:NOTIFICATION_TRANSPORT = 'fake'
$env:JWT_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"
$env:DEMO_MODE = 'false'
$env:DOTENV_CONFIG_PATH = 'NUL'
$env:DATABASE_URL = 'postgres://postgres@127.0.0.1:55463/barbit_demo_native'
foreach ($package in 'backend','frontend') {
  Invoke-BarbitStep npm.cmd @('ci','--prefix',$package,'--no-fund','--no-audit')
  if ($Verify) {
    Invoke-BarbitStep npm.cmd @('run','typecheck','--prefix',$package)
    Invoke-BarbitStep npm.cmd @('test','--prefix',$package)
  }
  Invoke-BarbitStep npm.cmd @('run','build','--prefix',$package)
}
if ($Verify) {
  Invoke-BarbitStep npm.cmd @('run','lint','--prefix','frontend')
  Invoke-BarbitStep 'frontend/node_modules/.bin/playwright.cmd' @('install','chromium')
}
$env:DEMO_MODE = 'true'
$cluster = Join-Path ([IO.Path]::GetTempPath()) ('barbit-' + [guid]::NewGuid().ToString('N'))
Invoke-BarbitStep "$bin/initdb.exe" @('-D',$cluster,'-E','UTF8','--locale=C','-U','postgres','--auth=trust')
Invoke-BarbitStep "$bin/pg_ctl.exe" @('-D',$cluster,'-l',"$cluster/server.log",'-o','-h 127.0.0.1 -p 55463','-w','start')
try {
  Invoke-BarbitStep node @('backend/scripts/create-demo.cjs')
  Invoke-BarbitStep node @('backend/dist/db/migrate.js')
  if ($Verify) {
    Invoke-BarbitStep npm.cmd @('run','integration','--prefix','backend')
  }
  $api = Start-Process node -ArgumentList 'backend/dist/index.js' -WindowStyle Hidden -PassThru
  $web = $null
  try {
    $web = Start-Process node -WorkingDirectory (Join-Path (Get-Location) 'frontend') -ArgumentList 'node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 54173 --strictPort' -WindowStyle Hidden -PassThru
    foreach ($url in @("$env:VITE_API_URL/health", $env:FRONTEND_URL)) {
      for ($i = 0; $i -lt 60; $i++) {
        if ($api.HasExited -or $web.HasExited) { throw 'Barbit stopped during startup. Check ports 53002 and 54173.' }
        try {
          Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2 | Out-Null
          break
        } catch { Start-Sleep -Milliseconds 250 }
      }
      if ($i -eq 60) { throw "Timeout waiting for $url" }
    }
    Write-Host "Barbit demo ready at $env:FRONTEND_URL"
    if ($Verify) {
      $env:WEB_URL = $env:FRONTEND_URL
      Invoke-BarbitStep npm.cmd @('run','e2e','--prefix','frontend')
    } else {
      Write-Host 'Press Ctrl+C to stop the demo and discard the temporary cluster.'
      while (!$web.HasExited -and !$api.HasExited) { Start-Sleep -Seconds 1 }
    }
  } finally {
    if ($web -and !$web.HasExited) { Stop-Process -InputObject $web }
    if (!$api.HasExited) { Stop-Process -InputObject $api }
  }
} finally {
  Invoke-BarbitStep "$bin/pg_ctl.exe" @('-D',$cluster,'-m','fast','-w','stop')
  $resolved = (Resolve-Path -LiteralPath $cluster).Path
  $tempRoot = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path.TrimEnd('\')
  if ((Split-Path $resolved -Parent) -eq $tempRoot -and (Split-Path $resolved -Leaf) -match '^barbit-[0-9a-f]{32}$') {
    Remove-Item -LiteralPath $resolved -Recurse -Force
  }
}
