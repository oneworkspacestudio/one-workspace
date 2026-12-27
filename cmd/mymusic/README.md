# Vuno

Vuno is the new name for the song creation app previously called My Music.
The managed route, saved library and settings carry forward when you update.

Vuno creates songs from a brief or custom lyrics, plays and imports tracks,
and arranges clips into a stereo WAV. It is an optional app in Setup under
**Creative & Development**. On an existing Workspace, select **Vuno** in
Updates when applying the compatible Workspace release. Open the **Vuno**
tile and continue with MyAccounts. The Workspace owner can use the app.

## Set the length for supplied lyrics

Use a heading such as `[Verse 1]`, `[Chorus]` or `[Outro]` to mark each
section. Write out repeated sections where you want them sung. Auto length
estimates time from the written lines, section breaks and tempo. It uses 105
BPM when a track with supplied lyrics has no tempo selected. You can turn Auto
length off to enter a duration and see how it compares with the estimate.

Select the vocal language and leave Instrumental clear. Vuno sends supplied
lyrics and section tags as written, with ACE-Step formatting turned off.
Set **Singer** to **Male** or **Female** to guide the lead vocal, or choose
**Auto** to leave that choice to the engine.
Generated performances can still vary. To diagnose a skipped opening, try just
the first two verses as a separate generation and compare the results.

## Connect a generation engine

Install the [ACE-Step 1.5 API server](https://github.com/ace-step/ACE-Step-1.5/blob/v0.1.8/docs/en/INSTALL.md)
on the Workspace host. For automatic startup, put a shortcut named
**ACE-Step for Vuno** in the Workspace owner's Windows Start menu Programs
folder. Point it at the local API launcher configured to listen on
`http://127.0.0.1:8001`. When you select **Generate**, Vuno starts the engine
if the port is closed and waits for it to be ready. A cold start can take a
few minutes. Vuno uses any already-running engine at that address and displays
startup progress when the engine reports it.

Open **Engine** to check the connection, change the loopback origin or
provide the engine's API key. Start the API yourself if you use a different
loopback origin.

## Connect ACE Music V1 Flash

Flash uses a separate local service. Install Flash 0.4.0, its Python environment,
and the Flash checkpoints under one directory, then copy
`flash_bridge.py`, `prepare_flash_runtime.py` and `start-vuno-flash.ps1` there.
Run `prepare_flash_runtime.py` with that environment's Python to set up
the metadata-only startup check. Point the owner's
**ACE-Step for Vuno** shortcut at `start-vuno-flash.ps1`. Keep the default
Vuno loopback address. The launcher starts Flash on another loopback port
and the bridge translates Vuno's generation, status and WAV requests.
The bundled launcher expects the Flash 0.4.0 CLI under `bin-0.4.0` and its
inference environment under `.venv`. Its model, audio, cache and configuration
directories are under the chosen runtime directory.

The Flash launcher keeps the model workers loaded between tracks and restarts
Flash after a process or model startup failure. It falls back to staged loading
if resident startup fails. Vuno displays loading and recovery updates while a
request waits for Flash. The runtime's `logs` directory contains the launcher
and engine logs. Run `start-vuno-flash.ps1 -Stop` to stop the launcher and its
workers for maintenance.

Enter lyrics for vocals. Flash treats an empty lyrics field or an explicit
**Instrumental** selection as an instrumental track.

Save a DeepSeek API key in **Engine settings**. Enter an idea in **Music brief**
and choose **Draft brief & lyrics** to fill both fields from one request. Use
**Refine brief** or **Draft lyrics** to work on just one field. These actions send
the idea to DeepSeek. The music engine generates audio locally. Keys are stored
in Vuno's protected settings.

Paste lyrics into **Lyrics** or select **Import lyrics** to open a local text
file. **Format lyrics** adds line breaks, numbered verse tags, and a comma at
the end of each sung line. Vuno keeps the words in order.

To find lyrics from a historical edition, type **Get lyrics for Three Blind Mice**
in **Music brief** and select **Draft brief & lyrics** or **Draft lyrics**. Vuno
loads the words into **Lyrics** and leaves the brief ready for your arrangement.
The built-in Wikisource catalog also includes **Twinkle, Twinkle, Little Star**,
**Mary Had a Little Lamb**, **Yankee Doodle** and other nursery songs.
For other titles Vuno searches DuckDuckGo and shows the links when it cannot
import a verified edition. You can also paste a verified Wikisource page or a
DuckDuckGo search URL into **Music brief** and use the same draft actions.
If you have a DeepSeek key, Vuno formats imported text while preserving the
original words. Prompts for original lyrics use the existing draft flow.

Use **Library** to import audio from an earlier standalone installation. The
standalone files are under **%APPDATA%/One Workspace/My Music/Audio**. Import
creates a private copy and leaves the original in place. You can download
tracks or export a mix to your Workspace Files folder.

**Generate** opens the Library and adds the new track immediately. Go back
to **Create** and choose **Queue song** to submit another song while the first
one renders. Queued songs start in submission order. With Flash,
the row shows a generation percentage as the model produces the song. Select
**Listen** as soon as the first audio is ready. Playback may pause while Flash
renders the next part. Select **Play** for the saved track when generation
finishes. You can close the tab and reopen the Library to check the same job.
Choose **Reuse** on a generated track to load its saved brief, lyrics, and
vocal settings back into **Create**.

Use **Studio** to place tracks, set levels, preview the mix, and export a stereo
WAV. Export before closing the page because arrangement edits are held in the
current session. Workspace backups include the managed audio library and engine
settings. Restoring protected API keys to a different Windows account or PC
may require entering them again.

## Standalone Windows launch

Double-click **Vuno.exe** to open a separate loopback-local app window. Its
library stays separate from the managed Workspace instance. Keep the companion
console open while you work. Use **Engine settings** to configure the standalone
instance. **MYMUSIC_ACE_URL**, **ACESTEP_API_KEY**, and **DEEPSEEK_API_KEY** can
supply defaults before the first settings save.
