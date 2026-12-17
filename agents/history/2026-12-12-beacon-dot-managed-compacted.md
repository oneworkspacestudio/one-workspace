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

## Beacon Dot 1.6.1

Preview 148 uses the published preview 147 bundle as its seed and keeps
installer integration 26. The app update preserves the app registration, data
directory, Google callback, and provider key storage. The Windows updater can
select Beacon alone on an existing preview 147 installation.

The first-run name prompt checks for a saved name and updates only that
preference. Existing names, standing instructions, and provider choices remain.
DeepSeek wins the implicit default when its key is configured. Workspace owners
can still explicitly choose the default. Gmail reviews remain local and private
app context still requires per-reply cloud consent.

The new Tasks view shows the authenticated account's live chat and Gmail
queues, handoffs requiring attention, Gmail review timing, and 30 recent
results. It uses the existing scheduler and SQLite records rather than a
second queue. The light chat layout uses one sidebar. The mobile drawer closes
when focus moves out, on outside tap, or on Escape.

Synthetic engine checks covered defaults, queued/running/completed work,
schedule visibility, and isolation between accounts. Desktop and mobile Edge
checks covered first-run naming, the mobile drawer, and the Tasks layout.

## Beacon Dot 1.6.2

The previous Gmail scan queued the first three suggestions and left the rest in
manual review. The scheduler now queues every actionable item. The one-time
database migration resumes unfinished suggestions and preparation errors while
preserving completed and dismissed work.

Preparation stays with the local model. Temporary errors retry after five and
ten minutes, with retry state saved across restarts. Exhausted attempts appear
in the chat and in recent activity. Drafts and plans post to the main chat.
The model adds a question there only when it needs a decision, confirmation or
essential information. Tasks displays status and opens the relevant chat.

The engine regression tests cover six results from one scan, migration,
restart-safe retries, terminal failure, and keeping the decision in chat.
Preview 149 uses the published preview 148 bundle as its seed and retains
installer integration 26 for Beacon-only upgrades.

## Beacon Dot 1.7.0

The reviewed conversation emphasized verified changes, succinct updates and
concrete follow-through. Gmail triage now posts the finished result once and
suppresses routine receipts and low-value notices. Billing facts are checked
against email evidence and compared locally. Possible overlapping subscriptions
and evidenced price increases appear with their source messages.

Chat supports local Gmail and Drive lookups, editable Gmail drafts, explicit
approval and one-attempt sending with an uncertain-outcome state. Gmail sends
require the same connected mailbox and a user-granted send scope. Reminders,
reply watches and public stock watches persist across restarts. Public lookup
uses configured OpenAI web search and receives the current public query.
Private Google data remains local by default.

Preview 150 pins public preview 149. The app-only acceptance run showed that
older Workspace controllers drop new package IDs during updates of installed
apps. Beacon keeps the 31-file runtime contract and integration 26 by using
the existing chat work, main chat and inbox modules. Test data and transcript
content stay outside the release.

