# Pipkin Voice Studio in One Workspace

- Target Preview 151 from the verified Preview 150 release bundle. Pipkin is an
  optional Windows app at `/pipkin/` with owner-only MyAccounts access, managed
  package selection, backups, logo and app picker. Installer integration 27
  prevents previous controllers from applying the new package layout directly.
- The managed worker uses Pipkin source `3078172668f495f5cfb882f70c06a9779bd8fd84`.
  Its loopback bridge requires a per-process token. The manager strips browser
  credentials before forwarding requests. Studio jobs, recordings and reference
  voices stay under Private/pipkin. Replaceable weights and model environments
  are in Private/runtime/pipkin/engines and do not need to ride app-only backups.
- The runtime ZIP packages pinned Python dependencies and FFmpeg. The first
  all-inclusive ZIP put the installer payload over Go's two billion byte limit.
  Verified Git and uv bootstrapping now runs only when the owner requests model
  setup. The model adapters and Android handoff are shared with standalone Pipkin.
- The workstation's Remote Desktop session was connected by the owner. The
  second PC has Workspace installed under I:/Workspace. Its existing updater
  opened normally for a read-only update inventory check.
- Windows build and QA artifacts are under I:/Projects/tooling/pipkin-workspace-20261224.
  Owner-only access, CSRF, workspace graph, branding and publisher suites ran.
  Verify the fresh setup, selected upgrade, rollback and public channel before
  applying the new app to the workstation.
