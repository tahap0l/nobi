# Contributing to Nobi

Thanks for helping the owl keep watch. Bug reports, false positives, new risk rules, translations
and code are all welcome.

> [!IMPORTANT]
> **Security problems** go through private reporting, not issues — see [SECURITY.md](SECURITY.md).

Before you start:

- **A command scored too high or too low?** Open a
  [risk rule issue](https://github.com/tahap0l/nobi/issues/new?template=risk_rule.yml). That's
  one of the most useful contributions there is.
- **Bigger changes** (new features, new dependencies, changes to the relay or the pipe protocol):
  please open an issue first, so we can agree on the approach before you spend time on it.
- Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

Code, comments, commit messages and pull requests are in English. Issues and discussions are
welcome in English or Turkish.

**Contents** — [Setting up](#setting-up) · [Everyday commands](#everyday-commands) ·
[Trying changes without Claude Code](#trying-changes-without-claude-code) ·
[Where things live](#where-things-live) · [The ground rules](#the-ground-rules) ·
[Proposing a risk rule](#proposing-a-risk-rule-or-reporting-a-false-positive) ·
[Commits and pull requests](#commits-and-pull-requests) ·
[Releasing](#releasing-maintainers)

## Setting up

On **Windows 10 or 11** (64-bit) you need:

- [Rust](https://rustup.rs), stable, with the MSVC toolchain (`rustup` installs it by default);
- Node.js 22.12 or newer (CI uses 22);
- the [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with
  the "Desktop development with C++" workload;
- the Microsoft Edge WebView2 runtime (already part of Windows 11 and current Windows 10).

On **macOS 11 or later** you need:

- the Xcode Command Line Tools (`xcode-select --install`);
- [Rust](https://rustup.rs), stable, plus both Apple targets for the universal build:
  `rustup target add aarch64-apple-darwin x86_64-apple-darwin`;
- Node.js 22.12 or newer.

On **Linux** (x86-64) you need Rust, stable, Node.js 22.12 or newer and the WebKitGTK development
packages; on Debian and Ubuntu:

```sh
sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxi-dev libxdo-dev libdbus-1-dev libssl-dev
```

To build the AppImage with working sounds, add `patchelf` and the GStreamer plugins it carries:
`gstreamer1.0-plugins-base gstreamer1.0-plugins-good gstreamer1.0-pulseaudio gstreamer1.0-alsa`
(see the Linux job in [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

Then, on any of them:

```sh
git clone https://github.com/tahap0l/nobi.git
cd nobi
npm ci
node scripts/build-relay.mjs
```

Why build the relay first? The platform config (`src-tauri/tauri.windows.conf.json`,
`tauri.macos.conf.json` or `tauri.linux.conf.json`) bundles `target/release/nobi-hook(.exe)` into
the app, and the app's build script stops if the file isn't there — so on a fresh clone,
`cargo clippy` fails until it exists. `npm test`, `npm run dev`, `npm run tauri dev`,
`npm run build` and the `pack` scripts build it for you, which also means they all need Rust.

`npm run build` also writes `public/THIRD-PARTY-NOTICES.txt` (`scripts/third-party-notices.mjs`):
every crate the programs are built from on Windows, macOS and Linux, from `cargo metadata`, with
its license text. The file is generated, not checked in. A build stops when a crate has no text
the script can find; `npm run dev` only warns, and writes a stub when cargo can't list the crates.

A custom `CARGO_TARGET_DIR` (or a `target-dir` in a cargo config) works: the relay still goes to
`<repo>/target/release`, where the bundle configs look for it, and `scripts/pack.mjs` finds the bundles wherever
cargo put them. On a Mac, every bundle — not just `npm run pack:mac` — makes the disk image's background first,
so a fresh clone can run `npm run tauri build` directly.

On a Mac every bundle also builds the framework that asks macOS what plays (`scripts/mediaremote.mjs`, one line
for clang); `cargo build` alone makes an app without it, which knows Spotify and Music only.
`node scripts/mediaremote-test.mjs <Nobi.app>` starts a small player and checks that Nobi sees it and is heard
by it, out of a copy of the app that bears the mark of a download, as the macOS job of CI does. Without an app
it asks by hand, in seconds, whether macOS answers at all; the job does that first.

`cargo build --release` on its own makes a *development* build of the app: without Tauri's
`custom-protocol` feature the app loads its pages from the dev server at `http://localhost:1420`,
and with no dev server running the island shows only "Could not connect to localhost". For a real
app without an installer, run `npm run tauri build -- --no-bundle`, which builds the pages into
`dist/` and turns the feature on, or do the same by hand:

```sh
npm run build                                                      # the relay, the license list, then the pages into dist/
cargo build --release -p nobi --features tauri/custom-protocol  # → target/release/nobi
```

The `pack` scripts build the app the same way before they bundle it.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the relay (so it needs Rust), then serves the UI alone in a browser at `http://127.0.0.1:1420`, with demo data. |
| `npx vite` | The same browser preview without building the relay: no Rust involved. |
| `npm run tauri dev` | The real app (debug build) with live reload. |
| `npm test` | Every Rust test: risk engine, rules, history, relay, hooks installer, redaction, quiet hours… It also holds the approval card's marker list (`src/ui/reveal.ts`) and the repository scan to every character the engine scores, and reads the pages' sources against Rust (`contract.rs`): command names and argument keys, which window calls what, the values both sides keep a copy of, the error codes Settings puts in words, and the formats in `tests/fixtures/` (the reviewed diff, the rule tester's inputs, the history's day boundaries). |
| `npm run test:ts` | The front-end tests in `tests/*.test.mjs`: Node's own test runner on the TypeScript sources, with no build step and no extra packages (Node 22.18 or newer). They cover the pure modules — the island's state machine, which call a result belongs to, the cards a reload brings back, whose turn it is first, the agenda's dates and week across clock changes, the assistant's commands in either case, the history's day boundaries — the card's plan and question views on a small stand-in DOM (`tests/fake-dom.mjs`), and check that every message exists in Turkish and English with the same placeholders, and that nothing is wrong with a translation the other languages have. The cases in `tests/fixtures/` are read by both sides: Rust's output there is checked by `contract.rs`, the pages' reading of it here. |
| `npm run lint` | `cargo clippy --workspace --all-targets -- -D warnings`, then `tsc --noEmit`. |
| `npm run fmt` | `cargo fmt --all` (settings in `rustfmt.toml`: 120 columns). |
| `npm run check:invisible` | Fails if any file git tracks — source, scripts, `.nsi`, `.ps1`, `.xml`, `.plist` and the rest; only images are skipped — contains zero-width, bidirectional, variation-selector or other invisible or control characters, or is not UTF-8. |
| `npm run check:dom` | Fails if the front end (`src/` and the three window pages) writes markup into a page — `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `srcdoc`, `createContextualFragment`, `setHTMLUnsafe` or `DOMParser` — outside a comment. |
| `npm run check:card` | The approval card in a real browser, under a real mouse and keyboard: which request a press answers while cards come and go under it, that a hold is held to its end, that keys never approve, what “Allow all” takes along. Starts its own dev server; about a minute. Needs Edge, Chrome or Chromium (`NOBI_EDGE` names one that isn't found). |
| `npm run check:talk` | The mascot's bubble in a real browser with a pretended Rust: what leaves with a question. Passwords stay here, a question keeps to the file it was put with, nobody hears what was said with another account or with a model on this computer. Half a minute. |
| `npm run check:mascot` | The mascot on the desktop in a real browser with a pretended Rust: that it moves once its user has chosen that, though the system asks for less movement, and keeps still when nobody has; when it falls asleep; that a mouse which only lies there keeps it from nothing; what a hand on it does; the window it knocks at, the letter it brings. Some minutes. |
| `npm run pack` | Windows: builds the installer into `release\Nobi-<version>-setup.exe`. |
| `npm run pack:mac` | macOS: builds the universal disk image into `release/Nobi-<version>-macos-universal.dmg`. |
| `npm run pack:linux` | Linux: builds the `.deb` and the AppImage into `release/`. |
| `npm run icons` | Draws the app's icons (`src/baykus/app-icon.ts`) with a headless browser from a running dev server and packs them into `src-tauri/icons`, and the browser extension's. |
| `npm run screenshots` | Renders the pictures of the documents into `docs/media/<lang>/` (see below). |

Before you open a pull request, run what CI runs:

```powershell
npm run check:invisible
npm run check:dom
npx tsc --noEmit
npm run test:ts
cargo fmt --all --check
npm run lint
npm test
```

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs the same checks as separate steps
on `windows-latest` and, apart from formatting, the invisible-character check and the typecheck, on
`macos-latest` and `ubuntu-22.04`, then builds the Windows installer, the macOS disk image and the
Linux packages and keeps them as workflow artifacts; on Linux it also checks that the AppImage
carries its audio plugins and starts it twice (`scripts/linux-start.mjs`): none of its windows' pages may
crash. Try your own changes on Linux with WebKit drawing as it does for everybody, too:
`WEBKIT_DISABLE_COMPOSITING_MODE=1` hides such crashes. Code that only one OS compiles is easy to break from
the others: if you touch `#[cfg(windows)]`, `#[cfg(target_os = "macos")]` or `#[cfg(target_os = "linux")]` code, check
CI's run on all three. A job of its own builds the relay for [other
machines](docs/using.md#agents-on-other-machines-and-in-containers) on x86-64 and on ARM64 and tries it in an empty
folder, behind a real sshd and in a container (`scripts/far-test.sh`). A separate workflow
([`.github/workflows/audit.yml`](.github/workflows/audit.yml)) runs `cargo audit` whenever the Rust
dependencies change and once a week; it fails on a known vulnerability and on a release its authors
yanked. What it leaves out stands in `.cargo/audit.toml` with its reason: crates that `Cargo.lock` names
and no build has, which `scripts/check-unbuilt.mjs` looks for each time.

## Trying changes without Claude Code

**In the browser** (`npm run dev`, or `npx vite` without Rust):

- `/?demo=critical` shows the island with fake sessions and requests (`&heard`: its agent has read things,
  which the card names). The other demos are `low`, `medium` (a MEDIUM card that a rule wanted to allow),
  `package` (what the package check says), `mcp` (a server that is not the one it was), `phone` (answered from
  the phone after a moment; `&told` has its user write from there, `=off` too much that was wrong), `delete` (a delete whose files are kept; `&much` one too large for that, `&part`
  one of which only a part is), `reset` (changes git throws away), `click` (a step on the screen;
  `&hands=computer` or `browser` with `overview`, `compact` or `session` has an agent at work there), `write`,
  `edit` (`&tray` with small requests under it), `hidden` (whitespace obfuscation), `deny-menu`, `batch`,
  `review` (a CRITICAL request behind a LOW one, and an edit to a file another session just changed: the one to
  try by hand), `question` and `plan`, `ask` (a script's question; `&with=options` or `text` for its answers)
  and `said` (what scripts have said; `&alone`, `&many`, `&folded`), `overview` (`&many`: eight sessions, one
  of each kind; `&page=media`, `day`, `weather`, `focus` or `system` opens that card; `&many=all` the picture
  on the website, several agents by name; `&trees`: side by side on one project; `&question`, with `session`
  and `compact` too: one has ended its turn with a question), `far` (one on another machine and one in a container; `&asks`
  has the first ask, `&page` is its page, `&down` with the line to it lost, `&pill`), `agent`, `recap`, `news` (the
  card after an update; `&renew` with Claude Code's connection to be renewed, `&voice` with the voice commands
  gone), `session` (`&turn` ends the turn, so the detail shows its summary, and `&shut=renew`, `reload` or
  `restart` with it what would let a message go straight in; `&deleted` has it list what can be restored;
  `&left` has things still running, `&full` its context nearly full, `&limit=goes`, `resets` or `enter` its
  plan's limit reached, `&told` leaves a message waiting, `&files` lays pictures and a file into its box (`&look=one`,
  `two`, `permission` or `refused`: what its **+** sees of the screen), `&made=10` has it make pictures, `&trap` has it read text that gives orders, `&circle`
  has it going in circles, `&starts` its project run something by itself, `&asks` it ask in its terminal,
  `&failed` end with an error, `&tree` one done in a worktree of its own, `&finish=commit`, `held`, `pull`, `new`,
  `checks`, `failed`, `merged` or `tree` how far its work has come towards a merged pull request, with `&step=` the part
  that is open; more in `src/demo-finish.ts`), `assistant`, `launch` (starting an
  agent; `&tree` chooses a worktree that is there, `&files` has files go along; more in `src/demo-launch.ts`),
  `compact` (`&edit` runs the live edit ticker), `empty`, `first` (the first start's request; `&asks`, `&next`
  and `&drill` what comes after it), `tour`, `film` (the one at the head of the README), `mascots` (every
  mascot side by side), `activities` (what the agent does, in their hands), `pastimes` (what they knit; `&rain`
  with their umbrellas up, `&asleep`), `shelf` (files on the island's shelf; `&n=12` so many, `&near` while one
  is held over it, `&folded`, `&alone` without sessions), `drill` (*Test yourself*; `&waits` while a real
  request waits), `story` (the website's: an agent in a terminal, and the island that opens over it and waits
  for an answer), `reactions`, `languages`, `social` (the website's link preview), and `app-icon` and
  `installer-art` (the icons and the installers' pictures, which `scripts/gen-icons.mjs` and
  `scripts/installer-art.mjs` read from the page). `&theme=wolf` (or any other mascot) picks the mascot,
  `&outfit=beanie` (or another piece) what it wears on its head and `&garment=scarf` on its body, `&media=art` fills the media card with a song (`1` without
  a cover, `film`, `two` players, `watch` a video in Nobi's own window, `refused` one that doesn't play there,
  `none`, `denied`), `&weather=61` (a WMO code; from 80 on it is summer) the weather card, with `&times` your
  times to go out, `&places` two other places, `&air` the air and `&old` numbers of this morning,
  `&calendar=day` puts a day's events on the day card (`soon`, `on`, `own`, `nearly`, `full`), `&large` opens a
  card with all the room there is, `&slow=program` (`agents`, `memory`, `disk`, `system`, `hot`, `saving`) what
  slows the computer down, `&end=asks` (`stays`, `no`) what comes of **Quit**, `&net=off` (`page`, `nameless`)
  its network, `&low=battery` or `disk` that there is little of it, `&desk` a computer without a battery,
  `&tone=day` or `night` picks the tone (otherwise the browser's own light or dark does), `&holdApprovals=0`
  shows the cards as on Linux (HIGH and CRITICAL handed to the terminal instead of held), and `&still=1` holds
  the scene still for screenshots.
- `/settings.html?tab=kurallar` opens Settings with mock data. Pages: `genel`, `maskot`, `yapayzeka`, `sesli`,
  `ada`, `kartlar`, `bildirimler`, `kisayollar`, `ajanlar`, `guvenlik`, `kurallar`, `gecmis`, `prompts`,
  `hakkinda`, plus `hosgeldin` for the welcome wizard; `?tab=kartlar/weatherUnits` goes to one row by its key.
  The mock in `src/settings/mock.ts` takes extra switches to show error and edge states (`?relay=missing`,
  `?loadError=1`, `?phone=on|work|flood|pairing|blocked`, `?deletes=none|there`, `?machines=1|few|nowhere`, `?suggest=0`, `?calendars=1`, `?modOff=1`,
  `?call`…); look for `devParam()` calls and the list at the top of that file.
- `/talk.html?do=tea 4 min` opens the mascot's bubble with that line said; `&text=` leaves it in the box,
  `&full` has a full day, `&give=` a file on the line, `&look=whole` (`part`, `mouse`, `two`, `permission`…) a
  screen that nobody has, `&point=changed` (`not`) has the place its answer speaks of not shown, `&first=all`
  asks who should answer, `&live=on` (`opens`, `muted`, `silence`, `refused:404`…) talks with nobody at the
  other end, `&wishes=weather|timer 10 minutes tea` is what the voice hands on there, and `&dictate=on`
  (`done`, `hears`, `key`, `mic-denied`, `offline`) is spoken to instead of typed to. `&press=1` presses the
  first of the offers above the line, so that `&give=` and `&look=` have their answer, and `&under=fox` stands
  that mascot below the bubble. The others are listed at `demo` in `src/talk/main.ts`.
- `/buddy.html` is the desktop mascot. In its console `nobiBuddy.mood("danger")` and `.emote("approve")` stand
  in for the island, and `nobiBuddy.talk(0, 0.8)` makes it speak.
- `/tests/murmurs.html` plays the sounds to concentrate by.
- Add `&lang=en`, `&lang=tr` or another language's code to any of them. In Settings, `&platform=macos` or
  `&platform=linux` shows the Mac or Linux wording; the island follows the browser's own system.
- In the console, `nobi.inject({ … })` feeds the island a fake hook event.

**Against the real app**, pipe an event into the relay, exactly as Claude Code would. A
permission request waits for your decision on the island and prints the answer. On Windows, from
PowerShell:

```powershell
$event = @{
  hook_event_name = "PermissionRequest"
  session_id      = "demo"
  cwd             = "C:\Users\you\src\demo"
  tool_name       = "Bash"
  tool_input      = @{ command = "git push --force origin main" }
} | ConvertTo-Json -Compress

$event | & "$env:LOCALAPPDATA\Nobi\bin\nobi-hook.exe" PermissionRequest
```

On macOS, from Terminal:

```sh
echo '{"hook_event_name":"PermissionRequest","session_id":"demo","cwd":"/Users/you/src/demo","tool_name":"Bash","tool_input":{"command":"git push --force origin main"}}' \
  | ~/Library/Application\ Support/Nobi/bin/nobi-hook PermissionRequest
```

On Linux, the same with `~/.local/share/nobi/bin/nobi-hook`. To see what Cursor would get,
feed the relay Cursor's own shape of event and put `cursor` before the event name (`codex` works
the same way for Codex):

```sh
echo '{"conversation_id":"demo","command":"git push --force origin main","workspace_roots":["/home/you/src/demo"]}' \
  | ~/.local/share/nobi/bin/nobi-hook cursor beforeShellExecution
```

**Without the services.** A debug build can be told to ask a stand-in on your own computer,
`http://127.0.0.1:<port>`, in place of the real thing; what is released doesn't know these names:

| Set before Nobi starts | Stands in for |
| --- | --- |
| `NOBI_OPENAI` | OpenAI's sign-in and its API on a ChatGPT plan |
| `NOBI_MAKERS` | Everybody who answers with a key (`…/openai/responses`, `…/anthropic/messages`…); keys then lie in memory |
| `NOBI_WEATHER` | Open-Meteo |
| `NOBI_CINEMA_AT` | YouTube, Vimeo and Twitch, for the window a video plays in: `node tests/cinema-sites.mjs` stands in for all three on port 8790 (the ids `pressme____` on YouTube, `405` on Vimeo and `pressme` on Twitch begin only once somebody presses their picture; Vimeo's `500` gives up, as it does where a web view can't take what it is handed, and its `501` is copy-protected and waits for a key that isn't there) |

If you use Claude Code to work on Nobi: its sandboxed Bash tool may not reach the pipe or
socket (the relay's same-user check refuses it there), so run these from a normal terminal.

### Screenshots

`npm run screenshots` drives headless Microsoft Edge against a running dev server and writes every picture of
the README and the guides, in English and Turkish, by night and by day, into `docs/media/en/` and
`docs/media/tr/` (`critical.webp` and `critical-day.webp`), and those the website shows (`site` in the script)
into `website/public/shots/`. The README and the website show the one that fits the reader's own light or dark.
On macOS and Linux, point `NOBI_EDGE` at Edge, Chrome or Chromium. They come out 1520 pixels wide, twice what
the README shows them at.

Each image is taken once its page is ready, not after a fixed time: the script talks to the browser
through its DevTools pipe (`--remote-debugging-pipe`, no extra packages), waits for the load event,
the fonts and every animation that ends, and keeps capturing until two captures in a row are the
same picture — about six seconds an image. So that the same code gives the same pictures on any
day, the island demos are held still (`&still=1`), pages are captured with reduced motion (the
mascot lineups excepted), the page's clock shows 24 November 2026, 09:41 UTC until the page has
loaded and stops 3.5 s later, `Math.random` is seeded, and the text caret is hidden:

```powershell
npm run dev                                  # terminal 1
npm run screenshots                          # terminal 2: every picture
node scripts/screenshots.mjs tr day critical # just some languages, tones and images
node scripts/screenshots.mjs social          # the website's link preview, website/public/social.jpg
```

Set `NOBI_URL` if your dev server isn't on `http://127.0.0.1:1420`, `NOBI_EDGE` if Edge
isn't in its usual place, and `NOBI_OUT` to write somewhere other than `docs/media`. Pair
images of the same shape in the README, put the day's picture in a `<source>` for
`prefers-color-scheme: light`, and describe in the alt text what is actually in the frame.

### The website

`CF_PAGES=1 npx vite` serves it, `CF_PAGES=1 npx vite build` writes it to `dist/` with the island in it. Its pages
are plain files in `website/`, their words in `website/public/i18n.js`, in Turkish and English. What is counted or
compared stands in one place and is put in as it is built (`scripts/website.mjs`):

- `{{tests}}`, `{{mascots}}` and `{{languages}}` are counted from the code, and never written by hand.
- `website/data/agents.json`: which agent can do what. `tests/website.test.mjs` holds it to the table in
  `docs/install.md` and to the agents the relay knows.
- `website/data/compare.mjs`: the page that puts Nobi beside the others. Every answer about another product names the
  document it was read in, and the day.

What the first screen says about its seven commands is the risk engine's own word. If the engine changes its mind,
`cargo test --lib -- the_website_reads` fails and prints the new one, for `tests/fixtures/website-tape.json`.

## Where things live

```text
hook/src/main.rs       the relay: reads a hook event, forwards it, prints the answer to a permission request
hook/src/agents.rs     the other agents' events, tools and arguments in Claude Code's words
hook/src/words.rs      what the app says before a call, after it and as a turn ends, in each agent's own words
hook/src/post.rs       waits beside a Claude Code session for what the user writes to it, and says what came of it
hook/src/say.rs        `nobi notify`, `nobi ask` and `nobi progress`, for scripts: the words, the answers, the exit codes
hook/src/mcp.rs        the same two for agents, as an MCP server; hook/src/sender.rs who says it, by the programs above
hook/src/result.rs     what came of a call, read here and dropped: failed, the same as before, orders in it
hook/src/pictures.rs   the names of the pictures a call says it has saved
hook/src/trap.rs       finds text that gives an agent orders
hook/src/win.rs        Windows: our SID, the pipe server's owner, the parent-process chain
hook/src/mac.rs        macOS: the socket, its owner and peer, the parent-process chain
hook/src/linux.rs      Linux: the same, with SO_PEERCRED
hook/src/browser.rs    the ChatGPT Web bridge's native-messaging host
hook/src/far.rs        the relay on another machine (the feature `far`): far/serve.rs passes lines between the relays there and the
                       Nobi that called, far/door.rs the socket they meet at, far/there.rs writes an agent's settings
hook/tests/far/        both ends against each other: a day's work, hostile lines, a real sshd, a container
src-tauri/src/
  risk.rs              risk engine: rule tables, categories, tests
  risk/shell.rs        the reading of shell commands: what runs, what gets written where
  risk/reach.rs        what reaches past this computer: shells, tokens, databases, web deletes, access
  risk/detour.rs       whom a command lets in, and through whom it sends things: tunnels, registries, proxies, TLS
  risk/packages.rs     which packages a command installs, from which registry
  risk/deletes.rs      which files a command deletes, empties or has git throw away
  risk/remade.rs       what the next install or build makes again: no loss when it goes
  risk/screen.rs       computer use: what a step on the screen does, told by what stands beside it
  risk/regression.rs   the audit's cases, each pinned to the level it must get
  rules.rs             user rules, project trust, session grants, the auto-allow ceiling
  brake.rs             what an agent would run unasked: ask about it, or let it go
  agents.rs            what each agent can be made to do, and for how long it waits
  tell.rs · typing.rs  what the user tells an agent, or that it is to stop; typed into tmux and kitty
  post.rs              a message for a Claude Code that waits, handed to the relay beside it
  enclosed.rs          the pictures and files that go along with a message, and how its agent is told of them
  made.rs              the pictures an agent has made; picture_head.rs what a picture says of itself before it is unpacked
  claude_mod.rs · claude_mod/register.js  the plugin of ours that Claude Code loads for that
  said.rs              what scripts and agents say and ask on the island: the limits, who waits for which answer
  command.rs           how `nobi` is called on each system, and the link that makes it a command
  trap.rs              a session that read orders: stricter until the user calls the text fine, over a restart too
  selfstart.rs         what a project has an agent or an editor run by itself: said once, never run
  practice.rs          the made-up request of the first run
  suggest.rs           rules made from what the user answers the same way every time
  noted.rs             lists of fingerprints: what the user said once and need not say again
  undo.rs              what a command deletes, kept so that the user can restore it
  worktree.rs          git's files read without git: the index, ignore rules, changes no commit has
  packages.rs          the package check: npm, PyPI, crates.io and OSV, once the user switched it on
  mcp.rs               whether an MCP server is still the one the user allowed
  phone.rs             approvals from the phone, through the user's own Telegram bot; its one reader
  phone/               work from the phone: who counts (gate.rs), what is done with it (work.rs), by which ways (bench.rs),
                       commands and texts (words.rs), questions and a new session (form.rs), how much a plan asks for (plan.rs)
  pipe.rs              the relay server: decisions, the hold rule, the batch, the hotkey and the phone
  pipe/named_pipe.rs   Windows: the pipe and its DACL
  pipe/unix_socket.rs  macOS and Linux: the socket, its folder's permissions, the peer check
  inputguard.rs        physical-click guard: the decision
  inputguard/          raw_input.rs (Windows Raw Input) · appkit.rs (macOS event source) · x11.rs (XInput2)
  sys.rs               small per-OS helpers: clock, language, full screen, home folder
  redact.rs            secret masking for the history and notifications
  quiet.rs · call.rs   when nothing may pop up, sound or speak: do not disturb, quiet hours, a full screen, a call
  audit.rs             history: append, query, statistics, CSV/JSON export
  hooks.rs             ~/.claude/settings.json: preview, backup, install, removal
  agent_hooks.rs       the same for every other agent (agent_hooks/table.rs: a row each; agent_hooks/lines.rs: those
                       with a TOML file; agent_hooks/yaml.rs and led.rs: a line in a YAML file and the program it leads
                       to; Amp, OpenCode and its relatives, Pi and Oh My Pi, DeepSeek Harness, Hermes and Cline through a
                       plugin of ours, src-tauri/plugins/) and for the user's own tools
  jsonc.rs             JSON with comments: read, and changed without touching them
  found.rs             whether an agent is on this computer: its program, or its folder
  launch.rs            an agent started in the user's own terminal, with a first message
  launch/              who.rs (the table of agents) · files.rs (what goes along) · claude.rs (its word on worktrees)
  past.rs · past/      "Where did we solve that?": the agents' own transcripts, looked through when the user asks: a small
                       reader for each agent (claude.rs, codex.rs, gemini.rs, qwen.rs), files.rs finds and reads them,
                       words.rs the words, search.rs which are best, place.rs what is shown, cleaned and masked
  worktrees.rs         a git worktree for each agent: made, and given back (worktrees/: git.rs runs git, name.rs)
  finish.rs            from a finished turn to a merged pull request (finish/: commit.rs, push.rs, forge.rs for gh, orders.rs
                       what a repository has git run, ours.rs those opened from here and their checks, words.rs)
  far.rs · far/        agents on other machines and in containers: names.rs the hosts in ~/.ssh/config, book.rs those the user has,
                       ssh.rs · docker.rs the way there, child.rs the program that leads there, line.rs what goes over it, keeper.rs
                       keeps it, there.rs looks and writes, setup.rs the review, relays.rs what comes along in the package, said.rs what
                       a machine may say, machine.rs the names it gets here, here.rs what only holds on this computer, guest.rs its
                       request at the door, flood.rs how much of it
  whose.rs             whose machine a request or a settings file is of: its home folder, system and files
  jump.rs · surroundings.rs  the tab or pane a session runs in
  pulse.rs · standing.rs  what Claude Code itself says of its sessions; those that were there before Nobi
  codex.rs             where a Codex session really runs, and a message to one that waits
  update.rs            looking for a new version and installing it, only when asked
  settings.rs          preferences, defaults and the limits they're clamped to
  migrate.rs           what an install from before 3.0 left, brought over once; leftover.rs what an older Nobi left that goes
  contract.rs          tests only: the pages against Rust (commands, arguments, windows, copied values, tests/fixtures/)
  i18n.rs              the language of the texts Rust writes (locales/ has all but Turkish and English)
  widgets.rs · widgets/  system load, weather; media.rs which player is meant, media/ (SMTC, MPRIS, AppleScript, the mixer)
  widgets/media/mac/remote.rs  what plays on a Mac, whoever plays it, through macos/mediaremote (Jonas van den Berg's)
  cinema.rs · cinema/  the window a video plays in: its page, and what each system needs for it
  buddy.rs             the desktop mascot's window; stand.rs its size, stroll.rs its walks, presence.rs where it hides
  hold.rs · fling.rs   whether a hand has it, and how it flies when it is let go of; perch.rs it sits on a window,
                       ledge.rs what there is to stand on, stoop.rs what it bends down to when it is held still over it
  desk.rs · desk/      whether something fills its screen; hands.rs whether somebody types; beside.rs clicks beside it
  mascot_menu.rs       the right click on a mascot
  me.rs · nudge.rs     what the mascot knows about the user, and when it says something by itself; sitting.rs how long
                       somebody has been sitting there without a pause
  knock.rs · letter.rs  it goes to the window an agent waits in (its_window.rs says which one that is), and it brings a
                       letter when a long run is over; moment.rs finds the pause for both
  talk.rs              the mascot's bubble: its window, where it stands, who has the keyboard
  mind.rs · mind/      who answers when the user asks an AI, and with what: nobody before a yes. makers.rs those with a
                       key and Ollama, keys.rs the credential store, models.rs, responses.rs · heard.rs what is sent
                       and what comes back, places.rs how each family of models says where something is
  chatgpt.rs           the user's own ChatGPT account: signing in at OpenAI, asking on the plan
  live.rs · live/      a talk with the mascot: who takes the call (own.rs · codex.rs, key.rs), signing in for it (signin.rs),
                       OpenAI's Codex where there is none (fetch.rs), the microphone, when it ends
  dictate.rs           speaking instead of typing into one of Nobi's boxes: who listens (the system's own dictation, or
                       OpenAI with the user's key), what the bubble records for it, and that it only writes
  given.rs · given/    a file or a text given to the mascot: what it is, and the words in it; words.rs finds what
                       people write a password behind (passwords.txt, a line for each language's words)
  look.rs · look/      "Look at my screen": a picture of one display, taken on a press; same.rs whether it still is that one
  point.rs · point/    the place an answer speaks of, shown on the screen: the ring, and the mascot beside it
  rates.rs             what money is worth today
  open.rs              a program, a page or a search the user named
  timers.rs            the timers set in the bubble
  controls.rs · controls/  the computer's own controls: sound, microphones, brightness, the lock…
  awake.rs             what keeps the computer awake, and when it ends
  programs.rs · programs/  what slows the computer down: who takes how much; machine.rs what it has left
  app_icon.rs · app_icon/  the picture the system has for a program
  hotkeys.rs           the shortcuts, and what `nobi toggle` and its like ask of the Nobi that runs;
                       hotkeys/letters.rs those that type a letter on somebody's keyboard
  keeper.rs · log.rs   settings.json and the log, written by threads of their own
  accident.rs · revive.rs  Nobi starts again after an accident; a window whose page died gets it back
  busy.rs              what holds up the thread that draws every window (NOBI_BUSY=1 prints it)
  agenda.rs · agenda/  notes: those that come again, reminders and their answers; calendars.rs · calendars/ those kept
                       elsewhere: fetch.rs asks for them, ics.rs · rules.rs · zones.rs read them, meeting.rs says what
                       may be joined, holidays.txt the public holidays; satchel.rs what the mascot is told of today
  knitted.rs           what the mascot has knitted this month
  assistant.rs · prompts.rs · sounds.rs · speech.rs
  island.rs · zoom.rs · focus.rs · tray.rs · x11.rs · mac_panel.rs · lib.rs
src/
  ui/views.ts          island views, including the approval card
  ui/interactive.ts    the question and plan cards
  ui/tell.ts · ui/alerts.ts  the message box and Stop; what is wrong with a session, on its page
  ui/enclosed.ts · ui/picture.ts  what lies in that box; a picture on its way, large, with a pen
  ui/made.ts           the pictures an agent has made, small on its page and large
  ui/far-mark.ts       the sign of another machine or a container; core/far.ts whose a session is, by its name
  ui/pill.ts           the folded island
  ui/asked.ts · ui/said-rows.ts  what a script or an agent asks, on its card, and what they said, under the sessions
  ui/dock.ts · ui/cards/  the row under the sessions, and the five cards it opens
  ui/who.ts            who can answer, side by side: one row for the settings window and the bubble
  ui/found.ts          the past sessions that were found, for the same two
  tones.css            every colour, by day and by night; ui/tone.ts puts one of the two on
  island/              state machine, hook event handling, geometry; standing.ts keeps which sessions there were
  baykus/              the mascots (Canvas 2D): owl.ts moves them all, cast.ts says what a character is,
                       birds.ts · beasts.ts · others.ts draw the animals, figures.ts · things.ts the rest,
                       clothes.ts what they wear, props.ts what they hold, tricks.ts what each does when
                       left alone, dance.ts how each dances, pastimes.ts the knitting and the umbrella, envelope.ts the letter
                       it brings and the note it is sent off with, carries.ts the satchel, the hourglass, the door and
                       the watch, stroke.ts tells when one is stroked; lantern.ts draws their light; treats.ts · meadow.ts
                       the last six to come
  clay/                the mascots in the round (WebGL): solids.ts · relief.ts shapes, cast.ts makes meshes of them, caster.ts
                       does it in a worker, studio.ts has the lamp, the shaders and the shadows, figure.ts the bones and what
                       swings, figures/ one file for each, things/ what they wear, hold and bring along
  buddy/               the desktop mascot; post.ts what it carries for its user
  talk/                its bubble: the line, what is said, who should answer; live*.ts a talk out loud
  core/                app state, the bridge to Rust, synthesised sounds, voice.ts (each mascot's calls),
                       attention.ts (who needs the user first), headline.ts (what a request comes to),
                       review.ts (what to look at first in a change), circles.ts (an agent going in circles),
                       heard-from.ts (what one read from outside its project), finish.ts (what comes next on the way
                       to a merged pull request), limits.ts, focus.ts, murmur.ts
                       (sounds to concentrate by), outfit.ts (clothes by the season), pastime.ts · rain.ts (when it
                       knits, when it opens its umbrella), forecast.ts (the weather hour by hour), video.ts (a video by
                       its link), news.ts (the card after an update), wish.ts · when.ts · sum.ts (what a line typed to
                       the mascot asks for), rather.ts · before.ts · never.ts · not.ts · cancel.ts (what stands
                       against a time in it: one taken back, one that is over, one that can't be, what is not to be
                       done, what is taken off), aloud.ts (what of that may be had out loud), character.ts (how each
                       speaks), mind.ts (what goes along with a question, and what an answer may offer), letter.ts
                       (what came of a long run, sealed), send-off.ts (a line that sends the mascot for an agent: who,
                       what and where), past.ts (what a line looks for in past sessions), heads.ts (a mascot for each
                       project)
  i18n/                i18n core and the island's strings
  settings/            the settings window, its tabs, strings and mock data
website/               the website (GitHub Pages): plain pages, styles and scripts; its colours, letters
                       and mascots come from src/ when it is built (vite.config.ts); data/ has what it compares
dev/                   a page for drawing mascots (see below)
scripts/               packaging, icons, screenshots, the license list, the invisible-character check
```

### Adding a mascot

A mascot is a drawing and a figure, not an animation: the engine (`src/baykus/owl.ts`) gives every character the
same springs, moods, reactions and things to hold, and shows it in the round (`src/clay/`) where the page has WebGL.

1. Draw it as a `Character` (`src/baykus/cast.ts` explains the parts) in `birds.ts`, `beasts.ts` or
   `others.ts`, or in `figures.ts` or `things.ts` when it is no animal, and add it to `CAST`. Your own
   design, please: no character from a film, a game or another app.
2. Give it a name and its panel and accent colors in `src/core/mascot-theme.ts`, its id in
   `MASCOT_THEMES` in `src-tauri/src/settings.rs`, and its name again in `src-tauri/src/mascot_menu.rs`.
   `npm run test:ts` checks that text stays readable on its colors.
3. Give it a line about it (`genel.trait.…` in `src/settings/i18n.ts`), a voice (`src/core/voice.ts` for its
   calls, `src/core/character.ts` for when it speaks; its mouth moves by `Stage.mouth`), tricks of its own
   (`src/baykus/tricks.ts`) and a pose for `?demo=mascots` (`src/demo.ts`). The colours of the island, the
   settings and the website follow from its accent, by day and by night.
4. Dress it: every piece of `src/core/outfit.ts` has to sit on its head without hiding what is its own.
   Where one doesn't, say where it would rather have it (`wears`; `src/baykus/clothes.ts` explains).
5. Model it: a `Figure` in `src/clay/figures/` and its name in `src/clay/figures/index.ts`. Its parts are solids of our own
   (`solids.ts`: balls, blocks, ropes, turned profiles), cast into meshes when it is first seen; no model files. Keep it under
   16,000 corners, let what hangs hang (`loose`), and compare it with its drawing from the front.
6. Look at it from 16 px in a session row up to the stage in Settings, turned away (three quick clicks
   make it dizzy), asleep, and at a high risk. `npx vite --config dev/vite.preview.config.mjs` serves a
   page with every mood at three sizes, slow motion and a timer for the drawing at
   `http://127.0.0.1:1430/dev/baykus.html?skin=<id>` (`&bench`). `npm run test:ts` draws it in every pose,
   with the canvas calls Safari 14 knows and no others.

## The ground rules

These are what make Nobi trustworthy. A change that breaks one of them won't be merged, however
useful it is otherwise.

### 1. Never block Claude Code

Claude Code runs the relay on every hook event, so the relay must be fast and must give up gracefully. Every
wait has an end, and every failure ends the same way: no output, and the agent goes on or asks as it would
have without Nobi. Only a permission request waits for a person, and only once the island has confirmed that
the card is on screen or queued. How long each wait may be, and what follows when it is over, is in the [user
guide](docs/using.md#when-nobody-answers); the numbers are constants in `hook/src/main.rs`, `hook/src/words.rs` and
`src-tauri/src/pipe.rs`. For Cursor, "no decision" is an explicit `ask`, so Cursor asks the user itself; its
hooks stay fail-closed for a relay that can't run.

Three kinds of `PreToolUse` wait like a permission request, with the same budget: in the Claude
desktop app, which never runs `PermissionRequest`, a tool that would ask (`desktop_gate` in
`hook/src/main.rs`; it also holds calls Claude's own allow list would have let through — a
documented trade-off, silence falls back to the app's own behaviour); Claude's
`AskUserQuestion` and `ExitPlanMode` everywhere (`interactive_tool`), which only a person answers; and
a call the brake or a rule stops in an agent that has no question of its own to raise (`agents::asks`).
Such a call is refused when nobody answers, as the agent would otherwise just make it, but never because
Nobi is closed, paused or can't show the card.

**Try an agent with the real thing.** What a hook may answer, how long its agent waits and what it makes of
a failing one differ from agent to agent and from what their documents say. `docs/install.md` names the
version each was tried with; say in the pull request what you ran.

Keep every blocking call in the relay under the main thread's deadline, and keep the relay lean —
it starts once per event.

### 2. Never write `~/.claude/settings.json` without a reviewed diff

The file belongs to the user and may hold other tools' hooks. Any write takes a dated backup, merges
without touching anything that isn't Nobi's, shows the diff, happens only after an explicit click, writes
exactly what the preview showed, and is refused if the file changed since the preview. A file that can't
be read or parsed is never overwritten, and one with comments keeps them (`jsonc.rs`). A status line of
the user's own stays the one that shows. The files of the other agents get the same treatment
(`agent_hooks.rs`). The only write without all that is
`nobi --remove-hooks` — the Windows uninstaller runs it, and people run it by hand on macOS and Linux —
which removes nothing but Nobi's own hook commands (never a foreign hook that shares a matcher group),
keeps the file's key order, writes through a symlink, still keeps a dated backup, and exits non-zero if
anything is left. The risk engine scores any command that runs it as CRITICAL. The tests in `hooks.rs` and
`agent_hooks.rs` guard this; extend them when you touch it.

### 3. HIGH and CRITICAL always need a person

- A HIGH or CRITICAL approval needs a hold, and that is enforced in `pipe.rs` (`resolve`), not
  only in the UI. Never add an "always allow".
- Nothing HIGH or CRITICAL is approved automatically: rules, trusted projects and session grants
  are capped in `rules.rs`, and `auto_allow_max` can't go above `medium` (`settings.rs` sanitises
  it). The cap looks at the engine's own level too. Rules may always deny.
- A plan may bring leave to edit files along (`rules::may_edit`): LOW ones, in its project, until its
  session ends, and nothing more.
- Approvals from the island must be backed by a physical click (`inputguard.rs`, checked in
  `pipe::answer`) that began after the card was shown; a card accepts nothing in its first 350 ms
  (`approval_shown`). Keep those checks.
- The allow hotkey stays LOW-only — by the engine's own level as well as the current one — and
  Rust accepts it only right after a real press of the shortcut. Batch approval covers LOW only,
  the same way, only the requests the island listed, with one physical click
  (`pipe::allow_low`); never medium or above, never a question or a plan.
- Nothing said in a talk with the mascot, and no word a second start hands over (`nobi stop`, `BY_COMMAND` in
  `hotkeys.rs`), may allow a request, pause Nobi or lower the watch: anybody in the room can say the one, any
  program start the other.
- The phone (`phone.rs`, `pipe::answer_from_phone`) is the one approval without a press on this
  computer. It allows LOW and MEDIUM only, by the engine's own level as well as the current one,
  only the paired person's press counts, and only on a message that shows the whole request. Don't
  widen any of that.
- Working from the phone (`phone/`) adds words, never a yes to HIGH or CRITICAL: what is written while such a
  request waits is held back, and a session that was ever told anything from there asks at the computer before
  every call of that risk. Keep `bench::marked` before every way to an agent, and give a new way in its hostile
  update in `phone/work/tests.rs`.

### 4. No `innerHTML`

The approval card shows text an attacker may control, in a window that can approve commands. Build
the DOM with `h()` (`src/ui/dom.ts`) and text nodes only — no `innerHTML`, `outerHTML`,
`insertAdjacentHTML` or `document.write`, in the island or in Settings.

### 5. What the card shows is what runs

Never shorten an approval payload silently. When the relay has to cut something, it sets
`nobi_truncated` and the request becomes HIGH. Invisible characters and long runs of
whitespace are made visible on the card; keep it that way.

### 6. Every decision is recorded, safely

Every permission request outcome is written to the history (`audit.rs`), including timeouts, requests
handed to the terminal, questions and plans handed straight back, requests too large for the channel, and
answers that never reached the relay. Only the made-up request of the first run is not (`practice.rs`).
Text that outlives the card — the history and desktop notifications — goes through `redact::redact`; the
card itself always shows the request in full. The CSV export must stay formula-safe.

### 7. One place knows Claude Code's format

The relay and the app speak a small JSON line
(`{"behavior":"deny","message":…,"interrupt":…,"stop":…}`). Only the relay knows the agents' hook output
formats: `hook/src/table.rs` has a row for each agent, `hook/src/main.rs` writes the answer to a permission
request and `hook/src/words.rs` everything else.
The app always sends `interrupt` explicitly: a
plain deny — the button, a reason, the hotkey or a rule — is `false`, so Claude reads the message
and carries on; **Deny and stop Claude** is `true` with `stop: true`.

### 8. No telemetry; network only when the user switches it on

No analytics, no crash reports, and nothing on the network but what the user asks for or switches on. A new host
gets a line in [SECURITY.md](SECURITY.md#what-nobi-is) and in both languages of the [privacy policy](PRIVACY.md):
when it is asked and what goes along (`tests/what-goes-online.test.mjs` looks). Drafts, questions and answers stay
out of settings, logs and history; keys, tokens and calendars' addresses lie in the OS credential store alone.

### 9. Idle means idle

A hidden island uses no CPU to speak of: the frame loop stops, the cursor poll parks, and the
click guard only listens while a request is waiting. A resting island lets the owl fall asleep
after three calm minutes, and then stops drawing too. Don't add timers or polling that run while
the island is hidden, and keep looping CSS animations inside `#island[data-mode="expanded"]`.

### 10. Original assets only

The owl, the icons and the sounds are Nobi's own. Sounds are synthesised in code
(`src/core/sound.ts`), and the icons and the installers' pictures are drawn by the app's own mascot
engine (`app-icon.ts` and `installer-art.ts` in `src/baykus/`). Don't import another project's
characters, icons or sounds.

### 11. Turkish and English everywhere, the others where they can

Every user-visible string exists in Turkish and English:

- **front end** — strings go through `defineMessages(tr, en)` from `src/i18n/core.ts`. The
  island keeps a Turkish and an English table in `src/i18n/island.ts`, and the type system
  rejects an English table that misses a Turkish key; the settings window keeps each string as a
  `[Turkish, English]` pair in `src/settings/i18n.ts`. Wording that differs on a Mac or on Linux
  goes in a `key@mac` / `key@linux` entry next to the key, and an English singular in `key#one`;
- **Rust** — use `i18n::pick(en, tr)` for anything the user or Claude will read: risk labels,
  rule notes, errors, the tray menu, denial messages. `say!` fills something in, `i18n::count`
  puts a number in.

The other fifteen languages are two files each, `src/i18n/locales/<lang>.json` for the windows and
`src-tauri/locales/<lang>.json` for what Rust writes. They find a translation by the exact English
text, and what they lack shows in English, so you don't have to translate what you add or reword.

**Correcting a translation, or adding one, is one of the easiest ways to help.** Most of the files have
not been read yet by anyone who grew up with the language. Change the text on the right of the colon and
leave the English on the left and the `{…}` as they are:

| Command | What it does |
| --- | --- |
| `node scripts/i18n.mjs` | How complete each language is, and what is wrong with a translation. |
| `node scripts/i18n.mjs de` | What German still lacks, ready to fill in. |
| `node scripts/i18n.mjs --prune` | Drops translations no text needs any more and sorts the files; run before a release. |

A text with a number in it can have a form for each number the language tells apart
(`{"one": …, "few": …, "many": …, "other": …}`), and one that needs another word in one place gets
it under that message's key (`{"other": …, "@hist.kpi.denied": …}`). To see it on screen, open the
browser preview with `&lang=de`. A language Nobi doesn't have yet also needs its line in `LANGS`
(`src/i18n/core.ts`, `src-tauri/src/i18n.rs`), `WORDS` (`hook/src/main.rs`), the installer
(`src-tauri/nsis/languages.nsh`, `tauri.conf.json`) and `src-tauri/macos/`; the tests name what is
missing. What people tell the mascot about itself ("come here") stands in `src/core/own-phrases.json`, and
the words by which it understands a line in the tables beside `src/core/wish.ts` (`wish-words.ts`,
`when-words.ts`, `rather-words.ts`, `before-words.ts`, `never-words.ts`, `not-words.ts`, `cancel-words.ts`):
another way to say something is a word in a row there, with a sentence in `tests/wish*.test.mjs` that it is
for, and one beside it that must stay what it was.
Languages written from right to left need more than that, as the windows are laid out from
left to right.

The documentation follows the same rule where people read it to use the app: the README, the installation guide,
the user guide and the privacy policy exist in both languages.

If you don't speak Turkish, write the English and say so in the pull request; a maintainer will
help with the Turkish.

### 12. No invisible characters in the source

Nobi flags zero-width, bidirectional and other invisible control characters as an obfuscation
trick, so its own files must be free of them. If a test or a pattern needs one, write it as a
Unicode escape sequence, never as the raw character. `npm run check:invisible` (and CI) reads
every file git tracks except images, whether or not git calls it text, and will tell you. Files are
UTF-8 (save a PowerShell script as UTF-8, not UTF-16); the one invisible character allowed is an
emoji's own presentation selector (U+FE0F right after the emoji).

### 13. Three platforms

OS-specific code lives behind `#[cfg(windows)]`, `#[cfg(target_os = "macos")]` and
`#[cfg(target_os = "linux")]` in its own module (`hook/src/{win,mac,linux}.rs`,
`pipe/{named_pipe,unix_socket}.rs`, `inputguard/{raw_input,appkit,x11}.rs`, …); shared logic stays
shared, and every rule above holds on all three.

## Proposing a risk rule or reporting a false positive

The quickest way is the [risk rule issue template](https://github.com/tahap0l/nobi/issues/new?template=risk_rule.yml):
the exact command, path or URL, the tool, the level you expected, the level Nobi gave, and why.
You can check what it gives today in **Settings → Safety**, which has a tester.

To send a pull request instead:

1. Add the rule to the right table in `src-tauri/src/risk.rs`: `COMMAND_RULES`,
   `WRITE_PATH_RULES`, `CONTENT_RULES`, `READ_PATH_RULES` or `WEB_RULES`. Each rule has a stable
   category id, a level, a Turkish and an English label, a tag (`Secret` or `Exfil` if it is one
   half of a leak) and a regular expression. Patterns are matched case-insensitively by Rust's
   `regex` crate, which has no look-around or back-references. What a pattern can't see — which
   file a shell command writes, what runs after a download, what a pipe feeds an interpreter —
   is read in `src-tauri/src/risk/shell.rs`, and write paths are resolved against the session's
   folder before any path rule runs.
2. Pick the lowest level that is honest:
   - **CRITICAL** — hard or impossible to undo, or a classic attack shape;
   - **HIGH** — deliberate, visible or persistent;
   - **MEDIUM** — worth a glance;
   - **LOW** — context, not alarm.

   Err on the side of noise only for what is hard to undo — deleting, publishing, persisting,
   leaking secrets — and stay quiet for everyday development.
3. Add tests in `risk.rs`: one showing the risky command gets the level, and a **"stays low"
   case** showing that everyday commands that look similar don't trip it (add them to
   `everyday_commands_stay_low` or write a new test). A case reported in an issue belongs in
   `risk/regression.rs` too, with the level it must get end to end; its
   `everyday_development_stays_low` list is the other side of the same promise.
4. Run `npm test`. `categories_are_listed_and_switchable` makes sure every category shows up
   exactly once in Settings.

## Commits and pull requests

- Keep pull requests small and about one thing.
- Write commit messages in English, in the imperative ("Flag `certutil -decode`"), and explain
  *why* in the body when it isn't obvious.
- Fill in the pull request template. For UI changes, include before-and-after screenshots in both
  languages; the demo URLs and `npm run screenshots` make that quick.
- Add a line to the **Unreleased** section of [CHANGELOG.md](CHANGELOG.md) for anything a user
  would notice. Leave version numbers alone; they change at release time.
- CI must be green on Windows, macOS and Linux: invisible characters, typecheck, rustfmt, clippy
  with warnings as errors, tests and the package builds.
- If you change what a user does or sees, the documents follow, in both languages where they have both. Each
  thing stands in one of them: what Nobi is in the README, how it gets on and off a computer in
  `docs/install.md`, how it is used in `docs/using.md`, what it keeps and sends in `PRIVACY.md`, what it guards
  against in `SECURITY.md`.

By contributing, you agree that your contribution is licensed under the [MIT License](LICENSE),
like the rest of the project.

## Releasing (maintainers)

1. Bump the version in `package.json` (`npm version <x.y.z> --no-git-tag-version` updates
   `package-lock.json` too), in `[workspace.package]` in `Cargo.toml`, and in
   `src-tauri/tauri.conf.json`. Run `cargo check` so `Cargo.lock` follows.
2. Move the **Unreleased** entries in `CHANGELOG.md` into a new `## [x.y.z] - YYYY-MM-DD` section
   and update the comparison links at the bottom. Say what is new in both readmes (the note under the
   first picture), on the website (`website/index.html`, `website/public/i18n.js`, the `?v=` of its
   files) and on the island: `src/core/news.ts` holds what its card says once after an update. For a version
   with news, put its first two numbers into `NEWS_OF` and write the lines (`news.…` in `src/i18n/island.ts`);
   leave it as it is, and the new version says nothing. If the privacy policy changed, `PRIVACY.md` and
   `website/privacy.html` say the same, with the same date.
3. Commit, and get the commit onto `main`.
4. Start the release by hand: **Actions → Release → Run workflow**, on `main`, with the tag
   `vx.y.z`. Don't push the tag yourself: the workflow creates it on the commit it built. There is no
   other way to a release.

The [release workflow](.github/workflows/release.yml) checks that the tag matches all three versions,
builds and tests everything on Windows, macOS and Linux from the sources alone, writes `SHA256SUMS.txt`,
leaves a signed record in a public log of the repository, workflow and commit every file in that list was
built from, and publishes a GitHub release with that version's CHANGELOG section as its notes. The notes
also say that the Windows files are not code-signed, and whether Apple has notarized the macOS app. Every
file is published twice: with the version in its name, and without it (`Nobi-setup.exe`,
`Nobi-macos-universal.dmg`, `Nobi-linux-amd64.deb`, `Nobi-linux-amd64.AppImage`), so a page can link to the
newest one through `releases/latest/download/<name>`. A tag with a `-` in it (for example `v0.3.0-beta.1`)
becomes a pre-release; its notes may come from **Unreleased**. A run from another branch builds and tests
everything but publishes nothing.

**From the sources alone** means that a release restores no cache, for npm or for cargo: one that everyday CI
has written could bring something along that nobody has read. Nor does any npm package run an install script
there or in CI (`npm ci --ignore-scripts`). That takes some minutes more. Keep it so when you touch the
workflow, and pin every action to a commit. Afterwards, `gh attestation verify Nobi-setup.exe --repo
tahap0l/nobi` on a downloaded file shows whether its record is there.

**The relays for other machines** are built first, each on a processor of its own kind (`scripts/far-relays.mjs build`):
static with musl, 2 MB at most, and tried before anything else is built. Every package carries both, whichever system it
is for, and the app is told their SHA-256 while it is built and puts nothing else on a machine. A package without them
fails the release, as do an app that doesn't know them and a runner that isn't there. They are also files of the release,
`Nobi-<version>-relay-linux-x86_64` and `-aarch64`, so that anybody can compare what lies on their machine with
`SHA256SUMS.txt`. Built at home, `npm run pack` makes a Nobi that has none and says **No relay**. To try one of your own
there, start a debug build with `NOBI_TEST_RELAY=<file>`.

The macOS app goes out signed ad hoc. With an Apple Developer ID, the `sign-macos` job signs and notarizes it:
it takes the secrets `APPLE_CERTIFICATE` (the *Developer ID Application* certificate, a `.p12` in base64),
`APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` (the certificate's name), and for the notarization
`APPLE_ID`, `APPLE_PASSWORD` (one made for this app) and `APPLE_TEAM_ID`. Only a run from `main` hands them to
it. That is written in the workflow, which a branch can change. To keep the secrets themselves from other
branches, put them into an environment that allows `main` alone, and name it in the jobs that sign, never in
one that runs npm or cargo.

When GitHub has no Apple silicon runner free, the macOS job ends after 15 minutes as "not acquired by
Runner". **Re-run failed jobs** tries again and keeps what the other systems built; a new run (CI's or the
release's) can take an Intel Mac instead, with `mac` = `macos-26-intel`. The disk image is universal
either way.

The run also signs each file with the [update key](#the-update-key) for one-click updates and adds
`latest.json`, the list of those signatures, and the macOS app in a `.tar.gz`, which is what the update
replaces there. Those two are for Nobi itself; people download the other files.

Before a release that changes anything an update passes through (`update.rs`, the installer, the
bundler's settings), run **Actions → Update test**: on Windows, macOS and Linux it installs a test
build, lets it update itself and checks what is installed afterwards.

Before a release that changes the window a video plays in, run **Actions → Cinema test**: on Windows, macOS and
Linux it opens a few public videos and prints what their players said. It fails when YouTube says 152 or 153,
which means that nobody told it who frames its player, and when a page says nothing at all; anything else is a
warning. YouTube often refuses a data centre's computer (150): then the run also prints all that its player says
of it, and what the computer's own browser gets for the same video without Nobi. Of Vimeo's it opens one that
anybody may copy and one that is protected, which plays only where the web view has a key to it (Windows);
elsewhere the window has to say that it doesn't play. What didn't play is tried once more with somebody
listening to its `<video>` (`cinema/trial/spy.js`), and the unprotected one also in a plain page in the same
window and in a browser with the same engine; the log says whether it is this computer, the window or our page.
It runs by itself, too, when a pull request that touches the window is opened or becomes ready for review, but
not with every push to it. The pictures of the screens are kept with the run.

Before a release that changes a talk (`live.rs`, `live/`, `src/talk/live*`), run **Actions → Call test**: on
Windows and macOS it downloads OpenAI's Codex from npm's registry as for somebody who has none, starts it, has
it name the page to sign in on and deletes it again; then it holds a talk in the system's web view, with a far
end of its own. Nobody signs in and nobody is called, so it says nothing about OpenAI's side. On Windows it
switches Defender on first, so the seconds in its table are those of a computer where somebody looks for
viruses. It, too, runs by itself when a pull request that touches a talk is opened or becomes ready for review,
and not with every push. The pictures of the screens are kept with the run.

If the tag or the release already exists, the run stops rather than publish files built from
another commit. To rebuild a published version without a new number, run it again with
**replace**: the tag moves to the commit just built and the release's files and notes are
replaced (or the release is created, if only the tag was there).

### The update key

One-click updates are signed with a key of Nobi's own (minisign, the format Tauri's updater reads).
Its public half is in [`src-tauri/update.pub`](src-tauri/update.pub) and is built into every Nobi; the
private half is a secret of the release workflow, used only by the `sign-update` job, which checks its own
signatures with the public half before anything is published. In a fork whose `update.pub` holds no key,
releases go out without signatures and **Update now** is not offered: the button opens the releases page.

To set one up, once, the repository's owner:

1. runs `npx tauri signer generate -w ../nobi-update.key` in the repository's folder and gives it a
   password (the file lands outside the repository; `*.key` is ignored in it too);
2. adds two secrets under **Settings → Secrets and variables → Actions**: `UPDATE_KEY`, the content of
   `nobi-update.key`, and `UPDATE_KEY_PASSWORD`;
3. puts the content of `nobi-update.key.pub` on a line of its own below the comment in `update.pub`, and
   gets that onto `main`;
4. keeps the key and its password somewhere safe outside GitHub, and shows them to nobody.

A copy of Nobi accepts only what the key built into it signed. **If the private key is lost**, make a new
one: every install made before then has to be updated by hand once. **If someone else may have it**,
make a new one at once, release with it, and say in the notes and in a security advisory that older
installs should be updated by hand and not through the button.
