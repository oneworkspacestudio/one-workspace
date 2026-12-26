param([switch] $Acceptance, [switch] $Stop, [switch] $Staged)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$ace = Join-Path $root 'bin-0.4.0\acemusic.exe'
$python = Join-Path $root '.venv\Scripts\python.exe'
$bridge = Join-Path $root 'flash_bridge.py'
$worker = Join-Path $root '.venv\Lib\site-packages\acemusic\engine.py'
$logs = Join-Path $root $(if ($Acceptance) { 'acceptance\logs' } else { 'logs' })
$engineLog = Join-Path $logs 'flash-server-error.log'
$recoveryFile = Join-Path $logs 'flash-recovery.txt'
$stopFile = Join-Path $logs 'flash-stop.txt'
$flashPort = if ($Acceptance) { 23767 } else { 23766 }
$bridgePort = if ($Acceptance) { 23768 } else { 8001 }
$lock = [Threading.Mutex]::new($false, "Local\Vuno-Flash-$bridgePort")
$owned = $false
$engine = $null
$adapter = $null

if ($Stop) {
    New-Item -Path $logs -ItemType Directory -Force | Out-Null
    [IO.File]::WriteAllText($stopFile, 'stop')
    exit 0
}

function Set-LocalDirectory([string] $Variable, [string] $Name) {
    $path = Join-Path $root $Name
    New-Item -Path $path -ItemType Directory -Force | Out-Null
    [Environment]::SetEnvironmentVariable($Variable, $path, 'Process')
}

function Test-StopRequested {
    (Test-Path -LiteralPath $stopFile) -and [IO.File]::ReadAllText($stopFile) -eq 'stop'
}

function Stop-FlashEngine {
    if ($engine -and !$engine.HasExited) {
        try { Invoke-RestMethod "$env:ACEMUSIC_HOST/api/shutdown" -Method Post -TimeoutSec 4 | Out-Null } catch {}
        if (!$engine.WaitForExit(35000)) {
            Stop-Process -Id $engine.Id -ErrorAction SilentlyContinue
            [void]$engine.WaitForExit(5000)
        }
    }
}

function Start-FlashAdapter {
    Start-Process -FilePath $python -ArgumentList '-u', "`"$bridge`"", '--port', "$bridgePort", '--flash-port', "$flashPort", '--engine-log', "`"$engineLog`"" `
        -WorkingDirectory $root -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $logs 'bridge.log') -RedirectStandardError (Join-Path $logs 'bridge-error.log')
}

try {
    try { $owned = $lock.WaitOne(0) } catch [Threading.AbandonedMutexException] { $owned = $true }
    if (!$owned) { exit 0 }
    if (Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $bridgePort -State Listen -ErrorAction SilentlyContinue) { exit 0 }
    New-Item -Path $logs -ItemType Directory -Force | Out-Null
    [IO.File]::WriteAllText($stopFile, '')
    [IO.File]::WriteAllText($recoveryFile, '')
    foreach ($name in @($ace, $python, $bridge, $worker)) {
        if (!(Test-Path -LiteralPath $name -PathType Leaf)) { throw "Missing Flash runtime file: $name" }
    }
    if (![IO.File]::ReadAllText($worker).Contains('# In staged mode, audio workers load on the first render.')) {
        throw 'Run prepare_flash_runtime.py for this Flash runtime before starting the launcher.'
    }
    foreach ($name in @('lm\model.safetensors', 'dit\weights.safetensors', 'decoder\weights.safetensors')) {
        if (!(Test-Path -LiteralPath (Join-Path $root "models\$name") -PathType Leaf)) { throw "Missing Flash weight: $name" }
    }

    Set-LocalDirectory 'XDG_CONFIG_HOME' $(if ($Acceptance) { 'acceptance\config' } else { 'config' })
    Set-LocalDirectory 'XDG_DATA_HOME' $(if ($Acceptance) { 'acceptance\data' } else { 'data' })
    Set-LocalDirectory 'XDG_CACHE_HOME' 'cache'
    Set-LocalDirectory 'HF_HOME' 'cache\huggingface'
    Set-LocalDirectory 'HF_HUB_CACHE' 'cache\huggingface\hub'
    Set-LocalDirectory 'TORCH_HOME' 'cache\torch'
    Set-LocalDirectory 'CUDA_CACHE_PATH' 'cache\cuda'
    Set-LocalDirectory 'TORCHINDUCTOR_CACHE_DIR' 'cache\torchinductor'
    Set-LocalDirectory 'TRITON_CACHE_DIR' 'cache\triton'
    Set-LocalDirectory 'UV_CACHE_DIR' 'cache\uv'
    Set-LocalDirectory 'TEMP' 'temp'
    $env:TMP = $env:TEMP
    $env:TMPDIR = $env:TEMP
    $env:PYTHONPYCACHEPREFIX = Join-Path $root 'cache\pycache'
    $env:ACEMUSIC_PYTHON = $python
    $env:ACEMUSIC_RUNTIME_DIR = Join-Path $root 'runtime'
    $env:ACEMUSIC_HOST = "http://127.0.0.1:$flashPort"
    $env:ACEMUSIC_AUTO_CONFIG = '0'
    $env:ACEMUSIC_LOW_VRAM = '1'
    $env:ACEMUSIC_AUDIO_VRAM_GIB = '10'
    $env:ACEMUSIC_ENCODER_BITS = '0'
    $env:ACEMUSIC_DECODER_HALF = '1'
    $env:HF_HUB_OFFLINE = '1'

    if (Get-NetTCPConnection -LocalPort $flashPort -State Listen -ErrorAction SilentlyContinue) {
        throw "Port $flashPort is already in use."
    }
    $modelDir = Join-Path $root 'models'
    $songsDir = Join-Path $root $(if ($Acceptance) { 'acceptance\audio' } else { 'audio' })
    $audioDevice = if ($env:VUNO_FLASH_AUDIO_DEVICE) { $env:VUNO_FLASH_AUDIO_DEVICE } else { 'cuda' }
    $lmDevice = if ($env:VUNO_FLASH_LM_DEVICE) { $env:VUNO_FLASH_LM_DEVICE } else { 'cuda' }
    $launchArguments = @('serve', '--model', 'flash', '--port', "$flashPort", '--models', "`"$modelDir`"", '--out', "`"$songsDir`"",
        '--backend', 'pytorch', '--lm-backend', 'transformers', '--audio-device', $audioDevice, '--lm-device', $lmDevice)
    $adapter = Start-FlashAdapter
    $attempt = 0
    while (!(Test-StopRequested)) {
        $arguments = $launchArguments
        if ($Staged) { $arguments += '--staged' }
        if (Test-Path -LiteralPath $engineLog) {
            Copy-Item -LiteralPath $engineLog -Destination (Join-Path $logs 'flash-server-previous-error.log') -Force
        }
        $engine = Start-Process -FilePath $ace -ArgumentList $arguments -WorkingDirectory $root -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput (Join-Path $logs 'flash-server.log') -RedirectStandardError $engineLog
        [IO.File]::WriteAllText($recoveryFile, '')
        $ready = $false
        $deadline = (Get-Date).AddMinutes(18)
        $reason = 'the process exited'
        while (!$engine.HasExited -and !(Test-StopRequested)) {
            if ($adapter.HasExited) { $adapter = Start-FlashAdapter }
            $startup = $null
            try { $startup = Invoke-RestMethod "$env:ACEMUSIC_HOST/api/startup" -TimeoutSec 2 } catch {}
            if ($startup.readiness -eq 'ready') {
                $ready = $true
                $attempt = 0
            } elseif ($startup.readiness -eq 'failed') {
                $reason = 'Flash reported a model startup failure'
                break
            } elseif (!$ready -and (Get-Date) -ge $deadline) {
                $reason = 'model startup reached its 18-minute limit'
                break
            }
            Start-Sleep -Seconds 3
        }
        if (Test-StopRequested) { break }
        $attempt++
        $delay = [Math]::Min(60, 5 * [Math]::Pow(2, [Math]::Min($attempt - 1, 4)))
        if (!$ready -and !$Staged) { $Staged = $true }
        $mode = if ($Staged) { ' using staged loading' } else { '' }
        $message = "Flash stopped because $reason. Restarting automatically$mode. Engine log: $engineLog"
        [IO.File]::WriteAllText($recoveryFile, $message)
        "$(Get-Date -Format o) $message" | Add-Content -LiteralPath (Join-Path $logs 'launcher-error.log') -Encoding utf8
        Stop-FlashEngine
        for ($second = 0; $second -lt $delay -and !(Test-StopRequested); $second++) {
            Start-Sleep -Seconds 1
        }
    }
} catch {
    if (!(Test-Path -LiteralPath $logs)) { New-Item -Path $logs -ItemType Directory -Force | Out-Null }
    $_.Exception.Message | Add-Content -LiteralPath (Join-Path $logs 'launcher-error.log') -Encoding utf8
    exit 1
} finally {
    if ($adapter -and !$adapter.HasExited) { Stop-Process -Id $adapter.Id -ErrorAction SilentlyContinue }
    Stop-FlashEngine
    if ($owned) { $lock.ReleaseMutex() }
    $lock.Dispose()
}
