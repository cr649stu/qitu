#requires -Version 5.1
$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

function Write-Step([string]$message) {
    Write-Host ""
    Write-Host "==> $message" -ForegroundColor Cyan
}

function Find-Node {
    $command = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($command) { return $command.Source }

    $candidates = @(
        (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe'),
        (Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\node\bin\node.exe')
    )
    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    throw 'Node.js was not found. Install Node.js 22+ or edit scripts\start-dev.ps1 to point to node.exe.'
}

function Find-Pnpm([string]$nodeExe) {
    foreach ($name in @('pnpm.cmd', 'pnpm.exe')) {
        $command = Get-Command $name -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($command) {
            return @{ File = $command.Source; Prefix = @() }
        }
    }

    $mjsCandidates = @(
        (Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\pnpm\bin\pnpm.mjs'),
        (Join-Path $env:LOCALAPPDATA 'Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\pnpm\bin\pnpm.mjs')
    )
    foreach ($candidate in $mjsCandidates) {
        if (Test-Path -LiteralPath $candidate) {
            return @{ File = $nodeExe; Prefix = @($candidate) }
        }
    }
    throw 'pnpm was not found. Install pnpm 10+ or edit scripts\start-dev.ps1 to point to pnpm.'
}

function Invoke-Pnpm([hashtable]$pnpm, [string[]]$arguments) {
    $allArguments = @()
    $allArguments += $pnpm.Prefix
    $allArguments += $arguments
    & $pnpm.File @allArguments
    if ($LASTEXITCODE -ne 0) {
        throw "pnpm command failed with exit code $LASTEXITCODE."
    }
}

Write-Host "Qitu development preview" -ForegroundColor Green
Write-Host "Project: $projectRoot"

$nodeExe = Find-Node
$nodeDirectory = Split-Path -Parent $nodeExe
$env:PATH = "$nodeDirectory;$env:PATH"
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue

$pnpm = Find-Pnpm $nodeExe

if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'node_modules\vite\bin\vite.js'))) {
    Write-Step 'Installing dependencies for the first run'
    Invoke-Pnpm $pnpm @('install')
}

if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'node_modules\electron\dist\electron.exe'))) {
    Write-Step 'Downloading the Electron runtime'
    & $nodeExe (Join-Path $projectRoot 'node_modules\electron\install.js')
    if ($LASTEXITCODE -ne 0) {
        throw 'Electron download failed. Set ELECTRON_MIRROR or run node node_modules\electron\install.js manually.'
    }
}

# Electron is unreliable when launched directly from a very long workspace path on
# some Windows machines. Use a short LOCALAPPDATA runtime for development, while
# keeping the source files in place.
$electronPackage = Get-Content -LiteralPath (Join-Path $projectRoot 'node_modules\electron\package.json') -Raw | ConvertFrom-Json
$electronVersion = $electronPackage.version
$runtimeRoot = Join-Path $env:LOCALAPPDATA 'QituDev'
$runtimeDirectory = Join-Path $runtimeRoot "electron-$electronVersion"
$runtimeExe = Join-Path $runtimeDirectory 'electron.exe'

if (-not (Test-Path -LiteralPath $runtimeExe)) {
    Write-Step "Preparing a short-path Electron runtime ($electronVersion)"
    New-Item -ItemType Directory -Force -Path $runtimeDirectory | Out-Null
    $sourceDirectory = Join-Path $projectRoot 'node_modules\electron\dist'
    & robocopy $sourceDirectory $runtimeDirectory /E /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8 -or -not (Test-Path -LiteralPath $runtimeExe)) {
        throw 'Could not prepare the short-path Electron runtime.'
    }
}

$env:ELECTRON_OVERRIDE_DIST_PATH = $runtimeDirectory

# Keep development data separate from the installed app. This also avoids stale
# preview processes holding the same single-instance lock.
if (-not $env:QITU_USER_DATA) {
    $env:QITU_USER_DATA = Join-Path $env:LOCALAPPDATA 'QituDev\user-data'
}
New-Item -ItemType Directory -Force -Path $env:QITU_USER_DATA | Out-Null

$env:VITE_DEV_SERVER_URL = 'http://127.0.0.1:5173'

Write-Step 'Starting Vite and the desktop window'
Write-Host "Dev data: $env:QITU_USER_DATA"
Write-Host 'Renderer changes hot-reload automatically. Close the app or press Ctrl+C here to stop.'
Write-Host ''

Invoke-Pnpm $pnpm @('dev')
