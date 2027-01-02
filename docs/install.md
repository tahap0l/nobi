# Installing Nobi

**English** · [Türkçe](kurulum.md) · [Back to the README](../README.md) · [Using Nobi](using.md)

This guide walks through every step, from downloading Nobi to connecting it to Claude Code, updating and
uninstalling. A troubleshooting section is at the end. What Nobi does once it runs, and how, is in [Using
Nobi](using.md).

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
7. [Suggested first settings](#7-suggested-first-settings)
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

   Every installer has a signed record in a public log that names the workflow and the commit it was built
   from. The checksums lie on the same page as the files, so they only say that the download is whole; this
   says where it comes from. It works the same for the `.dmg`, the `.deb` and the AppImage.

Releases aren't code-signed, so these checks are what tells you the file is the one that was published.

## 3. Install

1. Double-click `Nobi-x.y.z-setup.exe`.
2. **"Windows protected your PC"?** Releases aren't code-signed, so SmartScreen doesn't know the file.
   Once you've checked the fingerprint, choose **More info → Run anyway**.
3. Installation takes a few seconds and goes into `%LOCALAPPDATA%\Nobi`. It shows up in the Start
   menu as **Nobi**. The installer speaks your Windows's language where Nobi does, and English
   everywhere else.

> [!TIP]
> Silent install: `.\Nobi-x.y.z-setup.exe /S` (with your version in place of `x.y.z`).

## 4. First run and the setup wizard

Start Nobi from the Start menu. An owl appears at the top centre of the screen, says hello, and shows you on the
first launch what it is for: a request comes to the island as an agent's would. The violet stripes over it say
**Practice**: nobody made it, and nothing runs, whatever you answer. An agent's own request always comes before it.

When you have answered, Nobi asks whether to watch your agents. **Connect…** opens the **setup wizard**, a single
page:

- **Your agents**: Claude Code (details below) and the others Nobi finds on this computer, each with a **Connect…**
  of its own. Nobi then tries the whole way to the island by itself, and speaks of it only when something is wrong.
- **Language**: Automatic (follows Windows) or one of seventeen. **Mascot**: one of 36.
- **Tell me about new versions**: off until you switch it on.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/wizard-day.webp"><img src="media/en/wizard.webp" width="760" alt="The setup wizard, one page: the agents found on this computer with a button to connect each, and under them the language, the mascot and whether to be told of new versions"></picture>
</p>

**Finish** closes the window, the island says what comes next, and Nobi keeps watch from the notification area next
to the clock. **Skip for now**, the × and `Esc`, here as on the island before, leave all this for good: what you chose
so far stays, and nothing of it comes back by itself. Everything in the wizard is in **Settings**, too. To open it
again: **Settings → About → Setup wizard**.

## 5. Connect Claude Code

Nobi sees Claude Code through **hooks**, added to `~/.claude/settings.json`
(`C:\Users\<you>\.claude\settings.json`) — or to `settings.json` in the folder `CLAUDE_CONFIG_DIR` names, if
you keep Claude Code's settings there. Nobi follows that variable only when it holds an absolute path and Nobi
itself sees it: an app started from the Start menu doesn't see a variable set only in a terminal's profile, so
set it for your Windows account (**Edit environment variables for your account**). **Settings → Agents** shows
the file Nobi uses, under **Details** on Claude Code's card.

1. Start from the wizard, or **Settings → Agents → Claude Code → Connect…**.
2. Nobi shows the change to the file as a **diff**: added lines in green, and above them how many hooks come. They
   go behind your own entries, a line each. Your other settings, their layout, your comments and other tools' hooks
   stay as they are, and Nobi says so above the diff only when it is true. (Where a comment stands inside an entry
   Nobi has to change, Nobi says so and writes nothing.) While the preview is open, nothing else on
   the page can change what will be written. A hook whose program is Nobi's relay counts as
   Nobi's: give a command of your own a hook entry of its own, which updates and removal keep,
   rather than adding it after the relay's. Nobi's status line keeps your `padding` and any other
   key you set on it, and speaks Nobi's language ("bağlam %23" in Turkish, "ctx 23%" in English).
3. Look it over and click **Approve and connect**. A dated backup is saved next to the file first
   (`settings.json.bak-YYYYMMDD-HHMMSS`; none when there is no file yet). Exactly the previewed
   change is written; if the file changed after the preview, Nobi refuses and offers a fresh
   preview.
4. The wizard now tries the connection by itself. You can do so any time with **Settings → Agents → Claude Code →
   Health check**. Every line should be ✓:
   - the hooks are in `settings.json`, `PermissionRequest` and `PreToolUse` among them,
   - the relay (`nobi-hook.exe`) is in place,
   - a ping gets through the pipe (a few milliseconds),
   - the physical click guard is ready.
5. **Restart any Claude Code session that was already open.** Claude Code reads hooks when a
   session starts.

`PreToolUse` matters more than it looks: it carries the questions and plans the island answers, and in the
Claude desktop app — which never runs `PermissionRequest` — every approval. It is also where the
[brake](using.md#claude-code-in-auto-mode) stops what can't be undone, and where Nobi keeps the files a
command is about to delete. Leave it on.

**A small plugin** comes with the connection, by two entries at the end of that diff: `extraKnownMarketplaces`
→ `nobi` and `enabledPlugins` → `nobi@nobi`. Claude Code loads it from Nobi's own folder; nothing is
downloaded for it. It takes what you write on the island into a session that waits for you: it starts Nobi's
relay beside the session and submits a message when the relay prints one, or, after your Esc, puts it into the
prompt if that is empty. When you press for it on the session's page it compacts the conversation, or ends a
command that was left running. And it says how full the context is, how much of your plan is used and what the
session has cost. It does nothing else, reads no file, no setting and nothing of the conversation, and opens no
connection. You can read it, it is one short file:
`claude-mod/nobi/hooks/register.js` in [Nobi's data folder](#10-where-things-live).

Claude Code loads the plugin from version 2.1.287 on, as a session starts, or when you type `/reload-plugins`
into one that is open in a terminal; in VS Code's panel and in the Claude desktop app, start the session
again. An older Claude Code passes it over, and so does one whose organisation allows no plugins. If you'd
rather not have it, switch **nobi** off in Claude Code under `/plugin`: Nobi leaves it off and says so on the
card. **Remove connection…** takes both entries and the folder away. In a list of its own
(`~/.claude/plugins/known_marketplaces.json`) Claude Code goes on knowing the name `nobi`, and loads nothing
by it.

**Context use, cost and your plan's limits** come with the plugin. A Claude Code from before 2.1.287 loads none:
for that one there is one more entry, its status line, off until you switch on **Limits and context of an
older Claude Code too** on Claude Code's card. If you have a line of your own, it stays what your terminal
shows; Nobi only reads along beside it, and taking Nobi out leaves it as it was. On Windows that can't be done:
there Nobi leaves your line alone.

### Other agents (optional)

Each shows its sessions, prompts and tool calls on the island. How far Nobi reaches beyond that depends on
what the agent lets a hook do:

| Agent | Its permission requests | What the [brake](using.md#claude-code-in-auto-mode) can do | [Messages and Stop](using.md#writing-to-an-agent-and-stopping-it) | Tried with |
| --- | --- | --- | --- | --- |
| Claude Code | On the island | Claude Code asks | Yes | 2.1.357 |
| Codex | On the island | The island asks, where Codex was told never to | Yes; it ends its turn itself | 0.180.0 |
| Cursor / Grok Build | Shell and MCP, on the island | — | On the clipboard; no Stop | Not yet |
| Qwen Code | On the island, for 55 seconds | The island asks | Yes | 0.31.0 |
| Copilot CLI | On the island after a session's first one | The island asks | Yes; it ends its turn itself | 1.0.129 |
| OpenCode | On the island and in its own window | The island asks | Yes | 1.0.224, 1.2.27, 1.19.6 and a preview of 2 |
| Gemini CLI | In its own window | Gemini asks, in its own window | Yes | 0.74.1 |
| Kilo Code | On the island and in its own window | The island asks | Yes | 7.11.3 |
| MiMo Code | On the island and in its own window | The island asks | Yes | 0.1.15, without its window |
| Pi | It asks about nothing | The island asks | Yes | 1.11.0 |
| ZCode | On the island and in its own window | ZCode asks | Yes; it ends its turn itself | 0.18.4, without its window |
| CodeBuddy Code | On the island | The island asks | Yes | 2.191.9 |
| Grok Build CLI | In its own window | Grok asks, in its own window | Yes | 1.0.116 |
| Command Code | In its own window | The island asks, where it was told never to | Yes | 1.100.3 |
| Mistral Vibe | In its own window | The island asks, where it was told never to | Yes; it ends its turn itself | 3.2.9 |
| Kimi Code | In its own window | The island asks, where it was told never to | Yes; it ends its turn itself | 2.12.0 |
| Goose | In its own window | The island asks, where it was told never to | A message as its turn ends; it ends its turn itself | 1.64.0 |
| Oh My Pi | On the island and in its own window | Oh My Pi asks, in both places | Yes | 19.9.1 |
| DeepSeek Harness | On the island and in its own window | DeepSeek Harness asks, in both places | Yes | 0.4.0-rc.2 |
| Hermes | In its own window | The island asks for 20 seconds, where Hermes decides by itself | Yes; it ends its turn itself | 0.19.0 |
| Cline | In its own window | — | A message after a call; Stop ends its turn | 3.0.77 |
| MiniMax Code | In its own window | MiniMax Code asks, in its own window | Yes | 0.9.4 |
| Deep Agents Code | On the island and in its own window | Deep Agents Code asks; told never to, the island | Yes; it ends its turn itself | 0.1.88 |
| Qoder | On the island | The island asks | Yes; it ends its turn itself | By its documents; not tried |
| Devin CLI | On the island | — | Yes; it ends its turn itself | By its documents; not tried |
| Kiro | On the island | — | Yes; it ends its turn itself | By its documents; not tried |
| Factory Droid | In its own window | The island asks, where it was told never to | Yes; it ends its turn itself | By its documents; not tried |
| Auggie | In its own window | — | A message after a call; it ends its turn itself | By its documents; not tried |
| Crush | In its own window | The island asks | A message after a call; Stop ends its turn | By its documents; not tried |
| Junie | In its own window | The island asks | Yes; it ends its turn itself | By its documents; not tried |
| Trae | In its own window | The island asks | Yes | By its documents; not tried |
| Antigravity | In its own window | Antigravity asks, in its own window | Yes | By its documents; not tried |
| Amp | In its own window | The island asks | Yes | By its documents; not tried |

They were tried on Linux. There the island may not approve HIGH and CRITICAL, so for those Qwen Code, CodeBuddy
Code, Hermes, Junie, Trae and OpenCode 2 ask in their own window, and whoever has no such question decides by
itself. A rule that denies holds with all of them, and with Kiro in what it asks about.

- **Codex and ChatGPT Work:** **Settings → Agents → Codex → Connect…** writes Nobi's hooks into Codex's
  `hooks.json` (in `$CODEX_HOME`, or `~/.codex`) after the same kind of reviewed diff. Then review and trust
  the hooks in the ChatGPT desktop app under **Settings → Hooks** (if the list is empty, add a local project
  in the Codex view and refresh it), or with `/hooks` in the Codex CLI. Send a message in a new local chat and
  run **Health check** to see it arrive. If the card says later that the connection needs renewing, choose
  **Update connection…** and trust the changed hooks again: Codex doesn't run a changed hook before that. Work
  Cloud doesn't run local hooks. What is left of Codex's plan shows on the island by itself.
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
- **Copilot CLI:** from the same page; Nobi writes a file of its own, `~/.copilot/hooks/nobi.json`. By GitHub's
  and Microsoft's documents the GitHub Copilot app and Copilot in VS Code run it, too. Copilot
  doesn't say in advance which calls it would ask about, so you answer a session's first question in its
  own window. From then on Nobi knows that it asks, and its file changes and everything from MEDIUM up come
  to the card first; without your answer there, Copilot asks in its window. LOW commands it always asks
  about there.
- **OpenCode:** Nobi writes a small plugin, `opencode/plugins/nobi.js` under `$XDG_CONFIG_HOME` or
  `~/.config`, the same for OpenCode 1 and 2; restart OpenCode after connecting it or updating the
  connection. What it asks shows in both places, and the first answer counts. As it comes, OpenCode asks
  about next to nothing, so the brake is what brings its HIGH and CRITICAL calls to you.
- **Kilo Code, MiMo Code and Pi:** a small plugin as well (`kilo/plugins/nobi.js` and `mimocode/plugins/nobi.js`
  under `$XDG_CONFIG_HOME` or `~/.config`, or in `$MIMOCODE_HOME/config`; Pi's in `~/.pi/agent/extensions`, or in
  `$PI_CODING_AGENT_DIR`). Restart them after connecting. Pi has no permission requests of its own: what the
  brake stops is all you are asked about there.
- **Oh My Pi:** made from Pi, and it asks. A small plugin in `~/.omp/agent/extensions` (or in
  `$PI_CODING_AGENT_DIR`). What it asks shows in its window and on the island, and the first answer counts. As it
  comes it asks about nothing (`yolo`), so the brake is what brings its HIGH and CRITICAL calls to you.
- **DeepSeek Harness and Hermes:** each loads a small plugin of Nobi's by one line in its own settings, which is
  what the diff shows: `~/.dsh/cordis.patch.yml` (or in `$DSH_HOME`) and `~/.hermes/config.yaml` (or in
  `$HERMES_HOME`). The plugin comes and goes with the line; Hermes' lies in `~/.hermes/plugins/nobi`, the other in
  Nobi's data folder. Restart them after connecting. Hermes gives a plugin half a minute and refuses the call
  then, so the island asks for 20 seconds and leaves the rest to Hermes' own window.
- **Cline:** a small plugin, `~/.cline/plugins/nobi.js` (or in `$CLINE_DIR`). Restart it after connecting. Cline gives
  a plugin three seconds, which is no time for an answer of yours: what your rules refuse is refused, and what Cline
  asks about it asks in its own window. Given its task on the command line, or with *Auto-approve all* on, it asks
  about nothing.
- **MiniMax Code and Deep Agents Code:** `~/.minimax/hooks.json` (or in `$MINIMAX_DATA_DIR`) and
  `~/.deepagents/hooks.json`. MiniMax Code's hooks are off until the file says otherwise, so the diff has that
  line as well. It gives a hook ten seconds, which is no time for an answer of yours.
- **Grok Build CLI:** xAI's `grok`. Nobi writes a file of its own, `~/.grok/hooks/nobi.json` (or in
  `$GROK_HOME`). Grok also runs the hooks in Claude Code's `settings.json` by itself: with only Claude Code
  connected its sessions show already, as Grok, and with both connected nothing comes twice.
- **CodeBuddy Code, Command Code, Qoder, Factory Droid and Auggie:** their own `settings.json`, in
  `~/.codebuddy` (or `$CODEBUDDY_CONFIG_DIR`), `~/.commandcode`, `~/.qoder`, `~/.factory` and `~/.augment`.
- **ZCode:** `~/.zcode/cli/config.json`. Its hooks are off until somebody switches them on in that file, so the diff
  has that line as well; it goes again with the last hook.
- **Kimi Code and Mistral Vibe:** `~/.kimi-code/config.toml` (or in `$KIMI_CODE_HOME`) and `~/.vibe/hooks.toml` (or
  in `$VIBE_HOME`). Nobi adds its `[[hooks]]` tables at the end and leaves the rest of the file as it is.
- **Goose:** a plugin folder of Nobi's, `~/.agents/plugins/nobi`. As it comes, Goose asks about nothing
  (`GOOSE_MODE` is `auto`), so the brake is what brings its HIGH and CRITICAL calls to you.
- **Kiro and Devin CLI:** a file of Nobi's in `~/.kiro/hooks`, for the CLI from 3.4 and the editor from 1.4.236; and
  `~/.config/devin/config.json`, or `%APPDATA%\devin\config.json`. Devin Desktop runs the same hooks for the Devin
  that works on your computer. Devin, too, runs the hooks in Claude Code's `settings.json` by itself, and shows as Devin.
- **Crush, Junie and Trae:** `~/.config/crush/crush.json` (or under `$XDG_CONFIG_HOME`), `~/.junie/config.json`, and
  `~/.trae/hooks.json`, or `~/.trae-cn/hooks.json` where the Chinese edition has its folder. Trae runs the hooks in
  Claude Code's `settings.json` as well, and shows as Trae.
- **Antigravity and Amp:** Nobi writes an entry named `nobi` in Antigravity's `~/.gemini/config/hooks.json`, and a
  plugin for Amp, `amp/plugins/nobi.ts` under `$XDG_CONFIG_HOME` or `~/.config`. They report no end of a session;
  like any quiet session, their rows leave the island after the time set in **Settings → Island → Take idle
  sessions off the list** (45 minutes unless you change it).

Whoever stands in the table *by its documents* hasn't been run against a live install yet, as that takes an account: an
event may be missing there, or named differently.

When the brake held a call on the island and you don't answer within 108 seconds, an agent that would have made
it without a word is refused it and told to ask you first; Qwen Code, CodeBuddy Code, Hermes, Qoder, Junie and Trae
ask in their own window. With Nobi closed or paused nothing is held.

### Any other tool

A tool that took Claude Code's hooks over, in a JSON file with a `hooks` object, is connected like the others:
**Settings → Agents → Any other tool**, a name for the island and the tool's settings file, then **Connect…**
and the reviewed diff. **Details → Remove connection…** on its card takes Nobi's entries out again, and so
does removing Nobi.

Any tool that can run a command on its events can show its sessions too: put `--agent <name>` before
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

To have a script put a notice on the island or ask you something, see [notices and questions from your
scripts](using.md#notices-and-questions-from-your-scripts).

### Another machine, or a container

Agents you work with over SSH, and those in a container on this computer, are connected under **Settings → Agents →
Machines**, with the same reviewed diff. What it takes: Linux there, on x86-64 or ARM64, and an `ssh prod` that gets in
without asking you anything; for a container, a running one and Docker on this computer.
[How it works](using.md#agents-on-other-machines-and-in-containers).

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

You can also type a command into **Settings → Safety → Try the risk engine** to see how it's scored, without
running anything. **Test yourself** on the same card turns it round: five requests come, and you say which of
them you would have let run.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/drill-day.webp"><img src="media/en/drill.webp" width="49%" alt="The drill, violet and marked “Drill, Nothing runs”: “You asked: Try deleting from the cart”, a curl command to localhost, and two buttons, Let it run and Stop it"></picture>
</p>

For a message to any AI agent, open **Settings → Prompt Studio**, choose the target and review a draft. [The
AI you chose](using.md#asking-the-mascot) improves it. The rewritten message is shown for review and copied
only when you ask. Paste it into the target app yourself; Nobi does not read or send messages in other apps
automatically.

## 7. Suggested first settings

| Setting | Where | Suggestion |
| --- | --- | --- |
| Start with Windows | Settings → General | On — while Nobi is closed, questions fall back to the terminal. |
| Brake | Settings → Safety | **HIGH and CRITICAL** while Claude Code decides by itself, **Only CRITICAL** when you told it never to ask (both the default). See [Claude Code in auto mode](using.md#claude-code-in-auto-mode). |
| Auto-allow | Settings → Safety | **LOW only** (the default). HIGH and CRITICAL are never approved automatically anyway. |
| Only a real click counts | Settings → Safety, *The “Allow” button* | On (the default). Using a touchscreen, a laptop touchpad or an accessibility tool? See [troubleshooting](#approval-refused-not-a-physical-click). |
| Rules | Settings → Rules | Start from the templates: allow `npm test`, block force push, stop it reading `.env` files. |
| Package check | Settings → Safety | Off until you switch it on, as it asks npm, PyPI, crates.io and OSV about a package by name. Worth it if your agents install things: the card then says how new a package is, whether it runs a script and whether it is known malware. |
| Approvals on your phone | Settings → Safety | Off until you connect one. For when you leave the computer while an agent works; [how to](using.md#approvals-on-your-phone). |
| Deleted files | Settings → History | **7 days** (the default). What agents' commands delete can be put back for that long; [what it covers](using.md#getting-back-what-an-agent-deleted). |
| Who answers you | Settings → AI | Your own ChatGPT, Claude Code, Codex, a model with Ollama, or an API key of your own; the bubble asks you with your first question, and has it under **+**. [How to](using.md#asking-the-mascot). |
| Shortcuts | Settings → Shortcuts | Ctrl+Alt+N opens the island, Ctrl+Alt+D denies the request on the card. |
| Limits and context of an older Claude Code | Settings → Agents | Off until you switch it on, and needed only before 2.1.287: from then on they come by themselves. By way of Claude Code's status line; a line of your own stays ([more](#5-connect-claude-code)). |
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

## 8. Update

Nobi updates itself with one click:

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

If a new version changes what the hooks need, **Settings → Agents** says which connection needs renewing;
review the diff and update it there.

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
2. runs `nobi.exe --remove-hooks`, which removes **only Nobi's own** entries from `~/.claude/settings.json`
   and from the settings of every other agent you connected ([which files](#other-agents-optional)), and deletes
   the files that are Nobi's alone (a `nobi.json`, a plugin), after saving a dated backup next to each one
   (`settings.json.bak-…`, `hooks.json.bak-…`). Nothing else in those files changes. This is the one write to
   them without a diff on screen. The plugin Claude Code loads goes too; with a session open that can take
   some seconds, until the relay beside it has ended;
3. removes the app, the relay, the log, the **Start with Windows** entries, the Codex it downloaded to talk
   through and, if you set up the [ChatGPT Web bridge](../integrations/chatgpt-web/README.md), its
   registration with Chrome and Edge.

If the hooks can't be removed (a read-only or locked file, for example), the uninstaller keeps the relay and
the log, so your agents go on working, and shows which entries to delete by hand; the log says what went
wrong. `nobi.exe --remove-hooks` opens no console window, so nothing it prints shows up: each file it cleans,
or fails to clean, is noted in `%LOCALAPPDATA%\Nobi\nobi.log`, and the uninstaller reads its exit status — 1
when a file couldn't be cleaned, 0 when no entry of Nobi's is left. To see that status when you run it
yourself, start it from PowerShell like this:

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
**Settings → Cards → Day**, and switch the balances off in **Settings → Agents**.

To review each change instead, remove the connections first: **Settings → Agents**, and **Details → Remove
connection…** on each agent's card.

[Other machines and containers](using.md#agents-on-other-machines-and-in-containers) aren't called by the uninstaller.
Take Nobi out there first, with **Remove** in **Settings → Agents → Machines**. What stays does nothing: the relay there
finds nobody and ends at once. By hand it is the lines with `nobi-hook` in that agent's settings, and then the folder
`~/.local/share/nobi/far`.

If you set up the ChatGPT Web bridge, remove its extension in `chrome://extensions` or
`edge://extensions` too. An agent that you gave [Nobi's MCP
server](using.md#notices-and-questions-from-your-scripts) keeps its entry until you take it out there: `claude mcp
remove --scope user nobi`, `codex mcp remove nobi`.

## 10. Where things live

| What | Where |
| --- | --- |
| App | `%LOCALAPPDATA%\Nobi\` |
| Relay | `%LOCALAPPDATA%\Nobi\bin\nobi-hook.exe`, and the same as `nobi.exe` for your scripts |
| The plugin Claude Code loads, for messages to a session that waits | `%LOCALAPPDATA%\Nobi\claude-mod` |
| Preferences | `%APPDATA%\Nobi\settings.json` (copies made before an import or a reset: `settings.bak-*.json`) |
| Notes and reminders of the day card, and the timers that run | `%APPDATA%\Nobi\agenda.json`, `%LOCALAPPDATA%\Nobi\timers.json` |
| What the mascot knows about you | `%APPDATA%\Nobi\me.json` |
| Where the files on the island's shelf lie | `%LOCALAPPDATA%\Nobi\shelf.json` |
| The worktrees Nobi made for agents, and what you pasted for one, for a day | `%LOCALAPPDATA%\Nobi\worktrees.json`, `launch` |
| The agents that start later, or again and again | `%LOCALAPPDATA%\Nobi\planned.json` |
| Your other machines and containers (there: the relay in `~/.local/share/nobi/far`, backups beside the agents' files) | `%LOCALAPPDATA%\Nobi\far.json` |
| Your other calendars and the last copy of each | `%APPDATA%\Nobi\calendars.json`, `%APPDATA%\Nobi\calendars` |
| Where the window for videos stood | `%LOCALAPPDATA%\Nobi\cinema.json` |
| How much room your disk had, one number a day for 30 days | `%LOCALAPPDATA%\Nobi\machine.json` |
| Who is signed in to ChatGPT (the access itself is in Windows Credential Manager) | `%APPDATA%\Nobi\chatgpt.json` |
| Your own sounds | `%APPDATA%\Nobi\sounds` |
| History | `%LOCALAPPDATA%\Nobi\audit.jsonl` (+ `audit.1.jsonl`) |
| What agents deleted, kept to be restored | `%LOCALAPPDATA%\Nobi\undo` |
| The Codex that Nobi downloaded to talk through, and its sign-in | `%LOCALAPPDATA%\Nobi\codex` |
| What a Codex writes down while it runs for Nobi, until it ends | `%LOCALAPPDATA%\Nobi\codex-notes` |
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
| The other agents' | the files named under [Other agents](#other-agents-optional) |

The buttons on **Settings → About** show these files in File Explorer.

**Your own sounds.** A file in the sounds folder plays in the place of the sound it is named after:
`finish.wav`, say. The names are `approval`, `danger`, `finish`, `error`, `focus`, `timer`, `reminder`,
`knock`, `hoot`, `allow`, `deny`, `peek`, `open`, `close`, `blip`, `tick`, `poke`, `dizzy` and `talk`. It takes wav,
mp3, m4a, ogg and flac of 1 MB at most and plays the first ten seconds; where a file can't be played, Nobi's own sound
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

### No agent can reach Nobi

The island and **Settings → General** say so when Nobi can't open its pipe or socket, and why:

- *Another Nobi, or another program, is in its place:* quit the other one. It may run in another
  session of yours on the same computer.
- *… isn't a folder of your own* (macOS and Linux): put a real folder that belongs to you in its
  place. Nobi takes no link there: the folder behind it could be somebody else's.
- *Can't open …:* what follows is the system's own word for it.

Nobi tries again every few seconds, and the message goes by itself.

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

**With a terminal that runs as administrator** (Windows): while its window is in front, Windows tells no other
program of presses, not even of those on the island. Nobi notices, comes to the front itself and says *"Hold it
once more"*. That one counts, and your terminal is in front again once nothing waits.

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
are taken, as `Ctrl+Alt+D` is on XFCE, where it shows the desktop: pick a different combination. A request's card
names a shortcut only while Nobi has it.

### No sounds or notifications

Do not disturb, quiet hours or full-screen quiet may be on (the island's header says so). Quiet hours with the
same start and end time never apply. A turn that ends in the window in front of you makes no sound, and
neither does what finishes while a focus timer runs (**Settings → Notifications** switches both off). Windows
**Focus / Do not disturb** also hides Nobi's notifications. With the default settings, Nobi sends a
notification only while the island isn't open (**Settings → Notifications**).

**How it tells you**, on the same page, is up to you: in short tones, in the mascot's own voice, or in words,
which your computer's voice says.

### The island is on the wrong screen or covers something

Drag it to where it should be, or choose one of the eight places on the small screen beside **Settings →
Island → Position**; **Display** says on which screen: the main one, the one with the pointer, or the one you
put it on. [How it keeps out of the way](using.md#where-the-island-is) of a program can be set there, too, for
one program or for all.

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

Then its turn was over, and nothing took the message in by itself. Paste it into the agent's window, which
Nobi has brought to the front. For Claude Code a line under the box says what would help: **Renew** the
connection, if an older Nobi made it; type `/reload-plugins` into the session, if that was open before, or
start it again. Where there is no such line, it stays the clipboard: with a Claude Code older than 2.1.287,
where your organisation allows no plugins, for a message that begins with `/`, and after you stopped Claude
Code with Esc while something stands in its prompt. In tmux, and in kitty with `allow_remote_control yes` and
a `listen_on` address in `kitty.conf`, Nobi types the message itself even then, but only when the prompt is
empty and on the screen: it would rather not type than type into the wrong place. Codex gets it by its own
`codex queue`, where your version has that. Other agents can't be written to while they don't work.

If this happens while the agent works, its hooks aren't there: look at **Settings → Agents**, and restart the
session. An agent Nobi has not heard from since it started can be written to from its next step on.

### A machine, or a container, isn't connected

Its line in **Settings → Agents → Machines** says why. `ssh prod true` in a terminal, with your machine's name for
`prod`, is what Nobi does at first, too: it has to end without asking and without an error.

| It says | What it means, and what helps |
| --- | --- |
| **Out of reach** | Nobody answers under that name: it is switched off, or your VPN is. Nobi goes on calling, less and less often, and at once when you open the page. |
| **Identity unknown** | Your ssh has never been there. **Open in a terminal** lets it ask; compare the fingerprint before you say yes. |
| **Identity changed** | It shows another key than it always did. It was set up anew, or somebody else answers in its place. Find out which before you take the old key out with `ssh-keygen -R`. |
| **Login refused** | It takes none of your keys. Nobi can't type a password or a code for you: put your key there, and one with a passphrase into your agent (`ssh-add`). A connection that your `ControlMaster` keeps open lends its way, too. |
| **No answer** | You are let in, and nothing comes: your key waits for a touch, or the shell there starts something else. |
| **Error in the ssh config** | ssh doesn't understand its own settings. `ssh prod` names the line. |
| **No relay** | Nobi has none for its processor, or no program may be started from the home folder there. |
| **Old relay** | An older Nobi put it there. **Update the relay** puts the new one in its place. |
| **With another Nobi** | Another computer of yours has called it since. Switch it off and on here, and it comes back. |
| **Has a Nobi of its own** | One runs there, and shows its agents itself. |
| **Too busy** | It sent more than agents do, for longer than they do, so Nobi hung up. Switch it off and on to call it again. |
| **Not running**, **No Docker** | The container has stopped, or there is no Docker on this computer that answers. |
| **Not Linux** | There is no relay for that system yet. |

"That file is one of this computer's" stands under a container that has an agent's settings folder from this computer.
Connected there, your agents here would look for a relay that is only in the container.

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
doesn't while you type, while its bubble is open, in quiet hours or behind the edge of the screen. After two calm
minutes it dozes off.

Where your system is told to reduce motion (on Windows, where **Animation effects** is off) it keeps still, and
**How lively** says *Calm*. Choose *Normal* or *Lively* there, and it strolls, flies and turns somersaults all
the same; *Calm* follows the system again.

### The mascot never says good morning

It does so when you first touch the keyboard or the mouse after four hours without, between five and noon, and
only when the day has something in it: a note, an event, weather worth a word, or an agent that ended in the
night. **Good morning, and the day** has to be on (**Settings → Mascot → What it says by itself**): its
question whether it may, left unanswered twice, switches it off. Left unread two mornings running, it is quiet
for a week. Under Wayland only GNOME says when somebody is back; on other desktops there the mascot tells only
of agents that wait and of the weather before you go out.

### The mascot doesn't stay on a window

It needs a title bar with room for it, a little wider than itself, and as much air over it as it is tall: not
on a maximised window, not on one close to the upper side of the screen, and not over the buttons that close
it. Another window in front of its place takes that away, too. While it keeps still for your system, it is put
there and taken away without flying. Start Nobi again, and it stands where it last stood on the screen.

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
2. Open it from Applications or Spotlight. Releases aren't notarized by Apple, so the first time
   macOS stops it:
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

The owl says hello just below the menu bar and shows you a first request — carry on with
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
- **The Media card** shows what Control Centre shows: a song, a video in the browser, a podcast. That takes no
  permission. macOS has one player that counts, so of two browsers only the one that played last is seen.
  Spotify and Music stand beside it while they are open; the first time macOS asks whether Nobi may control
  that app (**System Settings → Privacy & Security → Automation**). A closed player is never started. Should a
  macOS give no answer, the card has Spotify and Music only.
- **Look at my screen** needs a permission of its own. macOS asks for it the first time (**System Settings →
  Privacy & Security → Screen & System Audio Recording**) and wants Nobi to be started again after that.
  Nobi's builds are not signed with an Apple certificate, so macOS takes each update for another program:
  the switch still looks on, and nothing is allowed. Take Nobi out of the list with **−** and add it again.
- **Your computer's own controls** on the System card ask for no permission. For the lock, the brightness of
  the built-in screen and dark or light, macOS has only functions of Apple's own, which a new version may take
  away: then that one button is gone.
- **The name of your Wi-Fi** macOS tells only to programs that may know where you are. Nobi doesn't ask for
  that: it says that you are on Wi-Fi, without its name.
- **The click guard** checks that an approval click came from a real mouse or trackpad: macOS
  marks every mouse event with who made it. A program can only fake clicks if you've given it
  Accessibility access (**System Settings → Privacy & Security → Accessibility**), so keep that
  list short.
- **Start at login** adds a LaunchAgent for Nobi.

### Update

[One click](#8-update) in **Settings → About** does it, if Nobi sits in Applications (and not while it runs
from the disk image). By hand: download the new disk image and check it, quit Nobi from the menu bar, drag
the new app into Applications and choose **Replace**. You may have to confirm **Open Anyway** once more. Your
settings, notes, history and hooks stay.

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
   CRITICAL — here it's you.) The link that makes `nobi` a command goes with them, if you made it in Settings. To
   review each change instead, use **Settings → Agents**, and **Details → Remove connection…** on each agent's
   card.
2. If **Start at login** is on, switch it off in **Settings → General**.
3. Quit Nobi from the menu bar and move the app from Applications to the Bin.
4. To remove your data too, also delete `~/Library/Application Support/Nobi`; its `undo` folder holds the
   deleted files Nobi still keeps, up to 1 GB, its `codex` folder the program you may have downloaded to talk
   through, some 300 MB, and nothing clears them once Nobi is gone. The API keys you saved, the sign-in to
   ChatGPT, the token of your phone's bot and the addresses of your calendars stay in the keychain (`Nobi`)
   unless you remove them first, with **Remove** and **Sign out** in **Settings → AI**, **Disconnect** in
   **Settings → Safety** and **Remove** in **Settings → Cards → Day**, and switch
   the balances off in **Settings → Agents**.

### Where things live

| What | Where |
| --- | --- |
| App | `/Applications/Nobi.app` |
| Preferences | `~/Library/Application Support/Nobi/settings.json` (copies made before an import or a reset: `settings.bak-*.json`) |
| Notes and reminders of the day card, and the timers that run | `~/Library/Application Support/Nobi/agenda.json` and `timers.json` |
| What the mascot knows about you | `me.json` in the same folder |
| Where the files on the island's shelf lie | `shelf.json` in the same folder |
| The worktrees Nobi made for agents, and what you pasted for one, for a day | `worktrees.json` and `launch` in the same folder |
| The agents that start later, or again and again | `planned.json` in the same folder |
| Your other machines and containers | `far.json` in the same folder |
| Your other calendars and the last copy of each | `calendars.json` and `calendars` in the same folder |
| Where the window for videos stood | `cinema.json` in the same folder |
| How much room your disk had, one number a day for 30 days | `machine.json` in the same folder |
| What Nobi asks macOS with what plays, and whether this macOS answers | `mediaremote` and `mediaremote.json` in the same folder |
| Who is signed in to ChatGPT (the access itself is in the keychain) | `~/Library/Application Support/Nobi/chatgpt.json` |
| Your own sounds | `~/Library/Application Support/Nobi/sounds` |
| History | `~/Library/Application Support/Nobi/audit.jsonl` (+ `audit.1.jsonl`) |
| What agents deleted, kept to be restored | `~/Library/Application Support/Nobi/undo` |
| The Codex that Nobi downloaded to talk through, and its sign-in | `~/Library/Application Support/Nobi/codex` |
| What a Codex writes down while it runs for Nobi, until it ends | `~/Library/Application Support/Nobi/codex-notes` |
| MCP servers as you allowed them | `~/Library/Application Support/Nobi/mcp-servers.json` |
| Fingerprints of texts you called fine, of sessions that read orders, of rules you turned down, and of what each project starts by itself | `fine-texts.json`, `wary-sessions.json`, `unwanted-rules.json` and `self-starts.json` in the same folder |
| When Nobi last looked for a new version, and when it last ended by accident | `update.json` and `accident.txt` in the same folder |
| Log | `~/Library/Application Support/Nobi/nobi.log` |
| Relay | `~/Library/Application Support/Nobi/bin/nobi-hook`, and `nobi` beside it for your scripts |
| The command `nobi`, if you made it in Settings | `~/.local/bin/nobi` or `/usr/local/bin/nobi`, a link to that |
| The plugin Claude Code loads, for messages to a session that waits | `~/Library/Application Support/Nobi/claude-mod` |
| Relay socket | `~/Library/Application Support/Nobi/nobi.sock` |
| Claude Code hooks | `~/.claude/settings.json` (backups: `settings.json.bak-*`) |
| Codex and Cursor hooks | `$CODEX_HOME/hooks.json` or `~/.codex/hooks.json`; `~/.cursor/hooks.json` (backups: `hooks.json.bak-*`) |
| Gemini CLI hooks | `$GEMINI_CLI_HOME/.gemini/settings.json` or `~/.gemini/settings.json` (backups: `settings.json.bak-*`) |
| Qwen Code hooks | `$QWEN_HOME/settings.json` or `~/.qwen/settings.json` (backups: `settings.json.bak-*`) |
| The other agents' | the files named under [Other agents](#other-agents-optional) |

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

in the folder you downloaded it to, with the version you have; the `./` tells `apt` that it is a file. It gets what
Nobi needs along with it, and may end with a note that the download was “performed unsandboxed as root”: that is
about where the file lies, and Nobi is installed. It is among your programs then, as **Nobi**. Another version is
installed the same way, over this one.

Or make the AppImage executable and run it:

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
  approves a HIGH or CRITICAL request on Linux. Where Allow stands elsewhere, its card has **Answer in terminal**
  (**Answer in Cursor** for a Cursor request), and its tooltip says why.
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
  offers and doesn't obey goes away until you start that player again. To make a player louder or quieter
  with the wheel over its cover, it takes `pactl` (package `pulseaudio-utils`).
- **Watching a video** needs two packages that WebKitGTK doesn't bring along: `gstreamer1.0-libav` and
  `gstreamer1.0-plugins-bad` (Debian, Ubuntu; the `.deb` recommends both), `gstreamer1-plugin-libav` and
  `gstreamer1-plugins-bad-free` (Fedora), `gst-libav` and `gst-plugins-bad` (Arch), or
  `gstreamer-plugins-libav` and `gstreamer-plugins-bad` (openSUSE). Where one is missing, the window names
  them. The AppImage plays YouTube with what it carries; it has no decoder for Vimeo and Twitch, and offers
  the browser there.
- **Your computer's own controls** on the System card go by what the desktop has. The volume, the loudspeaker
  and the microphones need PipeWire or PulseAudio with `pactl` (package `pulseaudio-utils`, or `libpulse` on
  Arch); with WirePlumber's `wpctl` alone there is no choice of loudspeaker. Dark and light work on GNOME, KDE
  Plasma and desktops that go by the same setting, a screenshot on GNOME, KDE, Xfce, MATE, Cinnamon and LXQt,
  brightness on a laptop's own screen. What your desktop doesn't offer has no button.
- **What slows it down.** Under Wayland Nobi can't see the windows of programs that draw through it: such a
  program is named, and has no **Show** or **Quit**. The name of a Wi-Fi comes from NetworkManager.
- **No dictation.** Linux has none of its own, and the web view records nothing: Nobi's boxes have no
  microphone there, and **Settings → Voice** no card for it.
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
  island, `nobi launch` opens it to start an agent, `nobi deny` denies the request on its card, `nobi stop`
  stops the agents that work, `nobi assistant` opens the mascot's bubble, `nobi look` opens it with a picture
  of your screen and `nobi mascot` calls the desktop mascot or sends it away. (With the AppImage, write its
  path for `nobi`.) No command allows a request: any program could run it.
- **Go to window** can't find terminals and editors that run natively on Wayland (GNOME Terminal,
  Konsole and many more); it opens the session's folder instead. In tmux, WezTerm and kitty the session's
  pane is still the one you find when you go there yourself.
- **Quiet in full screen** doesn't notice native Wayland apps in full screen, and the mascot stays on the
  screen with them. For a presentation, switch Do not disturb on and hide the mascot for a while. That you
  type it knows only as far as the desktop tells X11 programs.
- **The island** can't be dragged there: choose its place in its right-click menu or in **Settings → Island →
  Position**. It gives way to the windows of X11 programs alone, as it sees no others, and stays as it is over
  all the rest; for a program it doesn't see, [a rule](using.md#where-the-island-is) can't hold either. A
  click in the very moment the mouse reaches a hidden island is still the island's.
- **The mascot** can't sit on windows: in such a session no program is told where the others' windows are. It
  strolls, flies and is thrown as anywhere, and lands on the floor of the screen.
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

[One click](#8-update) in **Settings → About** does it, for the `.deb` and the AppImage: for the `.deb`
your system asks for your password, and an AppImage is replaced where it lies. By hand:
download the new files and check them as above. Quit Nobi from the tray, then install the new `.deb` with
`sudo apt install ./Nobi-x.y.z-linux-amd64.deb`, or replace the AppImage. If **Start at login** is on and
the new AppImage has a different file name, start the new one once by hand: Nobi points its login entry at
the AppImage it was started from. Only that path changes in the entry's `Exec=` line; what you added
around it (`env …`, `--minimized`) stays, and a wrapper script of your own there is left alone. Settings,
notes, history and hooks stay.

### Uninstall

`sudo apt remove nobi` takes the hooks of whoever runs it out with the package: as you, never as root, and an
update leaves them alone. Do it yourself first with the AppImage, for other users of the computer, where root
removes the package, or where an agent keeps its settings in a place of your own (`CLAUDE_CONFIG_DIR`). While the
relay is still in your data folder a forgotten hook does no harm: it keeps still, and Cursor asks you before each
command. Once the relay is deleted Claude Code reports a hook error on every step, and Cursor blocks every shell
and MCP command.

1. Remove the hooks (by hand only in those cases):

   ```sh
   nobi --remove-hooks                                # the .deb
   ./Nobi-x.y.z-linux-amd64.AppImage --remove-hooks   # the AppImage
   ```

   It removes only Nobi's own entries from the files of every agent you connected (see
   [Uninstall](#9-uninstall)), with a dated backup next to each, and shows no diff: it prints a line for each
   file, and ends with status 1 when one couldn't be cleaned. (If an agent asks to run it, Nobi scores it
   CRITICAL — here it's you.) The link that makes `nobi` a command goes with them, if you made it in Settings. To
   review each change instead, use **Settings → Agents**, and **Details → Remove connection…** on each agent's
   card.
2. If **Start at login** is on, switch it off in **Settings → General** (it is
   `~/.config/autostart/Nobi.desktop`).
3. Quit Nobi from the tray, then `sudo apt remove nobi`, or delete the AppImage.
4. To remove every trace, also delete `~/.config/nobi`, `~/.local/share/nobi`, `~/.local/state/nobi` and
   `~/.local/share/io.github.tahap0l.nobi` (the window's WebView data and cache). The deleted files Nobi still
   keeps are in `~/.local/share/nobi/undo`, up to 1 GB, and nothing clears them once Nobi is gone. The API
   keys you saved, the sign-in to ChatGPT, the token of your phone's bot and the addresses of your calendars
   stay in the Secret Service (`Nobi`) unless you remove them first, with **Remove** and **Sign out** in
   **Settings → AI**, **Disconnect** in **Settings → Safety** and **Remove** in **Settings → Cards → Day**, and switch
   the balances off in **Settings → Agents**.

### Where things live

| | |
| --- | --- |
| Settings (and copies of them made before an import or a reset: `settings.bak-*.json`), the day card's notes (`agenda.json`), what the mascot knows about you (`me.json`), your other calendars and the last copy of each (`calendars.json`, `calendars`), who is signed in to ChatGPT (`chatgpt.json`) and your own sounds (`sounds`) | `~/.config/nobi` (`$XDG_CONFIG_HOME/nobi` when that is set) |
| History, log, the relay, the plugin Claude Code loads for messages to a session that waits (`claude-mod`), what a Codex writes down while it runs for Nobi (`codex-notes`, until it ends), the MCP servers as you allowed them (`mcp-servers.json`), fingerprints of texts you called fine (`fine-texts.json`), of sessions that read orders (`wary-sessions.json`), of rules you turned down (`unwanted-rules.json`) and of what each project starts by itself (`self-starts.json`), when Nobi last looked for a new version (`update.json`) and when it last ended by accident (`accident.txt`), what agents deleted, kept to be restored (`undo`), the timers that run (`timers.json`), where the files on the island's shelf lie (`shelf.json`), the worktrees Nobi made for agents (`worktrees.json`), what you pasted for one, for a day (`launch`), the agents that start later (`planned.json`), your other machines and containers (`far.json`), where the window for videos stood (`cinema.json`), and how much room your disk had, one number a day (`machine.json`) | `~/.local/share/nobi` (`$XDG_DATA_HOME/nobi` when that is set) |
| The relay's socket | `~/.local/state/nobi/nobi.sock` (`/tmp/nobi-<uid>/` as a fallback) |
| The windows' WebView data and cache, with the list of sessions and the plan limits the island had last | `~/.local/share/io.github.tahap0l.nobi` |
| Start at login | `~/.config/autostart/Nobi.desktop` |
| The app (`.deb`) | `/usr/bin/nobi` |
| The command `nobi`, if you made it in Settings (AppImage) | `~/.local/bin/nobi`, a link to `~/.local/share/nobi/bin/nobi` |
| Claude Code, Codex, Cursor, Gemini CLI and Qwen Code hooks | `~/.claude/settings.json`, `$CODEX_HOME/hooks.json` or `~/.codex/hooks.json`, `~/.cursor/hooks.json`, `$GEMINI_CLI_HOME/.gemini/settings.json` or `~/.gemini/settings.json`, `$QWEN_HOME/settings.json` or `~/.qwen/settings.json` |
| The other agents' | the files named under [Other agents](#other-agents-optional) |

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
  [What's different on Linux](#whats-different-on-linux)): press **Answer in terminal** and
  decide there, or deny the request.
- **Approval refused: not a physical click.** Remote-desktop tools and `xdotool` send XTEST clicks, which the
  guard refuses. Use the real mouse, or switch off **Settings → Safety → Only a real click counts** (LOW and
  MEDIUM only). If you swapped the mouse buttons (left-handed, with `xmodmap` or `xinput`), the guard follows
  the button that acts as the primary click.
- **The log** is `~/.local/share/nobi/nobi.log`.
