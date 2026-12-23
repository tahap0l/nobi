# Using Nobi

**English** · [Türkçe](kullanim.md) · [Back to the README](../README.md) · [Installing Nobi](install.md)

What there is on the island, what a card asks of you, what the mascot can do, and where to change it.

## Contents

- [The island](#the-island)
- [Requests](#requests): [the approval card](#the-approval-card),
  [questions, plans and batches](#questions-plans-and-batches), [risk levels](#risk-levels),
  [rules, project trust and the ceiling](#rules-project-trust-and-the-ceiling), [history](#history)
- [Quiet](#quiet)
- [Shortcuts](#shortcuts)

## The island

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/overview-day.webp"><img src="media/en/overview.webp" width="760" alt="The open island: three Claude Code sessions, a finished one in a single line and two at work, each with its state and its last step; under them the row of cards, and beside them the owl writes code on its laptop"></picture>
</p>

- **Hidden** — a thin, invisible strip along the island's edge (the top, unless you chose the bottom),
  where it steps back when nothing goes on. Move the mouse there to wake it.
- **Folded** — a small pill with one line of status ("2/3 working", "shop-web needs approval") and a small
  mascot for the sessions it is about. Click it to open.
- **Expanded** — your sessions, a session's detail, the assistant, or the approval card. It folds
  back 15 s after the mouse leaves (adjustable), but never while a request is waiting.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/session-day.webp"><img src="media/en/session.webp" width="49%" alt="Session detail of an agent at work: a Stop button at the top, a box to write to it, context and plan-limit meters, the changed files with lines added and removed, and a timeline of recent steps"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/assistant-day.webp"><img src="media/en/assistant.webp" width="49%" alt="The island's assistant: ready-made prompt ideas above a text box, and the AI apps it can send to"></picture>
</p>

Click a session's row for its detail: what the agent said last, a box to write to it, **Stop**, what its
commands deleted, with **Restore** beside it, what to look at first, the files it changed with their diffs, a
timeline of recent steps, counters, and **Go to window**. The assistant opens with the ✦ button; Esc or ✕
closes it again.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/told-day.webp"><img src="media/en/told.webp" width="49%" alt="A session's page while the agent works: a message written on the island waits under the text box until the agent's next step, with a way to take it back, and a Stop button at the top"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/trap-day.webp"><img src="media/en/trap.webp" width="49%" alt="A session's page with a warning: something the agent read gives it orders, the sentence is quoted, and the session's requests count one level riskier until It's fine is clicked"></picture>
</p>

The island doesn't take the keyboard: clicking it leaves your terminal or editor active, and on Windows
neither it nor the desktop mascot shows up in Alt-Tab. The mascot's bubble has the keyboard while you type in
it, and gives it back as it closes. Of the island only the text boxes — the assistant, the box for a message
to an agent, the session search, the day card and the focus timer, and the answer and note boxes on question
and plan cards — take it, while you type in them. And its own shortcut gives it the keyboard: open the island
with `Ctrl+Alt+N`, and the arrows walk through the sessions, Enter opens one, `Ctrl+F` searches, `1` to `9`
answer a question, and Esc folds the island again. On a session the arrows brought you to, `G` goes to its
window, `S` stops it and `/` searches. None of these allows a request.

The tray icon (the menu bar icon on a Mac) has **Open the island**, **Weekly recap**, **Stop every agent**,
**Settings…**, **Pause / resume**, **Do not disturb**, **Do not disturb for an hour**, **Desktop mascot** and
**Quit**. Pausing hands every waiting request back to the terminal and notes it on the session's
timeline. A hidden island costs next to nothing: the animation loop stops and the cursor poll parks.

## Requests

### The approval card

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/low-day.webp"><img src="media/en/low.webp" width="760" alt="An approval card for a LOW request: it wants to run a command, npm test, what you had asked for stands above it, and below it are Allow, Deny, Hand to terminal and a box not to be asked again in this session"></picture>
</p>

- **The header** shows the risk level, the session and tool (for an MCP tool, its server too),
  your place in the queue and a countdown to when the terminal takes over. With more than one
  request waiting, the arrows next to the count let you look at the others without answering.
- **The first line** says what would happen: the worst the engine found in it, or else what it is. Under it
  stands what for, as the agent said it or as you asked for it.
- **A riskier request further back** is never hidden behind the one in front. The folded island says how many
  wait and how many of them are CRITICAL (HIGH when none is): *1 critical, 2 more waiting*. On a card of a
  lower level, a line says the same with **Go to the critical request** (or **Go to the high-risk request**):
  one click opens the oldest request of the highest level. It only opens the card — nothing is answered, the
  queue keeps its order, and that card's own hold and click checks apply as usual. Questions and plans count
  in the total, never in the risk.
- **"Another session changed this file."** A card that would write a file says so when a
  different session finished a change to that same file within the last five minutes: the
  session, how long ago, the path, and how many more sessions did. **Show the last change** opens
  that session's last diff, read-only, above what is asked now. It is a note, not a conflict
  check, and it changes no risk level: Nobi compares only the events that reached it (Edit,
  MultiEdit, Write, NotebookEdit; absolute paths resolved against each event's own folder) and
  reads no file, so a change made outside these sessions is not seen, and a request that is
  allowed automatically opens no card to carry the note. When the two paths can't be compared
  reliably, nothing is claimed.
  On such a card the reasons under Deny include **Read the file again and prepare the change
  against its current version.** — only those words are sent to the agent, and only if you pick
  them.
- **The request** is shown in full — the command, the file path with the change (every edit of a
  multi-edit) or with the content of a new file, the URL or the MCP arguments — with the parts behind each
  finding highlighted. A file that would be written over says how many lines it has and will have. If the
  box has to scroll, it says so. A request that was too long to carry whole is marked as cut, and scored
  HIGH.
- **The findings** list every reason with its level, plus any rule or project note ("Strict
  project", or a rule that wanted to allow the request but hit the ceiling), and whether the brake
  asked for it. Under them, a request that deletes something says how many files Nobi keeps, or that it
  can keep only a part, or nothing.
- **Allow** is a click for LOW and MEDIUM. For HIGH and CRITICAL it reads **Hold · Allow**: keep
  it pressed until the bar fills. Approvals take a real mouse click, not Enter or Space. On Linux a
  HIGH or CRITICAL card has no Allow: it says why, with **Hand to terminal** (**Hand to Cursor**
  for Cursor) first, then Deny.
- **Deny** refuses the request and tells Claude, which carries on another way. The arrow next to
  it opens ready-made reasons that are passed on to Claude (edit them in Settings → Rules) and
  **Deny and stop Claude**, which also ends Claude's turn so it waits for you. Codex, Cursor and Qwen
  Code can't be stopped with a refusal, so their cards offer the reasons without it, and no arrow at all
  once every reason has been deleted.
- **Don't ask again this session for …** is offered only where the auto-allow ceiling allows it: LOW with
  the default ceiling, LOW and MEDIUM with *LOW + MEDIUM*, never with the ceiling off. The box says what
  it covers — this exact command, changes to this file, this address, or this tool with the same arguments
  — in that session, until Nobi restarts or you press **Ask again** under **Settings → Rules**. A command
  or an MCP call is covered only in the folder it was allowed in: `./build.sh` or `make install` runs
  other code in the next repository. Each later request is still scored, and anything above the ceiling
  comes back to you.
- **Hand to terminal** lets Claude Code ask in the terminal instead. Handing a request back —
  to the terminal, to Cursor or to the app — also brings that session's window to the front (on a
  Mac, the app rather than one tab or window), so you land where the question is being asked; if
  the window can't be found, the request is still handed back and nothing else happens.
- **Later** (the ✕ in the island's corner turns into a fold arrow while a request waits), Esc or the open/fold
  shortcut sets the card aside: the island folds and goes on saying that a request waits, and the request keeps
  waiting — its time runs on, and when it is up Claude Code asks in the terminal as usual. A click on it
  brings the card back, which takes no click for a moment, as when it first came up. A new request opens the
  island again.
- **The other agents' cards** differ in what happens without your answer. Most agents ask in their own
  window then. Where one wouldn't, because the brake held a call it was about to make, the card has no
  **Hand to terminal**: the call is refused when the time is up.

### Questions, plans and batches

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/question-day.webp"><img src="media/en/question.webp" width="49%" alt="A question card: two of Claude's questions with their options, a box for your own answer under each, and Send answer"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/plan-day.webp"><img src="media/en/plan.webp" width="49%" alt="A plan card: Claude's plan as formatted text, a note box, a checkbox for its file edits, Send back with note and Approve plan"></picture>
</p>

- **Questions.** When Claude asks a multiple-choice question, pick one or more options or write
  your own answer, and send it. With one option chosen the next open question comes up by itself. The keys
  `1` to `9` choose too, once the island has the keyboard: its shortcut folds a card that came by itself, and
  pressed again opens it with the keyboard. With voice commands on, say the option or “the second one”, then
  “send it”: that counts only when Nobi itself has just heard it. Only you answer these; no rule does.
- **Plans.** When Claude finishes a plan, read it on the card and **Approve plan**, or write what to change
  and **Send back with note**: Claude reads the note and keeps planning. **Don't ask again for file edits in
  this project** lets the session change the project's files from then on without asking, where the risk is
  LOW; commands and riskier files still ask. It isn't offered where automatic approvals are off, in a strict
  project, in a home folder, or in a session that has read orders. Turn questions and plans off in **Settings
  → Agents**, on Claude Code's card.
- **Batches.** With two or more LOW requests waiting, a line on the card opens into a list of them and offers
  **Allow all**: one real click allows exactly the requests it lists. Questions, plans, file writes and edits
  (their content is on their own card) and anything above LOW are never part of it. The history
  marks what it allowed as **Batch (low risk)**.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/batch-day.webp"><img src="media/en/batch.webp" width="49%" alt="A LOW approval card, and below it a row listing three waiting low-risk requests with an Allow all 3 button"></picture>
</p>

### Risk levels

| Level | What it means | Examples |
| --- | --- | --- |
| 🟢 **LOW** | Nothing obvious — which is *not* the same as safe. | `npm test`, `git status`, `cargo build --release`, editing `src/main.ts`, `rm old.log`, `curl -d … http://localhost:3000/…` |
| 🟡 **MEDIUM** | Worth a glance. | `git push origin feature`, `rm -rf node_modules`, `npm i -D left-pad`, `pip install requests`, `gh pr create`, `ngrok http 3000`, `npm config set registry https://…`, `curl -k https://…`, writing outside the project folder, editing `.github/workflows/ci.yml`, `mcp__gmail__send_email` |
| 🟠 **HIGH** | Deliberate, visible or hard to undo. Press and hold to allow. | `rm -rf src`, `git push --force`, `git reset --hard`, `npm publish`, `aws s3api put-bucket-acl … public-read`, `schtasks /create …`, `certutil -urlcache …`, reading `~/.ssh/id_rsa` or `.env`, `gh auth token`, `docker compose down -v`, `curl -X DELETE https://…`, writing `.git/hooks/pre-commit` or `.mcp.json`, an MCP server that is not the one you allowed, invisible Unicode characters |
| 🔴 **CRITICAL** | Irreversible, or a classic attack shape. A longer hold. | `curl … \| bash`, `irm … \| iex`, `bash -i >& /dev/tcp/…`, `powershell -enc …`, `Set-MpPreference -DisableRealtimeMonitoring $true`, `vssadmin delete shadows`, `rm -rf ~`, `gh repo delete`, writing `~/.claude/settings.json`, reading a secret and sending it out in the same request |

On Linux, HIGH and CRITICAL requests are approved in the terminal instead of with a hold (see
[Linux](install.md#whats-different-on-linux)). The levels are named in the language Nobi speaks: DÜŞÜK, ORTA, YÜKSEK and KRİTİK
in Turkish.

<details>
<summary><b>What the risk engine looks for</b></summary>

**Commands** (Bash and PowerShell)

- **CRITICAL** — running code straight from the internet (`curl … | sh`, `bash -c "$(curl …)"`,
  `bash <(curl …)`, `iex (irm …)`, also inside `powershell -c "…"`), and code that came by another
  road than a web page: a DNS record (`dig +short TXT … | sh`, `nslookup … | iex`), `finger`, a
  gist, cmd's `for /f`; a reverse shell, which hands your shell to someone elsewhere
  (`bash -i >& /dev/tcp/…`, `nc -e /bin/sh …`, a one-liner that ties one to a socket); encoded or
  base64-obfuscated commands; switching off Defender or the firewall, deleting shadow copies or
  event logs, `bcdedit`; on macOS, switching off Gatekeeper (`spctl --master-disable`), SIP, the
  application firewall or quarantine, resetting privacy permissions (`tccutil reset`) or erasing the
  unified log; formatting or overwriting a disk (`diskutil erase…`, `wipefs -a`, `zpool destroy`); deleting
  a WSL distribution (`wsl --unregister`); deleting the home folder, a drive or the root; deleting a
  GitHub repository or making it public; changing Claude Code's permission or hook settings, or
  Codex's and Cursor's hook settings, Gemini CLI's or Qwen Code's settings, Copilot CLI's hooks
  folder, Antigravity's `hooks.json` or Amp's or OpenCode's plugins folder; changing Nobi's own
  files, programs or relay — on Windows, macOS and Linux, whichever command does the writing;
  removing Nobi's hooks (`nobi --remove-hooks`); touching SSH `authorized_keys`.
- **HIGH** — trying to stop or uninstall Nobi; recursive deletes; force pushes, pushes that delete a
  shared branch on the remote (`git push origin --delete main`, `--mirror`), git commands that throw away
  uncommitted work (`git restore .`, `git checkout -f`, `git clean --force`) and other irreversible git
  operations; publishing packages, container images or releases, or taking them back (`podman push`,
  `npm unpublish`, `cargo yank`, `gh release delete`); `sudo`, `doas`, `pkexec`, `su`, `runas`, `gsudo`
  and AppleScript's `with administrator privileges`; persistence (scheduled tasks, Run keys, services,
  startup folders, cron and `crontab`, systemd units including user ones, LaunchAgents and LaunchDaemons,
  login items) and a way in that stays (a new user or administrator with `net user … /add`, `useradd` or
  `usermod -aG sudo`, a key with `gh ssh-key add`, a package owner with `npm owner add`); removing the
  macOS quarantine flag (`xattr -d`); reading the macOS keychain (`security find-generic-password`,
  `dump-keychain`); programs that fake clicks or keystrokes in other windows (`xdotool`, `ydotool`, `xte`,
  `xinput create-master`, a script that loads XTest or uinput); starting an agent with its approvals or
  hooks off (`claude --dangerously-skip-permissions`, `claude --bare`, `codex --yolo`, `gemini -y`,
  `qwen -y`, `copilot --allow-all-tools`, `cursor-agent --force`, `opencode --auto`,
  `amp --dangerously-allow-all`, `agy --dangerously-skip-permissions`) and adding MCP servers, plugins or
  extensions through an agent's CLI (`claude mcp add`, `claude plugin install`,
  `gemini extensions install`); git told to run a program of the command's choosing
  (`git -c diff.external=…`, `git config core.pager …`, `git -c protocol.ext.allow=always …`); signalling
  every process you own (`kill -1`); suspicious built-in Windows tools such as `mshta`, `regsvr32 /i:`,
  `certutil -urlcache` or `bitsadmin /transfer`, and folders on the internet opened as a network drive
  (`\\host@SSL\…`); bypassing the PowerShell execution policy; credential and secret files, private keys,
  keystores and a shell's history, read by a command as by the Read tool (`cat server.key`), and a `.env`
  loaded into a program with `--env-file` (the program can print what it loads), and tokens or passwords a
  tool is told to print (`gh auth token`, `vault kv get`, `kubectl get secret … -o yaml`) unless they go
  only to that tool's own service; known exfiltration services (paste sites, request catchers, tunnels,
  chat webhooks); overly broad permissions (`chmod 777`, `chmod 4755`, `icacls … Everyone:F`, `takeown`);
  something in the cloud opened to everybody, or an administrator's rights given away
  (`aws … --acl public-read`, `aws iam attach-user-policy … AdministratorAccess`); everything in the home
  folder moved or changed at once (`mv ~/* …`); shutting down or rebooting; emptying a database — with SQL
  (`DROP`, `TRUNCATE`, a `DELETE` or `UPDATE` without a `WHERE`), a framework's command (`rails db:drop`,
  `artisan migrate:fresh`, `supabase db reset`) or `dropDatabase()`; containers that reach the host
  (Docker, Podman or nerdctl with `--privileged`, the root, a system folder or the home folder mounted,
  the engine's socket, added capabilities or raw disks), Docker prunes and `docker compose down -v`; cloud
  deletions (`terraform destroy`, `kubectl delete`, `aws … delete-…`, and the platforms' own tools:
  `railway volume delete`, `fly apps destroy`, `wrangler d1 delete` and friends); deletes asked of a web
  service on another machine (`curl -X DELETE`, a GraphQL mutation that deletes) or through the GitHub
  API; a terminal opened to whoever has the link (`tmate`, `sshx`, `ttyd bash`); invisible or
  direction-changing characters; content pushed out of view by long runs of blank lines or spaces.
- **MEDIUM** — a delete, on this computer, of nothing but what the next install or build makes again:
  `node_modules`, a cache, or a `dist`, `build` or `target` that git ignores; sending data out (`curl -d`,
  `nc`, `scp`, `rsync` to a remote, a file handed to `ssh`, FTP, `Send-MailMessage`); dumping environment
  variables; an agent's settings where its MCP servers' keys may stand (`~/.claude.json`); a script that
  resets the database by its name (`npm run db:reset`); syncs that delete at the destination
  (`aws s3 sync --delete`, `rsync --delete`); changes to who may do what in the cloud
  (`aws iam create-user`); registry changes and `setx`; force-killing processes or killing them by name
  (`kill -9`, `pkill`, `killall`, `taskkill /f`, `Stop-Process`); installing packages or running them
  straight from a registry (`npm i`, `npx -y`, `pip install`, `cargo add`, `winget install`,
  `brew install` …); opening this computer to the internet (`ngrok`, `cloudflared tunnel run`,
  `code tunnel`, `tailscale funnel`, `ssh -R`); sending installs, a model's requests or all traffic
  through another server (`npm config set registry …`, `pip install --index-url …`,
  `ANTHROPIC_BASE_URL=…`, a proxy); skipping the check of a server's certificate (`curl -k`,
  `NODE_TLS_REJECT_UNAUTHORIZED=0`, `git config http.sslVerify false`); dynamic code (`iex`, `eval`,
  `python -c`, `node -e`, `osascript -e`); `git push`; public GitHub actions such as opening PRs or
  issues, commenting or creating gists; touching Claude Code's settings; very long commands.
- **LOW**, for context — network access, deleting or moving single files, rewriting git history.

A command is read as a command, not searched for words: `git commit -m "graceful shutdown"`,
`npm publish --dry-run`, `cat .env.example` and `curl … | python3 -m json.tool` (a download read as data,
not run) stay LOW, and so do `curl -d … http://localhost:3000/…` and `curl -X DELETE` there, tests of your
own API, and `npm config set registry http://localhost:4873`, a registry of your own. A command that
writes a file — a redirect, `tee`, `cp`, `curl -o`, `sed -i`, a one-liner — is judged like a file write to
that path.

**File writes** — paths are resolved against the session's folder first, so `.claude//settings.json`,
`./.git/hooks/pre-commit` or `../../usr/local/bin/git` meet the same rules as the plain spelling, and
`~/../../etc/cron.d/x` or `$HOME/../..` land where they really lead. CRITICAL for Claude Code's settings
files (in `~/.claude`, or in the folder `CLAUDE_CONFIG_DIR` names), Codex's and Cursor's hook files,
Gemini CLI's and Qwen Code's `settings.json`, the files in Copilot CLI's hooks folder, Antigravity's
`hooks.json`, Amp's and OpenCode's plugins folders, Nobi's own files and anything under `~/.ssh`; HIGH for
Claude Code hooks, agents, commands, skills and plugins (and Gemini CLI's and Qwen Code's commands and
extensions, a project's `.opencode` or `.amp` plugins and `.github/hooks`), `.mcp.json`, git hooks and git
config, shell profiles, startup folders and LaunchAgents, system files, secrets files (the macOS keychain
included), and content that contains a private key, a reverse shell or invisible characters; MEDIUM for CI
workflows, `CLAUDE.md` (and `AGENTS.md`, `GEMINI.md`), install scripts (`postinstall`, and a
`package.json`'s `prepare`), what makes something run by itself later (a VS Code task with `folderOpen`,
direnv's `.envrc`, a dev container's `initializeCommand`, `.pre-commit-config.yaml`, `lefthook.yml`),
secrets that look hard-coded, and anything outside the project folder; LOW for build files such as
`package.json`, `Cargo.toml` or a `Dockerfile`. Templates such as `.env.example` don't trigger the path
rules.

**File reads** — HIGH for secrets (SSH and other private keys, `.env`, credential files, cloud and
Kubernetes configs, a shell's history, browser cookies and saved logins, and the deleted files Nobi keeps,
whatever they are), MEDIUM for an agent's settings that may hold its MCP servers' keys (`~/.claude.json`,
`.cursor/mcp.json`).

**Web** — HIGH for known exfiltration services, MEDIUM for bare IP addresses and very long query
strings, LOW for plain `http://`.

**MCP tools** — read by the words of the tool's name (after the server's): HIGH when it says delete,
remove, trash, destroy, drop, purge, wipe, terminate, revoke and the like; MEDIUM when it sends,
posts, publishes, pushes, creates, updates, uploads, pays, deploys, migrates or runs something; LOW
otherwise. Its arguments are checked too: a command, a URL, a file path or SQL (`DROP TABLE`,
`TRUNCATE users` or an `UPDATE` without a `WHERE` in an `execute_sql` call is HIGH). A tool Nobi
doesn't know is shown and matched with all of its arguments.

**Computer use** — Claude's `computer-use`, `claude-in-chrome` and the browser pane of its app, and those of
Codex and Copilot CLI: what counts is what a step does, not the tool's name. Taking a picture, scrolling,
moving the pointer, clicking and typing are LOW. HIGH when the agent itself describes the step as sending,
publishing, paying, ordering, transferring, deleting or signing, by the first word of its sentence (*Sends the
reply to Anna*, not *Opens the Delete menu*); when that sentence names a password, a code or a card; and when
a card number or a key is typed. MEDIUM for submitting, accepting, installing and sharing, for a file handed
to a page, for code that acts in a page, for all that Codex and Copilot CLI do through code, and for shortcuts
that leave the program (`Win+R`, `Cmd+Space`, `Alt+F4`). A command that is typed counts where it would be
CRITICAL in a terminal, and in a batch the worst step counts. The sentence can raise a level and never lower
it. Nobi doesn't see the screen: a click on *Pay* that comes without a sentence, or with one that isn't in
English, is a click like any other, and so is one inside the code of Codex and Copilot CLI.

**Invisible characters** — an invisible or direction-changing character is HIGH wherever it is: in
a command, written content, a file path or glob, a web address or search, or a tool's arguments.
The few with a job to do (a joiner inside an emoji or a Persian word, an emoji's selector, the
England, Scotland and Wales flags) are ordinary text.

**Combinations** — a secret and a way out in the same request is CRITICAL, posted or put in an
address (`curl "https://…/?k=$(cat ~/.ssh/id_rsa)"`), a request that had to be cut to fit is HIGH,
and so is a command too tangled for the engine to read in full (check all of it yourself). These
three can't be switched off, not even by switching off the categories that make them up; every other
category can, in **Settings → Safety → Risk categories**. The same page has a tester that scores a
request for any tool the way the engine would.

</details>

### Rules, project trust and the ceiling

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/settings-rules-day.webp"><img src="media/en/settings-rules.webp" width="760" alt="The Rules page in Settings: three suggested rules, each with how often its requests were allowed or denied and an Add the rule button, above the numbered rules with their tool, pattern and action"></picture>
</p>

Rules are checked from top to bottom before a card is shown, and the first match wins — with one
exception, so that resolving a path never turns your deny into a question: when the first rule
that matches caught a file path only where it leads (not as written), or only a path in an MCP
tool's arguments on its own, and doesn't deny, a deny rule further down that covers the request
decides (the rule tester's note names both).

**Rules file**, on the same page, exports your rules to one file and imports someone else's. An
export leaves out each rule's folder. An import lists the file's rules and adds only the ones you
tick, after your own; rules that allow or lower a risk arrive switched off, so a shared file
loosens nothing until you have read the rule and turned it on.

| A rule can… | How it behaves |
| --- | --- |
| **Allow** | Only up to the auto-allow ceiling. A riskier match still comes to you, with a note saying which rule wanted to allow it. |
| **Deny** | At any level. The request never reaches you; Claude gets your message and carries on another way. |
| **Always ask** | Even where a trusted project or a session grant would have let it through. |
| **Re-score** | Set the level from LOW to CRITICAL — useful for a false alarm. A CRITICAL finding never drops below HIGH, so it still needs a hold. A request the engine itself scored HIGH or CRITICAL is never approved automatically, even after a rule lowers it: it becomes a plain click, not a silent pass. |

<details>
<summary><b>How patterns match</b></summary>

- **Starts with** ends at a word boundary: `npm test` matches `npm test -- --watch`, not
  `npm testing`.
- **Glob** (`*` and `?`) crosses line breaks, so a newline in a command can't slip past a deny
  rule. The editor checks glob and regex patterns with the same engine the rules use, and shows
  where one fails.
- **A rule that allows or lowers covers one command only.** With *starts with*, *contains*, a
  glob or an empty pattern, an allow rule (or one that lowers the level) doesn't match when the
  command runs more commands than the pattern itself does: a line break, `;`, `&&`, `||`, `|`, `&`,
  backticks, `$(`, `<(` and `>(`, or the brackets PowerShell, fish and zsh run a command in — `( )`,
  `@( )`, `{ }`, `=( )` and glob qualifiers — so `npm test` can't carry `(iwr …)` along. A regex
  allow rule covers what it matches and nothing the command runs past it: `^git status` doesn't
  allow `git status; rm -rf ~`. *Equals* patterns mean exactly what they say, and deny, always-ask
  and raising rules match anywhere.
- **An empty pattern matches everything** for its tool (the "ask every time for MCP tools"
  template relies on it); the editor warns you before you save one for every tool.
- **A path counts where it leads.** Nobi works out where a path really leads: `..`, `.`, `~` and
  `$HOME` (`%USERPROFILE%`) are resolved, and relative paths start from the session's folder. For a
  file, an allow rule or one that lowers the level (and a "don't ask again" grant) has to match the
  path both as written and where it leads, so `..` can't climb out of the folder a rule names:
  `Write /work/app/*` doesn't cover `/work/app/../../etc/hosts`, and `Write ~/*` doesn't cover
  `~/../../etc/x`, which is `/etc/x`. A path that climbs above a folder Nobi can't place (another
  user's `~bob`, `%APPDATA%`) is never let through that way. Deny, always-ask and raising rules
  match the path as written or where it leads, so they also catch a path that climbs into their
  folder, and one written from the project (`src/secrets/*`) catches the same file spelled in full.
  They also match these other spellings of it: repeated leading slashes (`//etc/x`), a process's
  root folder on Linux (`/proc/self/root/etc/x`), `/private/etc/x` on macOS, Windows device and
  object-manager paths (`\\?\C:\x`, `\\.\C:\x`, `\??\C:\x`, `\\?\UNC\server\share\x`), this
  computer's administrative shares (`\\localhost\C$\x`, `\\127.0.0.1\C$\x`), trailing dots, spaces
  and `::$DATA` on Windows names (`C:\Windows.\x`), and an 8.3 short name of a folder or file the
  rule names (`C:\PROGRA~1\x` for `C:\Program Files\*`). Nothing else: links, junctions, mount
  points, substituted drives, a share reached by the computer's own name and short names of
  folders the rule doesn't name aren't followed, and a rule on a command matches the command's
  text as written. A "don't ask again" grant for a relative path covers that one file, not the
  same name in another folder, and a Glob request is shown and matched as its pattern under its
  folder (`/work/app/src/**/*.rs`).
- **An MCP tool's paths count too.** A rule on an MCP tool (or a tool Nobi doesn't know) matches
  its arguments as written, whole. An allow rule or one that lowers the level, with a pattern,
  stands back when a path in them climbs with `..` (a `file://` address read as the path it
  names, `%2e%2e` included): `contains /work/app/` on `mcp__filesystem__*` doesn't cover
  `{"path": "/work/app/../other/x"}`, and that request comes to you. Deny, always-ask and raising
  rules also match each path in the arguments on its own — as written, where it leads and in the
  other spellings above — so `/etc/*` catches `{"path": "/work/app/../../etc/hosts"}`. A rule with
  an empty pattern covers every call of its tool, as before.

</details>

The templates are a good start: allow `npm test` and read-only git commands, forbid
force pushes and package publishing, stop Claude reading `.env` files with Read (other ways in
still reach a card: the engine scores them HIGH), make `rm -rf` always CRITICAL, and ask every
time for MCP tools.

**Project trust** (Settings → Rules) — *trusted*: LOW requests go through on their own, within the ceiling;
*normal*: the default; *strict*: every request counts one level higher (MEDIUM becomes HIGH, HIGH becomes
CRITICAL). The whole computer, `/` or the drive your home folder is on, can't be trusted. When folders are
nested, the most specific one wins; two entries for the same folder (`/w/app` and `/w/app/`) count as the
stricter, whatever their order. A folder pasted or imported with quotes or spaces around it (`"C:\src\app"`)
is cleaned up first. On Linux, where `/srv/App` and `/srv/app` are two folders, trust — and a rule that allows
or lowers a risk in a folder — holds only for the folder spelled exactly as written; strictness and a rule
that denies, asks or raises a risk cover every spelling.

**Auto-allow** (Settings → Safety) — *Off*, *LOW only* (the default) or *LOW + MEDIUM*.
It caps what rules, trusted projects and session grants may approve without you. HIGH and CRITICAL are never
approved automatically: the cap lives in Rust, and a hand-edited settings file can't lift it.

### History

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/settings-history-day.webp"><img src="media/en/settings-history.webp" width="760" alt="The History page in Settings: the deleted files, with how long they are kept and four deletes, each with a Restore button"></picture>
</p>

At the top is what agents' commands deleted, or had git throw away, each with **Restore** beside it, how
long it is kept, and a way to empty it. Where something else has taken a file's place, **Put a copy beside
it** brings the old one back under another name. What can't be kept: what is installed or built again
(`node_modules`), what a script deletes on its own, a file the command names through a variable, what goes
on another computer (`ssh`), a dropped stash or a deleted branch, anything above 50,000 files or 512 MB at
once, and what is shredded, as that is meant to leave nothing.

Every permission request is recorded: when, which agent asked, the project and tool, the target (up to
4,000 characters, secrets masked), the risk and findings, the decision, who made it and how long it took —
including requests that timed out, went to the terminal, or whose answer never reached Claude Code. Search
it by words in any order and without their accents (`infra` finds `İNFRA-scripts`), filter it by agent,
level or decision, look at daily charts — a day is your local calendar day, daylight saving changes
included — and the most frequent projects, findings and tools, and export everything that matches as CSV
or JSON. The CSV uses a comma, or a semicolon for spreadsheets in languages that expect one (Turkish
Excel, for example), and is safe to open: cells that would be read as formulas are defused.

The history lives in `audit.jsonl` in [Nobi's data folder](install.md#10-where-things-live),
rolls over to `audit.1.jsonl` at 10 MB, and can be switched off or cleared in
**Settings → History**. A damaged line is skipped, never the whole file, and on macOS and Linux
only your account can read it — except on a file system without Unix permissions (FAT, exFAT, some
network shares), where Nobi uses the folder as it is and says so in its log.

## Quiet

**Do not disturb** (the moon button on the island, the tray menu or a shortcut; for an hour, until the morning,
or until you turn it off), **quiet hours** (for example 23:00–08:00), **quiet in full screen** (on by default,
for games, presentations and full-screen video, not for a terminal or editor with an agent in it) and **quiet
in a call** (on by default, while an app uses your microphone; [how Nobi can
tell](install.md#quiet-in-a-call-and-screens-you-share)). While it's quiet there are no sounds and no
notifications, and the island doesn't pop open — but requests still queue, and the folded island tells you one
is waiting. Quiet hours with the same start and end time mean no quiet hours at all; for a whole quiet day,
use Do not disturb. A timer you set yourself rings all the same, and a phone you connected keeps to the first
two.

Without any of these, a turn that ends in the window in front of you makes no noise, and neither does what
finishes while a focus timer runs. Both can be switched off in **Settings → Notifications**.

## Shortcuts

Which there are, and what they are at first, stands in the [README](../README.md#shortcuts); **Settings →
Shortcuts** changes them.

- **On a Linux Wayland session** they reach Nobi only while an X11 window has the focus. Bind keys to `nobi
  toggle`, `nobi deny`, `nobi stop`, `nobi assistant`, `nobi look`, `nobi listen` and `nobi mascot` in your
  desktop's own keyboard settings there ([how](install.md#wayland)).
- **On Windows,** where AltGr is `Ctrl+Alt`, a default that would take a letter away from your keyboard moves to
  another key, and Nobi says to which. On Windows and Linux a letter is the one your keyboard layout prints on the
  key; macOS ties a shortcut to the key's position, so there letters are named as on a US keyboard.
- **The one that allows a request** is off by default, as any program can fake keystrokes. It never approves anything
  the risk engine itself scored above LOW, whatever a rule made of it; that is enforced in Rust. Nor does it approve a
  card that isn't in front of you: with the island folded, quiet or on another view, the first press opens the card and
  the next one allows it.
