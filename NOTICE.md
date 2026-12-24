# Notice

Parts of Nobi are adapted from MIT-licensed source, © 2026 Louis Raillé:

- the named-pipe relay (`hook/`) and its same-user checks,
- the pipe server and the ack/decision timeouts (`src-tauri/src/pipe.rs`),
- the reviewed-diff installer for `~/.claude/settings.json` (`src-tauri/src/hooks.rs`),
- the transparent click-through island window and cursor poll (`src-tauri/src/island.rs`),
- the open/close state machine and spring helpers (`src/island/fsm.ts`, `src/core/anim.ts`).

They are used under the MIT License; their copyright line is in `LICENSE`.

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

## The model for voice commands

What understands a voice command is OpenAI's Whisper "base"
(<https://github.com/openai/whisper>), Copyright (c) 2022 OpenAI, released under
the MIT License, in the ONNX form with 8-bit weights that the k2-fsa project
publishes with sherpa-onnx (<https://github.com/k2-fsa/sherpa-onnx>, Apache
License 2.0). `scripts/voice/model.py` puts it into one smaller file; nothing in
it is trained further. It does not come with Nobi: it is downloaded from this
repository's `voice-1` release when voice commands are switched on, where its
licence stands beside it.

## mediaremote-adapter

`src-tauri/macos/mediaremote` holds sources of mediaremote-adapter 0.9.1
(<https://github.com/ungive/mediaremote-adapter>), unchanged, Copyright (c) 2025,
Jonas van den Berg and contributors, released under the BSD 3-Clause License
(`LICENSE` in that folder). With them the macOS app asks the system what plays.
`ORIGIN.md` there says which files, from which commit, and what was left out.

## OpenAI's Codex

A talk with the mascot on somebody's ChatGPT plan goes through OpenAI's Codex
(<https://github.com/openai/codex>), Copyright 2025 OpenAI, released under the
Apache License 2.0. It does not come with Nobi. Where there is none, Nobi
downloads it at the user's press from the package OpenAI publishes on npm
(`@openai/codex`, version 0.180.0) and keeps the program itself, unchanged. Its
licence and notice, which that package lacks, are laid beside it
(`src-tauri/src/live/codex-licence.txt`).

## The names of time zones

What Windows calls a time zone, and the name the rest of the world has for it
(`src-tauri/src/agenda/calendars/zones.rs`), is the table `windowsZones` of the
Unicode CLDR (<https://cldr.unicode.org>), Copyright (c) Unicode, Inc., released
under the Unicode License v3. Its text is in `THIRD-PARTY-NOTICES.txt`.

## Public holidays

The table of public holidays (`src-tauri/src/agenda/calendars/holidays.txt`) is
made with the package `holidays` (<https://github.com/vacanza/holidays>),
released under the MIT License by the Vacanza Team, dr-prodigy, ryanss and
contributors. Its text is in `THIRD-PARTY-NOTICES.txt`.

## The marks of AIs and agents

The marks in `src/assets/marks` belong to their owners, none of whom has anything to do with Nobi. Where each
file is from, under which licence, and what its owner says about showing it stands in the `README.md` beside
them.

## Third-party packages

Nobi's programs are built from open-source Rust crates and npm packages, each
under its own licence. `scripts/third-party-notices.mjs` lists them with their
licence texts in `THIRD-PARTY-NOTICES.txt` before every build; the file ships
inside the app on every platform, and **Settings → About → Third-party
licenses** shows it.
