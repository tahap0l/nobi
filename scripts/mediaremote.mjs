// Builds the framework that tells the island what plays on a Mac, from its sources in src-tauri/macos/mediaremote
// (by Jonas van den Berg, BSD 3-Clause; ORIGIN.md there): for both processors, signed ad hoc. macOS only (clang,
// codesign). Tauri runs it before every bundle on a Mac (beforeBundleCommand in src-tauri/tauri.macos.conf.json) and
// copies what comes of it into the app (`files` there). `cargo build` alone makes an app without it, which knows
// Spotify and Music and nobody else.

import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = join(import.meta.dirname, "..");
const name = "MediaRemoteAdapter";
export const FROM = join(root, "src-tauri", "macos", "mediaremote");
export const TO = join(root, "target", "mediaremote", `${name}.framework`);
/** The oldest macOS Nobi runs on. */
export const OLDEST = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.macos.conf.json"), "utf8")).bundle.macOS.minimumSystemVersion;

const files = (dir) => readdirSync(join(FROM, "src", dir)).filter((file) => file.endsWith(".m")).sort().map((file) => join(FROM, "src", dir, file));

/** All there is to it: one line for clang. */
export const LINE = [
  "clang", "-dynamiclib", "-fobjc-arc", "-O2",
  "-arch", "arm64", "-arch", "x86_64", `-mmacosx-version-min=${OLDEST}`,
  "-I", join(FROM, "include"), "-I", join(FROM, "src"),
  ...["adapter", "private", "utility"].flatMap(files),
  ...["Foundation", "AppKit", "ImageIO", "UniformTypeIdentifiers"].flatMap((it) => ["-framework", it]),
  "-install_name", `@rpath/${name}.framework/Versions/A/${name}`,
  "-o", join(TO, "Versions", "A", name),
];

const PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key><string>com.vandenbe.${name}</string>
  <key>CFBundleName</key><string>${name}</string>
  <key>CFBundleExecutable</key><string>${name}</string>
  <key>CFBundlePackageType</key><string>FMWK</string>
  <key>CFBundleShortVersionString</key><string>0.9.1</string>
  <key>CFBundleVersion</key><string>0.9.1</string>
  <key>LSMinimumSystemVersion</key><string>${OLDEST}</string>
</dict>
</plist>
`;

function main() {
  if (process.platform !== "darwin") {
    console.log("mediaremote: not on a Mac, nothing to do.");
    return;
  }
  const run = (program, ...args) => execFileSync(program, args, { stdio: "inherit" });
  rmSync(TO, { recursive: true, force: true });
  mkdirSync(join(TO, "Versions", "A", "Resources"), { recursive: true });
  // The compiler that belongs to macOS' own headers, whatever else is installed.
  run("xcrun", "--sdk", "macosx", ...LINE);
  writeFileSync(join(TO, "Versions", "A", "Resources", "Info.plist"), PLIST);
  symlinkSync("A", join(TO, "Versions", "Current"));
  symlinkSync(join("Versions", "Current", name), join(TO, name));
  symlinkSync(join("Versions", "Current", "Resources"), join(TO, "Resources"));
  // Before the app, which is signed around it.
  run("codesign", "--force", "--sign", "-", TO);
  run("codesign", "--verify", "--strict", TO);
  console.log(`mediaremote: built ${name}.framework for Apple silicon and Intel, macOS ${OLDEST} and newer.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
