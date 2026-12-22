# ARCH3R: local-first desktop and iOS handoff

## Objective

Rebrand and extend the Apache-2.0 Rakazo codebase as **ARCH3R**, a locally operated agent platform. Each user's own machine runs the server and agent computers. Do not deploy the application backend as a hosted service or create a shared database for local users without a new decision from Matt. An update distribution service is separate from hosting users' agent workloads and must be explicitly approved before publication or production changes.

## Source and current state

- Private repository: `mbishopfx/bishoptech-rakazo`.
- Continue from **`feat/arch3r-rebrand`**, not `main`. The initial rebrand code is commit `668365d1a055c05af3fbb768cc1a23e53cc9b522`; this handoff is a later commit on the same branch. `main` is still the upstream baseline `4b5d588b3ae6539cad97f44f136b528a133f853f`.
- Upstream source: `elie222/rakazo`. Preserve its Apache-2.0 `LICENSE`, `NOTICE`, required attribution and notices; do not claim the upstream project as solely original work.
- GitHub Actions is **disabled** in our repository. Upstream workflows include scheduled jobs and publishing steps. Review and selectively configure them before enabling anything; never expose signing credentials or launch scheduled workloads without approval.
- `apps/desktop` is the Electron client; `apps/web` supplies the web interface; `apps/mobile` is the Expo/React Native iOS and Android app; `apps/exact` is a separate experimental client.
- The first rebrand slice changes desktop setup/name/bundle ID and the macOS icon, web title/favicon, and iOS name/icon/config. It does **not** finish the rebrand. Original ARCH3R artwork used in the slice is checked in as `apps/mobile/assets/arch3r-icon.png` and `apps/desktop/assets/arch3r.icns`. The original icon-pack folder was provided on the first machine; it is not guaranteed to exist on the handoff machine.
- On the first machine an Apple silicon preview DMG was produced at `/Users/matthewbishop/BishopTech.dev/ARCH3R-builds/ARCH3R-local-preview-arm64.dmg` (SHA-256 `d955e181d1442b1ee2cf6d4d65aed534bdd100e2d79379c4a82cfd4acd243a8c`). It is **not checked into Git** and may not be available on another machine. Rebuild from source; do not assume the file transfers with the repository.
- The DMG is ad-hoc signed, not notarized, and is **not a standalone release**. Its setup connects to an existing server; it does not start an ARCH3R server. The packaged app's fresh setup and connection check to a running local instance were exercised, but a fresh-machine installation, full login, autonomous agent runtime and updates were not verified in the DMG.
- The original source-checkout local session was stopped with Matt's authorization. Its temporary encryption key was not preserved; its previous encrypted credentials, chats and files may be unreadable. Preserve existing test database/files. Do not delete, overwrite, migrate or claim recovery without explicit approval. Other machines should use an isolated new test database and new independent keys.
- Earlier local verification: web production build and desktop build passed; 145 focused desktop setup/startup/updater tests passed; Expo config reported ARCH3R, the local iOS bundle ID, and no upstream Expo project/update URL. Matt reported a successful local source-checkout test; provider authentication and model responses were not independently verified by the agent. These results cover the earlier code snapshot, not future changes.

## Non-negotiable safety

- Local-first and separate user data by machine. Never embed the operator's API keys, login sessions, database data or secrets in the app, repo, logs, release artifacts or update feed.
- Preserve stable encryption keys and persistent database/files across restarts and upgrades. Generating a new `ENCRYPTION_KEY` for an existing database can make stored credentials and encrypted content unreadable. Back up and test restoration without exposing keys.
- Keep upstream cloud, update, telemetry, analytics, Expo OTA and identity endpoints from receiving user data or distributing upstream app updates unintentionally. Audit actual runtime paths, not only UI labels. During the first preview smoke test an inherited first-launch default opened the upstream signup page; the default was changed to explicit setup and no credentials were entered in that upstream page. Verify no unapproved traffic remains.
- Branch-first. No public release, production deployment, billing changes, sending external messages, signing credential changes, destructive migrations or data deletion without Matt's explicit approval. A local preview is not a release.

## Completion checklist

### 1. Rebrand and isolation

- [ ] Audit and replace remaining visible Rakazo branding throughout desktop setup, menus, notifications, web, mobile, icons, permission text, accessibility labels and applicable localizations. Preserve legally required attribution.
- [ ] Use the supplied ARCH3R assets consistently. Review icon legibility at small sizes and dark/light contrast. Verify actual packaged assets, not only source files.
- [ ] Audit upstream URLs, cloud defaults, billing screens, analytics/telemetry, support links, deep links, protocols and product IDs. Disable or deliberately replace upstream service connections; don't break internal identifiers blindly.
- [ ] Complete iOS branding and independent bundle ID, app groups, signing and Expo project/OTA separation. Build and test on a simulator and physical device when available. Phone access to a local Mac must use a secure reachable connection; `127.0.0.1` on the phone is the phone, not the Mac.
- [ ] Preserve provider and brand boundaries. For future MCP collaboration, verify each platform's supported integration, scope permissions, explicit consent, secrets isolation and outbound-action approval. Nothing is integrated yet.

### 2. Standalone local stack and persistent data

- [ ] Build an ARCH3R-owned, versioned Apple silicon server bundle containing compatible API, worker, web, migrations and dependencies. Configure a verified server-bundle descriptor and local runtime without referencing upstream releases as ARCH3R updates. Upstream reference: `docs/desktop-release.md` and `docs/desktop-mac-without-docker.md`.
- [ ] Implement and verify first-run **This computer** provisioning on a clean machine, including a compatible PostgreSQL version, separate owner/runtime roles and RLS, persistent database volume, files and agent homes. The previous machine's default PostgreSQL 14 failed a migration; PostgreSQL 17 completed it. Do not reuse the failed cluster.
- [ ] Generate distinct per-install secrets once, store them securely with restrictive access, and preserve them across restart, upgrade, reinstall and recovery. Back up the database, files and necessary keys safely; demonstrate restore without placing keys in Git or logs.
- [ ] Exercise Apple-silicon local VM agent computers and isolation. Docker-free does not mean VM-free: inspect runtime downloads, disk/memory needs, permissions, and behavior while offline. Do not claim computer use is working until a real sandbox task and boundary checks pass.
- [ ] Verify launch, clean shutdown, reboot recovery, port conflicts, network loss, process crashes, database migration, rollback and uninstall/reinstall. Keep user data by default; ask before destructive cleanup.
- [ ] Verify Codex and eligible SuperGrok/X Premium sign-in via official supported flows, one real response each, reconnection and provider usage/billing. Respect provider terms and avoid separately billed API fallbacks unless approved.

### 3. Installable macOS app and updates

- [ ] Build an Apple silicon DMG with the complete local server/runtime path, correct identity, icon, version, install layout, working startup and an explicit machine support matrix. Decide Intel support only after checking upstream runtime compatibility.
- [ ] Use an appropriately authorized Apple Developer ID signing identity and notarization. Verify code signatures, notarization and Gatekeeper on a clean machine. Do not export or request credentials through chat.
- [ ] Design and approve an ARCH3R-controlled authenticated or intentionally public update distribution endpoint. A private GitHub repo does not by itself provide an anonymous client update feed. Protect signing identity and release credentials; no embedded personal GitHub tokens.
- [ ] Upstream `electron-updater` exists, but the rebrand branch deliberately sets `disabled: true` in `apps/desktop/src/main/main.ts`; automatic updates are **not implemented or verified** for ARCH3R. Enable only after the feed, identity, client verification, versioning and release process are ready.
- [ ] Produce signed versioned app ZIP/DMG, update metadata and matching server bundle; test installed old version -> new version on more than one clean Mac, including interruption, failed verification, rollback, incompatible server migration and user-data/key preservation. Updates must not silently pull upstream Rakazo releases.
- [ ] Document first install, local-only use, updates, backups, supported macOS versions and troubleshooting. Ensure users understand that local scheduled work needs the relevant local services running.

### 4. Verification and release gate

- [ ] Run the relevant lint/typechecks/tests and clean reproducible builds from a clean checkout. Record exact commands, results and source commit. Test desktop setup, signup, model connection, agent execution and restart from the packaged build.
- [ ] Test installs on at least two isolated Macs or equivalent clean environments; distinguish real hardware from simulators/VMs. Verify no cross-machine data leakage, no unintended outbound service calls, appropriate prompts and access controls.
- [ ] Verify iOS client connection, login and main workflows separately on a physical device. Do not imply an iOS release is complete from an Expo config check.
- [ ] Obtain Matt's approval for the exact distributable, update hosting, publishing and any production changes. Only then publish, verify the exact release and update feed, and record the release/version, source commit, deployment status and rollback path here.

## Immediate next action

On the handoff machine, fetch `feat/arch3r-rebrand`, inspect this file and the current branch, then prioritize an isolated fresh-install local stack with persistent secrets and a complete server bundle. Keep the existing preview limitations explicit. No production release or remote infrastructure has been deployed.
