// What .cargo/audit.toml leaves out stands in Cargo.lock and is built by nobody: this looks for that, and that the versions
// which are built are past what was found in them. CI runs it before `cargo audit` (.github/workflows/audit.yml).

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Named in the lock file through an optional crate of keyring's, and in no build. */
export const UNBUILT = ["zbus@4.4.0", "zvariant@4.2.0", "secret-service@4.0.0"];
/** The first versions with none of the faults that are left out there. */
export const MENDED = { zbus: [5, 19, 3], zvariant: [5, 15, 2] };

/** Every version of `name` in a lock file. */
export const versionsOf = (lock, name) =>
  [...lock.matchAll(new RegExp(`^name = "${name}"\\r?\\nversion = "([^"]+)"`, "gm"))].map(([, version]) => version);

const isPast = (version, mended) => {
  const have = version.split(".").map(Number);
  const at = mended.findIndex((n, i) => have[i] !== n);
  return at < 0 || have[at] > mended[at];
};

/** What is wrong with a lock file; empty: nothing. */
export const wrongIn = (lock) => Object.entries(MENDED).flatMap(([name, mended]) => versionsOf(lock, name)
  .filter((version) => !UNBUILT.includes(`${name}@${version}`) && !isPast(version, mended))
  .map((version) => `${name} ${version} has what .cargo/audit.toml leaves out; ${mended.join(".")} doesn't`));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const lock = readFileSync("Cargo.lock", "utf8");
  const wrong = wrongIn(lock);
  for (const crate of UNBUILT) {
    const [name, version] = crate.split("@");
    if (!versionsOf(lock, name).includes(version)) wrong.push(`${crate} isn't in Cargo.lock any more: take it out here, and what is left out for it out of .cargo/audit.toml`);
    else if (execFileSync("cargo", ["tree", "--locked", "--target", "all", "-e", "all", "-i", crate], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()) wrong.push(`${crate} is built`);
  }
  for (const line of wrong) console.error(`✗ ${line}`);
  if (wrong.length) process.exit(1);
  console.log(`OK — ${UNBUILT.join(", ")}: in Cargo.lock, in no build.`);
}
