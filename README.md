<h1 align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="44" height="44" alt="" valign="middle">&nbsp; Nobi
</h1>

<p align="center">
  <b>See what your AI agent is about to run.</b><br>
  One line says what would happen, a level says how risky it is, and the decision stays yours.
</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/nobi-day.webp"><img src="docs/media/en/nobi.webp" width="760" alt="Twelve seconds of Nobi. An agent works; the island opens at the top of the screen on a CRITICAL request, “Runs code downloaded from the internet”, and marks the risky parts of the command one by one. It is denied. A LOW request, npm test, is allowed with one click, and the island folds to “shop-web finished”."></picture>
</p>

<p align="center">
  <a href="https://github.com/tahap0l/nobi/releases/latest/download/Nobi-setup.exe"><img src="https://img.shields.io/badge/Windows-setup.exe-0078D4?style=for-the-badge" alt="Download for Windows"></a>
  <a href="https://github.com/tahap0l/nobi/releases/latest/download/Nobi-macos-universal.dmg"><img src="https://img.shields.io/badge/macOS-universal.dmg-333333?style=for-the-badge" alt="Download for macOS"></a>
  <a href="https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.deb"><img src="https://img.shields.io/badge/Linux-.deb-A81D33?style=for-the-badge" alt="Download the .deb"></a>
  <a href="https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.AppImage"><img src="https://img.shields.io/badge/Linux-AppImage-1F6FEB?style=for-the-badge" alt="Download the AppImage"></a>
</p>

<p align="center">
  <a href="https://tahap0l.github.io/nobi/demo/"><b>Try it in your browser</b></a> · <a href="https://tahap0l.github.io/nobi/">Website</a> · <a href="docs/install.md">Install</a> · <a href="docs/using.md">Guide</a> · <a href="CHANGELOG.md">4.9.1</a> · <b>English</b> · <a href="README.tr.md">Türkçe</a>
</p>

<p align="center"><sub>Free and MIT · no account, no telemetry · Windows, macOS, Linux · Claude Code, Codex, Cursor and 30 more agents · 17 languages</sub></p>

## What it does

In a terminal, a request to run `npm test` looks like one to run `curl … | bash`, and either is soon approved on
reflex. Nobi puts it where you see it: on the island, a small bar at the top of your screen with a mascot beside
it. It is free and open source, runs on Windows, macOS and Linux, speaks seventeen languages, and does three
things.

1. **It asks you before something risky runs.** Each permission request gets a level, from LOW to CRITICAL. The
   card says in one line what would happen, then why that is risky and exactly what would run. HIGH and CRITICAL
   take a press-and-hold. Even in Claude Code's auto mode, what can't be undone waits for you. Most files that a
   command deletes can be restored.
2. **It shows all your agents in one place, and starts them.** Whoever needs you comes first. Answer a question,
   approve a plan, write to an agent or stop it, without looking for the right terminal. Start one from the
   island, or several on the same task, each in [a copy of the
   project](docs/using.md#starting-an-agent-and-asking-an-ai) of its own, now or at 3 am. When one says it is done, the
   island says [whether that holds](docs/using.md#what-came-of-a-turn): your tests, the files that really changed, and a
   way back for each. From there it is a press each to the commit, the pull request and its checks.
3. **Its mascot keeps you company, and helps with the rest of the day.** Chat with it, drop a file on it (a bill, a
   PDF, a photo), show it your screen or, on Windows and macOS, talk with it. Notes, timers and sums it does by
   itself; for the rest it asks your own ChatGPT, Claude Code or Codex, or uses an API key of yours.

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
[macOS](docs/install.md#macos) and [Linux](docs/install.md#linux). Agents on a
server or in a container [connect over your own SSH and Docker](docs/using.md#agents-on-other-machines-and-in-containers);
one inside WSL isn't covered.

> [!IMPORTANT]
> **On Linux, HIGH and CRITICAL requests are approved in the terminal**, because Nobi can't tell your click from
> one that a program fakes there. [What else is different](docs/install.md#whats-different-on-linux)

## Agents

Thirty-three agents show their sessions on the island. Sixteen can be answered there, with eleven more the island asks
about what Nobi stops, and six ask in their own window.

| Agent | Shown on the island | Answered from the island |
| --- | --- | --- |
| **Claude Code** | Sessions, prompts and tool activity | Permission requests, questions and plans, with the full risk review |
| **Codex** | Sessions, prompts and tool calls | The permission requests its hooks support |
| **Cursor** (its agent is now called Grok Build) | Sessions and prompts | Shell and MCP requests |
| **Qwen Code**, **Copilot CLI**, **OpenCode**, **Kilo Code**, **MiMo Code**, **ZCode**, **CodeBuddy Code**, **Oh My Pi**, **DeepSeek Harness**, **Deep Agents Code**, **Qoder**, **Kiro**, **Devin CLI** | Sessions, prompts and tool calls | Permission requests |
| **Pi**, **Kimi Code**, **Mistral Vibe**, **Command Code**, **Goose**, **Hermes**, **Factory Droid**, **Crush**, **Junie**, **Trae**, **Amp** | Sessions, prompts and tool calls | What Nobi stops before it runs |
| **Gemini CLI**, **Grok Build CLI**, **MiniMax Code**, **Cline**, **Auggie**, **Antigravity** | Sessions, prompts and tool calls | Nothing: each asks in its own window |

All of them but Cursor also read what you write to them on the island, most of them while they work, and can be
stopped there. Most were tried with the real program; Qoder, Kiro, Devin CLI, Factory Droid, Auggie, Crush, Junie, Trae,
Antigravity and Amp are done by their makers' documents. The guide says [what to expect of
each](docs/install.md#other-agents-optional), and how [any other tool](docs/install.md#any-other-tool) can
show its sessions.

## Mascots

There are thirty-six, from the owl and a Kangal dog to a robot, a honey bee and a hot-air balloon, all of them figures in the
round that move by their own weight. They show what your agent is doing and how risky a request is, on the island or [on your desktop](docs/using.md#the-mascot-on-your-desktop).
Say `how are you` or `tell me a joke` and the one you chose [answers in its own
way](docs/using.md#chatting-with-it), at once, offline and without an account. If you like, whoever answers your
questions lends it [a mind of its own](docs/using.md#a-mind-of-its-own): it decides what it is about, remembers what you tell
it, has a wish for the day and keeps a diary.

The one on your desktop is an assistant, too. It brings you the result of a long run in a sealed letter, knocks on the window
an agent waits in, carries your day in a satchel, holds the door open to a meeting, tells you when port 3000 opens, and wishes
you luck on the Friday you mentioned. Set it down on an error, and it asks what you want to know about that.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/mascots-day.webp"><img src="docs/media/en/mascots.webp" width="760" alt="Thirty-six mascots in the round, in six rows, each caught in a mood of its own: among them the hawk, the Kangal dog and the evil eye bead alarmed, the octopus juggling three little helpers, the fox behind a magnifier, the Van cat in headphones, the robot with a laptop, a glass of tea on its saucer, a paper boat in its puddle, a goldfish in a bowl and a phoenix"></picture>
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
> Nobi's hooks live in the agents' own settings files. Take them out before you delete Nobi's data: once the small
> program they call is gone from there, Claude Code reports a hook error on every step, and Cursor blocks every shell
> and MCP command. With the app alone gone, that program keeps still, and Cursor asks you before each command.

| System | What to do |
| --- | --- |
| **Windows** | **Settings → Apps → Installed apps → Nobi → Uninstall**. The uninstaller takes the hooks out too. |
| **macOS** | Run `/Applications/Nobi.app/Contents/MacOS/nobi --remove-hooks` in Terminal, quit Nobi from the menu bar and move it from Applications to the Bin. |
| **Linux** | Quit Nobi from the tray, then `sudo apt remove nobi`, which takes your hooks out too. Before you delete an AppImage, run it once with `--remove-hooks`. |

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
