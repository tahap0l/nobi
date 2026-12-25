<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="112" height="112" alt="Nobi's owl">

# Nobi

**Know what your AI agent is about to run.**<br>
Nobi reads what Claude Code, Codex, Cursor and other coding agents ask to do, tells you how risky<br>
it is and why, and leaves the decision to you.

[![Windows](https://img.shields.io/badge/Windows-setup.exe-0078D4?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-setup.exe)
[![macOS](https://img.shields.io/badge/macOS-universal.dmg-333333?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-macos-universal.dmg)
[![Linux .deb](https://img.shields.io/badge/Linux-.deb-A81D33?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.deb)
[![Linux AppImage](https://img.shields.io/badge/Linux-AppImage-1F6FEB?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.AppImage)

<sub>Check a download against [`SHA256SUMS.txt`](https://github.com/tahap0l/nobi/releases/latest/download/SHA256SUMS.txt) before you run it — the [install guide](docs/install.md#2-download-and-verify) shows how.</sub>

[![Latest release](https://img.shields.io/github/v/release/tahap0l/nobi?style=flat-square&label=release&color=2EA043)](https://github.com/tahap0l/nobi/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/tahap0l/nobi/total?style=flat-square&label=downloads&color=2EA043)](https://github.com/tahap0l/nobi/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/tahap0l/nobi/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/tahap0l/nobi/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2EA043?style=flat-square)](LICENSE)

[Website](https://tahap0l.github.io/nobi/) · [Live demo](https://tahap0l.github.io/nobi/demo/) · [Install
guide](docs/install.md) · [User guide](docs/using.md) · [Changelog](CHANGELOG.md) · **English** ·
[Türkçe](README.tr.md)

</div>

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/critical-day.webp"><img src="docs/media/en/critical.webp" width="760" alt="Nobi's approval card for a CRITICAL request. Its first line says what would happen: it runs code downloaded from the internet. Below it the command, which pipes a script into bash and sends AWS credentials to a remote host, with the risky parts highlighted and three findings listed, a Deny button and a Hold · Allow button"></picture>
</p>

<p align="center">
  <b>New in 4.6:</b> the mascot answers your questions and points at the place to click, and the island goes
  wherever you put it. <a href="CHANGELOG.md">What changed</a>
</p>

## What it does

In a terminal, a request to run `npm test` looks like one to run `curl … | bash`, and either is soon approved on
reflex. Nobi puts it where you see it: on the island, a small bar at the top of your screen with a mascot beside
it. It is free and open source, runs on Windows, macOS and Linux, speaks seventeen languages, and does three
things.

1. **It asks you before something risky runs.** Each permission request gets a level, from LOW to CRITICAL. The
   card says in one line what would happen, then why that is risky and exactly what would run. HIGH and CRITICAL
   take a press-and-hold. Even in Claude Code's auto mode, what can't be undone waits for you. Most files that a
   command deletes can be restored.
2. **It shows all your agents in one place.** Whoever needs you comes first. Answer a question, approve a plan,
   write to an agent or stop it, without looking for the right terminal.
3. **Its mascot helps with the rest of the day.** Type to it, drop a file on it (a bill, a PDF, a photo), show
   it your screen or, on Windows and macOS, talk with it. Notes, timers and sums it does by itself; for the rest
   it asks your own ChatGPT, Claude Code or Codex, or uses an API key of yours.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/card-weather-day.webp"><img src="docs/media/en/card-weather.webp" width="61%" alt="The open island: a finished session with a dot on top, two at work below it, and under the list the Weather card: 8° and “Rain at 18:00, take an umbrella”, the next twelve hours one by one, and two times to go out: “Home 18:00, Rain 70%” and “Work 08:15, Ice is possible”"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/bubble-day.webp"><img src="docs/media/en/bubble.webp" width="37%" alt="The mascot's bubble above the owl. “What is this?” was asked about the photo of a letter: the electricity bill for November, €84.20 wanted by December 17. Below the answer stand a button for a reminder on December 14 and one that copies"></picture>
</p>

When nothing needs you, the island steps back into the edge of the screen. The
[live demo](https://tahap0l.github.io/nobi/demo/) runs the real one in your browser, with nothing to install.

## Install

1. **Download** the file for your system from the
   [latest release](https://github.com/tahap0l/nobi/releases/latest), and check it against `SHA256SUMS.txt`.
   `x.y.z` is the version. Each file is there under a name without it as well, such as `Nobi-setup.exe`.

   | System | Download | Then |
   | --- | --- | --- |
   | **Windows** 10 and 11, 64-bit | `Nobi-x.y.z-setup.exe` | Run it: it installs for your account only, with no administrator rights. |
   | **macOS** 11 or later, Apple silicon and Intel | `Nobi-x.y.z-macos-universal.dmg` | Drag the owl into **Applications**. |
   | **Linux** x86-64: Debian, Ubuntu, Mint… | `Nobi-x.y.z-linux-amd64.deb` | `sudo apt install ./Nobi-x.y.z-linux-amd64.deb` |
   | **Linux** x86-64: any distribution | `Nobi-x.y.z-linux-amd64.AppImage` | `chmod +x Nobi-*.AppImage`, then run it. |

2. **Open it.** Releases aren't code-signed, so Windows and macOS stop the first start. How to get past that:
   [Windows](docs/install.md#3-install), [macOS](docs/install.md#install-and-open-it-the-first-time).
3. **Connect your agents.** A short wizard shows each change to an agent's settings file as a diff and writes it
   only when you click. Then restart the sessions that are open.

The installation guide has every step for [Windows](docs/install.md#3-install),
[macOS](docs/install.md#macos) and [Linux](docs/install.md#linux). An agent inside WSL or a container isn't
covered.

> [!IMPORTANT]
> **On Linux, HIGH and CRITICAL requests are approved in the terminal**, because Nobi can't tell your click from
> one that a program fakes there. [What else is different](docs/install.md#whats-different-on-linux)

## Agents

Twenty-four agents show their sessions on the island. Nineteen of them can be answered there; five ask in their own
window.

| Agent | Shown on the island | Answered from the island |
| --- | --- | --- |
| **Claude Code** | Sessions, prompts and tool activity | Permission requests, questions and plans, with the full risk review |
| **Codex** | Sessions, prompts and tool calls | The permission requests its hooks support |
| **Cursor** (its agent is now called Grok Build) | Sessions and prompts | Shell and MCP requests |
| **Qwen Code**, **Copilot CLI**, **OpenCode**, **Kilo Code**, **MiMo Code**, **ZCode**, **CodeBuddy Code**, **Qoder**, **Kiro**, **Devin CLI** | Sessions, prompts and tool calls | Permission requests |
| **Pi**, **Kimi Code**, **Mistral Vibe**, **Command Code**, **Goose**, **Factory Droid** | Sessions, prompts and tool calls | What Nobi stops before it runs |
| **Gemini CLI**, **Grok Build CLI**, **Auggie**, **Antigravity**, **Amp** | Sessions, prompts and tool calls | Nothing: each asks in its own window |

All of them but Cursor, Antigravity and Amp also read what you write to them on the island while they work, and
can be stopped there. Most were tried with the real program; the last ones to come, Qoder, Kiro, Devin CLI, Factory
Droid and Auggie, are done by their makers' documents. The guide says [what to expect of each](docs/install.md#other-agents-optional), and how
[any other tool](docs/install.md#any-other-tool) can show its sessions.

## Mascots

There are twenty-two, from the owl and a Kangal dog to a robot and a cactus. They show what your agent is doing
and how risky a request is, on the island or [on your desktop](docs/using.md#the-mascot-on-your-desktop).

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/mascots-day.webp"><img src="docs/media/en/mascots.webp" width="760" alt="Twenty-two mascots in three rows, each caught in a mood of its own: among them the hawk, the Kangal dog and the evil eye bead alarmed, the octopus juggling three little helpers, the fox behind a magnifier, the Van cat in headphones, the robot with a laptop, the astronaut asleep behind its glass and the sun looking out from behind the cloud"></picture>
</p>

## Privacy and security

- **No telemetry, and no account with Nobi.** It goes online only for what you ask for or switch on. The
  [privacy policy](PRIVACY.md) names every address, when it is asked and what goes along.
- **A second pair of eyes, not a sandbox.** The risk engine catches the obvious and the classic. A determined
  attacker can get past it, and LOW means “nothing obvious”, never “safe”. [Security](SECURITY.md) has the
  threat model, and how to report a vulnerability.
- **It doesn't hold your agents up.** Closed or paused, Nobi steps aside, and each agent asks in its own window
  as before. [How that works](docs/using.md#how-it-works)

## Documentation

- [Installation guide](docs/install.md): every system, connecting agents, updating, troubleshooting
- [User guide](docs/using.md): the island, requests and rules, the mascot, the cards, common questions
- [Security](SECURITY.md) and [privacy policy](PRIVACY.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)

## Uninstall

> [!WARNING]
> Nobi's hooks live in the agents' own settings files. Take them out before the app goes: once the program
> they call is deleted, Claude Code reports a hook error on every step, and Cursor blocks every shell and MCP command.

| System | What to do |
| --- | --- |
| **Windows** | **Settings → Apps → Installed apps → Nobi → Uninstall**. The uninstaller takes the hooks out too. |
| **macOS** | Run `/Applications/Nobi.app/Contents/MacOS/nobi --remove-hooks` in Terminal, quit Nobi from the menu bar and move it from Applications to the Bin. |
| **Linux** | Run `nobi --remove-hooks` (the AppImage takes the same option), quit Nobi from the tray, then `sudo apt remove nobi`, or delete the AppImage. |

Only Nobi's hooks go; the rest of each agent's settings stays as it is. Nobi's own settings, your notes and the
history stay on your computer; the guide says [where they are](docs/install.md#10-where-things-live) and how to
remove them.

## Development

```sh
npm run dev          # the UI alone in a browser, with demo data
npm run tauri dev    # the real app, with live reload
npm test             # the Rust tests; npm run test:ts has the front end's
```

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup, every command, where things live in
the code, the ground rules and how to report a false positive.

## License

[MIT](LICENSE). See [NOTICE.md](NOTICE.md) for third-party notices; the licenses of the packages Nobi is built
from ship with the app (**Settings → About → Third-party licenses**). The names and marks of the AIs and
agents Nobi works with belong to their owners, none of whom has anything to do with Nobi.
