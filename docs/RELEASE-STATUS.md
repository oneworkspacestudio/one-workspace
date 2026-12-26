# One Workspace release status

## Preview 154 with Vuno lyric formatting

Paste lyrics or import a text file in Vuno. With a configured DeepSeek key,
**Format lyrics** adds line breaks and section labels. Vuno applies the result
after checking the words match the supplied lyrics in order.

## Preview 153 with Vuno live playback

Vuno adds new songs to the Library as soon as generation starts. With the
updated Flash bridge, each pending track shows its progress and offers
**Listen** once the first audio is available. The finished track appears in
the same row with the usual playback and download controls.
Add your DeepSeek key in Engine settings to draft a brief and lyrics together.
[See the Vuno guide](../cmd/mymusic/README.md).

## Preview 151 with Pipkin Voice Studio

Pipkin Voice Studio is available as an optional Creative & Development app.
Open it as the Workspace owner to convert an existing singing or speech
recording locally on the Windows workstation. Compare the recordings, reuse
voice profiles and export a WAV or a return package for Pipkin Studio on Android.
Set up the engines you want in Voice Studio Settings.
[See the Pipkin Voice Studio guide](PIPKIN_VOICE.md).

## Preview144 with Vuno lyric timing

Vuno estimates the track length from the written lines, sections and tempo.
Select the vocal language and use Auto length or enter your own duration.
Vuno passes supplied lyrics to ACE-Step with formatting disabled.

## Preview143 with Vuno

The song creation app is now Vuno. It has a charcoal interface, a split song
editor and recent tracks view, a persistent player and a waveform timeline.
Existing libraries and engine settings carry forward.

## Preview142 with My Music

My Music is an optional Creative & Development app. It creates songs with
a local ACE-Step server, plays imported and generated audio, and exports stereo
arrangements. It uses MyAccounts and the normal Workspace setup, backup and
updates. See the [My Music guide](../cmd/mymusic/README.md) for engine setup.

## Preview140 with independent Froststock releases

Workspace can discover and install Froststock from its own release channel.
The Workspace installer keeps existing Froststock installations during an
upgrade. To add Froststock, open **Updates** and select it. See [Froststock](FROSTSTOCK.md).

## Preview139 with Froststock preview.7

Froststock opens directly to **My freezer** with photo cards, date filters,
search and a **Scan food** button. On phones, the bottom bar opens the freezer
and scanner. The gear opens settings, sorting and freezer history.
See [Froststock](FROSTSTOCK.md).

## Preview138 with safer Workspace and app upgrades

The installer checks whether the staged Workspace manager can load the
replacement catalog before stopping the server. A newer installer carries
forward compatible updates for installed apps published with Workspace.
The Updates page can follow an in-progress operation while its controller is
being replaced and reconnects to the installed manager afterward.

## Preview137 with Cloudflare continuity during updates

The Windows updater connects a second Cloudflare connector before it stops
Workspace and keeps it connected through restart and automatic rollback.
Workspace serves a retryable maintenance response while the apps are offline.
The updater also blocks a replacement manager that cannot read the installed
catalog. Installer integration 20 hands older updaters off to the new installer.

## Preview136 with Froststock preview.6

Save a DeepSeek API key in Froststock Settings to use DeepSeek Flash for reading
food names and expiry labels. Froststock uses its device scanner when the
cloud service cannot read a field. See [Froststock](FROSTSTOCK.md).

## Preview135 with Froststock preview.5

Froststock uses PaddleOCR to recover food names on angled packaging and repair
missing separators on numeric stamps. It shows both dates when a stamp has
two unlabelled lines, and marks the suggested expiry for confirmation.
See [Froststock](FROSTSTOCK.md).

## Preview134 with Froststock preview.4

Enable **Crop expiry photo after capture** to select the stamp before queueing.
For existing items, choose **Crop & read again** beside the saved expiry photo.
A small PaddleOCR model retries difficult dates on the device. See [Froststock](FROSTSTOCK.md).

## Preview133: Froststock label recognition

Froststock preview.3 prioritizes prominent food titles and retries hard-to-read
expiry labels with adjusted contrast, close crops and rotated copies. It flags
unclear digits and conflicting dates for review. Existing items can use
**Read labels again** from their saved photos. See [Froststock](FROSTSTOCK.md).

## Preview132 with Froststock preview.2

Froststock uses a private IPv6 loopback listener so it can share its port
number with My Hosting on IPv4. The updated installer carries Froststock
forward with the compatible Workspace manager when it is already installed.
The update screen reads releases for bundled apps from the verified Workspace
catalog and stops showing the suite's release as a standalone app update.

## Preview131 with Sunny & Moon evening tiredness

Sunny & Moon preview.4 fills the tiredness bar faster in the evening.
Sunny’s eyelids start drooping three hours before bedtime and stay drooped
while the toilet reminder is visible.

## Preview130: Sunny & Moon game screen

Sunny & Moon uses a single full-viewport scene. Toilet and tiredness meters
float on the left, and the live bedtime countdown floats on the right.
The sky changes from day to night. See [Sunny & Moon](SUNNY_MOON.md).

## Preview129: Pet routes, art and construction

Pet preview.3 fixes long-press control selection. Visits start at the trailhead.
The journal stores timestamped days and construction learns new designs through
practice. Optional models plan from the habitat map and can compose paintings,
choose waypoints and direct multi-stage construction. See [Pet](PET.md).

## Preview128: Froststock

Froststock is an optional General app for scanning freezer items and their date
labels. It saves the photos and expiry records in My Drive and reads labels on
the scanning device. Installer integration 18 adds its managed service and
app-owned packages. See [Froststock](FROSTSTOCK.md).

## Preview127: Pet full-screen view

Pet preview.2 fills the viewport. The pet's mood, needs, clock and game controls
sit over the habitat. Open Journal to see field notes, creations and decision
settings. Pet-only updates retain the existing habitat.

## Preview125: Sunny & Moon

Sunny & Moon is an optional General app for children's toilet and bedtime
routines. Each MyAccounts account has private settings and check-ins. The
animated face winds down in the evening and starts each morning happy.
Installer integration 17 includes the app, its owned packages and private
data recovery. See [Sunny & Moon](SUNNY_MOON.md).

## Preview124: Pet

Pet adds a persistent woodland habitat in Creative & Development. The owner
names the pet, and signed-in Workspace members can visit in first person and
give treats. Instincts run continuously. Optional local Ollama and AI Service
connections suggest activities. Installer integration 16 includes the Pet
runtime, MyAccounts, setup selection and private data recovery. See [Pet](PET.md).

## Preview121: Web Search remote browser

Web Search2 adds owner-only live browser control for sign-in prompts and troubleshooting. Mouse, drag, keyboard, text paste, navigation, tabs and full-screen view use the existing private browser/profile. The queue pauses during takeover; the local model is not required for manual control. Exact-session leases revoke access on logout/expiry and close unreachable sessions after90seconds. Search API credentials cannot view or control the browser. No RDP/VNC service or Docker is introduced. Managed acceptance and each deployment are recorded separately in the compact handoff.

## Preview120: portable browser Web Search

Optional owner-operated Web Search provides a private browser, local Fara1.5-4B model and bounded API queue. Portable executable packages require no Docker, WSL, Python or external model daemon. Explicit owner setup installs verified weights into private storage. Installer integration13 owns its runtime namespace. See [Web Search](WEB_SEARCH.md); native lifecycle acceptance and deployment are recorded separately.

## Preview119: remote AI Service clients

Adds an exact capability-authenticated AI Service POST route for hosted apps such as WonderPal. Owners explicitly issue remote server credentials; existing local and managed My AI credentials remain local only. Remote clients share the same resident model, FIFO queue, bounds and revocation controls. Browser and administrative routes retain MyAccounts/CSRF. Requires My AI26; source and release acceptance are recorded in the compact handoff.

## Preview117: My Survival offline emergency companion

Adds My Survival to General apps and default setup, with 23 source-linked UK
emergency guides, water and supply planning, contacts, printable plans and outage
tools. Public guidance stays available from a verified offline browser copy;
personal plans are encrypted locally with an explicit passphrase. Optional
encrypted server backups use MyAccounts and dedicated private storage.

Installer integration11 includes Survival-owned payloads, update discovery,
shared navigation and recovery. Scoped Workspace + Survival updates preserve
other installed app versions. The complete ordinary build retains News/Commute
and current Finance6, Voice8, MyAI24, Tube7 and Slicer8 pins. Includes the signed
Android14 launcher built from this source. Physical-phone/reboot tests and an
independent clinical review are not claimed. No live alerts or map download.

Published and promoted through the public channel. All six managed acceptance
checks passed using the exact public installer. Primary Workspace117 + Survival1
installation and served asset hashes are verified; existing apps, identities
and locations were preserved. Receipts are in `docs/evidence/my-survival`.
No second-PC installation is claimed.

## Preview115: My News and offline reading

Adds My News to General apps and default setup, with global and regional RSS/Atom
feeds, category filters, search, followed topics and saved offline reading copies.
MyAccounts supplies sign-in. Reading libraries and settings have dedicated private
storage; saved copies persist in this browser for offline use. Publisher restrictions
are respected; some feeds provide excerpts only. Images/video are not saved.

Installer integration9 includes all News payloads, navigation, independent updates
and protected recovery. Scoped delivery retains existing unrelated app versions.
The normal build includes current Finance5, Voice8, MyAI24, Tube7 and Slicer8 pins.
Windows synthetic acceptance covers fresh setup, omission, upgrade, News-only update
and rollback. Linux compiles; physical-phone and reboot tests are not claimed.
Includes the signed Android13 launcher rebuilt from this release source.
Startup progress writes retry short Windows file-sharing conflicts, preventing a
healthy restarted service from losing its final readiness acknowledgement.

## Preview114: complete My Slicer previews and older-install updates

Includes My Slicer8: detailed model previews retain complete surfaces rather than
discarding triangles. Existing STL imports use their full stored model; cached
3MF previews regenerate from the original. Original model and print data stay intact.

The updater accepts the exact optional Slicer guides missing from older four-file
registrations. It leaves those unregistered guides uninstalled while still
requiring every registered runtime/license payload. Full fresh installs keep all
eight owned files. Unknown runtimes, moved files and cross-app paths remain blocked.

The ordinary managed build consumes the verified Slicer8 pin. Existing installed
apps, sign-in, paths and data are retained by scoped updates. Includes the signed
Android13 launcher built for this source. No physical-printer, physical-phone or
reboot certification is claimed. Release and installed receipts follow validation.


## Preview113: My Books

Adds My Books to General apps and default installation: upload your own DRM-free
EPUB, PDF and text books, organise a bookshelf and resume reading with bookmarks,
themes and adjustable type. MyAccounts provides sign-in; original uploads live in
Files/My Books and library metadata lives in its own private data folder.

Installer integration8 registers complete Books payload ownership, storage,
navigation, independent updates and recovery. Older controllers request the new
installer before applying this contract. Scoped updates retain newer unrelated
apps, including Voice3 and MyAI20. Includes the required signed Android12 launcher.

Isolated Windows acceptance covers real fresh setup, omission, earlier-manager
upgrade, independent Books update/rollback, MyAccounts sign-in, original-file
preservation and EPUB/PDF/TXT reading on phone/desktop browser widths. Linux x64
compiles; Linux runtime and physical-phone checks are not claimed. See My Books'
research, security and acceptance guides for format and reader limitations.


## Preview112: discover newly available optional apps

Fixes the outer update-discovery filter so a new optional app reaches the normal
Updates list even when Workspace itself is current. Preview111's inner selection
and recovery logic worked, but its earlier group filter still admitted only new
default apps. My Voice now appears unchecked after an existing installation is
repaired or upgraded; explicit setup exclusions and dependency exclusions remain.
A full public-index discovery/selection regression reproduces the111 omission.
No app payload, private-data format or installer-integration change. My Voice2
continues to use its exact native-tested bytes. Existing111 installations use a
normal small Workspace-only update; another installer repair is unnecessary.
Includes the required signed Android12 companion rebuilt for this source.


## Preview111: My Voice and optional managed apps

Adds My Voice2 in Creative with private CPU speech, consent-based MOSS cloning,
Pocket18/7 preset voices, projects, dictionaries, dialogue, history and WAV/MP3/ZIP
exports. Scoped My Drive import/export and MyAccounts SSO use existing permissions.
Models download separately from fixed public sources after first-use review;
no Hugging Face account is needed. No owner voice reference is bundled.

Installer integration7 and manager111 own the native runtime/private storage,
independent Voice updates, navigation and protected recovery. New optional apps
appear unchecked and install only when explicitly selected. Rollback preserves
complete private state for exclusively new apps so supported reapply remains safe.
Voice readiness is verified before an update succeeds. Existing apps and newer
independent versions are retained by scoped upgrades and repair.

Native synthetic fresh/omitted selection, protected110 upgrade/rollback/reapply,
actual restricted CPU engines, cloning, Drive byte reconciliation, account isolation,
full Go checks and desktop/phone UI passed. Includes signed Android12. The app's
report records CPU timings and limitations; MOSS is slower than real time on the
tested host. No claim of ElevenLabs parity, quality superiority, physical-phone,
reboot or clean-host acceptance. Production delivery is recorded separately.


## Preview110: My Git sources for My Hosting

My Hosting2 accepts a repository name, owner/name, browser URL or HTTPS .git URL.
Workspace supplies a read-only account-scoped connection using the linked
MyAccounts subject and native Git permissions. Private sources need no extra
token. Source validation, default branch and framework suggestions appear before
review. Existing GitHub projects and ZIP uploads remain supported. Independent
Hosting2 updates require manager110/native-hosting-git-v1; fresh bundles include
both. No program/data path or repository selection contract changes.

Native synthetic private-repo static and npm/Node publication, access denial,
immutable source, hooks, full Go and desktop/mobile UI checks passed. Includes
signed Android11 rebuilt with this source's provenance. Existing evaluation,
trusted-project, physical-phone, reboot and service-mode limitations below remain.

## Preview109: One Authenticator and central OneAccount MFA

Adds the encrypted offline OneAccount PWA through managed setup, navigation,
private runtime ownership, independent updates and recovery. MyAccounts adds
pending enrolment, ten single-use recovery codes, account-wide factor limits,
atomic replay protection, encrypted server seeds and central token/session MFA
proof. Workspace revalidates provider sessions, including proxied streams.
Installer integration6 and manager109 are required. Recovery archives and removes
verified program files introduced by an update, allowing a clean rollback and
reapplication while keeping changed files and named streams safe. Includes signed Android11.
Physical Android/iPhone, reboot and clean-host acceptance remain open. This is
an evaluation preview, not a production security certification.

## Preview108: bundled private-app update discovery

Corrects false up-to-date results for private-source apps distributed through
Workspace bundles. Verified newer suite pins can advance without public private
release timestamps. Lower versions remain blocked. Includes the existing Shield4
Settings/backup repair; app-only updates preserve unrelated app versions.


## Preview 106: My Tickets with Drive startup repair

Prepares the native SDK data identity before Drive creates its protected attachment
source. Safely repairs the exact empty source layout left by105; unrecognised files,
foreign app markers and reparse points remain rejected. The updater now explicitly
waits for Tickets readiness and reports Workspace readiness without claiming that
optional app failures are healthy. Preview105 is withheld from the update channel;
its immutable assets remain available for audit. Includes signed Android10.

## Preview 105: My Tickets (withdrawn)

Adds My Tickets to General and the default installation, with MyAccounts sign-in,
project permissions, issues, boards, sprints, dashboards and protected attachments.
New-app upgrades preserve previous selections, apps and credentials. Installer
integration5 and minimum manager105 protect the new native storage and identity
contract. SDK backups can include consistent application database snapshots and
verify declared SQLite databases before restore. Includes signed Android10.

My Tickets is an evaluation preview. Its public acceptance report distinguishes
synthetic tests from live service checks and records limitations including remote
Drive API storage, durable webhook retry queues, scheduled due-date automations,
Windows service/reboot and clean-VM testing. Remote desktop stays off unless the
owner enables it. Existing application payloads are retained from verified public
component releases.

## Preview 104: Managed My Remote delivery

Requires the104 installer (bundle integration4) so older controllers cannot drop required sidecars. Adds My Remote5 through normal setup, MyAccounts sign-in, app navigation and the protected updater. Runtime payloads are verified and supervised; desktop access stays off until the owner enables it with a PIN. New default-app discovery adds Remote to earlier installations while retaining existing selections and unrelated app versions. The build validates all33 managed entries against an explicit inventory. App creation/maintenance requirements are in APP-LIFECYCLE.md. Includes signed Android10.

The unconfigured standalone preview has a conservative launcher migration; enrolled standalone desktops require explicit migration review. Before-Windows-sign-in access, secure desktop, audio, file transfer and individual monitor selection remain unavailable. Per-target deployment and physical desktop acceptance are recorded separately.


## Preview 103: Bounded downloads across installation and repair

Uses bounded 8 MB range requests for large assets with final whole-file SHA256 verification, retries and resumable transfer. Initial installation, reinstall and staged updates share this downloader. Releases include verified independent package assets so new apps and notices do not require the entire suite bundle on supporting managers. Older managers must first receive this version; this cannot retroactively change an updater already running version98. Includes signed Android9.


## Preview 102: Automatic download recovery

Staged app updates retry interrupted transfers up to three times and resume partial downloads when supported. Corrupt files are downloaded again and SHA256 verification remains mandatory. Failed-download screens explain what to try and offer retry/review and GitHub-access check buttons. Same-tab retries preserve selections; reopened pages ask users to review first. Includes signed Android8.


## Preview 101: Creative & Development

Groups My 3D, Photo Editor, My Create, My Slicer and My Push with Git, Hosting and My AI. Updates the desktop picker, installer and Android launcher. General and Administration remain selected by default; Creative & Development is optional. Existing app selections are retained.


## Preview 100: My Finance and protected update compatibility

Adds My Finance1 with bundled Actual26.10/Node runtime, native GBP budgeting and
statement imports, OneAccount household budget sharing, owner-managed UK banking
setup, encrypted native exports and optional credential-free daily server
snapshots with verified My Drive copies and clean recovery. Finance uses base+34;
Forms retains base+33. Includes Forms2 and its protected-update reconciliation fix.
All existing selections and unselected app contracts/payloads remain preserved by
the normal backed-up updater; new default General apps are added automatically.

Acceptance uses fictional users and ledger data: exact pence, repeated imports,
linked repayment, real local MyAccounts sharing/revocation/signout, keyboard entry,
360/768px layouts, browser-closed snapshots, clean restore and real Drive download
integrity. Official banking sandbox/live consent and public bank callbacks remain
unverified. Unattended bank sync is deferred under OneAccount/E2EE; open-budget
native Sync remains available. No clean-host, physical reboot, power-loss or full
accessibility qualification is claimed. Separate trusted browser profiles remain
necessary for native local budget copies. See MY_FINANCE.md and the app matrix.

Release source, preferred Actual/HyperFormula sources, full licence notices and
signed Android6 companion provenance accompany the locally built preview. Owner
delivery receipts are recorded separately after the protected installations.

## Preview 97: My Shield Settings and backup repair

Updates My Shield to preview4, fixing the Settings navigation crash and restoring
access to encrypted backup. Expanded native/API, mounted UI and model-harness
regressions accompany the fix. The bundled report records80 clean validation
cases and100 injection variants per model, with explicit reviewed findings.
Neither model qualifies; AI stays disabled and protection remains Monitor-only.

Existing Workspace categories, Maps11 and signed Android6 are retained. Use the
normal protected update and select My Shield to preserve other installed versions.
Owner-machine delivery is recorded separately after publication.

## Preview 96: App categories and installation defaults

Workspace home, the shared Apps menu, Android launcher and setup group apps into
General, Administration and Development. Accounts, Backups, monitoring, Shield
and Push are Administration. Git, Hosting and My AI are optional Development apps.
General and Administration are selected on fresh installs. Existing installations
retain their selections; future optional apps are not silently installed.

Category policy is derived from app IDs, preserving strict catalog compatibility
with the previous manager. App launch contracts, ports, identities, storage and
other component versions are unchanged. Includes the current pinned Maps11 package
and signed Android6. Built locally without
Actions. Existing preview, My Shield and phone acceptance limitations remain.

## Preview 95: My Shield in One Workspace

Adds the My Shield owner tile, automatic managed launch, existing OneAccount
sign-in, shared Apps navigation/logout and protected update/backup ownership.
The app uses /shield/ and a collision-free base-port offset of 32. Native synthetic
Accounts/Shield acceptance verifies the exact app3 release binary, owner/member
boundaries, disabled separate owner setup, logout revocation and phone layout.
See MY-SHIELD.md and evidence/shield/ for scope and receipts.

Monitor-only and AI disabled remain in force; neither model qualified. Standalone
preview data remains retained separately. Both owner-machine managed updates
are complete and healthy; the remote owner tile/OneAccount flow passes. The
current PC's final browser check awaits normal owner sign-in after session expiry.
See evidence/shield/DELIVERY.md for preservation, recovery and exact acceptance scope.
The signed Android companion is rebuilt for this desktop release, using the
existing permanent signing certificate. No phone/reboot qualification is claimed.

## Android preview 4: One launcher for every web app

Chat is a regular app tile without a separate bottom tab. Settings moves into the
header. No individual Android app installs are needed: apps open their web UI
from the selected remote Workspace/Chat servers. Chat session restoration,
notifications and replies remain supported. A separately configured Chat server
appears in the list even if absent from the Workspace catalogue.

Every future release in this repository uses the local publisher that requires
a signed Android APK with source provenance, corresponding source, notices and
checksums. Missing or wrong-key APKs stop publication. Actions stays disabled.
This is an Android-only release; the desktop manager remains Workspace94.
APK/build checks are performed; no new phone/UI/notification/Doze tests ran.

---

# Android preview 3: Saved remote server setup

Android-only release `android-v0.1.0-preview.3`; desktop Workspace remains preview
94. First run accepts a remote Workspace address and optionally a separate Chat
address, validates them before saving and remembers them across launches.
Settings → Servers can change either address. Same-server saves keep the session;
confirmed switching removes the old phone session, cached account data and
notification access without touching server data. Chat launch links and native
notifications follow the selected server. Existing Android2 settings remain readable.

Built and signed locally with the existing Android release key; no Actions.
Android compilation and APK signature/package checks are the release checks.
No new phone/UI/end-to-end/Doze/reboot tests ran for this change. Prior physical
acceptance remains pending; the limitations below continue to apply.

---

# Preview 94: Android companion and My Push

Includes the signed Android launcher APK, Chat11 linked-phone integration and
My Push2 self-hosted notification service. My Push is an optional selectable app
installed by default on new complete installations. Existing default installations
discover it through the normal new-app update reconciliation. User exclusions
remain respected. The manager publishes trusted public app origins for the phone
and connects Chat to the local broker automatically. No Firebase account needed.

My Push Windows/Linux x64 binaries build from pinned public dependencies; this
does not certify the whole suite on Linux. Windows installer/runtime and Android
APK are built locally without Actions. Existing Maps8/MyAI14/Tasks4 pins retained.

Automated distribution/apphost/suite and My Push queue/security checks pass.
Final Chat11/MyPush1 binaries pass fresh isolated HTTPS MyAccounts sign-in,
native device linking/bootstrap, public WebSocket wake delivery after a real
authorized Chat message, durable queue/ack and immediate revocation. Physical
phone notification/reply/Doze/reboot acceptance remains pending. Android keeps a
visible foreground connection; OS restrictions, force-stop and outages can delay
notifications. Native incoming calls and full WhatsApp/Firebase parity are outside
this release. Existing preview/clean-host/service/reboot limits remain.

---

# Preview 93: Native Workspace actions for My AI

My AI14 can discover installed apps and use registered native operations with
the signed-in person's existing app sessions and permissions. Changes are reviewed
in the conversation. Drive text storage, managed Git history/save/status and
immutable pushed-source deployment to My Hosting are included. Unknown deployment
responses are reconciled through durable receipts before retrying.

The gateway is loopback-only, validates the browser's issuer and subject and
forwards only destination app cookies and CSRF proof. No generic HTTP proxy,
credential access, new app sessions or physical printer operations are exposed.
Apps without registered operations remain discoverable/openable. Mail is read-only.
The native Chat/Code loop is covered; separate full Codex shell integration is not
certified. Existing preview, service, reboot and clean-host limits remain.

---

# Preview 92: Download the matching app file

The updater now uses a verified standalone component asset when its release tag
matches the Workspace bundle's pin. Previously that case could download the full
offline bundle for a small Photos update. The suite target is retained; only
download locations with identical package path, size and checksum are accepted.
Legacy components without matching metadata retain the verified bundle fallback.

Retains91's program/database/settings recovery and library preservation. Idle
older controllers refresh automatically; active operations are never interrupted.
Windows x64 local compilation and release integrity checks; no Actions, new test
suite, rollback fixture, clean-host/reboot/Linux acceptance or production claim.

---

# Preview 91: Smaller update recovery copies

Update recovery saves replaced programs, databases and settings. Registered
photo/video libraries, model and project folders stay in place during backup and
rollback. Independent app updates save only affected metadata; Workspace/shared
updates save broader metadata without copying bulk libraries. Databases can still
contain user content and must be retained for schema rollback.

The separate Backups app keeps full-data snapshots, with scheduling optional and
off by default. Cleanup preserves older full-data backups because update metadata
cannot replace their coverage. Checked unchanged backup files can be reused on
the same NTFS volume without linking live data. Downloads and recovery copy sizes
are shown separately. Storage guards keep known mutable paths outside Apps;
Photos now writes managed logs under Private/photos.

Windows x64 manager/setup and Photos compile locally with Go1.27.3. JavaScript
syntax and package integrity are checked. No new automated tests, native rollback
fixture, clean-host, reboot or Linux acceptance is claimed. Existing preview
limitations remain. GitHub Actions is not used.

---

# Preview 88: Projects without folder setup

My AI5 creates projects from a name, with private files in My Drive and a matching
private repository in Git. Completed AI file changes are committed, pushed and
checked automatically. Ordinary members get their own isolated projects; there
is no host-folder picker, Git command or Codex requirement for basic editing.

The manager supplies the private Projects source and a bounded loopback Git
broker. Git metadata/credentials remain outside AI-editable files; native
MyAccounts identity mapping is exact, with no email auto-linking or new admin
rights. Temporary connections are revoked and recover after interruption. Safe
incoming changes fast-forward; competing changes are retained without force push.

Native tests use fresh synthetic Accounts/Drive/Git/MyAI services and real local
LLM edits, actual Git commits/pushes, phone/desktop layouts, own Drive downloads,
member/cross-user isolation, retry/idempotence, conflict preservation, credential
exclusion and temporary connection recovery. No owner project is a fixture.
No live cloud-provider, full shell/test-runner, clean-host or reboot claim.
All unselected app versions, paths, accounts and newest verified recovery remain
under the normal backed-up update flow. Go1.27.3; local build; Actions disabled.

---

# Preview 87: My AI background downloads and real tools

Includes My AI4 with local-first expandable model groups, a shared server-owned
download queue, progress that survives leaving the page and restarting My AI,
and real time, arithmetic, public search and page-reading tools. The protected
queue and installed Ollama library are shared across authenticated users;
installation, cancellation and removal remain owner actions.

Workspace accepts the exact optional My AI guides on both minimal and full
document layouts while retaining tracked-document and runtime ownership checks.
Existing86 installations select Workspace and My AI together. Other installed
app versions, locations, accounts and the newest verified recovery are preserved
by the normal backed-up transaction.

My AI's13 native checks include a real download while navigating away, member
progress, restart recovery, local inference and real tools. Scoped private reads
and the isolated public stdio MCP server have dedicated checks. Current Codex's
legacy Windows sandbox cannot enforce project-only read profiles and refuses
safely; full Code turns require explicit supported Windows sandbox setup and
provider credentials. No live cloud-provider turn, clean-host or reboot
certification is claimed. Built locally with Go1.27.3; Actions disabled.

---
# Preview 86: Add videos and compatible Cinema updates

Includes Cinema4 with a visible Add videos entry, browser file uploads with
progress/cancellation, existing-folder connection and explicit new destination
creation. Uploads preserve originals, reject duplicate names and recover lost
chunk/completion replies. Adult owner access remains required.

Workspace now accepts the same Cinema release on both default installations
(runtime/licence packages) and full bundles (which also track optional guides).
Only the exact known untracked Cinema guide/provenance paths are skipped. Runtime,
licence, foreign-package and tracked-document boundaries remain enforced.

Cinema's six synthetic upload/browser checks and targeted Workspace distribution,
maintenance and catalog checks cover these changes. The runtime pin is unchanged.
This does not claim a new clean-host, reboot or arbitrary-hardware certification.
Existing apps, locations, accounts and the newest verified recovery are preserved
by the normal update transaction. Built and published locally; Actions disabled.

---

# Preview 80: independent incoming Mail evidence

Bundles Mail27, retaining per-server probe matching and additionally recognising
recent Internet SMTP accepted for the exact configured mail domain when the
external checking service is inconclusive or unavailable. Working manual routes
clear stale repair warnings automatically. Only domain/time evidence is retained;
a protected bounded native log suffix supplies recent evidence after restart.
It expires after two hours. Current explicit connection failures and a known
other-receiver route are still actionable. Existing mail, identities and routes
are preserved. Shared PCs continue to open the same main Mail service.

Synthetic receipt/probe regression and isolated native engine bootstrap/reload
checks passed. Windows compilation, bundle hashes/sizes and embedded icon frames
are checked. Main79/Mail25 received a fresh Gmail test while the checker was
inconclusive; this follow-up fixes that live verification finding. Final80/26
deployment and round-trip evidence is recorded in repository history. No
clean-host, physical reboot, arbitrary-router/provider or production acceptance
is claimed. Built and published locally without GitHub Actions.

Inconclusive checks remain informational after receipt evidence expires, with
Check again and automatic test-message recognition. They do not show a broken
Inbox connection or demand an unproven router repair. Technical router controls
stay under Connection details; explicit failures/conflicts remain actionable.

---

# Preview 79: Mail verifies its actual incoming connection

Includes Mail25 in the offline bundle and online distribution. The external
SMTP check is matched against a fresh connection observed by this server, from
the same successful checking node to the requested public address. A working
manually forwarded route is accepted automatically even if an upstream router
cannot be inspected. Verified connections clear stale repair/error guidance.
Routine monitoring keeps healthy status while it checks again in the background.

Shared clients continue to open the main Mail service, retain local messages and
stop their separate engine/router checks. No routes, identities or mailbox data
are moved. Router permissions and ISP restrictions can still require owner action
when the connection truly fails; connectivity is distinct from message delivery.
Only the public SMTP hostname is shared with the existing Check-Host service.

Synthetic correlation/router checks and an isolated native engine metadata/reload
check passed. Windows manager, Mail and full installer compile; all retained app
payload sizes/hashes and icon frames are checked. Final real installation and
mail delivery evidence is recorded in repository history. No clean-host, reboot,
arbitrary router/provider or production acceptance is claimed. Builds, releases
and channel promotion run locally without GitHub Actions.

---

# Preview 76: One main Mail service across PCs

Mail22 offers an owner-reviewed main-service connection, discovers standard main
Workspace addresses, checks public availability without exchanging credentials,
and preserves separate local messages/settings. Additional PCs open the same Mail
service and use accounts on that main installation. There is no fixed PC count;
capacity depends on the main server, which must remain available.

Workspace76 stops local mailbox provisioning on shared Mail clients, reports the
shared role during startup, and avoids a redundant local Mail sign-in before the
main service opens. Owner settings and local mailbox authentication stay guarded.
Independent MyAccounts issuers are not merged, and independent mailbox stores
still require a deliberate routing/queue gateway or separate SMTP endpoints.
Existing receiver routes are preserved; external SMTP permissions, ISP blocks,
reverse DNS and actual message delivery cannot be inferred from DNS or health.

This release includes the locally built Windows x64 manager/full installer and
Mail22, with the other app contracts retained from the verified public75 suite.
Windows compilation and every bundled package size/SHA256 are checked. No new
automated tests, clean-host, physical reboot or multi-PC SMTP acceptance claimed.
Builds, publication and channel promotion run locally without GitHub Actions.

---

# Preview 75: Public update checks without anonymous API limits

The installer, update window and startup app reconciliation now read the
publisher's public update channel in one HTTPS request. Public catalogs,
compatibility manifests, app payloads and installers use public release URLs.
Routine public checks and downloads no longer use GitHub's shared anonymous
60-request API allowance. This fixes the HTTP 403 reported on preview 71 after
that IP allowance was exhausted. Users do not need a GitHub token.

Repository/tag allowlists, download sizes, SHA256 checks, reviewed plans,
verified backups, exclusive operations and startup/rollback checks remain active.
Missing or unreadable channel information stops the check with a visible error.
The update window shows the channel's publication date. Publisher promotion is
required after every managed app or Workspace release; see updates/README.md.
Authenticated private/custom repositories retain API access with explicit
rate-limit retry guidance. No request is automatically retried against an
exhausted API allowance.

Retains public preview 73's 26-app suite, including My 3D and remote
administration, with the verified Mail 18 payload pinned by the preview 74 source.
The manager and this suite release notice are rebuilt. Existing independent app
versions, selected apps, accounts, connection settings and user files are kept
by the normal backed-up installer repair. This remains an evaluation build.
No physical reboot or clean-host acceptance is claimed. Final native repair
and delivery evidence is recorded separately after verification.

---
# Workspace 74: automatic Mail domain setup

Includes Mail 18 in the full installer and updater. Compatible DNS is reused
without edits. Unpublished installations automatically choose a free mail
subdomain when the original domain has conflicting mail records. Existing
published mail domains and other installations' records are preserved.

The setup screen now offers Finish automatic setup and Open Mail, with technical
DNS details collapsed. Interrupted changes retain account IDs, folders and
readable mailbox assignments. SMTP reachability, TLS, signing and reverse DNS
remain separate delivery requirements. This release claims compilation, syntax
and package-integrity checks, not automated or external-delivery acceptance.
All other 25 app contracts/payloads are retained from public Workspace 73.
Built locally; no GitHub Actions. Previous limitations below remain applicable.

## Previous release

# Workspace73: remote owner administration

Updates, reinstall, recovery and backup restore now run from the owner's browser
at the regular Workspace address. No separate browser window on the server is
required. Backups includes a server-folder picker that works from other devices.
Existing app status/retry and account controls remain remotely available.

The update controller stays private on loopback. Owner authorization, mutation
Origin checks, verified releases, operation locks and recovery copies remain
required. A bounded owner continuation lets progress reconnect after restart;
brief server/tunnel downtime still interrupts the connection. Physical OS approval
and initial installation are separate from the installed administration website.
Scheduling stays optional and off by default. Backup folders still require local
NTFS permissions on the server. Windows compilation and UI JavaScript syntax
passed; full remote update/restore, reboot and clean-host acceptance are not
claimed. Built locally without Actions. All26 app payloads, including My 3D, are retained from public72.

# Workspace71.1: clear app controls

Removed the shared floating Workspace button from every app, at every screen
size. It no longer covers mobile navigation or returns when a header scrolls out
of view. Existing Apps menus and Workspace navigation continue to work. The shared
picker supports header triggers and Ctrl/Cmd+K, with a dialog that fits short phones.
All25 app contracts and application payloads remain unchanged from public71.
Built locally, without GitHub Actions.

# Workspace71: updates from an idle window

Install and reinstall automatically refresh an expired release check. They
continue when the reviewed files are unchanged, or display the new choices for
review when files or the installation changed. Request errors remain visible
through status refreshes, and progress comes into view when an operation starts.

All25 app contracts and payloads are retained from Workspace70. Individual app
updates remain separately selectable. Built locally without GitHub Actions.
No physical reboot or clean-host acceptance is claimed; this is an evaluation.

# Workspace70: automatic installer handoff and reinstall

The Windows update window can download and verify the latest installer, run the
protected reinstall automatically, and check every restarted service. It also
offers this path when a future release needs a newer installer format. Accounts,
app selection, independently installed app versions, settings and files are kept.
Failed or missing app health is shown with a link to App status and retry.

All25 app contracts and payloads are retained from Workspace69. Builds and native
verification run locally. No GitHub Actions, physical reboot, clean-host or Windows
service acceptance is claimed. This remains an evaluation release.

# Workspace67: visible model previews

Includes My Slicer4. Bambu 3MF parts and saved positions now appear on the plate
before slicing, including retained imports. STL loading has visible feedback,
a bounds outline and retry; background mesh preparation keeps the page responsive.
The camera frames the model. Full original models and print settings are preserved.

Both supplied car files rendered in isolated Windows acceptance. Real native
engine slicing and 3MF roundtrip, delayed/failing preview retry, phone layout,
Go tests/vet and frontend checks pass. Managed update acceptance is recorded in
the release assets. No physical printer test or clean-host certification is claimed.
Other24 application contracts and payloads remain unchanged from Workspace66.
Built locally, without GitHub Actions.

# Workspace55: Maps, Meet and visible Office creation

Adds My Maps2 and My Meet3 to the default 24-app catalogue, shared MyAccounts
sign-in, managed private app folders, backup coverage and app updates.
Workspace releases are selected by version, so a delayed older upload cannot
replace a higher version. The manager also rejects a version downgrade. New
installs can deselect optional apps in Advanced; existing installations retain
their explicit exclusions. Carries forward the Workspace53 integrated navigation
and Clips4 restart-safe database migration. Drive3 exposes DOCX, XLSX, PPTX and PDF in the New menu.

Maps uses Leaflet, OpenStreetMap, Photon and FOSSGIS OSRM. Meet embeds a verified
LiveKit Windows media engine. No paid provider or GitHub Actions is used.
These are functional previews, not complete Google product parity. Public Meet
media needs its own reachable UDP/TCP path; the HTTP tunnel alone is insufficient.
See [Maps and Meet](MAPS-MEET.md) for included features and installation limits.

# Workspace51: My Clips preview

Adds My Clips2 as the22nd app, with isolated read-only account scopes in native
Drive, MyAccounts sign-in, app navigation, media-capture policy and validated
app-update capabilities. Existing21 application payloads and versions from49
are preserved. See [My Clips](MY-CLIPS.md) for features and acceptance limits.

The app provides a standalone EXE/PWA and signed Android WebView client; this
release does not claim full TikTok parity, proprietary ranking, commercial
music rights or physical-device/background-push acceptance.

# October 20 release status

## Preview49: Chat outage continuity

Packages Chat10 with cached same-URL loading, local emoji/stickers, durable
message queues, automatic authenticated public discovery and shared navigation
styles. Real Chrome checks cover disabling network and restoring it, and both
clients reloading/reconnecting with the entire synthetic Workspace stopped.
Exact release acceptance and component hashes accompany the release assets.

The complete21-app suite retains Social2 and its scoped private-originals
adapter from48. Other component versions remain pinned. Built locally without
GitHub Actions. Outage grants expire after at most two hours; unavailable public
discovery/direct routes leave messages queued. No TURN/native background
delivery/full messaging E2EE or separate-network acceptance is implied.

## Preview48: My Social with scoped private originals

Publishes Social2 and the complete21-app suite. The other20 component versions
and payload bytes are preserved. MyAccounts identity, capture, layered photo and
carousel editing, private drafts, publishing, Stories, basic Reels, social actions,
Studio and opt-in notifications are functional; the app acceptance matrix tracks
remaining Instagram, advanced video, messaging/live and physical-device gaps.

Social2 requires48. A dedicated private My Photos source replaces the preview1/47
shared-folder adapter: native Windows ACL casing could bypass folder denies.
Each account receives only its own read-only native scope. Native own-original
byte identity, cross-account traversal/case denial, managed OIDC, packaged Chrome,
Windows tests/vet and CI passed. A published47-to48 update preserved identities,
paths, files and app opt-outs. Public assets were size/SHA256 verified, and the
normal local backed-up update completed with every app healthy. The newest
verified recovery copy is retained. No owner data was used as a test fixture.
Predecessor1/47 notes are superseded; existing legacy media needs explicit migration.

Releases: [Social2](https://github.com/oneworkspacestudio/my-social/releases/tag/v0.1.0-preview.2),
[Workspace48](https://github.com/oneworkspacestudio/one-workspace/releases/tag/v0.3.0-preview.48).

## Preview46: mobile Chat and visible Workspace dismissal

Pins Chat9 from the organisation's release, with compact phone navigation,
real conversation times, readable rows/composer targets, and a Workspace picker
whose header/Close stays outside its scrolling app grid. The shared Workspace
picker in other apps now also scrolls only its catalog. Only existing working
Chat destinations are offered; calls/Updates/Communities remain incomplete.

Exact Chat9 packaged mobile/browser/security/offline/retry/QR/navigation/restart
checks passed using synthetic accounts. Official rendered Android/iOS design
examples were reviewed; current reference-account pixel parity and physical-phone
acceptance are not claimed. Full application E2EE and the broader parity brief
remain unfinished. Fresh installation, paired update and both picker layouts passed. Anonymous public
files were hash-verified; the installed46/Chat9 bytes match. All18 app processes
and Cloudflare are running, with2 built-in routes. The newest verified owner
recovery copy is retained. [Final boundaries](CHAT-MOBILE-ACCEPTANCE.json).
## Preview45: Chat identity, navigation and safe retry

Chat7 repairs the actual Retry menu so it uses the original queued publication
and durable ID. A real server ACK was deliberately dropped after recipient
delivery: Chat6's manual Retry produced two copies. The corrected packaged7
menu produces one copy after reload and retains the original ID. Controller
checks cover retained reply/document headers, ambiguous legacy drafts, failed
acknowledgements and the subscription race with automatic replay.

The first unpublished45 fresh test then exposed a By ID startup race: QR could
encode an unavailable initial ID. The corrected Chat8 waits for identity and
refreshes QR; actual3s delayed-login/QR-pixel tests pass. The UI suite also found
a late-data-end callback crash during navigation. Failed8 candidates were held.
Owned/guarded callback cleanup, deferred-pin fencing, stale subscribe handling
and pending-leave re-entry now pass ordered real-frame network delay,13 controller
units and the complete packaged native/browser/security/UI/restart regressions.
Final45 was built with the released8 bytes. Actual anonymous installer/bundle
downloads passed size/SHA checks; default-online fresh setup, browser/security/UI,
supported rollback and paired42→45 upgrade passed. Existing browser SSO, client
credentials, IDs/history/document bytes and explicit opt-outs were preserved.
No8/45 immutable assets were rewritten. [Exact evidence](CHAT-PUBLIC45-ACCEPTANCE.json).

The operational installation was then updated from42 to45 using those published
bytes. Its20 selected apps comprise18 process apps and2 built-in routes; all18
app processes and Cloudflare are running. Public Workspace, Accounts and dedicated
Chat health endpoints return200. Existing locations/owner/issuer and the latest
verified recovery backup remain. No owner conversation or sign-in flow was tested.

This is still an **incomplete parity candidate**. Application E2EE, signed
device/recovery, complete rich/social/calling and native Android/iOS work remain
unfinished. No production/full-parity, physical-phone or independent-audit claim.

## Preview44: Chat discovery, receipts and identity binding

The candidate combines Chat6's visible/online directory-query refresh and
original group-recipient receipt checks with MyAccounts' exact original callback
binding. Actual synthetic native tests cover account creation while Find is open,
three-recipient acknowledgement transitions, denied forged audiences and retry
after membership changes. Provider migration preserved existing tokens, browser
SSO and Chat identities/history/document bytes; malformed callbacks, PKCE failure,
replay and concurrent redemption were tested against the real provider.

The manager places its owned exact Chat tunnel route before wildcard fallbacks,
repairs only its owned Host override and preserves unrelated rules/options.
Unit/full-suite tests passed. The public44 installer and bundle were downloaded
and SHA-verified. Exact local44 fresh/paired42 upgrade preserved opt-outs, existing
browser SSO, IDs/history and document bytes; old42 refused incompatible6 before
storage, then automatically restored its backup. Actual public Cloudflare routing
remains unverified. The later manual Retry defect is disclosed on both6/44 release
pages; immutable published assets were not rewritten. Use the corrective release.

These are tested increments, not full WhatsApp parity. Application E2EE, complete
device/recovery, rich/social/calling and native-mobile families remain incomplete.
Historical group receipts after subscriber deletion/rejoin still need a durable
ledger; unknown original-recipient state is conservatively Sent. No Actions.

## Preview43 candidate: Chat integration and update compatibility

Adds a dedicated Chat browser origin, preserved MyAccounts client/identity links,
legacy entry redirects, a private installed-app catalog and subject-scoped logout
backchannel. Chat5 adds branded responsive messaging, custom lists, durable drafts,
offline reconnect/idempotency and stricter conversation/media authorization.
The manager advertises its tested origin capability; app manifests can require a
minimum manager, while Chat rejects incompatible managed startup before storage.

Synthetic native browser checks passed SSO, directory/ID lookup, actual direct and
group messages, attachment bytes and denied access, restored outbox replay once,
custom-list synchronization and global logout. This is an incomplete candidate
for the WhatsApp parity brief. Application E2EE, full social/calling/native-client
features and fresh-machine key recovery remain unfinished. The MLS interoperability
proof is separate from the shipped messenger. See [Chat scope](CHAT.md).
Actual public42→43 upgrade preserved selected apps, IDs/history and actual UI
document filename/bytes. Default-online fresh installation passed baseline,
security and UI after directory-ready assertion. Its initial immediate query
missed a new account before synchronization, prompting the Chat6 refresh fix.
The old42 manifest refusal and automatic pre-migration rollback were tested.
Built locally; no GitHub Actions.

## Preview42: My Slicer

Adds My Slicer 0.1.0-preview.1 from the organization release with a matching icon,
shared MyAccounts sign-in/logout, Drive ordinary-file copies, `/slicer/` routing,
private data, backups and default-app installer/updater selection. Native A1/A1 mini
slicing uses a separately downloaded, hash-pinned official engine. See
[My Slicer integration and exact acceptance limits](MY-SLICER.md).
No GitHub Actions are used. Existing preview and component limitations remain.

## Preview 41: automatic adaptive My Tube streaming

Pins My Tube 0.1.0-preview.2. Windows x 64 automatically downloads checksum-pinned
media tools from the original publisher, then queues new and existing completed
originals for bounded 360/480/720/1080p HLS copies. Originals stay unchanged and
playable. Auto starts low and adapts conservatively. Settings shows byte/percentage
progress; failed downloads retry without blocking app startup. Explicit processing
and download opt-outs are preserved. New managed setup enables the feature.

Seven isolated native upgrade/playback checks passed, including real helper
download, measured renditions, unchanged source/ranges, private-media denial and
Chrome decoding on a simulated 1.2Mbps connection. Source 21.38Mbps produced
approximately 0.59/0.95/1.70/3.23Mbps copies. This does not certify every video,
remote network, clean host/reboot/service or an independent security audit.
See [streaming details](MY-TUBE-STREAMING.md). Built locally; no GitHub Actions.

## Preview40: reliable My PDF saves to Drive

Pins My PDF 0.1.0-preview.3 in both the complete installer and update catalog.
Managed PDF uploads, image conversions and browser/native processed PDF copies
save as ordinary Drive files while the app remains open. Per-file save status,
numbered duplicates, durable retries and custom destinations preserve originals.
Existing library documents are not silently exported; use Save to Drive.

Ten isolated managed browser checks, a final native completion smoke, all PDF
Go tests/vet and eleven frontend checks passed. Actual Drive downloads were
compared, including duplicate naming, native rotation, browser copies and failed
or interrupted transfers. See [PDF saving](PDF-DRIVE-SAVE.md) for exact scope.
No live account data was used. Built locally without GitHub Actions. Existing
unsigned preview, clean-host/reboot/service, independent audit and component
limits remain. Schema2 app-data downgrade requires a compatible backup restore.

## Preview37: Tasks, PDF, Monitor and Search

Adds four original Apache-2.0 native Windows applications from pinned organization
releases, plus Notes preview.5's authenticated current-user identity endpoint.
The installer and updater add new default apps, preserve explicit opt-outs and
existing ports, and register app sign-in, private data, backup and health checks.
The launcher, original overview artwork, app marks and README table include all
four applications. No GitHub Actions are used.

Local synthetic NTFS fixtures passed native standalone desktop/mobile flows,
same-window account switching, encrypted new-folder recovery, real MyAccounts
single sign-on, Drive/PDF import and save-copy, Monitor registry privacy, Search
federation/deletion/account isolation, viewer sharing/revocation and suite logout.
Source tests/vet and pinned independent release builds passed. See
[delivery evidence and limits](FOUR-APPS-DELIVERY.md). This is an unsigned preview;
no second-machine, actual reboot, Windows-service or independent security audit
certification is claimed. Existing component limitations below remain.

## Preview36: My Hosting and free site publishing

Adds original Apache-2.0 My Hosting as an optional app from its organization
release, with logo, app launcher, OIDC registration, data/backup/update contract
and license/provenance packages. Existing component pins are retained. Free
Cloudflare site publishing uses first-level flat hostnames, preserves unrelated
DNS/ingress, verifies public HTTPS and avoids router/paid-certificate setup.
Vault/Hosting provider writes share a named mutex. Provider logout uses the
supported OIDC navigation and revokes the browser's path-scoped Hosting session.

Full Hosting native suite passed192.843s including actual Next/Nuxt, static/Node,
WebSocket echo, crash recovery, strict descendant cancellation, runtime repair,
retention, canonical routing and encrypted new-folder recovery. Fresh selected
Accounts/Hosting installer + actual MyAccounts browser SSO/logout and full suite
Go regressions pass. No owner account data was used as a fixture.

Preview for trusted administrators/projects only. SCM/ServerCore/reboot,
unattended pre-login startup, other-machine recovery and hostile multi-tenancy
are not accepted. Supported background path is the interactive Windows user's
startup. See the packaged My Hosting acceptance/operations docs. Existing app
limitations below remain. No GitHub Actions are used.

## Preview35: Chat member search and verified browser flows

Pins Chat0.1.0-preview.4 and synchronizes the MyAccounts member directory every
15 seconds through a private loopback credential. New accounts are discoverable
before first Chat login. Native issuer+subject identity links remain unchanged.
By ID no longer crashes; native IDs, copy/QR links and invalid-input guidance work.
Attachment download paths and PostgreSQL recovery readiness are fixed. Raw engine
authentication/message packets are no longer logged by the Workspace build.

Separate synthetic MyAccounts/Chat Windows fixtures passed OIDC, people search
(name, username, verified email, account ID), native/QR IDs, direct/group messages
both ways, reload history, attachment exact bytes/anonymous denial, and forbidden
account search/session revocation. Focused Go/Node regressions pass. No owner
accounts or messages were used as development fixtures. All other app executable
pins remain unchanged. Existing app and Vault limitations below still apply.

Builds and releases are local; no GitHub Actions. Clean-host, full network/expiry/
global-signout, service/reboot and database-restore acceptance remain pending.


## Preview 34: Chat

The preview33 installer draft was withheld after the first actual installation
exposed Tinode's required empty push-notification configuration. Preview34 pins
Chat preview3 with that generated startup setting fixed for fresh installations.
The existing thirteen apps were restored while the corrected app was prepared.
No account data or user files were removed.

Adds the Tinode-based Chat app to the organization installer and shared launcher.
It uses One Workspace styling and a matching icon, automatically registered
MyAccounts OIDC, independent session-protected transport/attachments and a private
PostgreSQL runtime started by one Windows executable. Browser dependencies are
bundled locally. Chat is optional during advanced installation and has its own
organization release/update contract. Existing app executable pins are retained.

Built locally without GitHub Actions. Chat and Workspace Go builds and the themed
browser bundle compile. No new automated/multi-user runtime, messaging, attachment,
reconnection, service/reboot or database restore acceptance is claimed. Chat is a
preview; its recorded acceptance scope and other apps' existing limits remain.

## Preview 32: automatic Vault hosting and sign-in

Workspace provisions a separate permanent HTTPS hostname for My Vault through
its existing managed Cloudflare connection. It selects an unused name, preserves
existing DNS/tunnel routes and retains the chosen address on updates. Local-only
and manually configured hosting remain available; origin changes retain the
existing encrypted database and keys. Managed upstream SSO permits verified
members to initialize their vault and uses the native canonical SSO identifier.
The extra independent email form is reserved for explicit recovery sign-in.

Builds and packaging are local, without GitHub Actions. Historical acceptance
below remains labelled historical. Current release build/asset verification and
remote deployment observations are recorded separately; no new automated tests,
clean-host, recovery or browser credential-submission acceptance is implied.
Vault remains a prerelease with its outstanding production gates.


## Preview 31: finished updates stop showing progress bars

The updater now enforces hidden elements even when other CSS sets their display
style. Both progress bars appear only during running operations. Completed and
failed operations show a static result, completed/stopped duration, steps and
activity details. Duplicate phase/result text is removed; the visible detail
retains its accessible status announcement. No transaction, backup, download or
startup behavior changes.

The completed screen was visually reviewed in a browser with synthetic data;
running and failed snapshots were inspected as well. Running states retain their
bars and busy controls; terminal snapshots have no visible progress bars. These
are isolated UI previews, not a replay of a real update or rollback. The Go build,
browser JavaScript syntax and release packaging hashes are checked. No new test
suite, live app exercise, clean-host or reboot acceptance is claimed. All13 app
entries and component binaries remain pinned to the same organization releases.
Earlier preview limitations remain. Built locally without GitHub Actions.

## Preview 30: visible update progress

The Windows-local updater shows its current phase, completed and remaining
stages, actual transfer bytes/speed, elapsed time and approximate current-stage
remaining time. Backup copying and verification, package installation and native
app startup report their own progress. An inactive transfer or lost browser
connection has explicit feedback. A transfer reaching100% does not declare the
update finished; completion follows successful transaction and startup checks.
The local capability, origin and operation guards remain in place.

Download labels identify the actual release and asset, rather than an arbitrary
internal package ID. Matching published manager/license/notice/provenance assets
can be downloaded directly when both catalog size and SHA256 agree, with the
verified complete bundle retained as fallback. This avoids fetching an entire
bundle solely for a small changed release notice in supporting updaters.

This version is built locally from committed source; browser JavaScript syntax
and release package hashes are checked. No new tests, full progress UI review,
real update/rollback, clean-host, reboot or service acceptance is claimed for
these progress changes. Earlier Preview29 checks are historical evidence for
that repair, not a full acceptance run of this version. All13 component app
entries and their organization binaries remain unchanged from Preview29.
Prior preview limits, including Vault acceptance and the withheld newer Music
binary, remain. GitHub Actions is disabled and unused.

## Preview 29: app sign-in and Windows update restart repair

The manager now respects Windows host job restrictions when starting maintenance
or the restored runtime, fixing an Access is denied failure from unconditional
job breakaway. Updates check executable launch before stopping apps. A completed
rollback whose startup fails gives restart guidance instead of an unavailable
Recover action. No Windows permissions or antivirus settings are weakened.

Connected app entry reuses existing MyAccounts sessions. Music's scoped worker
integration prevents an older offline shell from replacing login/callback pages;
media caches, other workers and the approved Music executable are retained.
All thirteen component app entries and their verified organization versions are
unchanged from Preview 28.

Full Go tests, vet and the Node worker simulation passed. An isolated Windows
upgrade and real rollback under a restrictive host job preserved synthetic data,
credentials and storage bindings. The local repair used the verified backup/update
pipeline and preserved ordinary files and logical credentials. Chrome then opened
all twelve entries in that existing installation and internal Backups without
entering credentials or clicking sign-in, including Mail and Music. Vault was not
installed there. See SIGN-IN.md for the exact scope.

These are targeted update and existing-session checks. Fresh Mail/Vault login,
email delivery, every editing/media flow, scheduled backup/restore, clean-host,
service/reboot and independent security acceptance are not established. Earlier
component limitations and the withheld newer Music binary remain unchanged.
The Windows installer is built locally without GitHub Actions.

The supplied eleven app SVGs are applied to app headers, favicons, Windows icons
and repository README logos. Component executables were built locally; GitHub
Actions is disabled for all nine organization repositories.

My Tube is now included as a twelfth app entry, pinned to its published
0.1.0-preview.1 release. Its separately supplied logo is used in the README,
launcher and switcher. This suite update is built locally; the previously
verified My Tube component binary is reused without modification. Its optional
FFmpeg/FFprobe helpers remain separate and are not shipped in the suite.

## Music uses the previous published version

Defender detected `Trojan:Win32/FakeFolder!pz` while staging the newly built
Music executable. This is not confirmed to be an incorrect detection. The exact
77,280,038-byte file was submitted to Microsoft Security Intelligence with the
owner's approval. Microsoft accepted the submission on October 15, 2026; its
determination is pending.

SHA256: `5f0d121cd9733775b327ac3b39b46b32cf5d9cbdef1b014880a89d6421239837`

The new Music binary is not released. The complete Workspace bundle uses the
previous published Music version (`workspace-20261014`), with its exact source,
SHA256 and size recorded in package provenance. Its internal icon/profile/cache
updates from October 15 are therefore not included. Workspace's Music launcher
and shared app switcher use the new supplied logo. The organization build script
rejects the withheld binary's exact hash.
Do not disable Defender, add exclusions or rename/repackage the executable to
avoid the detection.

After Microsoft's determination, review its findings, update security
intelligence normally and validate the exact intended release binary before
publishing an appropriate Music update and changing the bundled pin.

## Component previews

The other app previews include matching source archives, license notices,
build provenance and SHA256 sums. Their notes distinguish previous sampled
functional checks from the new branding builds. A requested manual Defender
scan failed to start on the build machine; antivirus clearance is not claimed.
The component versions selected for the next bundle are recorded in the lock
file. Existing installers continue to select the latest published complete
Workspace bundle; they do not assemble unreleased source commits.

Mail's Google Safe Browsing review remains pending, and provider browser logout
was blocked during earlier checks. These changes do not assert a new successful
Mail delivery, clean-host, service/reboot or full identity acceptance run.

## Current limitations

- Mail Contacts search and Drive attachment selection are future integrations.
- Calendar invitation delivery and migration of existing private Mail data into
  shared Calendar/Contacts storage are not implemented.
- Notes' direct Drive picker/Calendar adapter, Joplin synchronization and E2EE
  are not implemented. Its own login can drop query parameters.
- Independent users/devices, simultaneous Office merges, complex Office/PDF,
  large interrupted uploads and clean-host/service/reboot acceptance remain open.
- The Windows executables are unsigned previews. This bundle does not establish
  antivirus clearance; the requested manual scan failed to start on the builder.

Back up private configuration, databases, history and ordinary files before
upgrading. An existing workspace is not silently migrated by the new installer.

## Update and recovery window

Preview23 adds local owner maintenance for existing installations: select compatible
Workspace/app releases, verify downloads, snapshot private/program/file storage,
health-check startup and restore on failure. A durable journal and cached controller
support interrupted recovery and legacy launchers. Newer app releases without a
managed-update contract are shown for review. See UPDATES.md and UPDATE-PUBLISHING.md.
Backups remain until explicitly removed. Existing storage, identity, private Mail
and withheld-Music constraints remain. This does not claim clean-host, real reboot,
power-loss or Windows service acceptance.

## Branding cache refresh

Workspace app tiles, the shared switcher, the hub logo and favicon now use
content-addressed SVG filenames. Setup and update windows use those filenames too.
A new SVG receives a new URL, so browser/CDN entries for previous artwork cannot
hide a branding change. Versioned files have immutable caching and ETags; legacy
filenames remain available with revalidation. App component pins are unchanged.

## My Vault Windows preview

My Vault is the thirteenth app in fresh installations. Preview 26 pins the public
organization release 0.2.0 RC2, with branded light screens and optional MyAccounts
OIDC/session reuse. Its separate HTTPS origin and independent master-password
route do not require MyAccounts. Browser sign-in/save/edit/unlock, official SDK
registration, retained-data executable replacement, encrypted export/import,
offline CLI access and full age-encrypted restore/attachment checks passed in
isolated same-host Windows fixtures. Browser Create account submission, clean-host,
desktop/extension, service/reboot and independent security review remain open.
Read the installed
docs/MyVault/acceptance.json and SECURITY-REVIEW.md. This is an unsigned preview
and is not approved for important production credentials. Mobile is deferred.
Existing installations keep their selected app set during update; no new vault
or account is silently enabled. The installer does not update a live suite as
part of building or publishing this release.

## Preview 27: shared browser sign-in

The Workspace manager opens connected apps through their own OIDC clients when
their native session is absent or expired, reusing the existing MyAccounts
browser session. App tiles, the shared switcher and browser bookmarks avoid
another local sign-in button. Cookie path canonicalization, bounded return-page
handling and one-attempt recovery prevent repeat redirects; explicit app logout
pauses automatic sign-in until a deliberate reopen/retry. Startup repairs shared
sign-in flags on this installationâ€™s registered clients without replacing their
secrets, callback addresses, permissions or consent requirements.

All thirteen apps remain bundled from the same verified organization component
pins as preview26. No component executable or encryption implementation changes.
Local Vault launch skips its instruction page only after ordinary Windows TLS
validation succeeds; independent login and master-password unlock remain.

Isolated browser review reached authenticated Workspace, Drive/Docs/Photos/Studio,
Calendar/Contacts, Notes, MyTube, Music, Git and MyAccounts, and checked Notes
logout/pause/retry. Mail navigation was blocked with ERR_BLOCKED_BY_CLIENT; the
fresh Vault certificate was not trusted. These two full browser acceptance gates
remain open. The final Vault TLS gate was compile-checked after that review.
No new automated tests, real account exercise, live upgrade, clean-computer,
service/reboot, mail-delivery or all-features acceptance is claimed. See SIGN-IN.md.

## Preview 28: optional scheduled backups and app selection

The owner-only Backups app is built into the Workspace launcher and app switcher.
Scheduling starts off. Choose a separate local NTFS folder, preferably on another
physical drive, and an interval of1â€“168hours, or run a manual backup. Full snapshots
include private app data, accounts, programs and ordinary files. The portal and
connector stay running while apps are stopped for copying, hash verification and
restart checks. Status, progress, errors and verified history are visible there.

Advanced installation can omit apps and their executable payloads, with required
MyAccounts and automatic dependency selection. Coupled updates retain omitted
apps. Managed apps use private working/scratch folders on the selected drive;
ordinary shared files keep their normal Files location. Existing data is not moved.
All13 component app entries and their published org binaries remain unchanged.

This release was built locally without Actions. Every bundled package size/SHA256
was checked. No new automated tests, installation run, scheduled-backup/restore,
clean-host, service/reboot or live-upgrade acceptance was performed. Backups are
full copies with application downtime and no automatic retention pruning. Windows
DPAPI still needs the original Windows security context; this is not a bare-disk
or cross-machine recovery wizard. Keep independent Vault encrypted exports.
Read BACKUPS.md before enabling the optional schedule. Prior component limitations,
Mail/Vault browser gates and the withheld Music build remain unchanged.

## Workspace 56: installed blue branding

Rebuilds the Workspace manager, app grid, app switcher, header/favicon artwork and
Windows manager/installer icons from the shared blue SVG and ICO sources. The
24 app executables and managed contracts remain unchanged from Workspace55.
New icon content hashes prevent browser/CDN caches from retaining old artwork.
Local package acceptance and backed-up installation are recorded separately.

## My Create / Workspace57

Adds My Create, a native local design editor with editable SVG/PPTX imports,
best-effort PDF/PSD recovery, comparison, immutable revisions, portable templates
and optional Windows OCR. Includes the new blue app icon and installer/updater
contract. All 24 existing app versions and packages are retained from the verified
Workspace56 bundle. See [My Create](MY-CREATE.md) for fidelity limits.
Built and tested locally; GitHub Actions remain disabled. Workspace57 and My Create1 are public, with every uploaded asset digest verified.
The normal protected update installed My Create locally, preserved the 24 existing
app versions/packages and identity/storage paths, and verified all 24 service
entries plus the newest rollback manifest. Local and public My Create icon bytes
match the package. See docs/evidence/my-create-deployment-20261021.json.


## Workspace58: automatic installation ports and accurate MyAccounts health

Fresh setup finds another free group when requested ports are occupied, checking
app ports and auxiliary TCP/UDP ports before creating account identities. Local
addresses follow the chosen group; public identity addresses stay unchanged.
The installer reports the selected port. Existing installations retain their
configured ports and identities.

Pins Monitor3: exact registry-authorized loopback checks send the same localhost
HTTP Host as the supervisor, correcting MyAccounts' numeric-host rejection without
widening target permissions. Real failures and historical samples are retained.
Port-collision, readiness and SSRF regressions passed. Actual occupied-port fresh
setup, OIDC and the green MyAccounts dashboard passed. The normal backed-up local
update preserved identity, settings, history and all other app versions; all24
services are healthy. See docs/evidence/ports-health-deployment.json.


## Workspace59: choose and reuse installation addresses

The automatic installer keeps address suggestions editable. Check addresses to
see existing destinations, then explicitly choose replacement of those exact
A/AAAA/CNAME records to reclaim the original names. Editing clears approval;
changed DNS requires review again. MX/TXT/other record types, unrelated names and
existing tunnels/routes are preserved. A protected original-record snapshot and
provisioning-failure recovery retain old record values and writable metadata.

Go suite/setup/distribution/branding checks and vet passed. Browser fixtures
verified desktop/mobile editing, polling, conflict consent, summary and submitted
addresses. Cloudflare behavior was exercised against a local fake API, including
multiple records, pagination, stale approvals, concurrent changes, partial
failures, a lost response, rollback and incomplete recovery. Real DNS was not
changed as a development test. Native installer/package verification is recorded
separately after the local build. Other25 app contracts and payloads stay pinned
to public Workspace58; no GitHub Actions or owner-data fixture was used.


## Workspace60: Mail setup without manual permission repair

Pins Mail17, fixing the fresh-install ordinary User role error by initializing
the engine's own standard role defaults before MyAccounts connection. Retry
updates omit read-only listener names. Mail and Workspace expose plain recovery
actions while preserving technical details in protected logs. Reconnect Mail
retains messages and custom access settings. Includes the shared blue Mail icon.

Real pinned-engine tests pass for fresh setup and both interrupted setup stages,
signed owner/user mailbox access, user isolation, administrator API denial, wrong
audience refusal and restart stability. Go and JS regressions pass; full native
suite upgrade/UI and deployed delivery evidence are recorded separately. No mail
was sent externally. Network/DNS requirements for Internet mail still apply.

Mail17 also waits for authenticated engine readiness after normal starts, fixing
setup completing before the first mailbox sign-in could reach the engine.


## Workspace61: readable Mail connection checks

Retains Mail17 and its verified fresh/interrupted setup and engine-readiness fixes.
The installer startup checklist now explains incoming-email connection warnings
in plain language. Router addresses, protocol names and port/ISP diagnostics stay
in protected logs and Mail's detailed setup guidance. Genuine unverified or blocked
Internet receiving remains a warning; local Mail readiness is distinguished from
delivery proof. Tests cover all network-state messages without technical jargon.
All25 app versions/contracts and payloads are unchanged from verified60.


## Workspace62: keep working when one app cannot start

Optional app startup failures no longer stop the remaining apps or the Workspace
portal. Failed apps and apps waiting on a dependency stay visible and can be
retried in setup or the owner's App status and retry page without restarting
healthy apps. Sign-in remains required. Windows low-memory process creation is
retried briefly, then explains how to close unused apps and retry. Detailed errors
stay in protected logs. Each app owns an isolated process tree, so timed-out
attempts are fully stopped before retry. Retries respect backups and shutdown.

All25 application versions and payloads remain unchanged from61; manager/setup
changes only. The screenshot's memory shortage cannot be inferred to be fixed at
the operating-system level: no Windows memory settings are silently altered.
Native isolated process tests cover continuation, dependency retry, unchanged
healthy process identities and primary/descendant cleanup. No physical printing,
external email or owner-data fixture; no clean-host/reboot acceptance claimed.


## Workspace63: dependency recovery for app shortcuts

Includes the Workspace62 startup recovery changes. Built-in shortcuts such as
Docs now follow Drive recovery without retaining a stale failed-process entry.
The unpublished62 draft and its source tag are preserved;63 is the final release.
All25 application versions and payloads remain unchanged from61.


## Workspace64: reinstall in the same folder

Setup now recognises existing or incomplete installations and offers Reinstall
in this folder. A recognised installation retains identity, app data, settings,
ports, app selection and independent app versions. Verified replacement files
can repair missing or damaged programs even at the same version, using the
existing durable backup/recovery transaction. Repair snapshots are retained for
data recovery and are not labelled known-working rollback copies; older working
backups are kept. Normal update verification remains strict.

Incomplete setups are moved into a unique protected ReinstallRecovery folder
before a fresh sign-in setup, with Files left in place. The wizard explains this
difference. Folder-specific consent is reset after edits or stale reviews. Active
setups, junctions, overlapping storage and unsuitable private-data volumes are
refused. App startup failures remain independently retryable as introduced in63.

Final64 Windows acceptance passed for incomplete setup, same-version repair with
missing/damaged programs and63-to64 reinstall with existing sign-in and files.
All published assets match tested hashes. The owner received the normal backed-up
manager update to64 with all25 app contracts retained and24 services healthy.
[Delivery evidence](evidence/reinstall-20261022.json),
[reinstall guide](REINSTALL.md), and
[phone preview](screenshots/reinstall-repair-mobile.png).


## Workspace65: My Slicer starts with the model

Includes My Slicer2 with model-first Prepare, Preview and Printers screens.
Add model stays above the plate on laptop and phone. Import creates a durable
recent plate without a project naming step; Save project is optional. Existing
named projects and ordinary files are retained. Native3MF imports open their own
plate when needed to preserve the native layout, and clear unrelated old previews.

Printer setup is a routed Details, Trust device and Connection check flow that
opens before any model/project and keeps values after validation errors. It does
not depend on native dialog support; other dialogs have fallback/focus recovery.
An older-browser missing-modal crash was reproduced, but the user's exact browser
was not established. Profile loading must complete for the selected model before
slicing. Actual native A1 mini and3MF roundtrip and desktop/phone software tests
passed; no physical printer/AMS, clean-host/reboot or new hardware claim.

Workspace65 changes the manager version and Slicer payload/docs/provenance only.
All other24 application contracts and bytes remain as in public64. Normal updates
keep newer independently installed apps, existing accounts, paths and settings.


## Workspace66: keep the slicer controls clear

Includes My Slicer3, retaining the model-first workflow from2 and connecting the
header Apps button to Workspace's existing native-navigation trigger contract.
Workspace hides its floating launcher while that header control is available;
it no longer covers model actions or printer labels on phones. The header picker
also falls back to the app's own accessible dialog when native modal support is
unavailable. No printer, project or model data format changes from2 to3.

Workspace65 and Slicer2 remain immutable published releases. An owner65 update
attempt stopped at backup-capacity preflight before replacement, automatically
restarting64 with all24 services healthy. Final owner delivery uses66 after
removing only known task staging and executing exact verified files from I:,
while recovery remains on the protected local NTFS volume. No owner backup is
removed manually and no memory/pagefile settings are changed.


Final66/Slicer3 delivery is complete. All public release hashes match tested files;
owner64-to66 normal protected update passed with25 apps/24 healthy services and
other24 application contracts retained. Exact managed upgrade preserved existing
models/printers/files and verified SSO, Drive copies, phone import and header apps
navigation without a floating obstruction. [Evidence](evidence/slicer-flow-20261022.json),
[desktop screen](screenshots/slicer3-prepare-desktop.png),
[phone screen](screenshots/slicer3-prepare-phone.png).

## Installer recovery — preview68

Setup now retains status across refresh and installer restarts, follows active installations, recognises completed apps, and offers checked continuation after interruption. Verified packages are reused; partial bytes and user data are retained. Older incomplete installs without checkpoints use protected recovery. See INSTALL-RECOVERY.md. All 25 app versions and payloads stay pinned to public67; this is an installer/manager change. Actual failure on the reported remote machine remains unknown.


## Startup prerequisites and diagnostics — preview69

Calendar/Contacts' Windows shared engine requires Microsoft C++ x64 runtime DLLs
that were absent from the bundle. New setup supplies nine signed, hash-pinned
release CRT files beside the shared engine and Mail's private engine. This fixes the dependency gap without
requiring administrator rights or changing system libraries. Integration3 prevents
older setup code silently dropping these packages. Protected manager repair also
adds them to existing Calendar/Contacts installations.

Shared service bootstrap errors now reach protected shared/startup.log; early
process exit is detected promptly. Startup rows distinguish memory, permissions,
missing files, process exit, readiness timeout and Chat identity preparation.
Chat has a three-minute first-start allowance. Save startup report retains check
results, app versions and timestamps without credentials or raw logs.

All25 application contracts/payloads remain pinned to public68. This is a manager,
installer and prerequisite packaging change. The reported remote machine's exact
cause remains unconfirmed without its diagnostics. See STARTUP-TROUBLESHOOTING.md
and MSVC-RUNTIME-NOTICE.md. No clean-host/reboot/remote-host test claim.


Final69 delivery is public and all27 release asset sizes/digests match tested files.
Fresh25-app installation with the final manager/bundle and final-wizard retry/report/
sign-in checks passed;23 local process apps became ready, with healthy PIDs retained.
Exact protected68-to69 repair retained the original owner,4 selected app contracts,
application packages and user file while adding missing runtimes. Reopening setup
retains its new repair catalog and offers Repair this installation. Seven Windows
icon frames verified in both executables. [Evidence](evidence/startup-reliability-20261022.json),
[repaired installation](screenshots/startup69-repair-completed.png),
[phone status](screenshots/startup69-healthy-phone.png).
Owner67/its newest rollback retained;24 owner services remain healthy. All named
synthetic installations stopped and removed. Reported remote cause remains unknown.


## My 3D preview / Workspace72

Adds a native responsive OpenCascade modelling app with private MyAccounts projects, optional same-user Drive copies, real boolean operations and slicer exports. The UI follows the supplied pastel phone-stand reference. The new app is not a TweakCAD fork: its linked source was unavailable. This release implements dimensioned profiles rather than a general sketch constraint solver; additional advanced CAD/import/manufacturing checks remain in the app capability matrix. No printer connection is simulated.

All25 previous app contracts and payloads remain byte-for-byte from public71; only the manager, suite notice and new My3D-owned packages are changed. Tests are performed on synthetic NTFS fixtures, never owner data. See app/suite acceptance receipts for exact binaries and known limits.



## Workspace77: update-page reconnection

Gateway HTML is no longer shown as update errors. The update page keeps the last
verified state, shows a compact reconnect notice, bounds stalled requests, and
keeps mutation controls disabled until current server status is available.
Lost mutation acknowledgements are not retried automatically; stale in-flight
polls cannot overwrite a newer action. Genuine request errors remain visible.
Idle older update controllers are refreshed; active operations are preserved.
This handles connection gaps during restart, not a persistently offline server.

Browser and exact Windows executable acceptance use synthetic state and a fresh
protected NTFS fixture. Maintenance/security and update tests pass; Go vet passes.
The full Go suite has five existing Mail-related test failures reproduced on the
unchanged76 source (new role-status probe vs older fixtures). These are retained
as baseline failures, not reported as a passing full suite. No physical reboot or
clean-host acceptance is claimed. Existing application contracts/payloads are
retained from the verified public76 bundle.


## Workspace78 — overlapping portal sign-in recovery

Fixes the shared portal state cookie that could be overwritten by another sign-in
tab, producing “Login state did not match”. Per-request cookies are host-only,
HttpOnly, Secure on HTTPS, SameSite=Lax and restricted to /auth/callback. Expiry,
state comparison, single use, PKCE, nonce, issuer, audience and signature validation
are retained. Correctly bound restart/expired requests discard the old code and
start a fresh flow; unbound callbacks remain rejected with a useful retry page.
Mail24 is included with the shared-main integration. All26 apps are retained.
Regression checks use synthetic in-memory flows and loopback fixtures only.
Windows compilation, complete bundle checks, deployment and real browser sign-in
verification are tracked in agents/history/2026-10-24-concurrent-sign-in-compacted.md.
No production, arbitrary-provider or clean-host/reboot acceptance is implied.


## My AI preview / Workspace81

Adds the original My AI application: streamed local/cloud provider adapters, per-session model controls, a Codex-style project/conversation/composer layout, Windows-protected per-user keys and isolated Codex app-server integration. MyAccounts and a dedicated My AI source reuse the existing native identity and Quantum private-source contract. All26 prior app contracts and binaries are retained from verified public80; only the manager, release notice and new MyAI-owned packages change.

This is an evaluation preview. Local Ollama/native UI and a real Codex handshake are demonstrated; cloud keys and a full agent edit/test turn need further acceptance. Unverified local/DeepSeek Code configurations stay disabled. No Open WebUI code/assets are redistributed and no global Codex login/configuration is adopted. Unsupported advanced features and clean-host/service/reboot gates are explicit in the app support matrix.


## My AI runtime patch / Workspace82

Rebuilds Workspace and My AI with Go1.27.3 to resolve GO-2026-6809 (CVE-2026-111943), found in the final reachable-symbol scan of the Go1.27.2 candidates. My AI1 and Workspace81 are immutable historical builds withheld from promoted updates. They were not installed into the owner's environment by this task. New publication requires a clean reachable-symbol scan. My AI2 also resets reasoning effort when the selected model changes. Existing app contracts/payloads remain retained; the suite manager and MyAI-owned packages change. No full-suite/production certification is implied; prior Mail fixture failures and advanced feature limits remain documented.

## Workspace83: component update compatibility

An optional app compatibility document no longer blocks native app updates on
older installations that never registered it. Existing registered documents still
receive verified updates; untracked documents remain uninstalled. Runtime files,
foreign package ownership and file-location checks remain enforced. A component
release changing only a native app's release link no longer offers a redundant
native update when its version, bytes and launch contract match.

Pins the verified public My Social6 native package. Other app payloads remain
from the verified82 bundle. Built locally with Go1.27.3; Actions remain disabled.

## My Cinema / Workspace85

Adds an original cinematic streaming app with real MyAccounts sign-in, PIN-protected
adult and restricted child profiles, private Jellyfin12.3/FFmpeg8.1.2, shared-folder
indexing, movies/series, search, My List, resume, audio/subtitles and native/HLS video.
The verified runtime is carried inside MyCinema.exe, so existing installers can
install it atomically without understanding a new executable-helper package type.
No user media folder or viewing profile is selected automatically.

All27 prior app contracts/payloads remain from verified public83; only manager,
release notice and Cinema-owned packages change. Selecting only Workspace/Cinema
retains independently updated apps. Go1.27.3 and local builds; no Actions.

This is a functional streaming preview. Advanced Drive import jobs, standalone
restore wizard, offline/native-TV packaging and arbitrary codec/clean-host/reboot
certification remain explicit in the app's feature matrix. Complete managed backup
and restore use Workspace's existing stop/checkpoint/verify workflow.

Final review also includes Home videos in catalog/search/rows/My List and applies saved audio/subtitle language preferences at playback start. The unpublished84 installer candidate is superseded by85; public83 remains its baseline.

Pins official FFmpeg8.1.2 after8.1.3 intermittently failed native process initialization on the reference Windows host. Native probes passed80 launches with and80 without inherited app-health context; the compatibility-layer workaround is removed. Cinema readiness now requires the private media engine; its versioned runtime folder supports safe pin changes.


## Workspace87: My AI tools and managed document compatibility

Bundles native My AI4: local-first expandable cloud models, persistent shared background downloads/progress/restart recovery, real time/calculator/public search/page tools and scoped private reads, plus native public-only stdio MCP. Standalone app4 has explicit managed metadata;87 accepts exact optional My AI document paths when older default installations did not track those documents, while requiring every already-tracked guide and retaining runtime/file ownership boundaries. New fresh My AI installs retain all its own documents. Both minimal/full layouts and negative foreign/runtime/path cases pass. All27 other public86 app contracts and package bytes are retained in this bundle; existing independently updated app versions are preserved by selecting only Workspace and My AI. Normal backups/recovery remain enforced.

My AI exact native checks and scope/queue/provider tests pass; OpenAI/DeepSeek live turns and full Codex edit/test require entered keys and supported Windows sandbox setup. Legacy Windows unelevated sandbox refuses project-only profiles safely; no OS elevation/global Codex adoption. Builds remain unsigned previews, not clean-host/service/reboot certified.


## Workspace90 preparation: native Social uploads

Adds a narrow proxy route for expiring, single-ZIP Social upload permissions, without browser cookies or general app access. Social10 installs its Windows file picker and encrypted transfer queue for the current Windows user. Transfers continue after the page closes; Social retains review and explicit publication. Retains managed projects and the latest public MyAI6 default, with all26 other app contracts unchanged. Native handoff verifies the receiving account before opening the Windows picker; an unpaired account requires explicit confirmation. Native publication and installed delivery evidence follow verification.

## Workspace100 preparation: My Finance

Adds Actual-backed household budgeting, OneAccount owner/member budget sharing, exact-pence manual import, optional UK bank setup and encrypted export/server snapshot recovery. Bundles Finance1 and its hash-pinned Windows runtime. Preserves the published Forms integration on base+33; Finance uses base+34. Native/real local OneAccount/backup tests pass; official provider sandbox/live, headless bank sync, complete keyboard-only editing and clean-host/reboot qualification remain outstanding. Signed Android publication and both owner installations are still pending. See [My Finance](MY_FINANCE.md).

## My Commute integration116
Adds optional My Commute with live London arrivals, connection estimates and private saved journeys. Combined catalog retains News and the latest Finance/Voice/MyAI/Tube/Slicer pins. Installer integration10 requires older controllers to hand off before applying the new runtime contract. App-native and prior candidate managed acceptance passed; exact release-installer acceptance and owner deployment are recorded separately when verified. No physical-phone or credentialed Darwin acceptance is claimed.


## Workspace118 preparation: shared AI Service
Adds AI Service from My AI25: owner model/activation controls, persistent residency and a bounded authenticated inference queue. Managed My AI local chat/code use the service; existing standalone and cloud settings remain supported. Installer integration12 adds identity, private storage, recovery and coupled-update ownership. Host Ollama remains an explicit external prerequisite. See [AI Service](AI_SERVICE.md). Exact native lifecycle, release and deployment evidence is recorded separately.

## Preview141 Hosting recovery compatibility

Recognizes only the eight exact optional My Hosting documentation ID/path pairs
when absent from older default-app installations. Existing runtime/legal scope,
tracked-guide completeness, path restrictions and cross-app protections remain
mandatory. Fresh installers with all12 files keep their complete scope. Includes
signed Android21. Runtime/reboot acceptance is recorded separately; before-login
Windows startup still requires an owner-configured Windows boot task.
