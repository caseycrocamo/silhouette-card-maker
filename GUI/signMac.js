"use strict";

const { execFileSync } = require("node:child_process");
const { lstatSync } = require("node:fs");
const path = require("node:path");

async function signMacApp(app) {
  if (process.platform !== "darwin") throw new Error("Ad hoc signing requires macOS.");
  const { signAsync } = require("@electron/osx-sign");
  await signAsync({
    app,
    platform: "darwin",
    identity: "-",
    identityValidation: false,
    preAutoEntitlements: false,
    optionsForFile: () => ({ hardenedRuntime: false, timestamp: "none" }),
    ignore(file) {
      const info = lstatSync(file);
      return info.isSymbolicLink() || (info.isFile() &&
        !execFileSync("/usr/bin/file", ["-b", file], { encoding: "utf8" }).startsWith("Mach-O "));
    },
  });
}

module.exports = async ({ electronPlatformName, appOutDir, packager }) => {
  if (electronPlatformName === "darwin") {
    const app = path.join(appOutDir, `${packager.appInfo.productFilename}.app`);
    await signMacApp(app);
    console.log(`Ad hoc signature verified for ${app}`);
  }
};

if (require.main === module) {
  const [app, ...extra] = process.argv.slice(2);
  if (!app || extra.length) {
    console.error("Usage: node GUI/signMac.js /path/to/Silhouette Card Maker.app");
    process.exitCode = 1;
  } else {
    signMacApp(path.resolve(app)).then(() => {
      console.log(`Ad hoc signature verified for ${path.resolve(app)}`);
    }).catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
  }
}
