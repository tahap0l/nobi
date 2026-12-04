# Notice

Nobi began as a fork of the Windows build of **Coucou**
(<https://github.com/Louis-CFM/coucou>, commit `5ae7bd9`), © 2026 Louis Raillé,
released under the MIT License.

Carried over and adapted from Coucou's MIT-licensed source:

- the named-pipe relay (`hook/`) and its same-user checks,
- the pipe server and the ack/decision timeouts (`src-tauri/src/pipe.rs`),
- the reviewed-diff installer for `~/.claude/settings.json` (`src-tauri/src/hooks.rs`),
- the transparent click-through island window and cursor poll (`src-tauri/src/island.rs`),
- the open/close state machine and spring helpers (`src/island/fsm.ts`, `src/core/anim.ts`),
- the way the front-end tests run the TypeScript sources under Node's own test
  runner, with a resolve hook for extensionless imports (`tests/setup.mjs`).

Later additions modelled on Coucou's features and written anew for Nobi:

- naming a Claude Code session after its `/rename` title, else the title Claude
  Code gave it, and the folder it started in — read from the two ends of its
  transcript, the newest `custom-title` record winning over any `ai-title` one,
  as the relay script in Coucou's `NotchBuddy/Sources/App/HookServer.swift`
  (`add_session_name`) does (`hook/src/main.rs` `session_names`);
- starting a new Claude Code session from the island in the user's terminal,
  with the first message in an environment variable the login shell reads, a
  self-removing `.command` file for Terminal on a Mac, and the list of Linux
  terminals and the arguments each takes for a folder and a command — as
  Coucou's `NotchBuddy/Sources/App/SessionLauncher.swift`, `LaunchScript.swift`
  and `windows/src-tauri/src/launch.rs` do (`src-tauri/src/launch.rs`; on
  Windows Nobi starts claude itself rather than through PowerShell);
- opening a changed file in the editor from its diff, showing another agent's
  sessions on the island, the weekly recap, plan limits on the compact island,
  search in Settings and setting a waiting card aside.


New in Nobi: the risk engine (`src-tauri/src/risk.rs`), hold-to-confirm
approvals enforced in Rust, per-session tracking and the approval queue, the
fix for truncated commands on approval cards, and the Turkish UI.

## Tauri's installer template

`src-tauri/nsis/installer.nsi`, the script the Windows installer is built from,
is a modified copy of Tauri's NSIS template (tauri-cli 2.12.4,
`crates/tauri-bundler/src/bundle/windows/nsis/installer.nsi` in
<https://github.com/tauri-apps/tauri>), Copyright (c) 2017 - Present Tauri Apps
Contributors, released under the Apache License 2.0 or the MIT License, at your
option. Nobi takes it under the MIT License. Its five changes are marked
`Nobi:` in the file and listed in its header. Both licence texts, with Tauri's
copyright line, are in `THIRD-PARTY-NOTICES.txt` under the tauri crates, which
come under the same two licences.

On Linux, Nobi grabs its global shortcuts itself (`src-tauri/src/hotkeys/x11.rs`)
and finds each key as Tauri's `global-hotkey` 0.8 does (Copyright 2022 Tauri
Programme within The Commons Conservancy, Apache-2.0 OR MIT): its key table
follows that crate's, so that a recorded shortcut fires on the same key.

## Third-party packages

Nobi's programs are built from open-source Rust crates and npm packages, each
under its own licence. `scripts/third-party-notices.mjs` lists them with their
licence texts in `THIRD-PARTY-NOTICES.txt` before every build; the file ships
inside the app on every platform, and **Settings → About → Third-party
licenses** shows it.
