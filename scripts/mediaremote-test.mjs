// Does macOS tell Nobi who plays, and does a player hear what Nobi says (src-tauri/src/widgets/media/mac/remote.rs)?
// With the app as people have it: signed ad hoc, and every file of it with the mark a browser sets on a download.
// Starts a small player that plays nothing and says that it does (tests/mac-player.m), and has the ignored test of
// remote.rs ask and tell it things: the same code that runs in the app. Fails when macOS answers that with nothing, or
// when what Nobi has written for Perl bears the mark as well.
//
//   node scripts/mediaremote-test.mjs <Nobi.app>
//
// Without an app it makes one with nothing in it but what Perl is given, writes the files as Nobi does and asks by hand:
// a word in seconds, before anything of Nobi's is built. Should Perl refuse the library for its processor, one that is
// built for arm64e as well is tried.
//
// macOS only, and nothing else may be playing. The macOS job of .github/workflows/ci.yml runs it both ways.

import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { FROM, LINE, TO } from "./mediaremote.mjs";

const root = join(import.meta.dirname, "..");
const work = join(root, "target", "mediaremote");
const run = (program, ...args) => execFileSync(program, args, { cwd: root, stdio: "inherit" });
const says = (program, ...args) => {
  const { stdout, stderr } = spawnSync(program, args, { encoding: "utf8" });
  return `${stdout ?? ""}${stderr ?? ""}`.trim();
};
const NAME = "MediaRemoteAdapter";
/** The two that Perl is given, in an app. */
const inApp = (app) => [join(app, "Contents", "Frameworks", `${NAME}.framework`), join(app, "Contents", "Resources", "mediaremote-adapter.pl")];

/** An app with nothing in it yet; `code` makes its program. */
function appAt(path, id, name, code) {
  rmSync(path, { recursive: true, force: true });
  for (const dir of ["MacOS", "Frameworks", "Resources"]) mkdirSync(join(path, "Contents", dir), { recursive: true });
  writeFileSync(join(path, "Contents", "Info.plist"), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key><string>${id}</string>
  <key>CFBundleName</key><string>${name}</string>
  <key>CFBundleExecutable</key><string>program</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
`);
  const program = join(path, "Contents", "MacOS", "program");
  code(program);
  return program;
}

run("sw_vers");
run("file", "/usr/bin/perl");
const player = join(work, "Test Player.app");
const program = appAt(player, "io.github.tahap0l.nobi.test-player", "Test Player", (to) => {
  run("xcrun", "--sdk", "macosx", "clang", "-fobjc-arc", "-framework", "AppKit", "-framework", "MediaPlayer", join(root, "tests", "mac-player.m"), "-o", to);
});
run("codesign", "--force", "--sign", "-", player);

const whole = process.argv[2] ? resolve(process.argv[2]) : "";
const app = whole || join(work, "Bare", "Nobi.app");
if (!whole) {
  run(process.execPath, join(root, "scripts", "mediaremote.mjs"));
  appAt(app, "io.github.tahap0l.nobi", "Nobi", (to) => run("cp", program, to));
  const [framework, script] = inApp(app);
  run("ditto", TO, framework);
  run("cp", join(FROM, "bin", "mediaremote-adapter.pl"), script);
  run("codesign", "--force", "--sign", "-", app);
}
const [framework] = inApp(app);
run("codesign", "--verify", "--deep", "--strict", "--verbose=2", app);
run("codesign", "--display", "--verbose=2", framework);
run("lipo", "-archs", join(framework, NAME));

// The app after a download. A browser marks what it fetches, and what comes out of that is marked in turn, file by
// file. Opened once with "Open Anyway", the app may run; the files in it keep the mark, and macOS may ask about one
// that another program loads.
const downloaded = join(work, "Downloaded", "Nobi.app");
const home = join(work, "Home", "mediaremote");
const own = [join(home, `${NAME}.framework`), join(home, "mediaremote-adapter.pl")];
for (const old of [downloaded, home]) rmSync(old, { recursive: true, force: true });
run("ditto", app, downloaded);
const mark = ["0083", Math.floor(Date.now() / 1000).toString(16), "Safari", randomUUID().toUpperCase()].join(";");
run("xattr", "-wr", "com.apple.quarantine", mark, downloaded);
console.log(`Gatekeeper: ${says("spctl", "--status")}\nin the downloaded app: ${says("xattr", "-l", join(inApp(downloaded)[0], NAME))}`);

const child = spawn(program, [], { stdio: "inherit" });
await new Promise((done) => setTimeout(done, 3_000));

/** Perl by hand, with what it has to say against it: the app doesn't listen to that. Whether it told of the player. */
function byHand(whose, [framework, script]) {
  const began = Date.now();
  const bare = spawnSync("/usr/bin/perl", [script, framework, "get", "--micros", "--now", "--no-artwork"], { encoding: "utf8", env: {}, timeout: 15_000 });
  console.log(`\nPerl, given the files ${whose}: exit ${bare.status ?? bare.signal} after ${Date.now() - began} ms\n${bare.stdout}${bare.stderr}`);
  return [bare.stdout.includes("Night Watch"), bare.stderr];
}

let failed = "";
try {
  byHand("in the app as it was built", inApp(app));

  if (whole) {
    console.log("Nobi's own way, out of the downloaded app. This one has to work:");
    try {
      // The whole workspace, as the job has built it already: with fewer packages cargo would build half of it anew.
      execFileSync("cargo", ["test", "--workspace", "--lib", "--locked", "--", "--ignored", "--exact", "--nocapture",
        "widgets::media::mac::remote::tests::on_a_mac_it_knows_who_plays_and_is_heard"],
      { cwd: root, stdio: "inherit", env: { ...process.env, NOBI_MEDIA_APP: downloaded, NOBI_MEDIA_HOME: home } });
    } catch {
      failed = "macOS doesn't tell Nobi who plays, or the player doesn't hear it: see the answers above and below. Without that the media card on a Mac knows Spotify and Music alone.";
    }
  } else {
    // As `written` in remote.rs: their bytes, and nothing that hangs on the files.
    const [framework, script] = inApp(downloaded);
    for (const [from, to] of [[join(framework, NAME), join(own[0], NAME)], [script, own[1]]]) {
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, readFileSync(from), { mode: 0o600 });
    }
  }
  for (const file of [join(own[0], NAME), own[1]]) {
    const marks = existsSync(file) ? says("xattr", "-l", file) : "it isn't there";
    console.log(`${file}: ${marks || "no attributes"}`);
    if (marks.includes("com.apple.quarantine")) failed ||= "what Nobi has written for Perl bears the mark of the download";
  }
  console.log(`codesign of it: ${says("codesign", "--verify", "--verbose=2", join(own[0], NAME)) || "nothing to say"}`);
  const [told, against] = byHand(whole ? "Nobi has written" : "written as Nobi does it. This one has to work", own);
  if (!whole && !told) failed ||= "macOS doesn't tell Perl who plays: see its answers above";
  if (!told && /arch|mach-o/i.test(against)) {
    const both = join(work, "Arm64e", `${NAME}.framework`);
    mkdirSync(both, { recursive: true });
    run("xcrun", "--sdk", "macosx", ...LINE.slice(0, -1), join(both, NAME), "-arch", "arm64e");
    run("codesign", "--force", "--sign", "-", join(both, NAME));
    byHand("built for arm64e as well", [both, own[1]]);
  }

  // Last, because macOS may put up a window about it, or remember a no.
  byHand("in the downloaded app", inApp(downloaded));
} finally {
  child.kill();
}
if (failed) {
  console.log(`::error::${failed}`);
  process.exitCode = 1;
}
