# Pipkin Voice Studio in One Workspace

- Target Preview 151 from the verified Preview 150 release bundle. Pipkin is an
  optional Windows app at `/pipkin/` with owner-only MyAccounts access, managed
  package selection, backups, logo and app picker. Installer integration 27
  prevents previous controllers from applying the new package layout directly.
- The managed worker uses Pipkin source `269692ccb5dd046b8c4885b15051ad4bcbd4b794`.
  Its loopback bridge requires a per-process token. The manager strips browser
  credentials before forwarding requests. Studio jobs, recordings and reference
  voices stay under Private/pipkin. Replaceable weights and model environments
  use Private/runtime/pipkin/engines and stay out of app-only backups.
- The runtime ZIP packages pinned Python dependencies. The all-inclusive
  archive exceeded Go's embed limit. A second build linked but Windows rejected
  its executable image. Verified Git, uv and FFmpeg downloads now run when the
  owner requests model setup. The engine adapters and Android handoff are shared
  with standalone Pipkin.
- The workstation's Remote Desktop session was connected by the owner. The
  second PC has Workspace installed under I:/Workspace. Its existing updater
  opened normally for a read-only update inventory check.
- Windows build and QA artifacts are under I:/Projects/tooling/pipkin-workspace-20261224.
  Owner-only access, CSRF, workspace graph, branding and publisher suites ran.
  Verify the fresh setup, selected upgrade, rollback and public channel before
  applying the new app to the workstation.
