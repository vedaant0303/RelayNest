$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$FrontendDir = Join-Path $RootDir "apps\desktop\frontend"

Write-Host "Building RelayNest frontend..." -ForegroundColor Cyan
Push-Location $FrontendDir
npm run build
Pop-Location

Write-Host "Building Rust workspace in release mode..." -ForegroundColor Cyan
Push-Location $RootDir
cargo build --release -p relaynest-signaling-server
cargo build --release -p relaynest-desktop --features custom-protocol
Pop-Location

Write-Host "Release build completed successfully." -ForegroundColor Green
