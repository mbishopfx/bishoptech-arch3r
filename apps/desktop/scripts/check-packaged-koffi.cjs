const { execFileSync } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");

function check(contents, name) {
  const binary = path.join(contents, "MacOS", name);
  const arches = execFileSync("lipo", ["-archs", binary], { encoding: "utf8" }).trim().split(/\s+/);
  for (const arch of arches) {
    const nodeArch = arch === "x86_64" ? "x64" : arch;
    const native = path.join(contents, "Resources", "koffi", "build", `darwin_${nodeArch}`, "koffi.node");
    if (!existsSync(native)) throw new Error(`Missing packaged Koffi binary: ${native}`);
    execFileSync("lipo", [native, "-verify_arch", arch]);
  }
  console.log(`Packaged Koffi binaries verified: ${arches.join(", ")}`);
}

module.exports = check;
if (require.main === module) {
  const contents = process.argv[2];
  if (!contents) throw new Error("Usage: node check-packaged-koffi.cjs <app Contents> [app name]");
  check(contents, process.argv[3] || "ARCH3R");
}
