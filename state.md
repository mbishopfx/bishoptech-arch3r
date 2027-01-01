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

## Local verification, 2026-12-22

- Web and desktop production builds passed with Node 24.24.0 and pnpm 12.18.0. Swift helpers required a writable temporary module cache. The focused desktop setup, localization, metadata and passkey tests passed (156 tests); `pnpm checks`, `pnpm lint`, and desktop typecheck passed. The full desktop suite was interrupted after loopback socket tests failed or hung in the sandbox.
- An experimental local server archive was built at `/private/tmp/arch3r-server-preview/rakazo-server-darwin-arm64-0.40.0.tar.xz`, SHA-256 `fdfbd9e8211e5daed7aff24f6492c01f3d65d470ec4d368de78b80c66cd1e27a`. Its descriptor has no download URL. Compression integrity and descriptor hash were checked; it has not been run or audited as a complete distributable. Temporary paths may be removed by the system.
- An unsigned, unpublished experimental Apple silicon DMG was subsequently built at `apps/desktop/out/ARCH3R-0.40.0-arm64.dmg`, SHA-256 `99321398c5ec8c244d3490762fc83b96a792135f362df31dba47cf62b1cee9f7`. Its mounted local server archive matched the descriptor's size and checksum. This build has not been launched or tested for local provisioning, isolation, persistence, model authentication, or connectors; it is not client-ready. No Developer ID signing, notarization, or publication was performed.
- After the local-bundle changes, the full desktop unit suite passed (1,612 passed, one skipped) and the desktop typecheck passed. First-run behavior, container runtime setup, client data isolation, and the remaining rebrand and translation audit are still open. The Docker-based local stack still defaults to upstream images.
- First real install test (2026-12-22): initial launch exposed missing packaged Koffi native module; packaging was corrected and the rebuilt installed app opens. A second defect hid “This computer”; corrected and retested. Native setup downloaded Apple Container and initialized PostgreSQL, but failed connecting through its published loopback port (`ECONNRESET`); retries preserved the database. During the same run the VM's direct Postgres endpoint answered a protocol probe while the loopback forwarder reset it. Apple Container issue https://github.com/apple/container/issues/2067 reports the same symptoms when macOS Local Network permission is missing; the permission state on this machine has not been confirmed. No model sign-ins or connector tests performed. Installed preview is unsigned, not production-ready.
- Independent review: existing release workflow still builds a remote-URL descriptor rather than packaging the local archive; do not use that workflow for an ARCH3R release without redesign and verification. Archive checksum authenticity depends on an intact signed app: this ad-hoc preview has no Developer ID signature. Apple Container, kernel, database and computer images may require network downloads; bundled server does not mean offline installation. Native stack shares container-system resources, so a separate Electron data directory alone does not ensure test isolation. Connector and model services may require separate OAuth configuration, credentials and network access.

## Rebrand and cloud-computer work, 2026-12-23

- The user subsequently reported that the installed local app works and several apps were connected. This is user-reported, not an independent test of each integration.
- Additional desktop, web, mobile and widget UI branding changes are present locally and uncommitted. Upstream service and format names remain where they identify actual third-party products. Desktop suite before the latest copy pass: 1,615 passed, one skipped; focused web/desktop tests: 80 passed. Desktop and web typechecks and `git diff --check` passed after the latest changes. Codex reported 135 focused and 382 repository checks passed and mobile/shared typechecks passed. Translation fallback and visual review remain open.
- These source changes have not been packaged or installed in the running app. Preserve the existing user database, encryption keys, sessions and connected apps; do not restart or replace the installation without a safe, verified upgrade procedure. iOS builds and physical-device testing remain open.
- E2B and Daytona have upstream remote-computer adapters and are candidates for an isolated pilot; neither has been connected or tested here. Desktop native configuration currently sets `SANDBOX_PROVIDER=local-vm`; provider-settings availability and account scope require verification before promising a simple switch. Cloud computers alone do not keep a local worker running when the Mac is off. No provider account or paid resources have been created.

## Avatar pack and local memory, 2026-12-23

- Montana shared the 15-arrow avatar pack. Desktop/web picker stores selections as compatible image values; existing avatars remain supported. Focused picker/create/core tests: 35 passed. An arrow chosen on mobile is not yet offered by a native mobile picker; selected images should use the existing cross-client rendering path, but actual mobile was not tested. Selection indicator does not restore after reopening.
- Built an unpublished arm64 preview from an isolated snapshot: `/Users/jarvis/Projects/arch3r-artifacts/20261223-1028/ARCH3R-0.40.0-arm64.dmg`, SHA-256 `73cf4b981d3863341eb66a8bf70ecb037e4be0a3e3ef0f532afb7c1d16cdfdc0`. DMG integrity, architecture, identity, embedded bundle hash, and all 15 assets in both bundled web resources and server archive were verified. It is ad-hoc signed, not notarized, and not launch- or upgrade-tested. Same version 0.40.0 as the prior preview. Do not distribute as production or replace the running install until backup and isolated upgrade/data-preservation testing are complete.
- Built-in bot/shared memory and session history are PostgreSQL-backed in the documented native local stack; keyword recall works without a provider. 184 focused memory tests and 207 local-stack tests passed, but these do not verify the user's real installation or data survival through an upgrade. Optional external provider and embeddings settings were not inspected. A complete backup must include the DB volume and local key/data; a restore rehearsal remains open.
- Montana deferred the update stream and prefers manual DMG installs for now; eventual users may download via link. No update feed has been deployed or enabled. Signing/notarization still required for normal client distribution.

## ARCH3R managed provider test, 2026-12-23

- Incomplete and not deployed. The separate Supabase project has no Edge Functions and the requested test email is not yet a user there. Stripe test-mode access and a direct low-cost OpenRouter query were verified separately; the desktop app has not been connected to this service.
- Local uncommitted prototype includes a private-ledger migration, an Edge Function, a gated text-only test panel using Supabase JS, and a standalone Pi stream adapter. The panel and adapter are not connected to the actual agent provider registry or secure user-session handoff. The ledger needs cost and reconciliation safeguards; independent review also flagged duplicate charges after a lost response and unresolved reservations. Do not deploy with a real provider key or market this as functional before addressing and independently reviewing these issues.
- Six focused test files passed (31 tests); web and adapters typechecks passed. These are local and mocked, not end-to-end hosted or packaged tests. No new provider DMG was built or installed; preserve the current installation, database, keys and connected models. Subscription billing interval remains unspecified.
