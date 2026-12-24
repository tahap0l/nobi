// Does macOS tell Nobi who plays, and does a player hear what Nobi says (src-tauri/src/widgets/media/mac/remote.rs)?
// With the app as people have it: signed ad hoc, and every file of it with the mark a browser sets on a download.
// Starts a small player that plays nothing and says that it does (tests/mac-player.m), and has the ignored test of
// remote.rs ask and tell it things: the same code that runs in the app. Fails when macOS answers that with nothing, or
// when what Nobi has written for Perl bears the mark as well.
//
//   node scripts/mediaremote-test.mjs <Nobi.app>
//
// macOS only, and nothing else may be playing. The macOS job of .github/workflows/ci.yml runs it once the app is built.

import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = join(import.meta.dirname, "..");
const work = join(root, "target", "mediaremote");
const app = resolve(process.argv[2] ?? "");
const run = (program, ...args) => execFileSync(program, args, { cwd: root, stdio: "inherit" });
const says = (program, ...args) => {
  const { stdout, stderr } = spawnSync(program, args, { encoding: "utf8" });
  return `${stdout ?? ""}${stderr ?? ""}`.trim();
};

const NAME = "MediaRemoteAdapter";
const inApp = (app) => [join(app, "Contents", "Frameworks", `${NAME}.framework`), join(app, "Contents", "Resources", "mediaremote-adapter.pl")];
const [framework] = inApp(app);
run("sw_vers");
run("codesign", "--verify", "--deep", "--strict", "--verbose=2", app);
run("codesign", "--display", "--verbose=2", framework);
run("lipo", "-archs", join(framework, NAME));

// The app after a download. A browser marks what it fetches, and what comes out of that is marked in turn, file by
// file. Opened once with "Open Anyway", the app may run; the files in it keep the mark, and macOS may ask about one
// that another program loads.
const downloaded = join(work, "Downloaded", "Nobi.app");
const home = join(work, "Home", "mediaremote");
for (const old of [downloaded, home]) rmSync(old, { recursive: true, force: true });
run("ditto", app, downloaded);
const mark = ["0083", Math.floor(Date.now() / 1000).toString(16), "Safari", randomUUID().toUpperCase()].join(";");
run("xattr", "-wr", "com.apple.quarantine", mark, downloaded);
console.log(`Gatekeeper: ${says("spctl", "--status")}\nin the downloaded app: ${says("xattr", "-l", join(inApp(downloaded)[0], NAME))}`);

const player = join(work, "Test Player.app");
rmSync(player, { recursive: true, force: true });
mkdirSync(join(player, "Contents", "MacOS"), { recursive: true });
writeFileSync(join(player, "Contents", "Info.plist"), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key><string>io.github.tahap0l.nobi.test-player</string>
  <key>CFBundleName</key><string>Test Player</string>
  <key>CFBundleExecutable</key><string>player</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
`);
const program = join(player, "Contents", "MacOS", "player");
run("xcrun", "--sdk", "macosx", "clang", "-fobjc-arc", "-framework", "AppKit", "-framework", "MediaPlayer", join(root, "tests", "mac-player.m"), "-o", program);
run("codesign", "--force", "--sign", "-", player);

const child = spawn(program, [], { stdio: "inherit" });
await new Promise((done) => setTimeout(done, 3_000));

/** Perl by hand, with what it has to say against it: the app doesn't listen to that. */
function byHand(whose, [framework, script]) {
  const began = Date.now();
  const bare = spawnSync("/usr/bin/perl", [script, framework, "get", "--micros", "--now", "--no-artwork"], { encoding: "utf8", env: {}, timeout: 15_000 });
  console.log(`\nPerl, given the files ${whose}: exit ${bare.status ?? bare.signal} after ${Date.now() - began} ms\n${bare.stdout}${bare.stderr}`);
}

let failed = "";
const own = [join(home, `${NAME}.framework`), join(home, "mediaremote-adapter.pl")];
try {
  run("file", "/usr/bin/perl");
  byHand("in the app as it was built", inApp(app));

  console.log("Nobi's own way, out of the downloaded app. This one has to work:");
  try {
    // The whole workspace, as the job has built it already: with fewer packages cargo would build half of it anew.
    execFileSync("cargo", ["test", "--workspace", "--lib", "--locked", "--", "--ignored", "--exact", "--nocapture",
      "widgets::media::mac::remote::tests::on_a_mac_it_knows_who_plays_and_is_heard"],
    { cwd: root, stdio: "inherit", env: { ...process.env, NOBI_MEDIA_APP: downloaded, NOBI_MEDIA_HOME: home } });
  } catch {
    failed = "macOS doesn't tell Nobi who plays, or the player doesn't hear it: see the answers above and below. Without that the media card on a Mac knows Spotify and Music alone.";
  }
  for (const file of [join(own[0], NAME), own[1]]) {
    const marks = existsSync(file) ? says("xattr", "-l", file) : "it isn't there";
    console.log(`${file}: ${marks || "no attributes"}`);
    if (marks.includes("com.apple.quarantine")) failed ||= "what Nobi has written for Perl bears the mark of the download";
  }
  console.log(`codesign of it: ${says("codesign", "--verify", "--verbose=2", join(own[0], NAME)) || "nothing to say"}`);
  byHand("Nobi has written", own);

  // Last, because macOS may put up a window about it, or remember a no.
  byHand("in the downloaded app", inApp(downloaded));
} finally {
  child.kill();
}
if (failed) {
  console.log(`::error::${failed}`);
  process.exitCode = 1;
}
