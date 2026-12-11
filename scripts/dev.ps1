param(
    [switch]$WithSignaling
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

Write-Host "Starting RelayNest development environment..." -ForegroundColor Cyan

if ($WithSignaling) {
    Write-Host "Launching signaling server on 127.0.0.1:8787..." -ForegroundColor Yellow
    Start-Process -FilePath "cargo" -ArgumentList "run", "-p", "relaynest-signaling-server" -WorkingDirectory $RootDir
}

$FrontendDir = Join-Path $RootDir "apps\desktop\frontend"
if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Yellow
    Push-Location $FrontendDir
    npm install
    Pop-Location
}

Write-Host "Starting Vite frontend dev server..." -ForegroundColor Green
Push-Location $FrontendDir
npm run dev
Pop-Location
