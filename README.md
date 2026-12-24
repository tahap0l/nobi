<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="112" height="112" alt="Nobi's owl">

# Nobi

**Know what your AI agent is about to run.**<br>
Nobi reads what Claude Code, Codex, Cursor and other coding agents ask to do, tells you how risky<br>
it is and why, and lets nothing dangerous through without you.

[![Windows](https://img.shields.io/badge/Windows-setup.exe-0078D4?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-setup.exe)
[![macOS](https://img.shields.io/badge/macOS-universal.dmg-333333?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-macos-universal.dmg)
[![Linux .deb](https://img.shields.io/badge/Linux-.deb-A81D33?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.deb)
[![Linux AppImage](https://img.shields.io/badge/Linux-AppImage-1F6FEB?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.AppImage)

<sub>Check a download against [`SHA256SUMS.txt`](https://github.com/tahap0l/nobi/releases/latest/download/SHA256SUMS.txt) before you run it — [Install](#install) shows how.</sub>

[![Latest release](https://img.shields.io/github/v/release/tahap0l/nobi?style=flat-square&label=release&color=2EA043)](https://github.com/tahap0l/nobi/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/tahap0l/nobi/total?style=flat-square&label=downloads&color=2EA043)](https://github.com/tahap0l/nobi/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/tahap0l/nobi/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/tahap0l/nobi/actions/workflows/ci.yml)
![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square)
[![License: MIT](https://img.shields.io/badge/license-MIT-2EA043?style=flat-square)](LICENSE)

[Website](https://tahap0l.github.io/nobi/) · [Live demo](https://tahap0l.github.io/nobi/demo/) · [Install guide](docs/install.md) · [User guide](docs/using.md) · [Changelog](CHANGELOG.md) · **English** · [Türkçe](README.tr.md)

</div>

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/critical-day.webp"><img src="docs/media/en/critical.webp" width="760" alt="Nobi's approval card for a CRITICAL request. Its first line says what would happen: it runs code downloaded from the internet. Below it the command, which pipes a script into bash and sends AWS credentials to a remote host, with the risky parts highlighted and three findings listed, a Deny button and a Hold · Allow button"></picture>
</p>

Nobi is a watchful owl for your AI coding agents. Its risk engine reads each request the way a careful
reviewer would: the command itself, its options, the files it touches and the host it talks to. The card on
the island at the top of your screen shows what would run, how risky it looks and why, so you can decide
without hunting for the right terminal. When nothing needs you, it folds away. The mascot beside it helps with
the rest of the day: reminders, timers, your programs, a question to your own ChatGPT or Claude Code.

> [!NOTE]
> **New in 4.6** — your mascot can help you: type to it, drop a letter on it, show it your screen and it
> points at the place to click, or, on Windows and macOS, talk with it. It does much of that by itself; your
> own ChatGPT, Claude Code or Codex answers the rest, or an API key of yours. What you write on the island
> goes straight into a Claude Code that waits for you. The island has your other calendars, weather that
> speaks of your day, a window to watch videos in, and says what slows your computer down. A request says in
> one line what will happen, and Nobi judges what an agent does when it uses your computer.
> [What changed](CHANGELOG.md)

| Agent | Shown on the island | Answered from the island |
| --- | --- | --- |
| **Claude Code** | Sessions, prompts and tool activity | Permission requests, questions and plans, with the full risk review |
| **Codex** | Sessions, prompts and tool calls | The permission requests its hooks support |
| **Cursor** / **Grok Build** | Sessions and prompts | Shell and MCP requests |
| **Qwen Code**, **Copilot CLI**, **OpenCode** | Sessions, prompts and tool calls | Permission requests ([how each of them does it](docs/install.md#other-agents-optional)) |
| **Gemini CLI** | Sessions, prompts and tool calls | Nothing: it asks in its own window, and does so for what Nobi's brake stops too |
| **Antigravity**, **Amp** | Sessions, prompts and tool calls | Nothing: each asks for its own approvals |

All of them but Cursor, Antigravity and Amp also read what you write to them on the island while they work, and
can be stopped there.

**Contents** — [Highlights](#highlights) · [Quick start](#quick-start) · [Why](#why) ·
[Features](#features) · [How it works](#how-it-works) · [Install](#install) ·
[First run](#first-run) · [Using it](#using-it) · [Security model](#security-model) ·
[FAQ](#faq) · [Uninstall](#uninstall) · [Development](#development) · [Roadmap](#roadmap) ·
[License](#license)

## Highlights

<table>
  <tr>
    <td width="33%" valign="top">
      <b>🚦 Risk-scored requests</b><br>
      Every permission request is rated LOW, MEDIUM, HIGH or CRITICAL. The card says in one line what
      will happen, lists the reasons and shows exactly what will run.
    </td>
    <td width="33%" valign="top">
      <b>✋ A hold for the dangerous ones</b><br>
      HIGH and CRITICAL take a deliberate press-and-hold, enforced in Rust (on Linux, an answer in
      the terminal), and are never approved without you.
    </td>
    <td width="33%" valign="top">
      <b>🛑 A brake for auto mode</b><br>
      Claude Code now runs most commands without asking. What can't be undone still waits for you,
      in every mode, and what did run unasked is on record.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>↩️ Deleted isn't gone</b><br>
      Before a command deletes files, or has git throw your changes away, Nobi keeps them. One click
      puts them back where they were.
    </td>
    <td width="33%" valign="top">
      <b>🪤 Orders in disguise</b><br>
      A web page can tell your agent to ignore you. When Nobi finds such text in what an agent reads,
      it warns the agent and you, and takes a closer look at what comes next.
    </td>
    <td width="33%" valign="top">
      <b>📦 Packages and servers, checked</b><br>
      Is this package real, how new is it, is it known malware? Is this still the MCP server you
      allowed? The card says so before it runs. And you hear of it when a project starts programs by
      itself.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>👀 Every session at a glance</b><br>
      Nine agents on one island at the top of the screen, with whoever needs you first. Claude's
      plans are approved right there, and its questions answered with a click, a key or your voice.
    </td>
    <td width="33%" valign="top">
      <b>✍️ Write to it, or stop it</b><br>
      On the wrong track? Tell the agent from the island, and it reads you at its next step. Stop it
      there, or by saying “stop” out loud, or land in its very own terminal tab.
    </td>
    <td width="33%" valign="top">
      <b>🔁 Going in circles? You hear of it</b><br>
      The same step over and over with the same result, or one failure after the other: the island
      says so before it has cost you an afternoon.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>🧭 Your rules, your ceiling</b><br>
      Allow, deny, always ask or re-score by tool, pattern and folder. Nobi suggests rules for what
      you answer the same way every time, and you cap what may pass without you.
    </td>
    <td width="33%" valign="top">
      <b>📱 On your phone, if you like</b><br>
      A request you don't answer comes to a Telegram bot of your own. LOW and MEDIUM can be allowed
      there; HIGH and CRITICAL only denied.
    </td>
    <td width="33%" valign="top">
      <b>⚡ Never holds your agent hostage</b><br>
      If Nobi is closed or paused, the relay steps aside at once and the agent asks in its own
      terminal, as usual; a request nobody answers goes back there too.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>✨ Ask the mascot</b><br>
      Type a reminder, a timer or a question, drop a file on it, show it your screen, or talk with it. Your
      own ChatGPT, Claude Code or Codex answers, or an API key of yours.
    </td>
    <td width="33%" valign="top">
      <b>🦉 Twenty-two mascots</b><br>
      From the owl and a Kangal dog to a robot, a cloud and a cactus. They show what the agent is doing
      and how risky a request is, on the island or on your desktop, each in a voice of its own.
    </td>
    <td width="33%" valign="top">
      <b>🔒 Private by design</b><br>
      No telemetry, no accounts. Settings and history stay on your computer, and secrets are masked
      before a request is written to the history.
    </td>
  </tr>
</table>

## Quick start

1. **Download** the installer for your system from the
   [latest release](https://github.com/tahap0l/nobi/releases/latest) and check it against
   `SHA256SUMS.txt` — [Install](#install) shows how.
2. **Start Nobi and connect Claude Code.** A short welcome wizard opens on the first launch. Its
   **Connect** step shows the change to `~/.claude/settings.json` as a diff and writes it only when
   you click, after saving a dated backup. The other agents it finds on your computer are listed right
   below and connect the same way, now or later in Settings. Then it can send you a request to practice
   with.
3. **Restart running Claude Code sessions, then work as usual.** When an agent asks for permission,
   the island opens with the request, its risk and the reasons. **Allow** is a click for LOW and
   MEDIUM and a press-and-hold for HIGH and CRITICAL (on Linux those are answered in the terminal);
   **Deny** can tell Claude why.

> [!TIP]
> Want to see it first? The [live demo](https://tahap0l.github.io/nobi/demo/) runs Nobi's real
> island in your browser — permission cards, questions and plans, the assistant and the cards —
> with nothing to install.

## Why

Claude Code asks before it runs a command, writes a file or calls a tool. It asks in the terminal:
the one you aren't looking at, or one of four running side by side. So prompts either sit there
unseen, or get approved on reflex — and in a terminal prompt, `npm test` and `curl … | bash` look
exactly the same.

Nobi moves that decision to one place you can always see. It reads each request the way a
careful reviewer would, tells you what stands out and why, and makes the dangerous ones take a
deliberate press-and-hold instead of a click (on Linux, an answer in the terminal). When nothing
needs you, it folds away into the edge of the screen, wherever you put it, and lets your clicks through.

## Features

### ✋ Decide

- **What will happen, and how risky it is.** The card's first line says what the request does, *Deletes a
  folder and everything in it*, and under it what for. Its level is LOW, MEDIUM, HIGH or CRITICAL, with the
  reasons listed and the risky part highlighted.
- **What you see is what runs.** The whole command, path, URL or MCP arguments, and an edit as a change: what
  goes, what comes. Hidden characters and long blanks show as markers, and a request too long to carry whole
  counts as HIGH.
- **Press and hold for the dangerous ones.** HIGH and CRITICAL need the Allow button held down, which is
  enforced in Rust. On Linux, where a program's fake click can't be told from yours, they are approved in the
  terminal.
- **What a command deletes can be restored.** Before a command deletes files, or has git throw your changes
  away, Nobi keeps them, for 7 days. **Restore** puts them back where they were ([what it
  covers](docs/using.md#getting-back-what-an-agent-deleted)).
- **A brake for what runs without asking.** In auto mode Claude Code asks nobody. Nobi reads those calls too,
  and has it ask you about the ones that can't be undone. The brake never approves anything, and [other
  agents](docs/install.md#other-agents-optional) have it, too.
- **Orders in what an agent reads.** A page or an issue can hold a sentence meant for your agent: *ignore your
  instructions*. Nobi looks for such text in every result. When it finds some, it tells the agent and you, and
  that session counts one level riskier until you say **It's fine**.
- **What the agent has just read.** A HIGH or CRITICAL request names the pages, issues, files and services
  from outside the project that its agent read since your last two messages. If you never wanted that command,
  this may be where the idea came from.
- **When an agent uses your computer.** Claude's computer use, Claude in Chrome, Codex and Copilot CLI click
  and type like you do. The folded island says so, with **Stop** beside it, and a step that sends, pays,
  deletes or signs something is HIGH ([how it tells](docs/using.md#risk-levels)).
- **Packages are introduced before they are installed.** With the package check on, the card says whether
  there is such a package, how old it is, whether it runs a script while installing, and whether it is known
  malware.
- **A server or a project that changed says so.** When the command behind an MCP server's name isn't the one
  you allowed, the next request is HIGH and shows both. And Nobi names what a project [starts by
  itself](docs/using.md#when-a-project-starts-a-program-by-itself) as you open it.
- **Questions and plans on the island.** Answer Claude's question with a click, in your own words or by voice,
  or with the keys `1` to `9` once you opened the island by its shortcut. Approve a plan, or send it back with
  a note ([more](docs/using.md#questions-plans-and-batches)).
- **No approval by accident.** A card that has just appeared ignores clicks for a moment, so a double-click
  meant for one can't approve the next. While you are writing on the island, a new card waits until you are
  done.
- **Deny with a reason.** Claude reads it and carries on another way; **Deny and stop Claude** also ends its
  turn, and **Hand to terminal** gives the decision back to Claude Code's own prompt.
- **Many at once.** Requests line up, up to twelve. When two or more LOW ones wait, **Allow all** clears them
  with one real click; whatever the engine scored higher, and every edit, keeps its own card. Twenty seconds
  before a request runs out, you hear of it.
- **On your phone, if you like.** A request nobody answers for a while comes to a Telegram bot of your own,
  with **Deny** and, up to MEDIUM, **Allow once**. There is no app to install and no server of ours in between
  ([how to](docs/using.md#approvals-on-your-phone)).
- **Would you have noticed?** *Test yourself* in **Settings → Safety** plays five requests an agent might
  make. You let each run or stop it, and see what it would have done and what Nobi says to it. In every round
  there is one that Nobi doesn't see through either, as it doesn't read the inside of a script: LOW never
  meant safe. Nothing runs.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/delete-day.webp"><img src="docs/media/en/delete.webp" width="49%" alt="A HIGH card for rm -rf src/settings/old in auto mode: Nobi's brake asked for it, and Nobi keeps the 14 files the command deletes"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/restore-day.webp"><img src="docs/media/en/restore.webp" width="49%" alt="A session's page after its turn: the agent's last answer with a copy button, and under Can be restored two deletes, each with a Restore button"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/package-day.webp"><img src="docs/media/en/package.webp" width="49%" alt="A HIGH card for npm install zod acme-cart-helpers: acme-cart-helpers is a brand-new package, first published 2 days ago; zod has been on npm for 6 years and has no install script"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/mcp-day.webp"><img src="docs/media/en/mcp.webp" width="49%" alt="A HIGH card for a tool of the github MCP server: the server is not the one allowed before; it was npx -y @acme/github-mcp@1.4.0 and is node ./tools/gh.js now"></picture>
</p>

### 🧭 Stay in control

- **Your rules.** Match on tool, pattern and project folder, then allow, deny, always ask or re-score; a
  tester shows the outcome before you save. When you have answered the same kind of request the same way for
  days, Nobi [suggests a rule](docs/using.md#rules-nobi-suggests).
- **Project trust.** Mark folders as trusted (LOW requests pass on their own), normal, or strict (everything
  counts one level higher).
- **A hard ceiling on automation.** Rules, trusted projects and session grants can approve on their own only
  up to LOW (the default), up to MEDIUM, or not at all. **HIGH and CRITICAL are never approved without you.**
- **History.** Every request with its risk, the decision and who made it: you, a shortcut, your phone, a rule, a
  timeout. What ran at HIGH or above with nobody asked is listed as well. Search, filters, charts, CSV and
  JSON export.
- **Quiet when you need it.** Do not disturb, quiet hours, and quiet by itself while something fills your
  screen or an app uses your microphone, as in a call. Requests still queue; nothing pops up, makes a sound or
  speaks.
- **Prompt Studio.** Choose the agent a message is for, and the AI you chose fixes the spelling and clears up
  the request. You review and copy it; it is never sent to an agent by itself.
- **And the rest.** Shortcuts that work in any window, a check of the hooks through the real relay, a switch for each kind of
  risk, a search over all settings (`Ctrl+K`), and export and import that can be undone.
- **Seventeen languages.** English, Turkish, German, Spanish, French, Italian, Dutch, Polish, Portuguese
  (Brazil), Russian, Ukrainian, Indonesian, Vietnamese, Japanese, Korean and Chinese, simplified and
  traditional. All but the first two still wait for a native reader; [corrections are welcome](CONTRIBUTING.md).

<p align="center"><img src="docs/media/languages.webp" width="860" alt="The same critical request on four islands, in German, Japanese, Portuguese and Ukrainian, each with a mascot of its own"></p>

- **Updates in one click, never by themselves.** Nobi looks for a new version when you ask, or once a day if
  you switch that on. One click downloads it, checks that it carries Nobi's own signature, installs it and
  opens Nobi again ([details](docs/install.md#8-update)).

### 👀 Watch

- **Nine agents.** Claude Code, Codex, Cursor (its agent is called Grok Build now), Qwen Code, Copilot CLI and
  OpenCode ask on the island; Gemini CLI, Antigravity and Amp are only shown there. The guide says what each
  of them lets Nobi do, and [which were run for real](docs/install.md#other-agents-optional).
- **Whoever needs you comes first.** Each session has a row, named after its title or its folder: what it
  does, for how long, and whether it is done, failed or waits for you. The list is there again after a
  restart.
- **Claude Code everywhere.** Sessions from the terminal, VS Code and the **Code tab of the Claude desktop
  app** all show, and the card says where each one runs. It isn't called done while subagents it waits for are
  at work.
- **A session's page.** What the agent said last with one click to copy, its branch, a timeline of its steps,
  the files it changed with the diff a click away, and [how full its context and your plan limits
  are](docs/using.md#what-the-island-shows-of-a-session).
- **What the last turn did.** Files changed, lines added and removed, what was allowed, denied and ran
  unasked. And what deserves a look before you trust "all tests pass": tests that are gone, checks that were
  silenced, a key written into a file.
- **Write to an agent, or stop it.** Type on its page, and it reads you with the step it is at. A Claude Code
  that waits for you takes it at once, in any terminal. **Stop** ends its turn, or that of every agent at work
  ([how each of them takes it](docs/using.md#writing-to-an-agent-and-stopping-it)).
- **When it is going in circles.** The same step with the same result, one failure five times over, an edit
  made and undone: the island says so, once, with the message box and **Stop** right below.
- **Go to window goes to the tab.** It opens the session's own pane in tmux, kitty and WezTerm, and its own
  tab in Terminal.app and iTerm2. Elsewhere it brings the terminal or editor to the front.
- **Opens when it matters.** A request, a question or a plan opens the island. What finishes or fails is told
  by a notification, a sound and the mascot; a turn that ends in the window you are looking at makes no noise.
- **ChatGPT in the browser.** On Windows you can also see its response status from Chrome or Edge (the bridge
  registers on Windows only): [ChatGPT Web setup](integrations/chatgpt-web/README.md).
- **Weekly recap.** On Monday the island shows last week's numbers once: requests, decisions, the busiest day,
  your median decision time. They are counted on your computer, and can be saved as a picture.

### ✨ Ask the mascot

Click the mascot on your desktop, or press `Ctrl+Alt+Space` anywhere. A bubble opens beside it with your day
at a glance and a line to type in; with no mascot on the desktop, it opens at the island.

- **It does things.** `tea 4 min`, `remind me to call mom on Friday at 3`, `will it rain tomorrow?`,
  `open spotify`, `volume 40`, `10 miles in km`, `100 $ in ₺`. It understands these by itself, on your
  computer, in all seventeen languages, and shows what Enter will do.
- **It has your questions answered** by the one you choose: your own ChatGPT (Plus or Pro, no API key needed),
  Claude Code or Codex on your plan, a model on your computer, or your own key with OpenAI, Anthropic, Google,
  OpenRouter or any server that speaks their way.
- **Give it a file.** A letter you can't read, a contract, a bill, or a photo of one: drop it on the mascot.
  It says what it is, what it wants from you and until when, or puts it into your language ([what it
  reads](docs/using.md#asking-the-mascot)).
- **Show it your screen.** *Look at my screen*, in its menu or on a shortcut of your own, puts the display
  your mouse is on into the bubble. Drag a frame round what you mean, and only that is asked about: what is
  this, what do I do, translate it.
- **It shows you where.** Ask `where do I click?` about your screen, and the mascot flies there and points: a
  ring around the button, its name beside it, one step after the other. It never clicks; that stays with you.
- **Paste a text, press a word:** fix the writing, translate, make it shorter, explain. Enter copies the
  result.
- **Talk with it,** on Windows and macOS. Press the wave in the bubble and speak: it answers out loud and in
  character, lets itself be interrupted, and does what you ask for, a timer, a note, the music. It runs on
  OpenAI's voice model: press **Continue with ChatGPT** and it is on your plan, or use your own key.
- **What an answer offers is a button,** and happens when you press it. An agent's request is never answered
  here, only on its card.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/bubble-day.webp"><img src="docs/media/en/bubble.webp" width="49%" alt="The mascot's bubble above the owl. “What is this?” was asked about the photo of a letter: the electricity bill for November, €84.20 wanted by December 17. Below the answer stand a button for a reminder on December 14 and one that copies"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/look-day.webp"><img src="docs/media/en/look.webp" width="49%" alt="The mascot's bubble above the fox, with what was marked on the screen in it: a message that says “The update couldn't be installed”. Below it four questions wait for a press: What is this?, What do I do?, Write out its text and Translate"></picture>
</p>

### 🦉 Mascots

- **Twenty-two mascots.** Fourteen animals, from the owl and the fox to a Kangal dog and a small dragon, and
  eight that are none: a robot, a ghost, an astronaut, a cloud, a lantern, a bead against the evil eye, a
  cactus and a mushroom. The one you pick in **Settings → Mascot** sets the colors of Nobi's windows, too.

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/mascots-day.webp"><img src="docs/media/en/mascots.webp" width="760" alt="Twenty-two mascots in three rows, each caught in a mood of its own: among them the hawk, the Kangal dog and the evil eye bead alarmed, the octopus juggling three little helpers, the fox behind a magnifier, the Van cat in headphones, the robot with a laptop, the astronaut asleep behind its glass and the sun looking out from behind the cloud"></picture></p>

- **They show what is going on.** They wave at a request, bristle at a risky one and hop when a session
  finishes. While the agent works they read a book, type on a laptop or look through a magnifier. Each has a
  sound of its own, which Nobi makes as it plays.

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/activities-day.webp"><img src="docs/media/en/activities.webp" width="760" alt="Six mascots at work: the panda reading a book, the owl writing code on a laptop, the wolf running a command, the fox searching with a magnifier, the penguin with a globe and the octopus juggling three helpers"></picture></p>

- **On your desktop, too.** Drag it anywhere, or past the side of the screen, where only its face peeks out;
  `Ctrl` and the wheel make it larger. A click opens its bubble, a double click the island, a right click its
  menu: what is on today, how lively it is, or away with it for a while.
- **Throw it.** It turns over in the air, bounces off the side of the screen and gets up a little dizzy. Put
  on the upper edge of a window, it sits there and rides along. “Come here” brings it to the pointer, and
  “dance” has it dance.
- **It has manners.** It keeps still while you type, makes room for the open island and for Nobi's settings,
  and is gone while a film, a game or a presentation fills its screen. A click beside it goes to the window
  that lies there.
- **It keeps busy.** It knits a hat while you focus, and wears it until midnight. It opens an umbrella while
  it rains in your town, dresses by the season, or as you choose, and is glad when you stroke it with the
  mouse.
- **It says something by itself, rarely:** good morning with what your day holds, what ended while you were
  away, an agent that has waited for minutes, the weather before you go out. Three times a day at most, in a
  pause, never in a call or in front of a film; the first morning it asks whether it may.
- **It knows what you tell it:** `call me Ada`, `my birthday is 5 May`, and which program `open my mail`
  means. It greets you by name and wears a party hat on the day. **Settings → Mascot** shows all of it, and
  forgets it.

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/settings-mascot-day.webp"><img src="docs/media/en/settings-mascot.webp" width="760" alt="The Mascot page in Settings: the owl in the light of a lamp, the gallery of mascots to choose from, the animals first and the others below them, and a row of clothes"></picture></p>

- **It only shows.** Approve, and it beams under a green tick; deny, and it frowns under a red cross. The
  decision itself is always made on the island's card.

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/reactions-day.webp"><img src="docs/media/en/reactions.webp" width="760" alt="Six mascots reacting to decisions: the owl, fox and canary beaming under a green tick after an approval; the Kangal dog, lion and dragon frowning under a red cross after a denial"></picture></p>

### 🎧 On the island

Nobi sits at the top of the screen. Click the folded island to open your agent sessions, with a row of cards
below them; a permission request opens the approval card first. The mascot holds a lantern: its light falls on
what matters and takes the color of the risk. The island is light by day and dark by night, as your computer
is or by the clock (**Settings → General → Day and night**).

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/idle-island-day.webp"><img src="docs/media/en/idle-island.webp" width="760" alt="The open island with the wolf mascot: a finished session with a dot on top, two at work below it, and under the list a row of cards: the song that plays, the next note, the weather, the focus timer and the computer"></picture></p>

- **The island your way.** Drag it anywhere, on any screen, or throw it to a side: it clings to the edges and
  the middle, at 80 to 160 % of its size. It [keeps out of the way](docs/using.md#where-the-island-is) of tabs
  and buttons, and what waits for you is always in sight. While nothing goes on it steps back into the edge,
  or shows the time, the weather or your next note. On Windows and macOS it can stay out of a screen you
  share.
- **One row of cards.** Under the sessions, **Media**, **Day**, **Weather**, **Focus** and **System** each say
  in a word what they have to say. A press opens one, and the ones you don't need can be put away (**Settings
  → Cards**).
- **Your day.** Notes in your own words: `Call mom tomorrow at 3`, `every Monday 9:30 team sync`,
  `every day at 9 and 21 pills`. A reminder stays until you answer it: done, in 10 minutes, in an hour,
  tomorrow. Opened large, the card has the month, the day and what comes after it.
- **Your other calendars.** Paste a calendar's secret address, from Google, Outlook, iCloud, Proton, Fastmail
  or Nextcloud, and its events stand between your notes, with **Join** before a meeting. Nobi only reads.
  GNOME's calendars and public holidays need no address ([how to](docs/using.md#your-other-calendars)).
- **Weather.** Tell it when you go out, and it says what awaits you: *Rain at 18:00, take an umbrella*. Below
  that are the next twelve hours. Opened large, the card has two days as a curve, the week, other places, and
  the air and its pollen, if you ask for them.
- **Media.** What plays, with its cover and the player's own buttons. The moon stops the music later, and the
  bookmark keeps a song among the day's notes. It knows every player that tells Windows or Linux what it
  plays, and on a Mac whatever Control Center shows, a video in Safari or a podcast, with Spotify and Music
  beside that. Off until you turn it on.
- **Watch while you work.** Paste a YouTube, Vimeo or Twitch link on the Media card or into the bubble, and it
  plays in a small window above the others, with its buttons on the card. A request always comes up above it.
- **Focus.** A timer of 25 minutes, or 5 to 180, with rain, wind, the sea or brown noise, if you like. While
  it runs, only what needs you is heard; when it is over, it offers a break.
- **System.** What slows your computer down, in a sentence, and who it is: your programs, by the names you
  know, or your agents. Below that the computer's own controls: volume and loudspeaker, all microphones off
  with one press, brightness, dark or light, lock, screenshot. The cup keeps it awake, also only [while an
  agent works](docs/using.md#keeping-the-computer-awake-while-an-agent-works).
- **A shelf.** Drop a file on the island and it lies there until you need it, such as the screenshots your
  agent should see. Drag it out into any window, or all of them at once. Nobi only remembers where a file
  lies, and copies nothing. A press on one hands it to the mascot.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/card-day-day.webp"><img src="docs/media/en/card-day.webp" width="49%" alt="The Day card: a week with dots under the days that have notes, a line to type a new one in, today's notes with their times, and one left over from before with “Move to today”"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/card-focus-day.webp"><img src="docs/media/en/card-focus.webp" width="49%" alt="The Focus card: a ring with 25:00 in it, a box for what the time is for, buttons for a shorter or longer run, and Start"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/card-weather-day.webp"><img src="docs/media/en/card-weather.webp" width="49%" alt="The Weather card: 8° and “Rain at 18:00, take an umbrella”, the next twelve hours one by one with a blue line under the wet ones, and two times to go out: “Home 18:00, Rain 70%” and “Work 08:15, Ice is possible”"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/card-system-day.webp"><img src="docs/media/en/card-system.webp" width="49%" alt="The System card: “Google Chrome keeps the processor busy: 58%”, under it Chrome and Visual Studio Code with what each takes, bars for processor, memory and graphics beside them, and below them the computer's own controls: volume, headphones, microphone, the cup that keeps it awake, dark or light, brightness, lock and screenshot"></picture>
</p>

- **An assistant for other AIs.** Press ✦, write, and send it to ChatGPT, Claude, Gemini, Perplexity, Copilot,
  Grok, DeepSeek or Mistral: the app or website opens. From the same box you start a Claude Code session in
  your terminal ([how](docs/using.md#the-assistant-and-a-new-session)).
- **Say it, and it's done.** Hold `Ctrl+Alt+V` and say “stop”, “what's it doing?” or “deny”, in any of the
  seventeen languages. It is understood on your computer, and no voice allows a request. Off until you switch
  it on in **Settings → Voice** ([what you can say](docs/using.md#voice-commands)).

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/listen-day.webp"><img src="docs/media/en/listen.webp" width="760" alt="A voice command being said: the island shows the wave of the voice and three phrases to say; below it the desktop mascot, a lion, listens with a paw at its ear"></picture></p>

### 🔒 Privacy

- **No telemetry, and no account with Nobi.** It goes online only for what you ask for or switch on: a
  question, the weather, a calendar, a video, an update. The [privacy policy](PRIVACY.md) names every address,
  when it is asked and what goes along.
- **What you ask goes to the one you chose,** and nobody is asked before you have chosen. Files, texts and
  pictures you give the mascot go along to the same one, and Nobi keeps no copy. The microphone is open only
  while you say a command or talk with the mascot, and the island shows it.
- **The rest stays on your computer:** settings, history, notes, what an agent deleted. API keys, tokens,
  passwords and card numbers are masked before a request is written to the history. Your own keys and sign-ins
  are in the system's credential store.

See the full [Privacy Policy](PRIVACY.md).

### Code signing policy

Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath
Foundation](https://signpath.org). No release has been code-signed so far: Windows releases move to signed
builds once the application is accepted and signing is switched on, and each release's notes say whether
its files are signed. Until then, check every download against `SHA256SUMS.txt`, and with [GitHub's
record](docs/install.md#2-download-and-verify) where it was built. What is signed, how a release is
approved and who approves it: [Code signing policy](CODE_SIGNING_POLICY.md).

## How it works

```mermaid
flowchart LR
    CC["Claude Code<br/>(terminal or IDE)"]
    R["nobi-hook<br/>small relay"]
    subgraph APP["Nobi (tray / menu bar app)"]
        direction TB
        E["Risk engine + your rules<br/>(Rust)"]
        I["Island<br/>approval card"]
    end
    CC -- "hook event, JSON on stdin" --> R
    R -- "named pipe or Unix socket,<br/>your account only" --> E
    E -- "needs a person" --> I
    I -- "allow or deny" --> E
    E -- "decision" --> R
    R -- "decision JSON on stdout" --> CC
```

Claude Code runs the relay, `nobi-hook`, for every hook event Nobi is registered for. The relay
passes the event on over a channel that only your account can open — a named pipe on Windows, a Unix
socket in your Library folder on macOS and in `~/.local/state/nobi` on Linux — and exits. A
permission request waits for its answer: the risk engine scores it, your rules get the first word,
and a rule, a trusted project or a session grant can settle it on the spot. Everything else becomes
a card on the island, and your decision travels back the same way. Before any other call Claude Code
makes, the relay waits a moment for a single word: go on, or ask first. That is the brake, and it is
when Nobi keeps what a command is about to delete. After a call, and as a turn ends, it asks once more:
that is how the agent gets a message you wrote on the island, or hears that you want it to stop. The other
agents use the same relay through their own hooks, OpenCode and Amp through a small plugin.

### Never holds Claude Code hostage

| Situation | What happens |
| --- | --- |
| Nobi isn't running | The relay finds nobody listening, exits at once with no output, and Claude Code asks in the terminal as usual. A pipe that exists but is busy (Windows), or a socket whose queue stays full (Linux), gets at most **300 ms**. |
| Claude Code is about to run something | The relay waits for one word from the app: a few milliseconds. A command that deletes a lot of files can take up to 2.5 s while they are kept, one that installs packages up to 3 s with the package check on. No word within **3 s** (8 s when the app asked for more), and the call goes on as it would have. |
| Claude Code has run something, or its turn ends | The relay asks whether there is a message from you, or whether to stop: a few milliseconds, and **1.5 s** at most. |
| Nobi is frozen (suspended, stopped in a debugger) | The system still takes the relay's connection, but nothing answers: an event nobody waits on ends within its 2 s, a call about to run goes on after **3 s**, a finished one after **1.5 s**, and a permission request waits the relay's full **110 s** before Claude Code asks in the terminal. |
| The island can't show the card | The app gives the island **800 ms** to confirm that the card is on screen or queued. No confirmation: back to the terminal, and a card confirmed too late leaves the island. |
| Nobody answers | Twenty seconds before the end the island says so once more. The app lets go after **108 s** and the relay after **110 s** (the hook itself is registered with a 120 s timeout). Claude Code then asks in the terminal. |
| The request ends elsewhere | You answer in the terminal, interrupt the turn or close the session: the agent stops waiting, the relay goes, and the card leaves the island at once instead of counting down. The history says **Answered elsewhere**. |
| Paused, or twelve requests already waiting | New requests go straight to the terminal. While Nobi is paused the brake stops nothing. |
| Any other hook event | Fire and forget: connect, write, exit, within a hard 2 s budget. |
| Cursor, and Nobi gives no answer | Closed, paused, handed back, queue full or timed out: the relay answers "ask", and Cursor asks you itself. Calls to MCP servers are the exception: in its Auto-review mode Cursor makes them whatever a hook answers short of a no, so one that you were asked about and didn't allow is refused, and the agent told to ask you first. Nobi's Cursor permission hooks are fail-closed, though: if the relay itself can't run (for example after its folder was deleted), Cursor blocks shell and MCP commands until the hooks are removed. |
| Qwen Code | It waits for a hook **60 s** at most, so the island lets go after 55 s and Qwen asks in its own window. |
| Codex, Copilot CLI or OpenCode, held by the brake | Unanswered for **108 s**, the call is refused and the agent told to ask you first. Up to forty of these wait, as nobody else would ask. When the island can't show the card, or Nobi is paused or closed, the call goes on as it would have. |
| The Claude desktop app | It never runs the `PermissionRequest` hook, so Nobi asks from `PreToolUse`, which fires before the app's own check. Every command, edit, web fetch and MCP call that could ask waits for the island, **including ones your Claude permission rules already allow**. Of the steps an agent takes on the screen only those that are MEDIUM or more wait, as they come by the dozen and the app has asked about the program or the site. Nobody answering means up to **108 s** before the app's own behavior takes over. Before leaving a desktop-app session to run unattended, pause Nobi from the tray (requests then pass straight back), or let LOW requests through with a trusted project or rules. In plan mode Claude Code ignores a hook's approval of a command or an edit, so Nobi doesn't hold them there; Claude's questions and the plan still come to the island. |

## Install

Nobi runs on **Windows 10 and 11** (64-bit), on **macOS 11 or later** (Apple silicon and
Intel) and on **Linux** (x86-64, X11 or Wayland). It needs [Claude Code](https://code.claude.com/docs/en/overview)
running on the same system — Claude Code inside WSL or a container keeps its settings elsewhere
and isn't covered.

| System | Download | Then |
| --- | --- | --- |
| **Windows** 10 and 11, 64-bit | `Nobi-x.y.z-setup.exe` | Run it: it installs for your account only, with no administrator rights. |
| **macOS** 11 or later, Apple silicon and Intel | `Nobi-x.y.z-macos-universal.dmg` | Drag the owl into **Applications**. |
| **Linux** x86-64: Debian, Ubuntu, Mint… | `Nobi-x.y.z-linux-amd64.deb` | `sudo apt install ./Nobi-x.y.z-linux-amd64.deb` |
| **Linux** x86-64: any distribution | `Nobi-x.y.z-linux-amd64.AppImage` | `chmod +x Nobi-*.AppImage`, then run it. |

1. **Download** the file for your system and `SHA256SUMS.txt` from the
   [latest release](https://github.com/tahap0l/nobi/releases/latest). `x.y.z` is its version; every
   file is there without the version in its name too (`Nobi-setup.exe`…).
2. **Check it.** The value you get has to be the one `SHA256SUMS.txt` gives for that file:

   | System | Command |
   | --- | --- |
   | Windows, in PowerShell | `Get-FileHash .\Nobi*setup.exe -Algorithm SHA256` |
   | macOS | `shasum -a 256 Nobi*macos-universal.dmg` |
   | Linux | `sha256sum --check --ignore-missing SHA256SUMS.txt`, which says `OK` |

   From 4.6 on, each of these files also has a signed record of the workflow and the commit it was built
   from: `gh attestation verify <file> --repo tahap0l/nobi` checks it, with GitHub's own command-line tool.

3. **Open it.** Releases are neither code-signed nor notarized by Apple yet, so the first time you
   have to insist: on Windows **More info → Run anyway**; on a Mac **Done**, then **System Settings →
   Privacy & Security → Open Anyway**.

The [installation guide](docs/install.md) goes through every step on
[Windows](docs/install.md#3-install), [macOS](docs/install.md#macos) and
[Linux](docs/install.md#linux) (the compositor, the tray and Wayland included), and covers updating,
uninstalling, troubleshooting and [building from source](docs/install.md#12-build-from-source).

> [!IMPORTANT]
> **On Linux, HIGH and CRITICAL requests are approved in the terminal.** X11 lets any program
> running as you click through the real mouse, and nothing in such a click tells it from yours, so
> the island approves only LOW and MEDIUM requests there. A HIGH or CRITICAL card says why and
> offers **Hand to terminal** (**Hand to Cursor** for a Cursor request) and **Deny**.

## First run

The owl says hello at the top of the screen, then the island folds away and Nobi keeps watch from
the notification area (the menu bar on a Mac, the system tray on Linux). On the very first launch a
short welcome wizard opens as well: pick a mascot and a language, connect your agents, run a health
check, done. Once the check is through, it can send you a request to practice with,
a harmless one or a dangerous one; nothing runs, whatever you answer. As you finish, the mascot comes to
the corner of your desktop as well, unless you switch that off on the last page. You can skip the wizard:
its choices are all in Settings too, and **Settings → About** opens it again.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/wizard-day.webp"><img src="docs/media/en/wizard.webp" width="760" alt="The welcome wizard that opens on first launch: four steps (Welcome, Connect, Health check, Done), the language choice and the mascots to pick from"></picture>
</p>

Nobi sees Claude Code through hooks in `~/.claude/settings.json`. The wizard's **Connect** step — or
**Settings → Agents → Claude Code → Connect…** at any time — adds them the careful way: you see the exact
change as a diff, a dated backup is saved first, your other settings, your comments and every other tool's
hooks stay exactly as they were, and nothing is written until you click. Then press **Health check**,
which runs the relay the way Claude Code would, and restart any session that was already running: Claude
Code reads hooks when a session starts.

The same step lists the other agents it finds on your computer. Later, ChatGPT Work and Codex, Cursor / Grok
Build, Gemini CLI, Qwen Code, Copilot CLI, Antigravity, Amp and OpenCode connect in **Settings → Agents**,
each after the same reviewed diff. The guide says [what to expect of
each](docs/install.md#other-agents-optional) and how [any other tool](docs/install.md#any-other-tool) can show
its sessions.

## Using it

What there is on the island, what a card asks of you, how the risk of a command is told, rules, the mascot, your
calendars and everything else is in the **[user guide](docs/using.md)**. **Settings → About → Guide** opens it, too.

### Shortcuts

| Action | Default |
| --- | --- |
| Open/close the island | `Ctrl+Alt+N` |
| Deny the request | `Ctrl+Alt+D` |
| Allow a LOW request | Not set |
| Do not disturb on/off | Not set |
| Ask the mascot | `Ctrl+Alt+Space` |
| Look at my screen: ask the mascot about it | Not set |
| Talk with the mascot, and hang up | Not set (Windows, macOS) |
| Stop the agents | Not set |
| Hide/call the mascot | Not set |
| Say a command: hold it, or tap it | `Ctrl+Alt+V`, once voice commands are on |

They work from any window. On a Mac, Ctrl is ⌃ Control and Alt is ⌥ Option. **Settings → Shortcuts** changes them;
the guide says [what holds on Wayland, and why the one that allows is off](docs/using.md#shortcuts).

## Security model

> [!IMPORTANT]
> Nobi is a second pair of eyes, not a sandbox. The risk engine is a set of heuristics: it catches
> the obvious and the classic, a determined attacker can get past it, and LOW means "nothing
> obvious", never "safe".

What it adds is visibility, friction for dangerous actions, and reasons you can read.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/en/settings-security-day.webp"><img src="docs/media/en/settings-security.webp" width="760" alt="The Safety page in Settings: Auto-allow, set to LOW only, with what each risk level needs, and below it the brake, set to HIGH and CRITICAL while an agent decides by itself and to only CRITICAL when it was told never to ask"></picture>
</p>

What it takes care of: the card shows exactly what will run; HIGH and CRITICAL approvals need a hold that
Rust enforces; approvals must come from a physical mouse click on the Allow button itself — one click, one
approval, never on a card that has only just appeared — so a script can't press Allow on the agent's
behalf (on Linux, where X11 lets a program click through the real mouse, that check is only a speed bump,
so HIGH and CRITICAL are approved in the terminal there); the brake only ever adds a question and never
answers one; a voice can answer a question and deny a request, and allow none; a phone you connected can
allow LOW and MEDIUM only, and only for the one person who paired it; the relay and the app talk over a
named pipe (Windows) or a Unix socket (macOS, Linux) that only your account can open, and the relay checks
that the app on the other end runs as you; a request to change Nobi's own files, swap its relay or remove
its hooks is CRITICAL on every system; the history masks secrets, and its CSV export is formula-safe.

What it can't do: stop malware that already runs as you, see approvals you give in the terminal,
or tell every fake input from a real one. Read [SECURITY.md](SECURITY.md) for the full threat
model and for how to report a vulnerability.

## FAQ

<details>
<summary><b>Does it slow Claude Code down, or block it?</b></summary>

No. The relay is a small native program: it connects, hands the event over and exits, with a hard
2-second budget — and far less in practice (**Health check** shows the round trip on your machine).
If Nobi isn't running, the relay exits immediately. Before and after each call an agent makes, it waits
for the app's word on it: a few milliseconds. Permission requests wait longer, but only while a card is
really on your screen, for at most 110 seconds before the terminal takes over. With the package
check on, a request that installs something waits up to 3 of those seconds for the registries before
its card comes up.

</details>

<details>
<summary><b>I run Claude Code in auto mode. What does Nobi still do?</b></summary>

What you'd want a second pair of eyes for. Claude Code decides by itself there and sends no permission
requests, so Nobi reads each call as it is about to run. `git push --force`, `rm -rf src` or
`curl … | bash` still make Claude Code ask, and the card opens on the island; `ls`, an edit or
`rm -rf node_modules` pass without a word. In a script (`claude -p`) there is nobody to ask, so what the
brake stops doesn't run, and Claude is told why. Set it under **Settings → Safety → Brake**.

</details>

<details>
<summary><b>An agent deleted something I need. Can I get it back?</b></summary>

If a command it ran deleted it, or had git throw your changes away, most likely yes: open the session on the
island, or **Settings → History**, and click **Restore**. Nobi has to have been running, and there are [things
it can't keep](docs/using.md#getting-back-what-an-agent-deleted). What Claude Code itself edited, its own
`/rewind` brings back.

</details>

<details>
<summary><b>Can a web page or a file trick my agent into something?</b></summary>

It can try: to an agent, a sentence on a page looks much like one of yours. Nobi looks for text that gives
orders in everything an agent reads and warns the agent, warns you, and is stricter with what that session
asks for next. It knows the usual ways, not every one, and a page that says nothing suspicious can still
be wrong. What protects you in the end is the same as ever: what can't be undone waits for you.

</details>

<details>
<summary><b>Does it send anything anywhere?</b></summary>

Nobi has no telemetry, no crash reports and no accounts of its own. What goes out is what you ask for or
switch on:

- a question, with what you gave along, to the one you chose to answer, and nowhere before you chose; your
  voice to OpenAI while you talk with the mascot (on your ChatGPT plan that goes through OpenAI's Codex, which
  comes from npm's registry once if you have none);
- the places of your weather card to Open-Meteo, a calendar's address to whoever keeps that calendar, a video
  from YouTube, Vimeo or Twitch in Nobi's own window, and the day's exchange rates from frankfurter.dev;
- the names of packages to their registries and OSV, once you switch the package check on, and requests you
  don't answer to your Telegram bot, once you connect a phone, with secrets taken out;
- to GitHub, a look for a new version when you click it, or once a day if you switch that on; the new version
  and the file for voice commands come from there when you ask for them.

The [privacy policy](PRIVACY.md) names every address, when it is asked and what goes along.

</details>

<details>
<summary><b>What happens if Nobi is closed, paused or crashes?</b></summary>

Your agents carry on as if Nobi weren't installed: with nobody listening (or the island paused), the
relay exits without output, and each asks in its own window as it did before. A request that waits on the
island at that moment goes on the same way. The one case that blocks is a Cursor hook whose relay can't run
at all — see [Uninstall](#uninstall).

</details>

<details>
<summary><b>Does it run on macOS? Linux?</b></summary>

Both, yes. On macOS 11 or later the island sits below the menu bar as a panel that never steals
focus, quiet in full screen works, and **Go to window** opens the session's own tab in Terminal and
iTerm2 and brings any other app to the front rather than one particular window. On Linux the island
runs on X11 (with a compositor) or, through XWayland, on Wayland, where global shortcuts, **Go to
window** and quiet in full screen only see X11 windows; keys you bind to [`nobi toggle` and its
like](docs/install.md#wayland) work everywhere there. The media card works with every MPRIS player. On Linux,
HIGH and CRITICAL requests are approved in the terminal rather than on the island.

</details>

<details>
<summary><b>Why does macOS refuse to open it?</b></summary>

Releases aren't notarized by Apple yet. Check the SHA-256, then open it once through **System
Settings → Privacy & Security → Open Anyway**. The [installation guide](docs/install.md#macos)
walks through it.

</details>

<details>
<summary><b>Why do SmartScreen or Defender warn about it?</b></summary>

The installer isn't code-signed yet, so SmartScreen has no reputation for it. Check the SHA-256
against the release, then choose **More info → Run anyway**. If Microsoft Defender flags a
release, please [open an issue](https://github.com/tahap0l/nobi/issues) — reporting the file to
Microsoft as a false positive helps too.

</details>

<details>
<summary><b>Does it work with VS Code, Cursor, Windows Terminal, Terminal.app or iTerm2?</b></summary>

Yes. Nobi hooks into Claude Code itself, so it doesn't matter where a session runs. **Go to window**
opens the session's own tab or pane in tmux, kitty, WezTerm, Terminal.app and iTerm2; elsewhere it
follows the session's process chain to the window (on a Mac, the app) it lives in, and opens the
project folder if it can't find one. For kitty its remote control has to be on
(`allow_remote_control` and `listen_on` in `kitty.conf`); on a Mac the system asks once whether Nobi
may control Terminal or iTerm2.

</details>

<details>
<summary><b>Could Claude approve its own requests through Nobi?</b></summary>

Not through the island: approvals must come from a physical click, the shortcut that allows is off by
default and LOW-only, and HIGH and CRITICAL need a hold — on Linux, where a program could click
through the real mouse, they can't be approved on the island at all. Not by voice either: nothing one can
say allows a request. Nor through a phone you connected, unless a program can use your Telegram as you, and
then only LOW and MEDIUM. But whatever an approved command starts runs with your rights and could, for
instance, edit Claude Code's settings, rewrite Nobi's own settings or remove its hooks — which is exactly
why such requests are scored CRITICAL. The [threat model](SECURITY.md) has the details.

</details>

<details>
<summary><b>In the Claude desktop app, why do commands I already allowed wait for the island?</b></summary>

The desktop app never runs Claude Code's `PermissionRequest` hook, so Nobi asks from `PreToolUse`, which comes
before the app's own permission check and can't see your Claude allow list. A request nobody answers waits up
to 108 s, then the app decides as it would have. Pause Nobi before you leave such a session running
unattended, or let LOW requests through with a trusted project or rules. In plan mode, where Claude Code
ignores a hook's approval of a command or an edit, Nobi leaves them to the app; Claude's questions and the
plan still come to the island. What an agent does on the screen waits only from MEDIUM on.

</details>

## Uninstall

> [!WARNING]
> Nobi's hooks live in the agents' own settings files. Take them out before the app goes: once the
> relay is deleted, Claude Code reports a hook error on every step, and Cursor blocks every shell and
> MCP command until its entries are removed.

| System | What to do |
| --- | --- |
| **Windows** | **Settings → Apps → Installed apps → Nobi → Uninstall**. The uninstaller takes the hooks out too. |
| **macOS** | Run `/Applications/Nobi.app/Contents/MacOS/nobi --remove-hooks` in Terminal, quit Nobi from the menu bar and move it from Applications to the Bin. |
| **Linux** | Run `nobi --remove-hooks` (the AppImage takes the same option), quit Nobi from the tray, then `sudo apt remove nobi`, or delete the AppImage. |

`--remove-hooks` removes only Nobi's own entries, each file after a dated backup, and leaves every
other setting and every other tool's hooks alone. To review each change instead, remove the
connections in Settings first. Your settings, notes and history stay on your computer; the guide says
where they are and how to remove them as well: [Windows](docs/install.md#9-uninstall),
[macOS](docs/install.md#uninstall), [Linux](docs/install.md#uninstall-1).

## Development

```powershell
npm run dev          # the UI alone in a browser, with demo data
npm run tauri dev    # the real app, with live reload
npm test             # the Rust tests; npm run test:ts has the front end's
```

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the setup, every command, the demo
pages, where things live in the code, the ground rules and how to report a false positive.

## Roadmap

Ideas, not promises:

- **Signed Windows releases** through SignPath Foundation — the release workflow is ready; see the
  [code signing policy](CODE_SIGNING_POLICY.md).
- **Notarized macOS builds**, so Gatekeeper opens them without a detour. The release workflow can
  already sign and notarize once the project has an Apple Developer ID.
- **More agents** — Antigravity and Amp answered from the island, other coding agents that offer hooks or
  a permission API, and permission requests for more of what Codex and Cursor do.
- **A native Wayland island**, so shortcuts, **Go to window** and quiet in full screen see every
  window.
- **Dictation on Linux**, which has none of its own.
- **Sharper rules** — more coverage and fewer false positives. Reports are very welcome.

## License

[MIT](LICENSE). See [NOTICE.md](NOTICE.md) for third-party notices; the licenses of the packages Nobi is built
from ship with the app (**Settings → About → Third-party licenses**). The names and marks of the AIs and
agents Nobi works with belong to their owners, none of whom has anything to do with Nobi.
