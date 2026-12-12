# Beacon Dot managed integration

Beacon Dot is an opt-in Creative & Development app, exposed at `/beacon/`
with the normal MyAccounts callback and launcher. Installer integration 26
owns the app executable, pinned Node.js runtime and its license, engine and
web files in one package namespace. The service uses port base + 62. The
worker binds to an ephemeral loopback port and needs a per-process bridge
credential and a verified MyAccounts identity on each request.

The Workspace owner configures shared OpenAI and DeepSeek keys in Beacon Dot
Preferences. Keys are encrypted in the protected service directory and the
API returns configuration status only. Each MyAccounts user has an isolated
data folder and can select a configured model. Workspace sign-out revokes
the native app session. Private context still requires per-reply consent for
a cloud model. Existing standalone and mock data remain separate and are not
automatically imported. The managed package does not activate the standalone
WSL browser worker.

Target suite release is v0.3.0-preview.147. Its normal build pins the public
preview.146 seed and the previously promoted Wardrobe preview.4 package.
Targeted native authentication and engine regressions cover owner-only
configuration, CSRF, account isolation, secret-free responses and sign-out.

## Managed acceptance

The standard build verified the full registry of 50 apps and 980 packages.
All 31 Beacon-owned payloads match the installer catalog. Fresh Windows NTFS
setup and a protected preview.146-to-.147 upgrade opened Beacon Dot through
MyAccounts and showed the owner provider panel at desktop and phone widths.
The previous installer refused integration 26. Supported rollback restored
preview.146 and the synthetic file and app selection. Provider testing used
synthetic settings and fixtures. The owner installations were outside these
acceptance runs.

