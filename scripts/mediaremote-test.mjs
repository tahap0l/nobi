// Does macOS tell Nobi who plays, and does a player hear what Nobi says (src-tauri/src/widgets/media/mac/remote.rs)?
// With the framework as the app carries it: inside Nobi.app, signed ad hoc. Starts a small player that plays nothing
// and says that it does (tests/mac-player.m), and has the ignored test of remote.rs ask and tell it things: the same
// code that runs in the app. Fails when macOS answers with nothing.
//
//   node scripts/mediaremote-test.mjs <Nobi.app>
//
// macOS only, and nothing else may be playing. The macOS job of .github/workflows/ci.yml runs it once the app is built.

import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = join(import.meta.dirname, "..");
const app = resolve(process.argv[2] ?? "");
const run = (program, ...args) => execFileSync(program, args, { cwd: root, stdio: "inherit" });

const framework = join(app, "Contents", "Frameworks", "MediaRemoteAdapter.framework");
run("sw_vers");
run("codesign", "--verify", "--deep", "--strict", "--verbose=2", app);
run("codesign", "--display", "--verbose=2", framework);
run("lipo", "-archs", join(framework, "MediaRemoteAdapter"));

const player = join(root, "target", "mediaremote", "Test Player.app");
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
// By hand first, with what Perl has to say against it: the app doesn't listen to that.
run("file", "/usr/bin/perl");
const bare = spawnSync("/usr/bin/perl", [join(app, "Contents", "Resources", "mediaremote-adapter.pl"), framework, "get", "--micros", "--now", "--no-artwork"],
  { encoding: "utf8", env: {}, timeout: 15_000 });
console.log(`asked by hand: exit ${bare.status ?? bare.signal}\n${bare.stdout}${bare.stderr}`);
try {
  // The whole workspace, as the job has built it already: with fewer packages cargo would build half of it anew.
  execFileSync("cargo", ["test", "--workspace", "--lib", "--locked", "--", "--ignored", "--exact", "--nocapture",
    "widgets::media::mac::remote::tests::on_a_mac_it_knows_who_plays_and_is_heard"],
  { cwd: root, stdio: "inherit", env: { ...process.env, NOBI_MEDIA_APP: app } });
} catch {
  console.log("::error::macOS doesn't tell Nobi who plays, or the player doesn't hear it: see the answers above. Without that the media card on a Mac knows Spotify and Music alone.");
  process.exitCode = 1;
} finally {
  child.kill();
}
