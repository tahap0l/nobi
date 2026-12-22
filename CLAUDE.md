# Nobi — guide for AI coding agents

Tray / menu bar app for Windows, macOS and Linux (Tauri 2: Rust + TypeScript, no frontend framework). An owl on a
black island at the top of the screen shows Claude Code sessions and lets the user
approve permission requests, each scored by a risk engine.

## Build & test
- `npm test` — Rust unit tests (risk engine, rules, history, relay, decision rules, quiet hours). Run after any change to `src-tauri/src/*.rs` or `hook/`. It also runs `contract.rs`, which reads the TypeScript: run it after changing a command or its wrapper (`src/core/bridge.ts`, `src/settings/api.ts`), the window that calls it, or a value both sides keep (settings fields and defaults, limits, event/city/mascot lists, error codes), or a format in `tests/fixtures/` (the reviewed diff, the rule tester's inputs, the history's day boundaries). Builds on all three OSes; on Linux it needs the WebKitGTK, libxi and libdbus dev packages (see README).
- `npx tsc --noEmit` — typecheck the front end.
- `npm run check:invisible` and `npm run check:dom` — the repository scans CI runs: no invisible or bidi characters in any tracked file, no markup written into a page.
- `npm run test:ts` — front-end tests (`tests/*.test.mjs`, Node's own test runner on the TypeScript sources, no build; Node 22.18 or newer). Pure modules only: anything that reads `import.meta.env` at load time can't be imported. Includes the Turkish/English parity check of every `defineMessages` table, and reads the same `tests/fixtures/` cases `contract.rs` checks Rust's side of.
- `npm run dev` (or `npx vite`, which skips building the relay) then `http://127.0.0.1:1420/?demo=<critical|medium|low|package|mcp|phone|write|hidden|deny-menu|batch|review|question|plan|overview|agent|recap|session|assistant|launch|compact|empty|tour|mascots|activities|reactions|languages|social|app-icon|installer-art>` (`&theme=<mascot>` picks the mascot, `&lang=<tr|en|de|…>` the language, `&edge=bottom` and `&position=<left|right>` where it sits; `session&turn` ends the turn so the detail shows its summary, `compact&edit` runs the live edit ticker) — island without the Rust app; `settings.html?tab=<id>` — settings with mock data.
- Claude's own Bash tool is sandboxed: the relay's same-user check refuses the pipe there. Feed fake hook events from PowerShell.
- `npm run pack` — Windows installer into `release/`; `npm run pack:mac` — universal macOS disk image (on a Mac); `npm run pack:linux` — .deb and AppImage. CI builds and tests all three OSes.

## Rules
- **Never block Claude Code.** The relay exits silently if the app is closed; only PermissionRequest waits, and never past its budget. The one exception: in the Claude desktop app (`CLAUDE_CODE_ENTRYPOINT=claude-desktop`), which never runs PermissionRequest hooks, the relay turns a PreToolUse for a tool that would ask into a permission request (`desktop_gate` in `hook/src/main.rs`; not in plan mode, where Claude Code ignores a hook's allow for such calls) — same budget, silence falls back to the app's own dialog. The relay also waits on a PreToolUse for Claude's AskUserQuestion and ExitPlanMode in every surface (`interactive_tool`): only the user answers them (never a rule), the reply echoes the input in `updatedInput`, and a cut input is never answered.
- **A tool on `nobi-hook --agent <name>` is only shown**, and so are Gemini CLI (`nobi-hook gemini <Event>`) and Qwen Code (`nobi-hook qwen <Event>`), each installed into its `settings.json` by `agent_hooks.rs` (`takes_decisions` in `hook/src/main.rs`, `left_to_agent` in `pipe.rs`): their requests never wait, never get a card or an answer, and go in the history as left to the agent; Gemini always gets `{}` ("no decision"), Qwen gets silence (no output). `nobi_*` fields belong to the relay: it strips them from every incoming event.
- **Batch approval covers LOW only** (`pipe::allow_low`): never medium or above, never a question or plan, one physical click for the lot.
- **The session launcher (`launch.rs`) never lets the first message become code**: Windows starts `claude.exe`/`claude.cmd` itself (never through PowerShell or `cmd /k`), macOS and Linux pass it in `NOBI_PROMPT` to constant shell scripts, and a message that starts with `-` gets a space so it can't be one of `claude`'s options. The island only starts it; it never answers anything for the new session.
- The status line (`nobi-hook statusline`) is opt-in (the `StatusLine` pseudo-event), never waits on the app, and never replaces a `statusLine` that isn't ours.
- **Never write `~/.claude/settings.json` without a reviewed diff**: dated backup, merge, show the diff, write only after an explicit click, refuse if the file changed since the preview.
- **High/critical approvals need a hold** — enforced in `pipe.rs::resolve`, not just the UI. Never add an "always allow".
- **Nothing high or critical is ever auto-approved** — rules, trusted projects and session grants are capped in `rules.rs` (`auto_allow_max` ≤ medium, sanitised in `settings.rs`). The cap looks at the engine's own level too: a rule that re-scores a high request to low makes it a plain click, never an automatic pass. Rules may always deny.
- Every PermissionRequest outcome is written to the history (`audit.rs`); CSV export must stay formula-safe.
- Relay ↔ app speak a small JSON line (`{"behavior":"deny","message":…,"interrupt":…,"stop":…}`); only `hook/src/main.rs` knows Claude Code's output format.
- **No innerHTML.** The approval card shows attacker-controllable text in a window that can approve commands. Build DOM with `h()` / text nodes only. `npm run check:dom` (CI) fails on the usual sinks.
- What the card shows must be what runs: never truncate approval payloads silently (`nobi_truncated` flag → high risk). The assessment's `target` is the whole command, path, URL or argument object — rules and session grants match on it.
- No telemetry. Network access is limited to things the user switches on: an explicit Prompt
  Studio provider call — Ollama on loopback (cloud-tagged models may forward the draft) or OpenAI
  after the user selects it and asks for a rewrite, or asks the island's assistant with **Here** —
  the island's weather card, which asks Open-Meteo for the chosen city's forecast (off until a
  city is picked), the package check (`packages.rs`, off until switched on), which asks npm, PyPI or
  crates.io and OSV about the packages a request installs, by name and version and nothing else, the
  phone (`phone.rs`, off until one is connected), which reaches `api.telegram.org` only while a request
  waits, and updates (`update.rs`): the latest release's number, asked of GitHub's API when the user
  clicks the button in Settings → About or once a day after switching that on (`update_notify`, off by
  default), sending nothing about the install. The assistant's other targets only open a fixed `https://` address from
  `assistant.rs`'s table through `sys::open_url` (http(s) only); Nobi itself sends nothing.
- **Nothing installs by itself.** An update is downloaded only on a click, only from this repository's
  own release (`is_ours`), and installed only with a signature by the key in `src-tauri/update.pub` that
  names the same version. A request waiting on the island is answered first. The private key is a secret
  of the release workflow's `sign-update` job and nowhere else. Try changes with
  `scripts/update-test.mjs` (CI's **Update test** does it on all three systems).
- The assistant may open a desktop AI app only through the fixed links in `assistant.rs`'s `APPS`
  table (`sys::open_app_link`, never http/file schemes), and only when the scheme's handler name
  matches. Dictation is the OS's own (Win+H, `startDictation:`); Nobi never records audio.
- The system card (`widgets/stats.rs`) and media are polled only while their card is on screen;
  looping CSS animations are scoped to `#island[data-mode="expanded"]`.
- The agenda (`agenda.rs`) lives in `agenda.json` next to the settings; reminders respect quiet
  hours and go through `redact::redact`.
- Media cards read the OS's own sources (SMTC, MPRIS, AppleScript to an app that is already
  running) and never download artwork: only local files or data the player hands over. Optional API keys stay in
  the OS credential store, never settings JSON, logs or audit. Drafts and rewrites are not persisted.
- 0 % CPU while hidden: the frame loop stops and the cursor poll parks.
- The owl, icons and sounds are original. Do not import another project's characters, icons or sounds. Nobi ships no audio file: a user's own file in the `sounds` folder next to the settings (`sounds.rs`: a cue's name, a regular file, 1 MB at most) plays in a cue's place, read locally and never downloaded.
- **Every user-visible string exists in Turkish and English.** Front end: `defineMessages(tr, en)` from `src/i18n/core.ts` (island strings in `src/i18n/island.ts`, settings strings under `src/settings/`); Rust: `i18n::pick(en, tr)`, `say!(en, tr, name = value)` with something to fill in, `i18n::count(n, one, en, tr)` with a number. The language follows the `language` setting ("auto" = the system language). Wording that differs on a Mac or on Linux goes in a `key@mac` / `key@linux` entry next to the key. Code comments are English.
- **The other fifteen languages are files** (`src/i18n/locales/<lang>.json`, `src-tauri/locales/<lang>.json`) that find a translation by the exact English text, so a text you add or reword shows in English there until somebody translates it: no reason to hold a change back, and never something a text no longer says. `node scripts/i18n.mjs` says how complete each one is, `node scripts/i18n.mjs <lang>` what it lacks, `--prune` drops what no text needs any more. A new way of writing texts in Rust has to be one that script reads (`tests/languages.test.mjs` checks). Don't build a sentence out of pieces: word order differs.
- **The desktop mascot (`buddy.rs`, `src/buddy/`) only shows.** It mirrors the island's mood and reactions over `buddy-*` events and opens the island on a double click; it never answers a request. Its window never takes focus, and its position belongs to Rust (`store()` keeps `buddy_pos`).
- **Approvals need a physical click** (`inputguard.rs`): Raw Input on Windows and the event's source pid on macOS tell real presses from synthesised ones and accessibility "presses"; Linux's XInput2 check stops XTEST-device clicks but not a click a program presses through the real mouse, so `inputguard::vouches_for_holds()` is false there and `pipe.rs::resolve` refuses every island allow of a HIGH/CRITICAL request with `terminal_only` (those are decided in the terminal). Keep the check in `pipe::answer`; the allow hotkey stays LOW-only.
- **The phone is the one approval without a press here** (`phone.rs`, `pipe::answer_from_phone`), so it may do less: `resolve` lets it allow LOW and MEDIUM only, by the engine's own level too; never a question or a plan. Only the paired person's press counts, each button works once, and a message has an Allow only when it shows the whole request. The bot's token lives in the OS credential store and never in a log line (`Line::ask` drops reqwest's errors, which name the address).
- **An MCP server is remembered as the user allowed it** (`mcp.rs`): a fingerprint in `mcp-servers.json`, never a secret; written only when a request was allowed, or ran after the terminal allowed it.
- What is learned beside the text (`packages.rs`, `mcp.rs`) reaches the engine as findings (`rules::evaluate_with`): it can only raise a level.
- **Three platforms.** OS-specific code lives behind `#[cfg(windows)]` / `#[cfg(target_os = "macos")]` / `#[cfg(target_os = "linux")]` in its own module (`hook/src/{win,mac,linux}.rs`, `pipe/{named_pipe,unix_socket}.rs`, `inputguard/{raw_input,appkit,x11}.rs`, `widgets/{linux,mac}_media.rs`, `hotkeys/x11.rs`, `x11.rs`, `mac_panel.rs`, `sys.rs`); shared logic stays shared. Every rule above holds on all three. Linux runs the window on X11 (XWayland under Wayland: `GDK_BACKEND=x11`) so the island can place itself and the click guard can see XInput2 raw events; presses from XTEST devices count as synthetic, but XTEST can also press through the real mouse, so on Linux the guard is a speed bump for LOW/MEDIUM and HIGH/CRITICAL are approved only in the terminal.
- Text that outlives the card (history, notifications) goes through `redact::redact`; the card itself always shows the request in full.
- No literal invisible or bidi characters in source files — write them as escapes (`\u200B`). The repo is scanned for them.
- New risk rules come with tests in `risk.rs`, including a "stays low" case for everyday commands.
- **An install from before 3.0 still has to work.** The app had another name then. `migrate.rs` copies the old install's data once, before the first settings read, never over Nobi's own; `hooks.rs` (`LEGACY_RELAY`, `short_alias`) counts the old relay's entries as ours so they show as out of date; `risk.rs` guards both names (word-bounded where a bare name could match a longer word); `prompts.rs` moves the old keyring entry; `nsis/hooks.nsh` removes the old install. Don't remove these until old installs are long gone, and write the old name nowhere else: `tests/old-name.test.mjs` knows the files that need it.
