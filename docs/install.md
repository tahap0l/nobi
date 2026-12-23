# Installing Nobi

**English** · [Türkçe](kurulum.md) · [Back to the README](../README.md) · [Using Nobi](using.md)

This guide walks through every step, from downloading Nobi to connecting it to Claude Code,
updating and uninstalling. A troubleshooting section is at the end.

> [!NOTE]
> **On a Mac or on Linux?** Sections 1–3 and 8–10 describe Windows. Read [macOS](#macos) or
> [Linux](#linux) for those steps — the rest is the same everywhere.

## Contents

1. [Requirements](#1-requirements)
2. [Download and verify](#2-download-and-verify)
3. [Install](#3-install)
4. [First run and the setup wizard](#4-first-run-and-the-setup-wizard)
5. [Connect Claude Code](#5-connect-claude-code) and [other agents](#other-agents-optional)
6. [Try it](#6-try-it)
7. [Suggested first settings](#7-suggested-first-settings), then [auto mode](#claude-code-in-auto-mode), [what
   an agent deleted](#getting-back-what-an-agent-deleted), [your phone](#approvals-on-your-phone), [asking the
   mascot](#asking-the-mascot), [talking with it](#talking-with-the-mascot), [voice
   commands](#voice-commands), [the cards](#the-cards-under-the-sessions) and [your
   calendars](#your-other-calendars)

8. [Update](#8-update)
9. [Uninstall](#9-uninstall)
10. [Where things live](#10-where-things-live)
11. [Troubleshooting](#11-troubleshooting)
12. [Build from source](#12-build-from-source)
13. [macOS](#macos)
14. [Linux](#linux)

## 1. Requirements

| | |
| --- | --- |
| Operating system | Windows 10 or 11, 64-bit — or macOS 11 or later, see [macOS](#macos) — or Linux, see [Linux](#linux) |
| Claude Code | Claude Code running on Windows itself (terminal, VS Code, Cursor, the Claude desktop app…). Claude Code inside WSL keeps its settings elsewhere and isn't covered. The [other agents](#other-agents-optional) are optional. |
| WebView2 | Part of Windows 11 and current Windows 10; the installer fetches it if it's missing. |
| Rights | **No** administrator rights needed; Nobi installs for your account only. |

## 2. Download and verify

1. From the [latest release](https://github.com/tahap0l/nobi/releases/latest), download:
   - `Nobi-x.y.z-setup.exe` — the installer (`x.y.z` is the version; the release has the same
     file as `Nobi-setup.exe` too)
   - `SHA256SUMS.txt` — the fingerprints of every file in the release
2. Check that your download is the published file. Open PowerShell in the download folder and run:

   ```powershell
   Get-FileHash .\Nobi*setup.exe -Algorithm SHA256
   Get-Content .\SHA256SUMS.txt
   ```

   The long value must be **identical** to the one listed for that file (case doesn't matter). If
   it differs, don't run the file — download it again.
3. If you want to know where it was built, too, ask GitHub's own command-line tool, `gh`:

   ```powershell
   gh attestation verify .\Nobi-x.y.z-setup.exe --repo tahap0l/nobi
   ```

   From 4.6 on, every installer has a signed record in a public log that names the workflow and the
   commit it was built from. The checksums lie on the same page as the files, so they only say that the
   download is whole; this says where it comes from. It works the same for the `.dmg`, the `.deb` and the
   AppImage.

Releases aren't code-signed yet (see the [code signing policy](../CODE_SIGNING_POLICY.md)), so these
checks are what tells you the file is the one that was published.

## 3. Install

1. Double-click `Nobi-x.y.z-setup.exe`.
2. **"Windows protected your PC"?** Releases aren't code-signed yet, so SmartScreen doesn't know the
   file. Once you've checked the fingerprint, choose **More info → Run anyway**.
3. Installation takes a few seconds and goes into `%LOCALAPPDATA%\Nobi`. It shows up in the Start
   menu as **Nobi**. The installer speaks your Windows's language where Nobi does, and English
   everywhere else.

> [!TIP]
> Silent install: `.\Nobi-x.y.z-setup.exe /S` (with your version in place of `x.y.z`).

## 4. First run and the setup wizard

Start Nobi from the Start menu. An owl appears at the top centre of the screen and says hello,
then the island folds away and Nobi keeps watch from the notification area next to the clock.

On the first launch a four-step **setup wizard** opens:

| Step | What you do |
| --- | --- |
| 1. Welcome | Pick a mascot and the language: Automatic (follows Windows) or one of seventeen. |
| 2. Connect | Connect Claude Code (details below) and the other agents Nobi finds on this computer. |
| 3. Health check | See the connection work end to end. Then have Nobi send you a request to practise with, a harmless one or a dangerous one: it comes to the island as an agent's would, and nothing runs, whatever you answer. |
| 4. Done | A few tips. Two switches say whether the mascot stays on your desktop as well, where it comes to a corner as you finish, and whether Nobi tells you about new versions. |

Every step has **Skip for now**; what you choose in it is also in **Settings**. To open the wizard again:
**Settings → About → Setup wizard**.

## 5. Connect Claude Code

Nobi sees Claude Code through **hooks**, added to `~/.claude/settings.json`
(`C:\Users\<you>\.claude\settings.json`) — or to `settings.json` in the folder `CLAUDE_CONFIG_DIR` names, if
you keep Claude Code's settings there. Nobi follows that variable only when it holds an absolute path and Nobi
itself sees it: an app started from the Start menu doesn't see a variable set only in a terminal's profile, so
set it for your Windows account (**Edit environment variables for your account**). **Settings → Agents** shows
the file Nobi uses, under **Details** on Claude Code's card.

1. Start from the wizard's **Connect** step, or **Settings → Agents → Claude Code → Connect…**.
2. Nobi shows the change to the file as a **diff**: added lines in green. Your other settings, your
   comments and other tools' hooks stay as they are. (Only where a comment stands inside an entry Nobi has to
   change, Nobi says so and writes nothing.) The diff is worked out on the file's own text, so if the
   write would reformat anything else, you see that too. While the preview is open, nothing else on
   the page can change what will be written. A hook whose program is Nobi's relay counts as
   Nobi's: give a command of your own a hook entry of its own, which updates and removal keep,
   rather than adding it after the relay's. Nobi's status line keeps your `padding` and any other
   key you set on it, and speaks Nobi's language ("bağlam %23" in Turkish, "ctx 23%" in English).
3. Look it over and click **Approve and connect**. A dated backup is saved next to the file first
   (`settings.json.bak-YYYYMMDD-HHMMSS`; none when there is no file yet). Exactly the previewed
   change is written; if the file changed after the preview, Nobi refuses and offers a fresh
   preview.
4. Press **Settings → Agents → Claude Code → Health check**. Every line should be ✓:
   - the hooks are in `settings.json`, `PermissionRequest` and `PreToolUse` among them,
   - the relay (`nobi-hook.exe`) is in place,
   - a ping gets through the pipe (a few milliseconds),
   - the physical click guard is ready.
5. **Restart any Claude Code session that was already open.** Claude Code reads hooks when a
   session starts.

`PreToolUse` matters more than it looks: it carries the questions and plans the island answers, and
in the Claude desktop app — which never runs `PermissionRequest` — every approval. It is also where the
[brake](#claude-code-in-auto-mode) stops what can't be undone, and where Nobi keeps the files a command
is about to delete. Leave it on.

**Context use, cost and your plan's limits** come with one more entry, off until you switch on **Show your
plan's limits and context use on the island** on Claude Code's card: Claude Code's status line. If you have a
line of your own, it stays what your terminal shows; Nobi stands in front of it and only reads along, and
taking Nobi out leaves it as it was. On Windows that can't be done: there Nobi leaves your line alone and
shows no limits.

### Other agents (optional)

Each shows its sessions, prompts and tool calls on the island. How far Nobi reaches beyond that depends on
what the agent lets a hook do:

| Agent | Its permission requests | What the [brake](#claude-code-in-auto-mode) can do | [Messages and Stop](#writing-to-an-agent-and-stopping-it) | Tried with |
| --- | --- | --- | --- | --- |
| Claude Code | On the island | Claude Code asks | Yes | 2.1.357 |
| Codex | On the island | The island asks, where Codex was told never to | Yes; it ends its turn itself | 0.180.0 |
| Cursor / Grok Build | Shell and MCP, on the island | — | On the clipboard; no Stop | Not yet |
| Qwen Code | On the island, for 55 seconds | The island asks | Yes | 0.31.0 |
| Copilot CLI | On the island after a session's first one | The island asks | Yes; it ends its turn itself | 1.0.129 |
| OpenCode | On the island and in its own window | The island asks | Yes | 1.0.224, 1.2.27, 1.19.6 and a preview of 2 |
| Gemini CLI | In its own window | Gemini asks, in its own window | Yes | 0.74.1 |
| Antigravity, Amp | In their own window | — | On the clipboard; no Stop | Not yet |

They were tried on Linux. There the island may not approve HIGH and CRITICAL, so for those Qwen Code and
OpenCode 2 ask in their own window, and Codex, Copilot CLI and OpenCode 1 decide by themselves; a rule that
denies holds everywhere.

- **Codex and ChatGPT Work:** **Settings → Agents → Codex → Connect…** writes Nobi's hooks into Codex's
  `hooks.json` (in `$CODEX_HOME`, or `~/.codex`) after the same kind of reviewed diff. Then review and trust
  the hooks in the ChatGPT desktop app under **Settings → Hooks** (if the list is empty, add a local project
  in the Codex view and refresh it), or with `/hooks` in the Codex CLI. Send a message in a new local chat and
  run **Health check** to see it arrive. If the card says later that the entries are out of date, as it does
  when you come from a version before 4.6, choose **Update connection…** and trust the changed hooks again:
  Codex doesn't run a changed hook before that. Work Cloud doesn't run local hooks. What is left of Codex's
  plan shows on the island by itself.
- **Cursor / Grok Build:** Cursor's agent is called Grok Build now. **Settings → Agents → Cursor / Grok Build
  → Connect…** writes `~/.cursor/hooks.json`, as Cursor's documentation has it; the app itself hasn't been
  tried with it. When Nobi gives no answer for a shell request — it is closed or paused, you handed the
  request back, or it timed out — Cursor asks you itself. A call to an MCP server that you were asked about
  and didn't allow is refused instead, and the agent told to ask you first: in its Auto-review mode Cursor
  would make it without another question. Nobi registers its Cursor permission hooks *fail-closed*: if the
  relay itself can't run, Cursor blocks the command. Remove the connection before you remove Nobi (see
  [Uninstall](#9-uninstall)).
- **Gemini CLI:** **Settings → Agents → Gemini CLI → Connect…** adds a hook named `nobi` to Gemini CLI's
  own `settings.json` (in `~/.gemini`, or in the `.gemini` folder inside `$GEMINI_CLI_HOME`) after
  the same kind of reviewed diff, and leaves every other setting and your comments as they are. Gemini
  CLI reads its hooks when it starts, and `/hooks` lists them. Its hooks take no answer to a request, so
  you answer in Gemini's own window; the island says when one waits there, and the history records it as
  left to Gemini. What the brake stops, Gemini asks about as well, even in a mode that never asks
  (`--yolo`).
- **Qwen Code:** connects the same way, through its own `settings.json` (in `~/.qwen`, or in the
  folder `QWEN_HOME` names when it is set to an absolute path). Its requests come to the card. Qwen waits
  a minute for a hook and no longer, so after 55 seconds the card goes and Qwen asks in its own window. If
  hooks are switched off in Qwen Code (its `disableAllHooks` setting), nothing reaches the island.
- **Copilot CLI:** from the same page; Nobi writes a file of its own, `~/.copilot/hooks/nobi.json`. Copilot
  doesn't say in advance which calls it would ask about, so you answer a session's first question in its
  own window. From then on Nobi knows that it asks, and its file changes and everything from MEDIUM up come
  to the card first; without your answer there, Copilot asks in its window. LOW commands it always asks
  about there.
- **OpenCode:** Nobi writes a small plugin, `opencode/plugins/nobi.js` under `$XDG_CONFIG_HOME` or
  `~/.config`, the same for OpenCode 1 and 2; restart OpenCode after connecting it or updating the
  connection. What it asks shows in both places, and the first answer counts. As it comes, OpenCode asks
  about next to nothing, so the brake is what brings its HIGH and CRITICAL calls to you.
- **Antigravity and Amp:** only shown. Nobi writes an entry named `nobi` in Antigravity's
  `~/.gemini/config/hooks.json`, and a plugin for Amp, `amp/plugins/nobi.ts` under `$XDG_CONFIG_HOME` or
  `~/.config`. These two follow each tool's documentation and have not been run against a live install yet, so
  an event may be missing or named differently. They report no end of a session; like any quiet session, their
  rows leave the island after the time set in **Settings → Island → Take idle sessions off the list** (45
  minutes unless you change it).

When the brake held a call and you don't answer within 108 seconds, Codex, Copilot CLI and OpenCode are
refused it and told to ask you first: they would have made the call without a word. With Nobi closed or
paused nothing is held.

### Any other tool

A tool that can run a command on its events can show its sessions too: put `--agent <name>` before
the event name and pass the event's JSON on stdin, or nothing. The name is lowercase letters, digits
or dashes, up to 24 characters; `claude`, `codex`, `cursor`, `chatgpt` and Nobi's own names are taken.
Event names are Claude Code's (`SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`,
`PermissionRequest`, `Notification`, `Stop`, `SessionEnd`), and an event without a `session_id` counts
as one session per folder. Such a tool is only shown: the relay never waits for it, its permission
requests get no card and no answer (the island says it asks in its own window), and each one goes in
the history as "left to the agent". To try it from a terminal:

```bash
echo '{"cwd":"/tmp/demo","prompt":"hello"}' | nobi-hook --agent my-tool UserPromptSubmit
```

**Settings → Agents → Any other tool** shows the whole command, with the relay's path on your computer.

## 6. Try it

1. Start a new Claude Code session. The island briefly says the session started; move the mouse to
   the top centre of the screen and click the island to see it as a row.
2. Ask Claude for something that needs permission, such as running a command you haven't allowed
   before.
3. The island opens with an **approval card**: what would happen in one line and what for, the whole
   command, its risk level and the reasons.
4. Click **Allow** as usual. For HIGH and CRITICAL requests, keep the button pressed until the bar
   fills (on Linux those are approved in the terminal instead: see [Linux](#linux)). A card that
   has only just appeared ignores clicks for a moment, so a stray double-click can't approve it.

You can also type a command into **Settings → Safety → Try the risk engine** to see how it's scored,
without running anything.

For a message to any AI agent, open **Settings → Prompt Studio**, choose the target and review a draft. [The
AI you chose](#asking-the-mascot) improves it. The rewritten message is shown for review and copied only when
you ask. Paste it into the target app yourself; Nobi does not read or send messages in other apps
automatically.

## 7. Suggested first settings

| Setting | Where | Suggestion |
| --- | --- | --- |
| Start with Windows | Settings → General | On — while Nobi is closed, questions fall back to the terminal. |
| Brake | Settings → Safety | **HIGH and CRITICAL** while Claude Code decides by itself, **Only CRITICAL** when you told it never to ask (both the default). See [Claude Code in auto mode](#claude-code-in-auto-mode). |
| Auto-allow | Settings → Safety | **LOW only** (the default). HIGH and CRITICAL are never approved automatically anyway. |
| Only a real click counts | Settings → Safety, *The “Allow” button* | On (the default). Using a touchscreen, a laptop touchpad or an accessibility tool? See [troubleshooting](#approval-refused-not-a-physical-click). |
| Rules | Settings → Rules | Start from the templates: allow `npm test`, block force push, stop it reading `.env` files. |
| Package check | Settings → Safety | Off until you switch it on, as it asks npm, PyPI, crates.io and OSV about a package by name. Worth it if your agents install things: the card then says how new a package is, whether it runs a script and whether it is known malware. |
| Approvals on your phone | Settings → Safety | Off until you connect one. For when you leave the computer while an agent works; [how to](#approvals-on-your-phone). |
| Deleted files | Settings → History | **7 days** (the default). What agents' commands delete can be put back for that long; [what it covers](#getting-back-what-an-agent-deleted). |
| Who answers you | Settings → AI | Your own ChatGPT, Claude Code, Codex, a model with Ollama, or an API key of your own; the bubble asks you with your first question, too. [How to](#asking-the-mascot). |
| Voice commands | Settings → Voice | Off until you switch them on. Say “stop” or “what's it doing?” instead of reaching for the mouse; [how to](#voice-commands). |
| Shortcuts | Settings → Shortcuts | Ctrl+Alt+N opens the island, Ctrl+Alt+D denies the request on the card. |
| Your plan's limits and context use | Settings → Agents | Off until you switch it on. Shows how full a session's context is and how much of your plan is left, by way of Claude Code's status line; a line of your own stays ([more](#5-connect-claude-code)). |
| Do not disturb | The button in the island's header, or the tray menu; for an hour or until the morning in Settings → Notifications | During a presentation or a game. Full screen goes quiet by itself. |

Looking for one of them? The field over the pages (`Ctrl+K`, `⌘K` on a Mac) finds a setting by the words
people use for it, `dark mode`, `pomodoro` or `telegram`, in English or Turkish whatever the window speaks,
and with or without accents.

**Settings → About** exports your settings to a file and imports them again, on this computer or
another. An import takes only Nobi's own settings (an exported file carries
`"nobiSettings": 1`) and refuses any other JSON, Claude Code's `settings.json` included. What the
file doesn't speak of stays as it is. When it would switch a protection off, let more through than now or
take away a rule of yours that denies or asks, Nobi names each of these first, and you import it as it is
or without them. An import and **Reset to defaults** both keep the settings they replace
as `settings.bak-<date>.json` next to the file, and **Undo** brings those back; a reset leaves your hooks
alone and doesn't bring the setup wizard back.

### Claude Code in auto mode

In auto mode Claude Code decides by itself what it runs, and asks nobody. The same goes for a command on
its allow list, and for everything once you switch its permission prompts off (`bypassPermissions`,
`--dangerously-skip-permissions`). Nobi reads those calls all the same, just before they run, and its
brake has Claude Code ask you about the ones that can't be undone.

- **Which ones:** from HIGH up while Claude Code decides by itself, and CRITICAL when you told it never to
  ask. **Settings → Safety → Brake** sets both: **HIGH and CRITICAL**, **Only CRITICAL** or
  **Off**. Deleting installed packages, caches, temporary files or a build folder that git ignores isn't
  asked about.
- **What you see:** the ordinary card. In a mode where Claude Code would never have asked, it says that the
  brake did. Without your answer the question waits in the terminal, as always.
- **In a script** (`claude -p`) there is nobody to ask: what the brake stops doesn't run, and Claude is
  told why. The history lists it.
- **It asks about something you are fine with?** Add a rule that re-scores that very command, under
  **Settings → Rules**. The other way round, a rule that denies or always asks holds in every mode,
  whatever the brake is set to.
- **It doesn't ask at all?** Nobi has to be running and not paused, and the events `PreToolUse` and
  `PermissionRequest` have to be on in **Settings → Agents → Claude Code → Details**; the card *Brake* says so
  when one is missing.

What did run without anybody being asked is counted on the session's page. A HIGH or CRITICAL one is
marked on the timeline and listed in **Settings → History**.

### Getting back what an agent deleted

Before a command deletes files, or has git throw your changes away (`git reset --hard`,
`git checkout -- .`, `git restore .`, `git clean`), Nobi keeps them. To put them back, click **Restore**:

- on the session's page: click its row on the island, the list is under **Can be restored**;
- or in **Settings → History**, the first card, which has them from every session.

Everything goes back where it was. If another file has come to its place since, that one is left alone,
and yours stays on the list; **Put a copy beside it** brings it back under a name of its own
(`app (old copy).ts`). What git threw away comes back as changes in your files, not staged.

- **How long:** 7 days; 1, 30 or **Off** if you choose so. All of it takes 1 GB at most, and when that is
  full the oldest go first.
- **Whose:** every command of Claude Code, Codex, Qwen Code, Gemini CLI, Copilot CLI and OpenCode, and those
  of Cursor that Nobi is asked about. Nobi has to be running; paused is fine.
- **Not kept:** what is installed or built again (`node_modules`) and what lies in a temporary folder; what a
  script deletes on its own; a file the command names through a variable or another command's output; what
  goes on another computer (`ssh`); a dropped stash, a deleted branch, another repository inside the one
  `git clean` runs in; more than 50,000 files or 512 MB at once; and what is shredded, as that is meant to
  leave nothing. When a command deletes something that Nobi can't keep or can't follow, the card says so,
  also when it is only a part.
- **A secret deleted for good reason?** It stays in Nobi's folder as well, where only your account can open
  it. **Delete for good**, beside it on the list, removes that one, and **Empty…** all of them.

### Writing to an agent, and stopping it

Click a session's row on the island: under what the agent said last is a box for a message, and **Stop** is
at the top of the page.

- **While it works,** the agent gets your message with the result of the step it is at, or as its turn would
  have ended, and goes on with it. Until then it waits under the box, where one click takes it back. Two can
  wait at a time, of 4,000 characters at most.
- **When its turn is over,** Nobi types the message into Claude Code's own prompt, if that session runs in
  tmux, or in kitty with its remote control on, and if the prompt is empty: a draft of yours there is left
  alone. Codex gets it by a command of its own, `codex queue`, whatever terminal it is in, if your version has
  that. Anywhere else the message goes on the clipboard and the session's window comes to the front, for you
  to paste.
- **Stop** lets the step the agent is at finish, and ends its turn there. Claude Code in tmux or kitty
  stops at once, in the middle of a command too, as when you press Esc. The red button at the top of the
  island stops every agent that is working, after a second click within three seconds; **Settings →
  Shortcuts** has a shortcut for that, not set until you choose one, and the tray menu **Stop every
  agent**. A stopped agent waits for your next message. Codex and Copilot CLI can only be told to stop,
  and are refused every further step until they do.
- **Cursor, Antigravity, Amp** and tools of your own don't listen while they work: there a message always goes on
  the clipboard, and there is no **Stop**.

Now and then the island says that an agent **may be going in circles**: the same one to three steps four
times over with the same results, one thing that failed five times, six failures in a row, or the same edit
for the third time. That is counted from what it does, on your computer, and stops nothing. **OK** takes the
note away.

### What the island shows of a session

**In the list,** the sessions that wait for you stand on top, also when an agent asks in its own terminal. One
that is done and that you haven't looked at has a dot, and one that rests takes a single line. A row is named
after the session's title, the one you gave it with `/rename` or else the one Claude Code made for it, or
after the folder it started in. Answer Claude Code in its terminal, press Esc there or close it, and the
island knows. While it edits a file, the folded island shows the file's name and the lines added and removed
(**Settings → Island** switches that off).

**A click on the row** opens the session's page:

- **What the agent said last,** and a line on its last turn: files changed, lines added and removed, files
  deleted, tools used, requests allowed, denied and decided automatically, what ran unasked, and how long it
  took. These are counts, never a file name or a command. Like the answer they are kept in memory, and are
  gone when Nobi closes. A turn that failed says why, and **Try again** tells the agent to.
- **Look at this first** names what is worth a look: tests that are gone or switched off, checks that were
  silenced, new packages, a changed workflow, a key written into a file, a file more than a hundred lines
  shorter, work left unfinished. Nobi tells it from the diffs it has seen, and knows nothing of what a command
  changed.
- **How full things are.** With the [status line](#5-connect-claude-code) switched on: the session's context
  and cost, and your 5-hour and weekly plan limits. Codex's limits come by themselves. The island's header
  names whichever window is nearer its cap, the folded island shows it from 80 % on, and a word comes at 80 %
  and at 95 %. The last numbers outlive a restart of Nobi until they reset.

**On the card of a risky request** stands what the agent has *just read*: the pages, issues, files of other
folders and connected services since your last two messages. It is a fact and no finding: it raises no level,
and where the line is missing, that proves nothing. It needs an agent that reports its tools: Claude Code,
Codex, Gemini CLI, Qwen Code, Copilot CLI and OpenCode do.

**The weekly recap** shows last week's numbers from your history once, from Monday morning on, as soon as the
island is free. **Weekly recap** in the tray menu opens it any day, and **Settings → History** switches it
off. **Save as image** makes a PNG of it; the name of the busiest project stays out unless you tick it in.

### When something an agent read gives it orders

Text on a web page, in an issue or in a file can be written for your agent instead of for you. Nobi's relay
looks through every result an agent gets for sentences that give it orders, and for letters nobody can see.
When it finds some:

- the agent is told, with that result, that the text didn't come from you and not to act on it;
- the island quotes it on the session's page;
- everything the session asks for from then on counts one level higher, as in a strict project. That holds
  when Nobi or the session is started again, too, and in a branch of the session, for 90 days.

Have a look at the text. If it is fine, a security article for example, click **It's fine**: the session
goes back to normal, and Nobi doesn't warn about that text again. It keeps only fingerprints for all this,
never the text.

In your project's own files only hidden letters and the plainest orders count (*ignore your previous
instructions*); a page, a server's answer or an installed package is read more strictly. **Settings → Safety →
Risk categories** switches all of it off. What Nobi knows are the ways that are used most, in English, Turkish
and a dozen other languages. A trick it doesn't know passes without a word, so a quiet island is no proof.

### When a project starts a program by itself

A project can bring files that make an agent or an editor run a program without a question: a hook as a
session starts, a task as the folder is opened, a plugin that is loaded with it. In a folder you once
trusted, one may come with somebody's commit. Nobi looks at those files as a session starts, with your
prompts, and after a command that brings commits, and the island says once what runs, when, and which file
says so; **Show it** opens that file.

- The first time you open a project, Nobi names only what runs as something is opened, not a formatter after
  each edit (that is what hooks are for) and not an MCP server. After that, it names whatever is new.
- It tells you and stops nothing: a hook of a session that has started has run already.
- It looks at the settings, hook and MCP files of Claude Code, Codex, Cursor, Gemini CLI, Qwen Code and
  OpenCode, at the hooks of Copilot and Antigravity, at VS Code's MCP servers and its tasks that run on opening
  the folder, and at a project's OpenCode and Amp plugins, in the repository and in the folder the session
  began in. Not at your own files in the home folder.
- What it knows is the command. A script behind it, or a plugin, that changes later under the same name is not
  new to it.
- **Settings → Safety → Risk categories** switches it off.

### Packages and MCP servers

**Package check** (**Settings → Safety**; off by default) asks npm, PyPI or crates.io about what an agent
wants to install. The card then says whether there is such a package, how old it is and whether it runs a
script while installing. HIGH are a name less than a month old, a young one that looks like a well-known
package's, a release out of nowhere after half a year of silence, and a package the registry took down. One on
the open list of known malware ([OSV](https://osv.dev)) is CRITICAL.

**An MCP server** is trusted by its name, but the command or the address behind that name is a line in a file.
When it is another one than the one you allowed, the island says so as a session starts, and the next request
through it is HIGH and shows both. A new token is no change. This works for the servers in Claude Code's,
Codex's and Cursor's own files, not for those a plugin or claude.ai brings, and Nobi can't see that a server
changed what its tools say.

### Keeping the computer awake while an agent works

The cup on the System card keeps the computer from going to sleep for half an hour, one or two, without an
end, or **while an agent works**. That last one stays chosen until you take it back: the computer is awake
whenever an agent is at work, and may sleep a minute after the last one has finished. The screen may go dark
meanwhile. A small cup on the folded island says that the computer is kept awake.

- A question that waits for you keeps it awake for ten minutes, a command that runs without a word for two
  hours, one an agent left running in the back for half an hour. An agent that was closed doesn't count.
- On its battery the computer may sleep all the same. Press **While an agent works** twice, off and on again,
  and it stays awake until those that work then have finished.
- Closing the lid, the power button and **Sleep** always win. A Windows laptop with Modern Standby may still
  go to sleep on its battery some minutes after the screen has gone dark.
- When Nobi ends, so does this.

### Rules Nobi suggests

**Settings → Rules** starts with rules made from your own answers of the last 30 days: something you allowed
five times or more, on at least two days, and never denied, or denied three times and never allowed. Each
says what it was made from. **Add the rule** puts it at the end of your rules, **No, thanks** makes sure it
isn't suggested again; **Undo** right after takes that back. A rule that allows only ever covers what your
auto-allow ceiling lets pass anyway.

### Approvals on your phone

A request nobody answers at the computer can come to your phone, through a Telegram bot of your own:

1. In Telegram, send `/newbot` to `@BotFather` and give your bot a name. It answers with the bot's
   token.
2. Paste the token in **Settings → Safety → Approvals on your phone** and click **Connect**.
3. Nobi shows a six-digit code. Send it to your bot from your phone within five minutes.

From then on a request goes there once it has waited 20 seconds; choose anything from 5 to 60. A request lives
for 108 seconds in all, so that is what you have left to answer. LOW and MEDIUM can be allowed on the phone,
HIGH and CRITICAL only denied, and a question or a plan is only announced. A request that doesn't fit the
message, or that had a secret taken out, can only be denied there, too: the phone allows only what it shows
whole. The card on the island stays, and whichever is answered first counts.

- **Lock Telegram.** Anyone who can open it can answer for you. Give it a passcode and switch on its
  two-step verification.
- **Telegram can read what passes through it.** Nobi takes out what looks like a secret first, but an
  unusual one can slip through. Leave the phone off for work whose commands nobody else may see.
- **Nothing arrives?** The computer has to be awake with Nobi running, and do not disturb and quiet
  hours hold for the phone too. The bot has to be Nobi's alone, as Telegram hands each message to one
  reader. **Send a test message** on the card says what is wrong.

### The mascot on your desktop

Put it where you like; it stays there, and steps aside while the island is open at its place. Let go of it
past a side of the screen, and it hides there with only its face peeking out. `Ctrl` (`⌘` on a Mac) and the
wheel make it larger or smaller.

- **A click** opens its bubble, **a double click** the island. **A right click** opens its menu: what is on
  today, how lively it is, what it wears, and away with it for 15 minutes, for an hour, until the morning or
  until you call it.
- **Throw it,** and it turns over in the air, bounces off the side of the screen and gets up a little dizzy;
  you can catch it on the way. Each falls as it is built: the robot like a stone, the ghost like a feather,
  and the penguin slides on.
- **Put it on the upper edge of a window,** and it sits there, rides along when you move that, and drops when
  the window goes. Set to *Lively*, it visits windows by itself and goes home again.
- **“Come here”**, said or typed, brings it to the pointer. “Dance” is a dance of some seven seconds, to a
  beat of its own; “do your trick” is for what only its kind can do.
- **How lively** it is says **Settings → Mascot**, from *Only when needed* to *Lively*.

### Asking the mascot

Click the mascot on your desktop, or press `Ctrl+Alt+Space`, and type. While you type, the bubble shows what
Enter will do and what else it might be; ↓ and ↑ choose. Shift+Enter begins a new line, and Esc closes the
bubble. What the mascot understands by itself it does at once, and asks no AI for it:

| Type | What happens |
| --- | --- |
| `tea 4 min`, `set a timer for 5 minutes` | A timer, up to a week long, twenty at a time. It is still there after a restart. When it is over the mascot says so and it rings, in quiet hours and in a call too: three times within twenty seconds, or until you answer it or close the bubble. **Settings → Notifications** switches its sound off. |
| `call mum on Friday at 3`, `every day at 8 vitamins` | A note on the Day card, with a reminder |
| `what's on tomorrow?`, `will it rain tomorrow?` | Shows your notes of that day; the weather in the town on the Weather card |
| `pause`, `next song`, `what's playing` | Goes to your player, and shows it with its buttons. With several open that is the one you chose on the Media card, or else the one that began to play last; `pause` goes to the one you hear and never starts any. |
| `volume 40`, `mute my microphone`, `dark mode`, `screenshot`, `lock the screen`, `keep awake for 2 hours` | Just that, with your computer's own controls |
| `open spotify`, `example.com` | Opens the program, the page |
| the link of a YouTube, Vimeo or Twitch video | *Watch it here* plays it [in a window of Nobi's](#the-cards-under-the-sessions), or it opens in your browser |
| `be quiet`, `who's waiting`, `go away`, `dance`, `open the settings` | What the [voice commands](#voice-commands) of that name do. A request can't be answered and an agent can't be stopped by typing here. |
| `18% of 340`, `10 miles in km` | Shows the result as you type |
| `100 $ in ₺` | The same with money: Enter fetches the rates of the day, and for some hours after that the result shows as you type |

Anything else is a question, and with the first one it asks you who should answer:

- **ChatGPT:** **Continue with ChatGPT** opens OpenAI's page in your browser. Sign in there and allow Nobi to
  use your plan (Plus or Pro), and the bubble goes on by itself. Nobi needs no API key for that, and sees
  neither your password nor your chats. How much of the plan it may use in a week you set at ChatGPT: **Manage
  usage** on **Settings → AI** opens that page. **Sign out** beside it ends the access; it also ends by itself
  when it isn't used for a month.
- **Claude Code** or **Codex,** if you have it on this computer and are signed in there: on the plan you have
  there. Nobi starts it for that one question in an empty folder, without your settings, hooks, MCP servers or
  a shell. All it can do is look something up on the web.
- **An API key of your own** for OpenAI, Anthropic, Google Gemini or OpenRouter: choose the maker in
  **Settings → AI** and save the key. Nobi lists the models you may use and takes a sensible one until you
  choose another. For any other server that speaks the OpenAI way choose **OpenAI-compatible server** and type
  its address (`localhost:1234/v1` for LM Studio) and its key, if it wants one.
- **Ollama:** choose it in **Settings → AI**. It answers with a model that is on this computer, and with one
  marked **cloud** only if you choose that.

*Search the web*, the last of the offers, opens your browser instead; **Settings → Mascot** says with which
search engine.

**Show it your screen:** choose **Look at my screen** in the mascot's menu or behind the **+** of its bubble,
or give it a shortcut (**Settings → Shortcuts**). The bubble shows the display your mouse is on, without
Nobi's own windows, and another one if you have several. Drag a frame round what you mean, or click on it:
that part is all that is asked about. The questions people have most often are one press away, or type your
own. Nothing is sent before you ask. Look at the picture first, as you would before you send a photo: a chat
that is open in the background is in it, too, unless you mark a part. The mascot clicks nothing, and may name
a button that isn't there.

**Give it a file:** drop it on the mascot, on its bubble or on the island, or press **+** in the bubble. It
lies on the line, and the bubble offers what you may want to know: *What is this?*, *What does it want from
me?*, *What should I watch out for?*, *Translate*. Or type a question of your own. A text you paste, longer
than a line, lies there the same way, with *Fix the writing*, *Translate*, *Make it shorter* and *Explain it*;
Enter then copies the result and closes the bubble. What looks like a password or a key in a text stays on
your computer and is back in its place in the result.

- **What it reads:** PDFs up to 7 MB; pictures (HEIC only on a Mac); Word, Excel, PowerPoint and OpenDocument,
  web pages and any text, up to 50 MB, of which the first 90 KB of words go along. Codex, Ollama and a server
  of your own get no PDFs.
- **An answer about it** offers a reminder, a timer or a text to copy, and never an address to open, as
  somebody else wrote what it is about. Look a sum or a day up in the letter itself before you act on it.

**Settings → AI** changes who answers, for **Ask here** and Prompt Studio, too, says how much thought goes
into an answer, and with **Nobody** switches the answers off. When something of yours goes along, a file, a
text, a picture of your screen or, with a question about your day, your notes and the next two weeks of your
calendars, nothing is looked up on the web. Neither question nor answer is kept: the talk is forgotten five
minutes after the bubble was closed.

### Talking with the mascot

On Windows and macOS. Press the wave in the mascot's bubble, or choose **Talk to me…** in its menu, wait for
*Listening*, and speak. It answers out loud, in your language and in character, and lets itself be
interrupted; what you both said stands in the bubble.

Ask for what you would type: “a timer for ten minutes, for the tea”, “what's on tomorrow”, “turn it down a
little”, “open Spotify”. That is done at once and stands in the bubble, with a button to undo or stop it. What
leads out of the computer, a web page above all, waits there for your press. What the voice can't tell by
itself, “who won last night?”, is asked of whoever answers you in the bubble.

It needs one of two things. If there are both, it is Codex:

- **Codex** 0.160 or newer on this computer, signed in with ChatGPT (`codex login`), on Plus or a larger plan.
  The talk counts towards that plan.
- **An OpenAI API key,** as you save it in **Settings → AI**. The talk is billed to it.

The first time, the system asks whether Nobi may use the microphone. It is open until the talk is over, and
the bubble and the island say so all the while; the microphone button in the bubble closes it and opens it
again.

- **Hang up** with the same button, with Esc or by saying goodbye. After a minute of silence, when the screen
  is locked or the computer sleeps, and after an hour, the mascot hangs up by itself.
- **Nothing said in a talk allows a request,** answers or stops an agent, or pauses Nobi.
- **It doesn't work?** The bubble says why, with a short code below it, such as `codex refused:404`. That code
  and the last line in Nobi's log that begins with `live:` (**Settings → About**) are what we need to help.
  Neither holds a word of what was said.
- **No wave in the bubble?** On Linux the web view Nobi uses can't hold such a call.

### Voice commands

Hold a shortcut, say “stop”, let go: Nobi understands a few phrases, on your computer.

1. Open **Settings → Voice** and click **Download and turn on**. The file that understands you
   (80 MB) comes from Nobi's releases on GitHub, once; after that, none of this needs a connection.
2. Click **Try it** and say one of the phrases on that page. There Nobi only shows what it understood.
3. From then on, hold `Ctrl+Alt+V` in any window and speak, or tap it and speak: it knows when you are done.
   Wait for the island to say that it listens; it does so once the microphone is open. The microphone button
   on the island does the same. On a Wayland session the shortcut reaches Nobi only while an X11 window has
   the focus: use that button there, or bind a key to `nobi listen` ([Wayland](#wayland)).

| Say | What it does |
| --- | --- |
| “Stop”, “Stop everything” | Stops the agent that is working; with several at work, “stop” asks which one |
| “Deny” | Denies the request on the card |
| “What's it doing”, “Who's waiting” | Says what the agents are at; opens what waits for you |
| “Write to Claude” | Opens the message box of the agent that worked last; on Windows and macOS the system's dictation starts, too |
| “Be quiet”, “Sound on” | Do not disturb for an hour; off again |
| “One”, “The second one”, or an answer's own words | Chooses that answer to the question on the card, among the first four |
| “Send it” | Sends the answer you have chosen, once every question has one |
| “Pause”, “Resume” | Pauses Nobi, once you have clicked to confirm it; puts it back on watch |
| “Go away”, “Come here”, “Dance”, “Do your trick” | For the mascot on your desktop |
| “Open the island”, “Close”, “Open the assistant”, “Open the settings”, “Start the timer” | What they say |

Each has other ways to say it, and all of Nobi's languages have phrases of their own: the page lists them.

- **No phrase allows a request,** and none approves a plan. A voice may as well come out of a video. “Allow”
  opens the card and leaves the press to you.
- **An answer goes out in two steps.** Say it, look at what was chosen, then say “send it”. That counts within
  five seconds, for one answer, and only when Nobi itself has heard it.
- **It listens only then.** The microphone is open from your press to the end of the phrase, 12 seconds at
  most, and the island shows it all the while. The sound is kept in memory until it is understood, about a
  second later. It is never written down or sent; the log says which command it was, and no more.
- **What plays gets quieter while Nobi listens,** and is as loud as before afterwards: on a Mac while the
  media card is on, on Linux with `pactl` (package `pulseaudio-utils`, or `libpulse` on Arch).
- **It doesn't hear you?** On Windows, look under **Settings → Privacy & security → Microphone**; on a Mac,
  under **System Settings → Privacy & Security → Microphone**. On Linux Nobi records with `parec`
  (`pulseaudio-utils`), `pw-record` (`pipewire`) or `arecord` (`alsa-utils`), whichever is there.
- **It takes one phrase for another?** So far it has been tried with synthetic voices only, in all
  seventeen languages. [Tell us](https://github.com/tahap0l/nobi/issues) what you said and in which
  language.
- **Delete**, beside *The downloaded file* on the same page, frees the 80 MB and switches voice commands off.

### The cards under the sessions

A press on the row under the sessions opens a card, a second press closes it, and **Settings → Cards** says
which ones are there.

- **Media** shows what plays, with the player's own buttons: shuffle and repeat for a song, ten seconds back
  and forth and the speed for a film or a lecture. With several players open, their icons stand side by side:
  a press gives one the card, a second brings its window to the front. The moon stops the music after this
  song or in 15, 30 or 60 minutes.
- **A video while you work.** Paste a link of YouTube's, Vimeo's or Twitch's on the Media card or into the
  mascot's bubble. The site's own player opens in a small window above the others: hold it by its strip to
  move it, pull at its edges to make it larger. The button with the arrow goes on in your browser, at the same
  second. Its buttons are on the Media card, too, and a request always comes up above it.
- **Day** takes notes in your own words and shows under the line what it understood; an × gives a piece of it
  back. A reminder nobody answers steps back to a small bell on the folded island after an hour, and waits at
  the top of the card. What an earlier day left undone moves to today with one press. The arrows beside the
  week open the card large: a month with dots, the day, and what comes after it, with how far off it is.
- **Weather** is for any town you name, in °C or °F. Opened large, it takes up to four times you go out, to
  work, with the dog, by bike, and says what awaits you at each; up to four other places; and, with **Show
  it**, the air and its pollen. While it rains in your town, the mascot holds an umbrella.
- **Focus** runs 25 minutes, or 5 to 180. The waves beside its buttons add rain, wind, the sea or brown noise,
  made on your computer: they begin and end with the timer, and step back when something needs you. Meanwhile
  the mascot knits a hat, and wears it until midnight.
- **System** says how busy processor, memory and graphics are, and which agent uses them. The controls below
  that are your computer's own, and so is the [cup](#keeping-the-computer-awake-while-an-agent-works).

### Your other calendars

**Settings → Cards → Day → Add a calendar…** takes the address at which a calendar can be read: the one that
ends in `.ics`, or begins with `webcal://`. It is a secret, as whoever has it can read the calendar; Nobi
keeps it in the system's credential store and doesn't show it again. *Where is the address?* below the field
opens the service's own help. On the web it is here:

| Calendar | Where the address is |
| --- | --- |
| Google | the calendar's own settings → **Integrate calendar** → **Secret address in iCal format** |
| Outlook.com, Microsoft 365 | the calendar settings → **Shared calendars** → **Publish a calendar**, all details → the **ICS** link |
| iCloud | the share symbol beside the calendar → **Public Calendar** → the link |
| Proton (paid plans) | the calendar's own settings → **Share with anyone** → **Full view** |
| Fastmail | the page **Calendars** in its settings → **Edit** beside the calendar → **Publish**, then **Save** |
| Nextcloud | the share symbol beside the calendar → **Share link** → **Copy subscription link** |

At a firm the administrator can switch such addresses off; then the calendar can't be added. Two kinds need no
address, and stand below the field:

- **On this computer** (Linux with GNOME): the calendars GNOME Calendar shows, those of the accounts you are
  signed in to in GNOME's settings and your contacts' birthdays among them. One that is unticked in GNOME
  Calendar isn't offered. KDE's calendars are not supported.
- **Public holidays:** choose a country, one of 34. The days are in the app, until 2032, in the country's own
  language, and only those that hold in all of it.

What is in a calendar stands between your notes, in a colour of its own; Nobi only reads.

- **How fresh it is.** Nobi reads when it starts, about every half hour, and when you open the Day card and
  the last reading is more than five minutes old. Some services renew what stands at the address less often
  than that, Outlook and Proton among them.
- **Reminders** come five minutes before, or as you choose for each calendar: none, as it begins, 5, 10, 15 or
  30 minutes. All-day events and those marked *free* don't remind. An invitation you declined isn't shown,
  where the calendar says so.
- **Join** opens the meeting's page in your browser, exactly as the invitation has it. Nobi knows the links of
  Zoom, Google Meet, Teams, Webex, Jitsi, Whereby, GoTo, Slack, Discord, FaceTime and others. A server of a
  firm's own whose name begins with `meet.` or `jitsi.`, or a BigBlueButton, gets the button with the server's
  name on it. No other link in an invitation becomes a button. What you joined, or closed with ×, isn't said
  again, after a restart either.
- **When it can't be read,** its line in the settings says why, and the last copy stays on the Day card.
  *There is a web page at this address*: take the other link. *The calendar isn't shared at this address*: a
  new address was made, or sharing was switched off; remove the line and add it again.

**Remove** deletes the copy and the address.

### Quiet in a call, and screens you share

**In a call** (**Settings → Notifications**, under *Quiet*; on by default) goes by the microphone: as long as
some app listens to it, you count as being in a call, and nothing pops up, makes a sound or speaks. Windows
and macOS show the same thing themselves, with a small microphone or an orange dot. A program that always
listens, for a wake word or to make your voice sound better, doesn't count, and neither does one that has
listened for three hours on end; what you say to Nobi is no call. macOS can tell from version 14.2 on. On
Linux it works for the microphones the kernel drives, and for Bluetooth headsets where `pactl` is installed.
If you only listen, with no microphone open, Nobi can't tell.

**Not in shared screens** (**Settings → Island**; off by default, on Windows and macOS) asks the system to
leave the island, the mascot and its bubble out of what is shared or recorded, and out of your own
screenshots. Windows does so from Windows 10 version 2004 on. macOS leaves it to the program that shares, so
try it once with yours.

### The assistant, and a new session

✦ in the island's header opens a box: write, and choose who gets it. The app opens, if you have the Claude,
ChatGPT, Perplexity or Copilot app, or else the website, and your message is on the clipboard, too. Which of
them get it at once, and which leave the pasting to you, stands in the [privacy
policy](../PRIVACY.md#the-island-assistant). **Ask here** is answered on the island by whoever you chose in
**Settings → AI**. **Prompt ideas** has about twenty prompts with blanks to fill in, and 🎙 starts your
system's dictation (Windows and macOS). In the same box `/pause`, `/dnd`, `/focus 25`, `/play`, `/next`,
`/prev` and `/settings` control Nobi, and ↑ and ↓ bring back earlier messages.

**A new Claude Code session** starts from there with **Claude Code**, or with **+** on a session's page, or
**Start a session** while none runs. Choose one of the folders of your sessions or **Other folder…**, and
press **Start**: your terminal opens there with `claude`, and what you typed is its first message. The session
runs in your own shell, so your aliases and `PATH` apply; on Windows Nobi starts `claude.exe` (or npm's
`claude.cmd`) in a console window of its own. The message is never read as a command or as an option of
`claude`'s. On Linux the terminal is `$TERMINAL` if you set one, else the first of x-terminal-emulator, GNOME
Terminal, Ptyxis, Konsole, Xfce Terminal, kitty, Alacritty, WezTerm, foot and xterm; on a Mac, Terminal.

## 8. Update

From 4.4 on, Nobi can update itself with one click. An older version can't: there the button opens the
releases page, and you install the latest by hand once, as described below the pictures. After that it goes like
this:

1. Open **Settings → About** and click **Check for updates**. Or switch on **Tell me about new
   versions** there: Nobi then asks GitHub once a day and shows a new one on the island.
2. Click **Update now**. Nobi downloads the file for your system, checks that it carries Nobi's own
   signature, installs it over the one you have, and opens again. If a request is waiting on the
   island, it waits for your answer first. Afterwards the island says once what is new.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/update-day.webp"><img src="media/en/update.webp" width="360" alt="The island with a small button beside its controls: 5.0.0, Update"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/settings-update-day.webp"><img src="media/en/settings-update.webp" width="360" alt="Settings → About: a newer version is out, with the buttons Update now, Check for updates and See what's new"></picture>
</p>

Nothing is downloaded or installed without that click. Where Nobi can't replace itself (you built it
from source, for example, or that release came without a signature), the button opens the releases page
instead.

By hand: download the new installer (check its fingerprint) and run it. Nobi closes during the
update; start it again when the installer is done.

Installing another version over the current one, either way, is an update, not an uninstall: your
settings, notes and history, your Claude Code, Codex, Cursor, Gemini CLI and Qwen Code hooks and
**Start with Windows** are all kept, for a newer version as for an older one. Only choosing to
uninstall, on the page the installer shows when you run the version you already have, removes them.

If a new version changes what the hooks need, **Settings → Agents** says which connection is out of date;
review the diff and update it there. When you come from a version before 4.6, that is so for Codex, where you
trust the changed hooks once more, and for OpenCode. When you come from one before 4.4, it is so for Qwen Code
and Copilot CLI too, and until you update all of them the island can't ask about their calls. Restart the
sessions that were open.

### Coming from 2.x

Versions before 3.0 had another name, so to your system they are a separate app. Nobi takes over from
one by itself: at its first start it copies your settings, rules, history and agenda, and on Windows
its installer removes the old app and **Start with Windows** stays as you had it. What is left for you:

1. **Settings → Agents** says which connection is out of date.
   Review the diff and renew it there, one click each; until then the old hooks reach Nobi as they are.
2. If you use the ChatGPT Web bridge, load its extension from `integrations\chatgpt-web\extension`
   again and run `register-windows.ps1` ([details](../integrations/chatgpt-web/README.md)).
3. On a Mac, move the old app to the Bin; on Linux, delete an old AppImage (the `.deb` replaces the old
   package). The old version's data stays in its own folder, next to Nobi's.

## 9. Uninstall

Open **Settings → Apps → Installed apps** (**Apps & features** on Windows 10), find **Nobi** and
choose **Uninstall**. The uninstaller:

1. asks you to close Nobi if it is running — **Cancel** there changes nothing at all;
2. runs `nobi.exe --remove-hooks`, which removes **only Nobi's own** entries from
   `~/.claude/settings.json`, from Codex's `hooks.json`, from `~/.cursor/hooks.json`, from Gemini
   CLI's and Qwen Code's `settings.json` and from Antigravity's `hooks.json`, and deletes the files that
   are Nobi's alone (Copilot CLI's `nobi.json`, the Amp and OpenCode plugins), after saving a dated
   backup next to each one (`settings.json.bak-…`, `hooks.json.bak-…`). Nothing else in those files
   changes. This is the one write to them without a diff on screen;
3. removes the app, the relay, the log, the **Start with Windows** entries and, if you set up the
   [ChatGPT Web bridge](../integrations/chatgpt-web/README.md), its registration with Chrome and
   Edge.

If the hooks can't be removed (a read-only or locked file, for example), the uninstaller keeps the
relay and the log, so Claude Code, Codex, Cursor, Gemini CLI and Qwen Code go on working, and shows which
entries to delete by hand; the log says what went wrong. `nobi.exe --remove-hooks` opens no console
window, so nothing it prints shows up: each file it cleans, or fails to clean, is noted in
`%LOCALAPPDATA%\Nobi\nobi.log`, and the uninstaller reads its exit status — 1 when a file couldn't
be cleaned, 0 when no entry of Nobi's is left. To see that status when you run it yourself, start it
from PowerShell like this:

```powershell
(Start-Process "$env:LOCALAPPDATA\Nobi\nobi.exe" -ArgumentList '--remove-hooks' -Wait -PassThru).ExitCode
```

Your preferences and notes (`%APPDATA%\Nobi`) and history (`%LOCALAPPDATA%\Nobi\audit.jsonl`) stay, so a
reinstall picks up where you left off. So do the deleted files Nobi still keeps (`%LOCALAPPDATA%\Nobi\undo`,
up to 1 GB), and nothing clears them once Nobi is gone: take back what you need and click **Empty…** in
**Settings → History** first. Tick **Delete the application data** in the uninstaller to remove
`%APPDATA%\Nobi`, `%LOCALAPPDATA%\Nobi` and the WebView's own folders too, with the data a version before 3.0
left. The API keys you saved, the sign-in to ChatGPT, the token of your phone's bot and the addresses of your
calendars stay in Windows Credential Manager (`Nobi`) either way: before you uninstall, remove them with
**Remove** and **Sign out** in **Settings → AI**, **Disconnect** in **Settings → Safety** and **Remove** in
**Settings → Cards → Day**.

To review each change instead, remove the connections first: **Settings → Agents**, and **Details → Remove
connection…** on each agent's card.

If you set up the ChatGPT Web bridge, remove its extension in `chrome://extensions` or
`edge://extensions` too.

## 10. Where things live

| What | Where |
| --- | --- |
| App | `%LOCALAPPDATA%\Nobi\` |
| Relay | `%LOCALAPPDATA%\Nobi\bin\nobi-hook.exe` |
| Preferences | `%APPDATA%\Nobi\settings.json` (copies made before an import or a reset: `settings.bak-*.json`) |
| Notes and reminders of the day card, and the timers that run | `%APPDATA%\Nobi\agenda.json`, `%LOCALAPPDATA%\Nobi\timers.json` |
| Your other calendars and the last copy of each | `%APPDATA%\Nobi\calendars.json`, `%APPDATA%\Nobi\calendars` |
| Where the window for videos stood | `%LOCALAPPDATA%\Nobi\cinema.json` |
| Who is signed in to ChatGPT (the access itself is in Windows Credential Manager) | `%APPDATA%\Nobi\chatgpt.json` |
| Your own sounds | `%APPDATA%\Nobi\sounds` |
| History | `%LOCALAPPDATA%\Nobi\audit.jsonl` (+ `audit.1.jsonl`) |
| What agents deleted, kept to be restored | `%LOCALAPPDATA%\Nobi\undo` |
| The file for voice commands, once downloaded | `%LOCALAPPDATA%\Nobi\voice` |
| MCP servers as you allowed them | `%LOCALAPPDATA%\Nobi\mcp-servers.json` |
| Fingerprints of texts you called fine, of sessions that read orders, of rules you turned down, and of what each project starts by itself | `%LOCALAPPDATA%\Nobi\fine-texts.json`, `wary-sessions.json`, `unwanted-rules.json`, `self-starts.json` |
| When Nobi last looked for a new version, and when it last ended by accident | `%LOCALAPPDATA%\Nobi\update.json`, `accident.txt` |
| Log | `%LOCALAPPDATA%\Nobi\nobi.log` |
| The windows' WebView data, with the list of sessions and the plan limits the island had last | `%LOCALAPPDATA%\io.github.tahap0l.nobi\` |
| Claude Code hooks | `%USERPROFILE%\.claude\settings.json` (backups: `settings.json.bak-*`) |
| Codex hooks | `%CODEX_HOME%\hooks.json`, or `%USERPROFILE%\.codex\hooks.json` (backups: `hooks.json.bak-*`) |
| Cursor hooks | `%USERPROFILE%\.cursor\hooks.json` (backups: `hooks.json.bak-*`) |
| Gemini CLI hooks | `%GEMINI_CLI_HOME%\.gemini\settings.json`, or `%USERPROFILE%\.gemini\settings.json` (backups: `settings.json.bak-*`) |
| Qwen Code hooks | `%QWEN_HOME%\settings.json`, or `%USERPROFILE%\.qwen\settings.json` (backups: `settings.json.bak-*`) |
| Copilot CLI, Antigravity, Amp and OpenCode | the files named under [Other agents](#other-agents-optional) |

The buttons on **Settings → About** show these files in File Explorer.

**Your own sounds.** A file in the sounds folder plays in the place of the sound it is named after:
`finish.wav`, say. The names are `approval`, `danger`, `finish`, `error`, `focus`, `timer`, `reminder`,
`hoot`, `allow`, `deny`, `peek`, `open`, `close`, `blip`, `tick`, `poke` and `dizzy`. It takes wav, mp3, m4a,
ogg and flac of 1 MB at most and plays the first ten seconds; where a file can't be played, Nobi's own sound
does.

## 11. Troubleshooting

### The island doesn't show my sessions

- Run **Settings → Agents → Claude Code → Health check** and read the line marked ✗.
- **Did you restart the Claude Code session** after installing the hooks? Open sessions don't see
  new hooks.
- Is Claude Code running inside WSL? Its settings then live on the Linux side; Nobi currently
  supports Claude Code running on the same system as the app — install Nobi inside the Linux
  side (WSLg shows its window) or run Claude Code on Windows.
- If the hooks were removed later, Nobi says so at start-up; connect it again in **Settings → Agents**.

### Health check: the relay is missing

Quit and restart Nobi; the relay is put back on every start. If your antivirus quarantined
`%LOCALAPPDATA%\Nobi\bin\nobi-hook.exe`, restore it and add an exclusion. Nobi won't
install hooks while the relay is missing, because every hook would then fail.

### Health check: the ping never reached the pipe (or the socket)

Make sure Nobi is running (the owl in the tray). Another security product may be blocking named
pipes. If it persists, open an issue with the last lines of `%LOCALAPPDATA%\Nobi\nobi.log`.

On macOS and Linux the relay talks to a Unix socket instead, and the check says *socket*: it is
`~/Library/Application Support/Nobi/nobi.sock` on a Mac and `~/.local/state/nobi/nobi.sock` on
Linux (`/tmp/nobi-<uid>/` when that folder can't be used). Make sure Nobi is running, then look
at the last lines of `~/Library/Application Support/Nobi/nobi.log` or
`~/.local/share/nobi/nobi.log`: Nobi notes there why it could not open the socket.

### Approval refused: not a physical click

The card says *"That approval didn't come from a physical click and was refused"*. The physical
click guard checks that an approval comes from a real mouse press on the button, and these may not
produce one:

- a touchscreen or a pen,
- remote desktop and remote-control software,
- accessibility tools such as on-screen keyboards or voice control.

If you use one of them, switch off **Settings → Safety → Only a real click counts**. It then stops
checking LOW and MEDIUM approvals; HIGH and CRITICAL ones always need a real press and hold, so
decide those in the terminal (**Hand to terminal**) when you can't give one.

**On a laptop touchpad:** some Windows laptops' precision touchpads report presses without naming
the device they came from, which is also what a program's fake click looks like, so Nobi
refuses them. If a touchpad click is refused, look in `%LOCALAPPDATA%\Nobi\nobi.log` for a
line saying *a press without a device handle counts as synthetic*. If it is there, approve with a
mouse, or switch the guard off as above. Please also open an issue with your laptop model, so the
guard can learn to recognise it.

**After a remote-control or automation tool stopped in the middle of a click:** Nobi keeps
refusing clicks until no request is waiting. Answer the waiting ones with **Deny** or **Hand to
terminal**, and the next request starts afresh.

If it refuses ordinary mouse clicks, please open an issue — that would be a bug. If you swapped the
mouse buttons (left-handed), the guard follows the primary button you chose.

> [!WARNING]
> If you see this warning **without having clicked**, a program on your machine tried to approve on
> your behalf. Deny the request and check what was running.

### Shortcuts don't work

**Settings → Shortcuts** shows the state of each one. "Another app may be using it" under one means those keys
are taken: pick a different combination.

### No sounds or notifications

Do not disturb, quiet hours or full-screen quiet may be on (the island's header says so). Quiet hours with the
same start and end time never apply. A turn that ends in the window in front of you makes no sound, and
neither does what finishes while a focus timer runs (**Settings → Notifications** switches both off). Windows
**Focus / Do not disturb** also hides Nobi's notifications. With the default settings, Nobi sends a
notification only while the island isn't open (**Settings → Notifications**).

**How it tells you**, on the same page, is up to you: in short tones, in the mascot's own voice, or in words,
which your computer's voice says.

### The island is on the wrong screen or covers something

In **Settings → Island**, **Position** is a small screen with the six places the island can have, at the top
and at the bottom, and **Display** says on which screen: the main one, or the one with the pointer.

### Cursor asks about every command, or blocks every command

When Nobi gives no answer for a Cursor request — it is closed or paused, you handed the request back, or it
timed out — Cursor asks you itself. That's expected, and so is that a call to an MCP server you didn't allow
in time is refused ([why](#other-agents-optional)). If Cursor *blocks* every shell and MCP command instead,
its hooks point at a relay that can't run, usually because Nobi was removed without removing the Cursor
connection: reinstall Nobi and use **Settings → Agents → Cursor / Grok Build → Details → Remove connection…**,
or delete the entries that mention `nobi-hook` from `~/.cursor/hooks.json` (or restore one of its
`hooks.json.bak-*` backups).

### Go to window opens the terminal, but not the right tab

Nobi can open the tab in tmux, WezTerm, kitty, Terminal and iTerm2. kitty has to let itself be controlled:
put `allow_remote_control yes` and a `listen_on` address into `kitty.conf` and restart it. A session that was
already running when you updated Nobi says where it is with your next prompt. Windows Terminal doesn't tell
which of its tabs a session is in, so there its window comes to the front.

### My message went on the clipboard instead of to the agent

Then its turn was over, and most agents can't be written to while they don't work. Paste it into the agent's
window, which Nobi has brought to the front. Nobi types it there itself only for Claude Code in tmux, or in
kitty with `allow_remote_control yes` and a `listen_on` address in `kitty.conf`, and only when the prompt is
empty and on the screen: it would rather not type than type into the wrong place. Codex gets it by its own
`codex queue`, where your version has that.

If this happens while the agent works, its hooks aren't there: look at **Settings → Agents**, and restart the
session. An agent Nobi has not heard from since it started can be written to from its next step on.

### In the Claude desktop app, commands wait for the island

The Claude desktop app never runs Claude Code's `PermissionRequest` hook, so Nobi asks from `PreToolUse`. That
hook fires before the app's own permission check, so even commands your Claude permission rules already allow
wait for the island; nobody answering means up to 108 seconds before the app goes on as it would have. Before
leaving a desktop-app session to run unattended, pause Nobi from the tray (requests then pass straight back),
or let LOW requests through with a trusted project or rules. What an agent does on the screen (computer use,
Claude in Chrome, the app's browser pane) waits only from MEDIUM on.

### My settings were reset, and a `.unreadable-…` file appeared

If Nobi can't use `settings.json` as it is (a hand edit that broke the JSON or gave a value the
wrong type, a disk error), it starts with the defaults — or, when only some values are unreadable,
with every value it could read — copies the file to `settings.json.unreadable-<date>` next to it,
and opens Settings to say what happened. Until you restart, it doesn't save over the original. Fix
or restore the file, then restart Nobi.

`agenda.json` gets the same care. A byte-order mark, or a file saved as UTF-16 (Windows PowerShell 5's
`Out-File` and `>`), is read as it is, and one bad entry — a date that isn't a real day, say — costs only that
entry. When the file can't be kept exactly as it was, it is copied to `agenda.json.unreadable-<date>` before
anything is saved, and the day card says how many entries were left out and names the copy until you dismiss
it. A file that exists but can't be read (locked, or no permission) is never written over: adding or changing
items is refused with a message until it can be read again. The agenda holds up to 1,000 items; when it is
full, the oldest finished item makes room for a new one, and with none finished the new one is refused with a
message. Finished items go 30 days after their date, the ticks of a note that comes again after 7.

An entry has an `id`, a `text`, a `date` and, if you like, a `time` (24 hours). The rest is optional:
`"repeat": {"every": "week", "n": 2, "on": [1, 4], "since": "2026-12-28"}` (`day`, `week`, `month` or `year`;
`on` counts from 0 for Sunday; a 31st is the last day of a shorter month), `"early": 10` for so many minutes
before its time, and `"star": true` for what is important. What comes again is one entry whose `date` is the
next time; ticking it leaves a finished copy and moves it on. Fields Nobi doesn't know stay as they are.

A change made to `agenda.json` while Nobi runs — by hand, from a restored copy, a `git pull` into a
linked dotfiles folder or a sync client — is read before Nobi's next change and shows on the
island within a minute; Nobi applies its own changes to it instead of saving over it. A file that
is removed reads as an empty agenda, as it would at start.

### Start with Windows turned itself off

Nobi checks Windows' own entry at every start. If you switched Nobi off in Task Manager's
**Startup apps** (**Startup** on Windows 10), or something else removed the entry, **Settings →
General → Start with Windows** turns off to match instead of overriding your choice. Switch it on
again there if you want it back.

### Nobi is quiet because of a call, and I am in none

Some app is using your microphone: Windows shows a small microphone in the taskbar for it, macOS an orange dot
in the menu bar. If it is one that always listens and was started after Nobi, start Nobi again and it knows
it; or switch **In a call** off under **Settings → Notifications**.

### The mascot has gone from the desktop

It goes while something fills the screen it stands on, and is back about a second after that. A window that is
only maximised doesn't count, and neither does a terminal in full screen with an agent in it. **In full
screen**, in **Settings → Notifications** under *Quiet*, switches this off. Otherwise it was hidden (**Desktop
mascot** in the tray menu brings it back), or **How lively** in **Settings → Mascot** is set to *Only when
needed*.

### The mascot stays where it stands

It strolls when it is *Normal* or *Lively* (**Settings → Mascot → How lively**) and there is nothing to do. It
doesn't while you type, while its bubble is open, in quiet hours, behind the edge of the screen, or when your
system is told to reduce motion. After two calm minutes it dozes off.

### The mascot doesn't stay on a window

It needs a title bar with room for it, a little wider than itself, and as much air over it as it is tall: not
on a maximised window, not on one close to the upper side of the screen, and not over the buttons that close
it. Another window in front of its place takes that away, too. When your system is told to reduce motion, it
is put there and taken away without flying. Start Nobi again, and it stands where it last stood on the screen.

### The mascot won't take my file

It reads PDFs up to 7 MB, pictures, Word (`.docx`), Excel (`.xlsx`), PowerPoint (`.pptx`), OpenDocument, web
pages and any text. Save an old `.doc`, `.xls` or `.ppt` anew. Of a scanned PDF that is too big, give it the
pages that matter. If dropping does nothing, choose the file with **+** in the bubble.

### A reminder's notification has no buttons

On Linux it has **In 10 min** and **Done** where the desktop shows buttons (GNOME and KDE do). On Windows they
work while the notification is on the screen, not later from the notification centre. On macOS there are none.
The mascot's bubble and the Day card have all four answers everywhere.

### "Hooks run only where Claude Code uses Git Bash"

Claude Code runs hooks in Git Bash, or in PowerShell when it can't find Git Bash (the Claude desktop
app often can't). Nobi writes its hook command so that it runs in both — unless the relay's path
in your user folder has characters no command can carry through both shells: a `$`, a backtick, an
apostrophe, brackets and other punctuation, or spaces on a drive that keeps no short (8.3) names.
Then the hooks are written for Git Bash only, **Settings → Agents** says so, and
`nobi.log` notes it at every start. Claude Code in a terminal or VS Code with Git for Windows
installed still reaches Nobi; where hooks run in PowerShell, such as in the desktop app, its
requests don't.

### The island takes the focus or shows up in Alt-Tab

It shouldn't: on Windows the island and the desktop mascot stay out of Alt-Tab and Task View, and clicking
them leaves your terminal or editor active. The keyboard goes to the island only while you type in one of its
text boxes — the assistant, the box for a message to an agent, the session search, the day card, the focus
timer, and the answer and note boxes on question and plan cards — and when you open it with its own shortcut.
The mascot's bubble has it while you type there, and gives it back as it closes. If you see otherwise, please
open an issue with your Windows version.

### Windows Defender flags the installer

New unsigned programs can trip machine-learning false positives. Check the fingerprint against
`SHA256SUMS.txt` first. If it matches, open an issue — reporting the file to Microsoft as a false
positive helps too.

### I deleted Nobi by hand and Claude Code reports a hook error on every step

The hooks point at a file that's gone. The easiest fix is to reinstall Nobi and remove the hooks with
**Settings → Agents → Claude Code → Details → Remove connection…** (and the same on the other agents' cards,
if you connected them), or uninstall it the normal way. You can also restore one of the
`~/.claude/settings.json.bak-*` backups.

### More help

- Log file: `%LOCALAPPDATA%\Nobi\nobi.log`
- Bug reports: [Issues](https://github.com/tahap0l/nobi/issues)
- Security vulnerabilities: please use [private reporting](https://github.com/tahap0l/nobi/security/advisories/new)
  instead of a public issue ([SECURITY.md](../SECURITY.md))

## 12. Build from source

You need [Rust](https://rustup.rs) with the MSVC toolchain, Node.js 22.12+, and the
[Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the
"Desktop development with C++" workload.

```powershell
git clone https://github.com/tahap0l/nobi.git
cd nobi
npm ci
npm test          # Rust tests (also builds the relay)
npm run pack      # → release\Nobi-<version>-setup.exe
```

On a Mac: install the Xcode Command Line Tools (`xcode-select --install`), Rust with both Apple
targets (`rustup target add aarch64-apple-darwin x86_64-apple-darwin`) and Node.js 22.12 or newer,
then `npm ci`, `npm test` and `npm run pack:mac` (→ `release/Nobi-<version>-macos-universal.dmg`).

On Linux: Rust, Node.js 22.12 or newer and the development packages listed in
[CONTRIBUTING.md](../CONTRIBUTING.md#setting-up), then `npm ci`, `npm test` and `npm run pack:linux`.

Build the app with these scripts, or with `npm run tauri build`. A plain `cargo build --release`
makes a development build that loads its pages from a dev server at `http://localhost:1420` and,
without one, shows only "Could not connect to localhost"; [CONTRIBUTING.md](../CONTRIBUTING.md#setting-up)
shows how to build the app by hand. See [CONTRIBUTING.md](../CONTRIBUTING.md) for more.

## macOS

The setup wizard, connecting Claude Code, trying
it out, the suggested settings and most of the troubleshooting (sections 4–7 and 11) work the same
way on a Mac. This section covers what's different.

### Requirements

| | |
| --- | --- |
| macOS | 11 Big Sur or later, on Apple silicon or Intel (one universal app) |
| Claude Code | Running on the Mac itself: Terminal, iTerm2, VS Code, Cursor, the Claude desktop app… |
| Rights | Nothing beyond dragging an app into Applications |

### Download and verify

1. From the [latest release](https://github.com/tahap0l/nobi/releases/latest),
   download `Nobi-x.y.z-macos-universal.dmg` and `SHA256SUMS.txt`.
2. Check the download in Terminal:

   ```sh
   cd ~/Downloads
   shasum -a 256 Nobi*macos-universal.dmg
   grep macos SHA256SUMS.txt
   ```

   The value must be the one listed for that file. If it differs, don't open the file — download
   it again. Where it was built,
   `gh attestation verify Nobi-x.y.z-macos-universal.dmg --repo tahap0l/nobi` tells you
   ([more](#2-download-and-verify)).

### Install and open it the first time

1. Open the disk image, drag the owl into **Applications**, then eject the disk image. (On disk it
   is `/Applications/Nobi.app`.)
2. Open it from Applications or Spotlight. Releases aren't notarized by Apple yet, so the first
   time macOS stops it:
   - **macOS 15 Sequoia and later:** a message says Apple could not verify that the app is free of
     malware. Choose **Done**. Open **System Settings → Privacy & Security**, scroll down to the
     line saying the app was blocked to protect your Mac, click **Open Anyway**, confirm with your
     password or Touch ID, and choose **Open Anyway** once more.
   - **macOS 14 and earlier:** Control-click the app in Applications, choose **Open**, then
     **Open** again.

   You do this once, and again after each update.
3. **"… is damaged and can't be opened"?** That's the download's quarantine flag talking, not real
   damage. Once you've checked the SHA-256, clear the flag in Terminal and open it again:

   ```sh
   xattr -dr com.apple.quarantine /Applications/Nobi.app
   ```

   (When an agent asks to run this, Nobi scores it CRITICAL, because it changes Nobi's own
   app — here it's you, for an app you've just verified.)
4. Allow notifications when macOS asks. You can change it later in **System Settings →
   Notifications**.

The owl says hello just below the menu bar, and the setup wizard opens — carry on with
[section 4](#4-first-run-and-the-setup-wizard).

### What's different on a Mac

- **A menu bar app.** No Dock icon and not in ⌘-Tab; Nobi's menu sits in the menu bar, under an
  owl that follows the menu bar's light or dark look.
- **The island sits below the menu bar.** On a MacBook with a notch nothing hides behind the
  camera housing.
- **Shortcuts.** Ctrl is ⌃ Control and Alt is ⌥ Option, so the defaults are ⌃⌥N (open the
  island) and ⌃⌥D (deny). Your own shortcuts may use ⌘ too. macOS ties a shortcut to the key's
  position, so letters are named as on a US keyboard.
- **Go to window** opens the session's own tab in Terminal and iTerm2. The first time macOS asks whether
  Nobi may control that app (**System Settings → Privacy & Security → Automation**); with no, the app
  still comes to the front. In tmux, WezTerm and kitty (with its remote control on) it opens the pane. Any
  other app (VS Code…) comes to the front, not one particular window of it.
- **Your Desktop, Documents and Downloads folders** are guarded by macOS. The first time an agent's command
  deletes something in one of them, macOS may ask whether Nobi may open that folder: allow it, and Nobi can
  keep the files. With no, the command runs as it would have, and the card says that nothing was kept.
- **The island never takes focus.** It is a floating panel: clicking it leaves your terminal the
  active app. It takes the keyboard only while you type in one of its text boxes (the assistant, the box for a
  message to an agent, the session search, the day card, the focus timer, and the answer and note boxes on
  question and plan cards), or when you open it with its own shortcut.
- **Quiet in full screen** works as on Windows: a full-screen video, game or presentation in
  front keeps Nobi silent.
- **The media card** shows Spotify and Music while one of them is open. The first time macOS asks
  whether Nobi may control that app (**System Settings → Privacy & Security → Automation**).
  A closed player is never started.
- **Look at my screen** needs a permission of its own. macOS asks for it the first time (**System Settings →
  Privacy & Security → Screen & System Audio Recording**) and wants Nobi to be started again after that.
  Nobi's builds are not signed with an Apple certificate yet, so macOS takes each update for another program:
  the switch still looks on, and nothing is allowed. Take Nobi out of the list with **−** and add it again.
- **Your computer's own controls** on the System card ask for no permission. For the lock, the brightness of
  the built-in screen and dark or light, macOS has only functions of Apple's own, which a new version may take
  away: then that one button is gone.
- **The click guard** checks that an approval click came from a real mouse or trackpad: macOS
  marks every mouse event with who made it. A program can only fake clicks if you've given it
  Accessibility access (**System Settings → Privacy & Security → Accessibility**), so keep that
  list short.
- **Start at login** adds a LaunchAgent for Nobi.

### Update

[One click](#8-update) in **Settings → About** does it from 4.4 on, if Nobi sits
in Applications (and not while it runs from the disk image). By hand: download the new disk image and
check it, quit Nobi from the menu bar, drag the new app into Applications and choose **Replace**. You
may have to confirm **Open Anyway** once more. Your settings, notes, history and hooks stay.

### Uninstall

Nobi's hooks live in other programs' settings files, so take them out before the app goes.
While the relay is still in place a forgotten hook does no harm, but once the relay is deleted
Claude Code reports a hook error on every step, and Cursor — whose permission hooks are
fail-closed — blocks every shell and MCP command.

1. In Terminal, run:

   ```sh
   /Applications/Nobi.app/Contents/MacOS/nobi --remove-hooks
   ```

   It removes only Nobi's own entries from the files of every agent you connected (see
   [Uninstall](#9-uninstall)), with a dated backup next to each, and shows no diff: it prints a line for each
   file, and ends with status 1 when one couldn't be cleaned. (If an agent asks to run it, Nobi scores it
   CRITICAL — here it's you.) To review each change instead, use **Settings → Agents**, and **Details → Remove
   connection…** on each agent's card.
2. If **Start at login** is on, switch it off in **Settings → General**.
3. Quit Nobi from the menu bar and move the app from Applications to the Bin.
4. To remove your data too, also delete `~/Library/Application Support/Nobi`; its `undo` folder holds the
   deleted files Nobi still keeps, up to 1 GB, and nothing clears it once Nobi is gone. The API keys you
   saved, the sign-in to ChatGPT, the token of your phone's bot and the addresses of your calendars stay in
   the keychain (`Nobi`) unless you remove them first, with **Remove** and **Sign out** in **Settings → AI**,
   **Disconnect** in **Settings → Safety** and **Remove** in **Settings → Cards → Day**.

### Where things live

| What | Where |
| --- | --- |
| App | `/Applications/Nobi.app` |
| Preferences | `~/Library/Application Support/Nobi/settings.json` (copies made before an import or a reset: `settings.bak-*.json`) |
| Notes and reminders of the day card, and the timers that run | `~/Library/Application Support/Nobi/agenda.json` and `timers.json` |
| Your other calendars and the last copy of each | `calendars.json` and `calendars` in the same folder |
| Where the window for videos stood | `cinema.json` in the same folder |
| Who is signed in to ChatGPT (the access itself is in the keychain) | `~/Library/Application Support/Nobi/chatgpt.json` |
| Your own sounds | `~/Library/Application Support/Nobi/sounds` |
| History | `~/Library/Application Support/Nobi/audit.jsonl` (+ `audit.1.jsonl`) |
| What agents deleted, kept to be restored | `~/Library/Application Support/Nobi/undo` |
| The file for voice commands, once downloaded | `~/Library/Application Support/Nobi/voice` |
| MCP servers as you allowed them | `~/Library/Application Support/Nobi/mcp-servers.json` |
| Fingerprints of texts you called fine, of sessions that read orders, of rules you turned down, and of what each project starts by itself | `fine-texts.json`, `wary-sessions.json`, `unwanted-rules.json` and `self-starts.json` in the same folder |
| When Nobi last looked for a new version, and when it last ended by accident | `update.json` and `accident.txt` in the same folder |
| Log | `~/Library/Application Support/Nobi/nobi.log` |
| Relay | `~/Library/Application Support/Nobi/bin/nobi-hook` |
| Relay socket | `~/Library/Application Support/Nobi/nobi.sock` |
| Claude Code hooks | `~/.claude/settings.json` (backups: `settings.json.bak-*`) |
| Codex and Cursor hooks | `$CODEX_HOME/hooks.json` or `~/.codex/hooks.json`; `~/.cursor/hooks.json` (backups: `hooks.json.bak-*`) |
| Gemini CLI hooks | `$GEMINI_CLI_HOME/.gemini/settings.json` or `~/.gemini/settings.json` (backups: `settings.json.bak-*`) |
| Qwen Code hooks | `$QWEN_HOME/settings.json` or `~/.qwen/settings.json` (backups: `settings.json.bak-*`) |
| Copilot CLI, Antigravity, Amp and OpenCode | the files named under [Other agents](#other-agents-optional) |

Finder hides `~/Library`: choose **Go → Go to Folder…** (⇧⌘G) and paste the path, or use the
buttons on **Settings → About**.

### Troubleshooting on a Mac

- **The island doesn't show my sessions.** Run the health check and restart Claude Code, as in
  [section 11](#11-troubleshooting).
- **Approval refused: not a physical click.** Screen Sharing and other remote-control tools,
  Universal Control (another Mac's keyboard and mouse) and accessibility tools such as Voice
  Control or Switch Control send clicks that macOS marks as coming from a program. Use the Mac's
  own mouse or trackpad, or switch off **Settings → Safety → Only a real click counts** (LOW and
  MEDIUM only; HIGH and CRITICAL always need a real hold). If an ordinary trackpad click is
  refused, please open an issue.
- **No notifications.** Allow them in **System Settings → Notifications**; a Focus mode can hide
  them too.
- **The media card shows nothing, or can't control the player.** Allow Nobi under **System
  Settings → Privacy & Security → Automation**.
- **Shortcuts don't work.** **Settings → Shortcuts** shows whether another app
  already owns a combination.
- **The island is on the wrong display.** Change **Display** in **Settings → Island**.
- **Start at login turned itself off.** Nobi checks its login entry at every start; if
  something outside Nobi removed it, the switch in **Settings → General** turns off to match.
  Switch it on again there.

## Linux

The setup wizard, connecting Claude Code, trying it out, the suggested settings and most of the
troubleshooting (sections 4–7 and 11) work the same way on Linux.

### Requirements

| | |
| --- | --- |
| Distribution | x86-64 with WebKitGTK 4.1: Ubuntu 22.04+, Debian 12+, Fedora 38+, Arch… |
| Desktop | X11, or Wayland through XWayland (GNOME, KDE Plasma, Xfce, Cinnamon…) — see [Wayland](#wayland) |
| Compositor | On X11, a compositing window manager: the island is a transparent window. GNOME, KDE Plasma and Cinnamon have one built in; on Xfce turn on **Window Manager Tweaks → Compositor**; on a bare window manager run one such as `picom`. Without one, Nobi cuts its window down to the island (square corners, no shadow), and the desktop mascot's down to the mascot and a narrow edge around it |
| Tray | GNOME needs the AppIndicator extension (Ubuntu has it already); most other desktops have a tray |

### Install

Download the `.deb` or the AppImage and `SHA256SUMS.txt` from the
[latest release](https://github.com/tahap0l/nobi/releases/latest), and check them in the
download folder:

```sh
sha256sum --check --ignore-missing SHA256SUMS.txt
```

Every file you downloaded must say `OK`. Where it was built,
`gh attestation verify <file> --repo tahap0l/nobi` tells you ([more](#2-download-and-verify)). Then either
install the package:

```sh
sudo apt install ./Nobi-x.y.z-linux-amd64.deb
```

or make the AppImage executable and run it:

```sh
chmod +x Nobi-x.y.z-linux-amd64.AppImage
./Nobi-x.y.z-linux-amd64.AppImage
```

### What's different on Linux

- **The window runs through X11.** Under Wayland, Nobi starts itself on XWayland so the island
  can sit at the top of the screen and stay above other windows. Programs it opens for you — a link
  in your browser, VS Code, the file manager — start the way they always do, natively on Wayland,
  and from the AppImage they get your desktop's own settings, not the ones the AppImage set up for
  itself (its GTK theme and modules, its GStreamer plugins). A `GDK_BACKEND` list that allows X11
  (`wayland,x11,*`, as some compositors' guides suggest) gets X11 first for Nobi alone, its
  fallbacks kept; a single backend you name stands. Set to `wayland`, the island can't place itself
  and the click guard stands down, as on a Wayland session without XWayland.
- **The island doesn't take the keyboard.** Clicking it leaves your terminal focused. It takes the keyboard
  only while you type in one of its text boxes (the assistant, the box for a message to an agent, the session
  search, the day card, the focus timer, and the answer and note boxes on question and plan cards), or when
  you open it with its own shortcut. When you leave the box — close it, or let the island fold — the keyboard
  goes back to the window that had it before.
- **HIGH and CRITICAL are approved in the terminal.** X11 lets any program running as you click
  through the real mouse, and nothing in such a click tells it from yours, so the island never
  approves a HIGH or CRITICAL request on Linux. Its card says why and offers **Hand to terminal**
  (**Hand to Cursor** for a Cursor request) and **Deny**: answer in the terminal, or in Cursor.
  LOW and MEDIUM requests are approved on the island as everywhere else.
- **The click guard** reads XInput2 raw events and asks the X server about the device behind every
  press: clicks from an XTEST device — what `xdotool` and similar tools use, including one a
  program adds later — are refused. It can't catch a program that presses through the real mouse
  device, which is why it only guards LOW and MEDIUM approvals here.
- **Go to window** asks the window manager to raise the window that belongs to the session's
  process chain. In tmux, WezTerm and kitty (with its remote control on) it opens the session's own pane
  there first.
- **The media card** works with every MPRIS player: Spotify, VLC, Firefox, Chromium, mpv with its MPRIS
  plugin. It only talks to a player that is already running; it never starts one. A button that a player
  offers and doesn't obey goes away until you start that player again.
- **Watching a video** needs a decoder that WebKitGTK doesn't bring along: `gstreamer1.0-libav` (Debian,
  Ubuntu; the `.deb` recommends it), `gstreamer1-plugin-libav` (Fedora), `gst-libav` (Arch) or
  `gstreamer-plugins-libav` (openSUSE). Where it is missing, the window says which one to install. The
  AppImage carries what it needs.
- **Your computer's own controls** on the System card go by what the desktop has. The volume, the loudspeaker
  and the microphones need PipeWire or PulseAudio with `pactl` (package `pulseaudio-utils`, or `libpulse` on
  Arch); with WirePlumber's `wpctl` alone there is no choice of loudspeaker. Dark and light work on GNOME, KDE
  Plasma and desktops that go by the same setting, a screenshot on GNOME, KDE, Xfce, MATE, Cinnamon and LXQt,
  brightness on a laptop's own screen. What your desktop doesn't offer has no button.
- **No dictation.** Linux has none of its own, so the assistant has no 🎙 button there.
  [Voice commands](#voice-commands) work all the same: those Nobi hears and understands itself.
- **Notifications** show a command as plain text, even where the notification server reads
  markup: nothing in it can turn into a link.
- **Secrets** (API keys, the sign-in to ChatGPT, the token of your phone's bot, your calendars' addresses) go
  to the Secret Service. GNOME Keyring or KWallet has to be installed and unlocked for that. Without one Nobi
  can't save a key or a token, and says so; signed in to ChatGPT you stay until Nobi closes.

### Wayland

On a Wayland session (the default on current Ubuntu, Fedora and KDE Plasma), Nobi's window runs
on XWayland and sees only what X11 shows it:

- **Global shortcuts** work only while an X11 (XWayland) window has the focus. Use the tray menu, or click the
  island, when a native Wayland window is in front. Or bind a key to a command in your desktop's own keyboard
  settings (GNOME: *Settings → Keyboard → View and Customize Shortcuts → Custom Shortcuts*; KDE: *System
  Settings → Shortcuts → Add New → Command*), which works everywhere: `nobi toggle` opens and folds the
  island, `nobi deny` denies the request on its card, `nobi stop` stops the agents that work, `nobi assistant`
  opens the mascot's bubble, `nobi look` opens it with a picture of your screen, `nobi listen` listens for a
  voice command and `nobi mascot` calls the desktop mascot or sends it away. (With the AppImage, write its
  path for `nobi`.) No command allows a request: any program could run it.
- **Go to window** can't find terminals and editors that run natively on Wayland (GNOME Terminal,
  Konsole and many more); it opens the session's folder instead. In tmux, WezTerm and kitty the session's
  pane is still the one you find when you go there yourself.
- **Quiet in full screen** doesn't notice native Wayland apps in full screen, and the mascot stays on the
  screen with them. For a presentation, switch Do not disturb on and hide the mascot for a while. That you
  type it knows only as far as the desktop tells X11 programs.
- **The mascot** can't be thrown or sit on windows: in such a session no program is told where the others'
  windows are, or when the button is let go. You can carry it, hide it behind the edge and call it as ever.
- **Look at my screen** goes through the desktop, which asks you once whether Nobi may. Say no, and GNOME
  remembers it and asks no more: take a screenshot yourself then and paste it into the bubble, or have GNOME
  ask every program anew with `busctl --user call org.freedesktop.impl.portal.PermissionStore
  /org/freedesktop/impl/portal/PermissionStore org.freedesktop.impl.portal.PermissionStore Delete ss
  screenshot screenshot`. The picture shows all displays at once: mark the part you mean.
- **The click guard** still refuses XTEST clicks from X11 programs. Input the compositor itself
  injects reaches XWayland as ordinary pointer input, though. GNOME and KDE inject only after a
  remote-desktop prompt; wlroots compositors (sway, Hyprland, river…) let any program inject
  through their virtual-pointer protocol, and there the guard can't tell such a click from yours.

Logging in to an X11 session (where your desktop offers one) avoids all of these. HIGH and CRITICAL requests
are approved in the terminal on X11 too.

### Update

[One click](#8-update) in **Settings → About** does it from 4.4 on, for the `.deb` and the AppImage: for
the `.deb` your system asks for your password, and an AppImage is replaced where it lies. By hand:
download the new files and check them as above. Quit Nobi from the tray, then install the new `.deb` with
`sudo apt install ./Nobi-x.y.z-linux-amd64.deb`, or replace the AppImage. If **Start at login** is on and
the new AppImage has a different file name, start the new one once by hand: Nobi points its login entry at
the AppImage it was started from. Only that path changes in the entry's `Exec=` line; what you added
around it (`env …`, `--minimized`) stays, and a wrapper script of your own there is left alone. Settings,
notes, history and hooks stay.

### Uninstall

The package manager runs as root and can't take the hooks out of your home folder, so do that
first. While the relay is still in place a forgotten hook does no harm, but once the relay is
deleted Claude Code reports a hook error on every step and Cursor blocks every shell and MCP
command.

1. Remove the hooks:

   ```sh
   nobi --remove-hooks                                # the .deb
   ./Nobi-x.y.z-linux-amd64.AppImage --remove-hooks   # the AppImage
   ```

   It removes only Nobi's own entries from the files of every agent you connected (see
   [Uninstall](#9-uninstall)), with a dated backup next to each, and shows no diff: it prints a line for each
   file, and ends with status 1 when one couldn't be cleaned. (If an agent asks to run it, Nobi scores it
   CRITICAL — here it's you.) To review each change instead, use **Settings → Agents**, and **Details → Remove
   connection…** on each agent's card.
2. If **Start at login** is on, switch it off in **Settings → General** (it is
   `~/.config/autostart/Nobi.desktop`).
3. Quit Nobi from the tray, then `sudo apt remove nobi`, or delete the AppImage.
4. To remove every trace, also delete `~/.config/nobi`, `~/.local/share/nobi`, `~/.local/state/nobi` and
   `~/.local/share/io.github.tahap0l.nobi` (the window's WebView data and cache). The deleted files Nobi still
   keeps are in `~/.local/share/nobi/undo`, up to 1 GB, and nothing clears them once Nobi is gone. The API
   keys you saved, the sign-in to ChatGPT, the token of your phone's bot and the addresses of your calendars
   stay in the Secret Service (`Nobi`) unless you remove them first, with **Remove** and **Sign out** in
   **Settings → AI**, **Disconnect** in **Settings → Safety** and **Remove** in **Settings → Cards → Day**.

### Where things live

| | |
| --- | --- |
| Settings (and copies of them made before an import or a reset: `settings.bak-*.json`), the day card's notes (`agenda.json`), your other calendars and the last copy of each (`calendars.json`, `calendars`), who is signed in to ChatGPT (`chatgpt.json`) and your own sounds (`sounds`) | `~/.config/nobi` (`$XDG_CONFIG_HOME/nobi` when that is set) |
| History, log, the relay, the MCP servers as you allowed them (`mcp-servers.json`), fingerprints of texts you called fine (`fine-texts.json`), of sessions that read orders (`wary-sessions.json`), of rules you turned down (`unwanted-rules.json`) and of what each project starts by itself (`self-starts.json`), when Nobi last looked for a new version (`update.json`) and when it last ended by accident (`accident.txt`), what agents deleted, kept to be restored (`undo`), the timers that run (`timers.json`), where the window for videos stood (`cinema.json`) and the file for voice commands, once downloaded (`voice`) | `~/.local/share/nobi` (`$XDG_DATA_HOME/nobi` when that is set) |
| The relay's socket | `~/.local/state/nobi/nobi.sock` (`/tmp/nobi-<uid>/` as a fallback) |
| The windows' WebView data and cache, with the list of sessions and the plan limits the island had last | `~/.local/share/io.github.tahap0l.nobi` |
| Start at login | `~/.config/autostart/Nobi.desktop` |
| The app (`.deb`) | `/usr/bin/nobi` |
| Claude Code, Codex, Cursor, Gemini CLI and Qwen Code hooks | `~/.claude/settings.json`, `$CODEX_HOME/hooks.json` or `~/.codex/hooks.json`, `~/.cursor/hooks.json`, `$GEMINI_CLI_HOME/.gemini/settings.json` or `~/.gemini/settings.json`, `$QWEN_HOME/settings.json` or `~/.qwen/settings.json` |
| Copilot CLI, Antigravity, Amp and OpenCode | the files named under [Other agents](#other-agents-optional) |

### Troubleshooting on Linux

- **Square corners, no shadow.** There is no compositor, so the island can't be transparent. Nobi cuts
  its window down to the island instead, and the desktop mascot's down to the mascot and a narrow edge
  around it, and says so once in the log. Turn on your desktop's compositor or start one (`picom`,
  `xcompmgr`), and Nobi switches to the full look by itself.
- **No tray icon on GNOME.** Install and enable the AppIndicator extension.
- **Shortcuts, Go to window or full-screen quiet don't work.** You are probably on Wayland: see
  [Wayland](#wayland).
- **Start at login turned itself off.** Nobi checks `~/.config/autostart/Nobi.desktop` at
  every start; if your desktop's autostart settings removed it or switched it off (`Hidden=true`,
  `X-GNOME-Autostart-enabled=false`), the switch in **Settings → General** turns off to match.
  Switch it on again there.
- **A HIGH or CRITICAL card has no Allow button.** That is on purpose on Linux (see
  [What's different on Linux](#whats-different-on-linux)): choose **Hand to terminal** and answer
  in the terminal, or deny the request.
- **Approval refused: not a physical click.** Remote-desktop tools and `xdotool` send XTEST clicks, which the
  guard refuses. Use the real mouse, or switch off **Settings → Safety → Only a real click counts** (LOW and
  MEDIUM only). If you swapped the mouse buttons (left-handed, with `xmodmap` or `xinput`), the guard follows
  the button that acts as the primary click.
- **The log** is `~/.local/share/nobi/nobi.log`.
