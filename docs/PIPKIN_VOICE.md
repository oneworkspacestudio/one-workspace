# Pipkin Voice Studio

Pipkin Voice Studio is an optional Creative & Development app. Its Windows
workstation runs Seed-VC for singing, Vevo-Timbre for spoken voice replacement,
Applio for RVC models and Demucs for vocal isolation. Audio and saved voices
remain on that workstation. Voice Studio can return a converted soundtrack to
the original Android Pipkin Studio project.

Use **Workspace → Apps** to open **Pipkin Voice Studio** as the owner. The app is
served through your existing Workspace sign-in at `/pipkin/`. Go to **Settings**
to install the model or vocal separator you need. Initial model setup downloads
verified Git, uv, FFmpeg and FFprobe tools, the upstream Python dependencies and
the model weights. Managed setup runs the native tools directly on workstations
where PowerShell script execution is disabled. A compatible NVIDIA GPU is
recommended for regular use.

1. Open **Singing conversion** or **Speech conversion** and add the source
   recording. Source and reference recordings accept WAV, MP3, FLAC and M4A.
2. Select a reference or saved RVC model. With Seed-VC or Vevo, open **Prepare
   reference** to preview a crop and choose **Remove music from reference**.
   Use individual source stems if each singer needs a different voice.
3. Convert and check the result with the A/B controls. Save the WAV, vocal stem
   or Pipkin return package.

The managed process uses private Workspace storage for projects and voice
profiles. Replaceable model weights and isolated Python environments use an
adjacent private directory. The bundled worker binds only to loopback and
accepts the authenticated proxy. Signed-in members cannot open the owner's
recordings. The original recordings are preserved.

See the [Pipkin Windows studio source and model licenses](https://github.com/fahimc/pipkin-studio/tree/main/voice-studio).
Vevo's supplied weights allow noncommercial use.
