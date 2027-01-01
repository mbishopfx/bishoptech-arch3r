# ARCH3R macOS release preparation

Automatic updates are disabled in the app. The current unsigned installation is not a trusted
update baseline. Do not use it to establish or test an update channel.

The desktop release workflow publishes a stable GitHub release after its checks; tag pushes and
manual dispatches are not dry runs. Do not run it, create a release tag, or configure external
services until the owner approves the release. The macOS feed is set to the workflow's GitHub
repository and verified inside the package. The workflow packages a remote server-bundle descriptor
and publishes its checksum-matched archive alongside it; local builds can instead embed an archive.

## Establish a trusted baseline

1. Obtain an Apple Developer ID Application signing identity for the intended team and App Store
   Connect API credentials for notarization. Protect the private key and configure the workflow's
   signing and notarization secrets only with owner approval. Confirm the intended bundle identifier,
   team, release repository, access controls, and version policy before building.
2. Build a baseline with the intended identity, hardened runtime and notarization. Independently
   verify the app's signature and team (`codesign --verify --deep --strict --verbose=2` and
   `codesign -dv --verbose=4`), notarization ticket (`xcrun stapler validate`), and Gatekeeper
   assessment (`spctl --assess --type execute --verbose=2`). Verify the packaged update metadata
   names the intended repository and the server bundle matches its descriptor. Review the artifact
   and its provenance through an authenticated delivery path.
3. With explicit owner approval and a verified backup, manually install that baseline in an isolated
   test account or machine. Plan any migration of existing data separately; do not assume an unsigned
   installation can safely update itself or replace the existing installation during testing.

## Controlled update testing

Keep the production updater disabled. Before any update test, arrange an isolated, access-controlled
test repository and a separate test build with a higher version, the same bundle identifier and
signing team, and an explicitly reviewed test-only updater configuration. Ensure the test feed
and its assets cannot be mistaken for production. Review the code and release process separately
before enabling even a test updater; this checkout provides no switch that enables one.

Sign and notarize the candidate, verify its identity and metadata, then test from the signed baseline
in the isolated environment. Check upgrade, restart, data preservation, unavailable feed, rejected
signature, and recovery with disposable data. Record the results and obtain owner approval before
any production release or change to update behavior. Do not weaken signature verification or trust a
feed merely because it supplies its own checksum.
