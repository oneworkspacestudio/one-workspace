#Requires -Version 7.0
param(
    [ValidateSet('run', 'test', 'build')]
    [string] $Command = 'run',
    [string] $Go = 'go',
    [switch] $NoBrowser
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$goCommand = Get-Command -Name $Go -CommandType Application -ErrorAction SilentlyContinue |
    Select-Object -First 1
if (!$goCommand) {
    throw "Could not find Go. Install it or pass -Go with the path to go.exe."
}
$goPath = $goCommand.Source
$binary = Join-Path $root 'dist/vuno/Vuno.exe'
$previousData = $env:MYMUSIC_DATA
$previousBrowser = $env:MYMUSIC_NO_BROWSER
$previousCGO = $env:CGO_ENABLED

Push-Location -LiteralPath $root
try {
    $env:CGO_ENABLED = '0'
    switch ($Command) {
        'run' {
            if (!$env:MYMUSIC_DATA) {
                $env:MYMUSIC_DATA = Join-Path $root 'dist/vuno-dev/data'
            }
            if ($NoBrowser) {
                $env:MYMUSIC_NO_BROWSER = '1'
            }
            & $goPath run -mod=readonly ./cmd/mymusic
        }
        'test' {
            & $goPath test -mod=readonly ./cmd/mymusic
        }
        'build' {
            New-Item -ItemType Directory -Force -Path (Split-Path -Parent $binary) | Out-Null
            & $goPath build -mod=readonly -buildvcs=false -trimpath -ldflags '-s -w' -o $binary ./cmd/mymusic
        }
    }
    if ($LASTEXITCODE -ne 0) {
        throw "Vuno $Command failed (Go exit code $LASTEXITCODE)."
    }
    if ($Command -eq 'build') {
        Write-Output "Built $binary"
    }
} finally {
    $env:MYMUSIC_DATA = $previousData
    $env:MYMUSIC_NO_BROWSER = $previousBrowser
    $env:CGO_ENABLED = $previousCGO
    Pop-Location
}
