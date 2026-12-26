# Run and build Vuno

Vuno creates songs from a music brief and lyrics. **Library** is where you
play and import tracks. **Studio** lets you arrange tracks and export a mix.
For the installed app in One Workspace, see the [Vuno user guide](../cmd/mymusic/README.md).

## First launch on Windows

1. Install [PowerShell 7](https://learn.microsoft.com/powershell/scripting/install/install-powershell-on-windows) and
   [Go](https://go.dev/doc/install). The project uses the Go version in [go.mod](../go.mod).
2. Open PowerShell 7 and clone the repository. If you already have a checkout,
   open its root folder in PowerShell.

   ```powershell
   git clone https://github.com/oneworkspacestudio/one-workspace.git
   Set-Location one-workspace
   ```

3. Start Vuno.

   ```powershell
   .\scripts\vuno.ps1 run
   ```

The first run builds the app and downloads any missing Go dependencies. Vuno
opens a browser window and prints its local address in the terminal. Press
**Ctrl+C** in that terminal when you want to stop it.

The development launch keeps its tracks and settings under
`dist/vuno-dev/data`. To use a specific folder, set `MYMUSIC_DATA` before
running the script.

## Connect the engine and make a song

Open **Engine settings**. Vuno connects to a running engine at
`http://127.0.0.1:8001` by default. If you still need an engine, follow the
[ACE-Step setup](../cmd/mymusic/README.md#connect-a-generation-engine) or
[Flash setup](../cmd/mymusic/README.md#connect-ace-music-v1-flash).
For a prepared Flash installation, run `.\start-vuno-flash.ps1` from the
Flash folder in a second PowerShell window.

Once the engine shows as ready, open **Create**, enter a **Music brief** and
choose **Generate song**. The job appears in **Library**. If you want Vuno
to draft lyrics or refine the brief, save your DeepSeek key in **Engine settings**.

## Run, test, or build

Run these commands from the repository root in PowerShell 7.

| Command | What it does |
| --- | --- |
| `./scripts/vuno.ps1 run` | Starts Vuno from the current source. |
| `./scripts/vuno.ps1 run -NoBrowser` | Prints the local address for you to open. |
| `./scripts/vuno.ps1 test` | Runs the Vuno Go tests. |
| `./scripts/vuno.ps1 build` | Builds `dist/vuno/Vuno.exe`. |

Double-click the built `Vuno.exe` to launch it. That launch uses the usual
standalone library under `%APPDATA%\One Workspace\My Music\Audio`.

If Go is installed outside your PATH, pass its executable to any command.

```powershell
.\scripts\vuno.ps1 build -Go 'C:\Tools\Go\bin\go.exe'
```

## How the pieces fit

- [Browser UI](../cmd/mymusic/web) contains Create, Library, Studio, and Engine settings.
  The Go build embeds these files in the executable.
- [Go app](../cmd/mymusic/main.go) serves the browser UI and API.
  [Generation jobs](../cmd/mymusic/jobs.go) track renders, progress, and preview audio.
- [Engine client](../cmd/mymusic/engine.go) talks to the local music engine.
  [Flash bridge](../cmd/mymusic/flash_bridge.py) connects Flash to the same API.

For the full suite installer, see [Workspace development and release](TECHNICAL.md#development-and-release).
