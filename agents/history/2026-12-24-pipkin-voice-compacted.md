# Pipkin Voice Studio in One Workspace

- Preview 151 adds Pipkin as an optional Windows app at `/pipkin/` with
  owner-only MyAccounts access, package selection, backups, branding and an
  app picker entry. Installer integration 27 requires a verified installer
  upgrade before older update controllers can interpret the new catalog.
- The managed worker uses Pipkin source `269692ccb5dd046b8c4885b15051ad4bcbd4b794`.
  The loopback bridge requires a per-process token. The manager strips browser
  credentials before forwarding requests. Jobs, recordings and references stay
  under `Private/pipkin`. Replaceable weights and model environments live in
  `Private/runtime/pipkin/engines` outside app-only backups.
- The runtime ZIP includes pinned Python dependencies. Windows rejected the
  larger image with all setup tools embedded. Git, uv and FFmpeg now download
  with pinned checksums when the owner installs an engine. The app uses the
  same model adapters and Android soundtrack handoff as standalone Pipkin.
- Go tests passed for the workspace graph, owner-only access, CSRF, branding,
  distribution and the publisher. The final Windows installer passed fresh
  install, owner sign-in, managed launch, anonymous API denial, voice reference
  round-trip, bundled tool setup, installed package checksums, selected upgrade
  with data retention, and rollback in clean fixtures.
- [Preview 151](https://github.com/oneworkspacestudio/one-workspace/releases/tag/v0.3.0-preview.151)
  targets `85332a56d00a4f3809047a7112f1750b83811cc4`. The publisher verified all
  997 assets and the signed Android companion. Public index commit `131c16f`
  was verified against all four anonymous Pipkin downloads. GitHub CLI 2.5
  timed out from its broad draft lookup. Direct GitHub asset uploads by draft
  ID resumed publication with the official publisher's checks intact.
- On the second PC, Preview 147 required the verified Preview 151 installer.
  Its recovery copy and app restart checks passed. The upgraded controller then
  installed only the four optional Pipkin packages and completed its own verified
  recovery and startup checks. The owner launched Voice Studio 1.1.0 from
  Creative & Development, and its Settings page detected the Tesla P40.

- The workstation's PowerShell policy blocked the 1.1.0 model setup script.
  Voice Studio 1.1.1 invokes the verified native tools directly. In Windows QA
  under a Restricted PowerShell process policy, the pinned sparse Seed-VC
  checkout worked and the real Demucs setup produced both 8-second stems at
  44.1 kHz on CUDA from the authorized fixture. The 1.1.1 model app contract
  retains compatibility with Workspace Preview 151.
- [Preview 152](https://github.com/oneworkspacestudio/one-workspace/releases/tag/v0.3.0-preview.152)
  targets `f759576c6b2616e6beda39c2cfa3cae9f04a7778`. All 997 assets and the
  published channel passed verification. The four Pipkin packages also passed
  anonymous download and digest checks. Preview 151 accepted the 1.1.1 app-only
  update in a signed-in Windows fixture, retained a saved voice and rolled
  back cleanly. The runtime loader validates the installed native provisioner.
- The second PC's Remote Desktop session expired before the 1.1.1 rollout.
  Resume after the owner reconnects. In Workspace Updates, select only Pipkin
  Voice Studio. Open its Settings and verify local Seed-VC setup on the P40.
