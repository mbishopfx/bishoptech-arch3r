const { execFileSync } = require("node:child_process");
const { copyFileSync, existsSync, mkdirSync, realpathSync } = require("node:fs");
const path = require("node:path");
const checkPackagedKoffi = require("./check-packaged-koffi.cjs");

// Check the actual app, including local packages built outside the release workflow.
module.exports = async ({ electronPlatformName, appOutDir, packager }) => {
  if (electronPlatformName !== "darwin") return;
  const name = packager.appInfo.productFilename;
  const contents = path.join(appOutDir, `${name}.app`, "Contents");
  const architectures = execFileSync("lipo", ["-archs", path.join(contents, "MacOS", name)], {
    encoding: "utf8",
  }).trim().split(/\s+/);
  const koffiDir = path.dirname(realpathSync(require.resolve("koffi")));
  for (const arch of architectures) {
    const nodeArch = arch === "x86_64" ? "x64" : arch;
    const triplet = `darwin_${nodeArch}`;
    const source = path.join(koffiDir, "..", "@koromix", `koffi-darwin-${nodeArch}`, triplet, "koffi.node");
    const dest = path.join(contents, "Resources", "koffi", "build", triplet);
    mkdirSync(dest, { recursive: true });
    copyFileSync(source, path.join(dest, "koffi.node"));
  }
  checkPackagedKoffi(contents, name);
  // A local build without Swift omits the helpers. Release CI separately requires all three.
  const binaries = ["speech", "point", "mac-apps"]
    .map((helper) => path.join(contents, "Resources", helper, `rakazo-${helper}`))
    .filter(existsSync);
  if (!binaries.length) return;
  for (const binary of binaries) {
    for (const arch of architectures) execFileSync("lipo", [binary, "-verify_arch", arch]);
  }
};
