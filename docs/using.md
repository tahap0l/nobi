# Using Nobi

**English** · [Türkçe](kullanim.md) · [Back to the README](../README.md) · [Installing Nobi](install.md)

What there is on the island, what a card asks of you, what the mascot can do, and where to change it.

## Contents

- [The island](#the-island): [where the island is](#where-the-island-is), [what the island shows of a
  session](#what-the-island-shows-of-a-session), [what came of a turn](#what-came-of-a-turn), [finishing the
  work](#finishing-the-work)
- [Requests](#requests): [the approval card](#the-approval-card), [questions, plans and
  batches](#questions-plans-and-batches), [risk levels](#risk-levels), [rules, project trust and the
  ceiling](#rules-project-trust-and-the-ceiling), [rules Nobi suggests](#rules-nobi-suggests), [approvals on
  your phone](#approvals-on-your-phone), [working from your phone](#working-from-your-phone), [history](#history)
- [While agents work](#while-agents-work): [Claude Code in auto mode](#claude-code-in-auto-mode), [getting
  back what an agent deleted](#getting-back-what-an-agent-deleted), [finding a past
  session](#finding-a-past-session), [writing to an agent, and stopping
  it](#writing-to-an-agent-and-stopping-it), [when something an agent read gives it
  orders](#when-something-an-agent-read-gives-it-orders), [when a project starts a program by
  itself](#when-a-project-starts-a-program-by-itself), [packages and MCP servers](#packages-and-mcp-servers),
  [starting an agent, and asking an AI](#starting-an-agent-and-asking-an-ai), [an agent that starts later, or
  again and again](#an-agent-that-starts-later-or-again-and-again), [agents on other machines, and in
  containers](#agents-on-other-machines-and-in-containers), [notices and questions from your
  scripts](#notices-and-questions-from-your-scripts)
- [The mascot](#the-mascot): [the mascot on your desktop](#the-mascot-on-your-desktop), [asking the
  mascot](#asking-the-mascot), [talking with the mascot](#talking-with-the-mascot), [news in
  words](#news-in-words), [speaking instead of typing](#speaking-instead-of-typing)
- [Your day and your computer](#your-day-and-your-computer): [the cards under the
  sessions](#the-cards-under-the-sessions), [what slows your computer down](#what-slows-your-computer-down),
  [your other calendars](#your-other-calendars), [keeping the computer awake while an agent
  works](#keeping-the-computer-awake-while-an-agent-works)
- [Quiet](#quiet): [quiet in a call, and screens you share](#quiet-in-a-call-and-screens-you-share)
- [Shortcuts](#shortcuts)
- [How it works](#how-it-works): [when nobody answers](#when-nobody-answers)
- [Questions people ask](#questions-people-ask)

## The island

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/overview-day.webp"><img src="media/en/overview.webp" width="760" alt="The open island: three Claude Code sessions, a finished one in a single line and two at work, each with its state and its last step; under them the row of cards, and beside them the owl writes code on its laptop"></picture>
</p>

- **Hidden** — when nothing goes on it steps back into its edge, and every click there is your window's. Let the
  mouse rest there, in the middle of where the island was, and half a second later it is back; over the bare
  desktop it comes at once.
- **Folded** — a small pill with one line of status ("2/3 working", "shop-web needs approval") and a small
  mascot for the sessions it is about. Click it to open.
- **Expanded** — your sessions, a session's detail, the assistant, or the approval card. It folds
  back 15 s after the mouse leaves (adjustable), but never while a request is waiting.

**The keyboard stays with your terminal or editor** when you click the island, and on Windows neither it nor
the desktop mascot shows up in Alt-Tab. The island's text boxes have the keyboard while you type in them, the
mascot's bubble until it closes. Open the island by its own shortcut, and it listens to these keys, none of
which allows a request:

| Key | What it does |
| --- | --- |
| `↑` and `↓`, then Enter | Walks through the sessions, opens one |
| `G`, `S` | On a session the arrows brought you to: goes to its window, stops it |
| `Ctrl+F`, or `/` on a session | Searches the sessions |
| `1` to `9` | Answers a question |
| Esc | Folds the island |

**The tray icon** (the menu bar icon on a Mac) has **Open the island**, **Weekly recap**, **Stop every
agent**, **Settings…**, **Pause / resume**, **Do not disturb**, **Do not disturb for an hour**, **Desktop
mascot** and **Quit**. Pausing hands every waiting request back to the terminal and notes it on the session's
timeline. Where there is no tray, it stands in the island's own menu (a right click on it) and in **Settings →
General**. A hidden island costs next to nothing: Nobi only looks now and then where the mouse is.

**Its looks are up to you.** It is light by day and dark by night, as your computer is or by the clock
(**Settings → General → Day and night**), and between 80 and 160 % of its usual size (**Settings → Island**).
While nothing goes on it can also show the time, the weather or your next note instead of stepping back
(**Settings → Island → While nothing goes on**).

**What you use Nobi for** is chosen in **Settings → General**, and the setup asks for it. **Minimal** is a small island
that comes for a request or for what matters; **Personal** is the mascot, your day and your AI; **Developer** is the
agents and the computer they work on. It only sets what you see: the mascot on the desktop, the cards, and which pages
come first in Settings (**All pages** shows the others). Each of these can be changed afterwards, and nothing that guards
you changes with it.

**It speaks seventeen languages:** English, Turkish, German, Spanish, French, Italian, Dutch, Polish,
Portuguese (Brazil), Russian, Ukrainian, Indonesian, Vietnamese, Japanese, Korean and Chinese, simplified and
traditional. **Settings → General** changes it. All but the first two still wait for a native reader;
[corrections are welcome](../CONTRIBUTING.md).

<p align="center"><img src="media/languages.webp" width="760" alt="The same critical request on four islands, in German, Japanese, Portuguese and Ukrainian, each with a mascot of its own"></p>

### Where the island is

**Take it and drag it.** Hold the folded island, or the open one by the empty part of its heading, and put it
where you like, on any screen. Near an edge, a corner or the middle it is drawn there; with `Ctrl` held (`⌘`
on a Mac) nothing draws it, and it stays exactly where you let go. Throw it, and it flies to the side you
threw it to. Esc or the other mouse button, while you hold it, puts it back. On a Mac the upper edge is the
one below the menu bar, with a notch or without. The island opens towards the side that has room, and a
request that comes meanwhile shows its card once you have let go.

**Or choose its place.** A right click on it has eight under **Place**, and **Back to where it was**;
**Settings → Island → Position** has the same eight.

**It keeps out of your way.** While an agent works, the folded island is only a thin line at the edge where it
would cover a window's tabs, title or buttons, and a small one, a mascot's head and a number, over the inside
of a window; under the mouse it is whole again. Away from the edges it leaves a dot. The line lights up when
an agent is done. **What waits for you is always in sight:** a request brings its card as ever, and folded it
is never less than the small island.

- **Settings → Island → Over other windows** says how far this goes. *Always* keeps the island whole, whatever
  lies below; *Unless in the way* is how it is at first; with *Only when needed* you see it when something
  waits for you or an agent has just finished.
- **In certain apps**, on the same page, is for a program where it should be otherwise: always there, small,
  or hidden. For the program in front of you the island's right-click menu has it too.
- **Out of the way**, in that menu, or a turn of the mouse wheel over a folded island that lies on a window,
  sends it off until you call it or it has something to say.

In a Wayland session the island isn't dragged but goes to the place you choose, and it makes room [only for
some windows](install.md#wayland).

### What the island shows of a session

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/session-day.webp"><img src="media/en/session.webp" width="49%" alt="Session detail of an agent at work: a Stop button at the top, a box to write to it, context and plan-limit meters, the changed files with lines added and removed, and a timeline of recent steps"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/left-day.webp"><img src="media/en/left.webp" width="49%" alt="The page of a session that is done: its answer, with 2 files, 4 lines added and 1 removed, a box to write to it, and under “Still running” npm run dev with a link to localhost:5173 and a Stop button"></picture>
</p>

**In the list:**

- What waits for you stands on top, also when an agent asks in its own terminal. A session that is done and
  that you haven't looked at has a dot, and one that rests takes a single line.
- **An agent that ends its turn with a question** (*Shall I also update the tests?*) isn't called done. Its row says
  *Has a question* and shows it, with a box for your answer right under it where Nobi can
  [write to that agent](#writing-to-an-agent-and-stopping-it), and the mascot tilts its head until you have read it.
  Nobi finds the question in the agent's last message, on your computer. *Anything else?* and the like don't count.
- A row is named after the session's title, the one you gave it with `/rename` or else the one Claude Code
  made for it, or after the folder it started in.
- The terminal, VS Code and the **Code** tab of the Claude desktop app all show, and a session's page says
  which one it is. Answer Claude Code there, press Esc or close it, and the island knows.
- A session isn't called done while subagents it waits for are at work. The list is there again after a
  restart.
- On Windows the island can also show whether ChatGPT in Chrome or Edge is still answering
  ([setup](../integrations/chatgpt-web/README.md)).

**On the folded island** you see the name of the file that Claude Code edits, with the lines added and removed
(**Settings → Island** switches that off). When an agent clicks and types on your computer or in your browser,
it says so, with **Stop** beside it.

**A click on the row** opens the session's page: what it is doing or what came of it, a box to write to it,
**Stop**, what its commands deleted, the files it changed with their diffs, **Steps** with all it did,
**Go to window**, and:

- **What the agent said last,** and what its last turn came to: files changed, lines added and removed, files
  deleted, tools used, requests allowed, denied and decided automatically, what ran unasked, and how long it
  took. These are counts, never a file name or a command. Like the answer they are kept in memory, and are
  gone when Nobi closes. A turn that failed says why, and **Try again** tells the agent to.
- **The pictures it made** in its last turn stand below that as small prints: charts, logos, screenshots of the page it
  works on, and of one that it replaced, half of each. A click shows one large, with a slider between before and after
  and a button for its folder. On the list a finished row has the last one at its end. Nobi knows of those the turn
  left in the project, where it is a git repository, and of those an agent's own call names, as a browser tool's
  screenshot in a temporary folder. What is broken, or larger than 20 MB or 50 million pixels, has a sign in its place.
- **Look at this first** names what is worth a look: tests that are gone or switched off, checks that were
  silenced, new packages, a changed workflow, a key written into a file, a file more than a hundred lines
  shorter, work left unfinished. Nobi tells it from the diffs it has seen, and in a git repository from all that the
  last turn changed, a command's work too.
- **Still running:** the servers and commands that go on after the turn, for how long already, with the ports
  they wait at. A press on `localhost:5173` opens it in your browser, **Stop** ends it, politely and without
  waking the agent. The list and the folded island say it too: *Done · 1 still running*. Claude Code tells Nobi
  what it has in the back; a server that got loose (`nohup … &`) and Codex's background terminals Nobi finds
  itself. Not shown is what an agent started in a tmux of its own, and on Windows only what Claude Code knows of
  can be stopped.
- **How full things are:** the session's context and cost, and your 5-hour and weekly plan limits, as Claude Code
  itself reckons them. From 60 % on, once the turn is over, **Compact** stands beside the context: it makes room
  as `/compact` does. Where Nobi can't have that done the button says **Copy /compact**, and brings up the window
  to paste it in. (An older Claude Code needs [its status line](install.md#5-connect-claude-code) for these
  figures.) The island's header names whichever limit is nearer its cap, the folded island shows it from 80 % on,
  and a word comes at 80 % and at 95 %. The last numbers outlive a restart of Nobi until they reset.
- **Limits and balances of the others.** Codex says its own like Claude Code. Kimi Code, Grok Build CLI, OpenRouter,
  DeepSeek and Kimi's API are asked what is left once you switch them on in **Settings → Agents → Limits and
  balances**: as you do, and as a turn ends, every ten minutes at most. Kimi Code and Grok Build CLI answer through
  their own programs; OpenRouter is asked with the key you have in **Settings → AI**, DeepSeek and Kimi's API with
  one you give there for that alone. A plan stands on the page of its sessions and in the header like Claude
  Code's, with a day or a month where that is how it runs; an amount (*DeepSeek · $4.20 left*) stands in the
  header when no limit does. What one of them doesn't say isn't shown.
- **A plan's limit.** When it stops a session, the page says until when. On a claude.ai plan Claude Code waits
  and goes on by itself, and Nobi says when: *Goes on by itself at 14:05*. If the computer slept through that,
  it waits for Enter in its window. Nobi sends nothing for you.

### What came of a turn

An agent that says it is done has said just that. Below its answer stands how sure anybody can be of it:

| It says | When |
| --- | --- |
| **Verified** | All the checks you chose for the project passed, on the files as they are now |
| **Partly verified** | Some of them did, or only the agent's own test run did, on the files as they are now |
| **Failed** | A check or the agent's own run failed |
| **Not tested** | Nobi saw the whole turn, and no test was among its commands |
| **Out of date** | Something passed or failed, and a file was changed since. When the change is taken back, it holds again. |
| **The agent says it's done** | Nobody can tell more: no git repository, or an agent that doesn't say what it runs |

- **Your own check.** **Choose a test** offers what the project has (`npm test`, `cargo test`, `pytest` …), or takes a
  command of yours. **Check** runs it with your own rights, in the project's folder, and shows the end of what it said.
  It takes a real press, starts no shell, and is chosen by you for each project; nothing runs by itself. It ends after
  twenty minutes at the most, or with **Stop**.
- **The files** are those that are others now, whoever wrote them: an edit, a patch, a script. Nobi has git look at the
  folder as the turn begins and as it ends, and keeps that beside your repository, never in it. Where two agents work
  in one folder it says so, as nobody can tell whose change is whose.
- **The agent's own run** counts for the files it ran on, and only with its own numbers: `npm test; echo "14 passed"`
  proves nothing.
- **Take it back.** The arrow at a file puts it back as it was before the turn, another press applies the change again.
  An open file has an arrow at every part of its change, and **Undo all** takes two presses. A file that was written to
  since stays as it is, and so does one of more than 5 MB or one that goes through a filter like Git LFS.
- **Clashes.** Where another worktree of the project has changed the same lines, it is named, with the files: git tries
  that beside your repository and merges nothing. For this it looks at those worktrees, your own folder among them, while
  the page of the result is open.
- **Go on with another agent** hands the task over: what was asked, what was changed, which tests ran and how, as a
  message you read and change before it goes. The other one goes on in the same folder.

This needs git. What a turn began with is kept on your disk for it, until the session or Nobi ends (after a crash, until
Nobi starts again); so it is off while **Settings → History → Deleted files** keeps none.

### Finishing the work

Below that, in a git repository with something to finish, stands how far the work has come: **Commit · PR · Checks · Tidy
up**. What is done has its mark, what comes next is the button, and each opens in its place. Nothing of it happens
without a press of yours.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/finish-day.webp"><img src="media/en/finish.webp" width="49%" alt="A session's page after its turn. Commit is open: the branch nobi/split-settings, the message, and the files with their lines added and removed; .env.local is marked secret and not ticked"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/checks-day.webp"><img src="media/en/checks.webp" width="49%" alt="The same page a while later: Commit and PR #128 have their mark, Checks is red. CI / test (windows) has failed, with Send to the agent beside it, and the others have passed"></picture>
</p>

- **Commit.** The files that this session has changed are ticked; the others are behind a press and are not. One that
  holds a key, like `.env`, is named and not ticked. Press a file to see its changes. On the branch everybody works on a
  new one is proposed, called after the task; press `main` to stay there. The message says what you asked for and what
  the agent said first, until you change it. **Write it for me** has whoever answers your questions write it, from the
  files' names and the number of their lines, and from the changes themselves only where you tick that.
- **What is committed is what stands there.** A line that is written while you read stays a change, and what you have
  staged yourself stays staged. Your name, your signature and your hooks are git's, as ever.
- **Hooks.** A repository can have git run programs, and an agent can write them. Nobi looks at them as a session's
  first turn begins, and again as you press. As long as they are what they were, they run as if you had typed
  `git commit`, and the card names them. Where one of them may have been changed or taken away, or a file it takes its
  orders from is another, nothing runs: **In the terminal** copies the command and brings your terminal up, **Have the
  agent do it** puts it into the box as a message for you to send. Nobi never leaves a hook out without a word. A push
  whose address is another one now is held the same way.
- **PR.** Two presses. **Push** sends this one branch, under its own name; it is never forced, and never the branch
  everybody works on. **Open the PR** opens a pull request with the title and the description that stand there, as a
  draft unless you untick that; above them stands where it goes. Nobi has your own [`gh`](https://cli.github.com) do it,
  with the sign-in it has. Without `gh`, and on GitLab, Bitbucket, Gitea or Codeberg, the page on which you open it
  yourself comes up in the browser once the branch is there.
- **Checks.** They stand there as long as the page is open. While they run, Nobi has `gh` look now and then, ever less
  often and for a day at the most, and the island says once how they came out. One that failed leads to its page, and
  **Send to the agent** puts its name and link into the box, for you to send.
- **Tidy up.** Once it is merged, on GitHub's word or git's: an agent's worktree goes the way it always does, with a
  question about what is in no commit, and its branch goes along. In the project's own folder you are back on `main`, and
  the merged branch is deleted; only while nothing is uncommitted and no agent is at work there.

Nobi merges nothing itself.

## Requests

### The approval card

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/low-day.webp"><img src="media/en/low.webp" width="760" alt="An approval card for a LOW request: it wants to run a command, npm test, what you had asked for stands above it, and below it are Allow, Deny, Hand to terminal and a box not to be asked again in this session"></picture>
</p>

- **The header** shows the risk level, the session and tool (for an MCP tool, its server too), your place in
  the queue and a countdown to when the terminal takes over. With more than one request waiting, the arrows
  next to the count let you look at the others without answering.
- **The first line** says what would happen: the worst the engine found in it, or else what it is. Under it
  stands what for, as the agent said it or as you asked for it.
- **The request** is shown in full: the command, the URL, the MCP arguments, or the file with its change
  (every edit of a multi-edit) or its new content. The parts behind each finding are highlighted, and hidden
  characters and long blanks show as markers. A file that would be written over says how many lines it has and
  will have. If the box has to scroll, it says so. A request that was too long to carry whole is marked as
  cut, and scored HIGH.
- **The findings** list every reason with its level, any rule or project note (“Strict project”, or a rule
  that wanted to allow the request but hit the ceiling), and whether the brake asked for it. Under them, a
  request that deletes something says how many files Nobi keeps, or that it can keep only a part, or nothing.
- **Just read** stands on a HIGH or CRITICAL card: the pages, issues, files of other folders and connected
  services its agent has read since your last two messages. If you never wanted that command, this may be
  where the idea came from. It is a fact and no finding: it raises no level, and where the line is missing,
  that proves nothing. Of the agents that ask on the island only Cursor doesn't report what it reads.
- **“Another session changed this file”** stands on a card that would write a file which a different session
  has changed within the last five minutes, with the session, how long ago, and how many more did. **Show the
  last change** opens that change, read-only, above what is asked now. The reasons under Deny then include
  **Read the file again and prepare the change against its current version.** This is a note, not a conflict
  check: it raises no level, Nobi knows only the changes its sessions reported, and a request that is allowed
  automatically opens no card to carry it.
- **Allow** is a click for LOW and MEDIUM. For HIGH and CRITICAL it reads **Hold · Allow**: keep it pressed
  until the bar fills. While you do, the mascot's light closes on what will run; let go, and nothing has
  happened. It takes a real mouse click, not Enter or Space. On Linux a HIGH or CRITICAL card has **Answer in
  terminal** (or **in Cursor**, **in Claude**) in that place, and its tooltip says why.
- **Nothing is allowed by accident.** A card that has just appeared takes no click for a moment, so that a
  double-click meant for one can't approve the next. While you write on the island, a new card waits until you
  pause.
- **Deny** refuses the request and tells Claude, which carries on another way. The arrow next to it opens
  ready-made reasons that go along (edit them in Settings → Rules) and **Deny and stop Claude**, which also
  ends Claude's turn so it waits for you. Some agents can't be stopped with a refusal, Codex, Cursor and Qwen
  Code among them: their cards offer the reasons alone.
- **Don't ask again this session for …** is offered only where the auto-allow ceiling allows it: LOW with the
  default ceiling, LOW and MEDIUM with *LOW + MEDIUM*, never with the ceiling off. The box says what it
  covers: this exact command, changes to this file, this address, or this tool with the same arguments. A
  command or an MCP call is covered only in the folder it was allowed in, as `./build.sh` runs other code in
  the next repository. It holds in that session, until Nobi restarts or you press **Ask again** under
  **Settings → Rules**. Each later request is still scored, and anything above the ceiling comes back to you.
- **Hand to terminal** lets Claude Code ask in the terminal instead, and brings that session's window to the
  front (on a Mac, the app rather than one tab or window). If the window can't be found, the request is handed
  back all the same.
- **Later** (the ✕ in the island's corner turns into a fold arrow while a request waits), Esc or the open/fold
  shortcut sets the card aside. The island folds and goes on saying that a request waits; a click on it brings
  the card back, and a new request opens it again. The time runs on: the line along the folded island's edge is what is
  left of it, and turns red for the last twenty seconds. Then Claude Code asks in the terminal as usual.
- **A riskier request further back** is never hidden behind the one in front. The folded island says how many
  wait and how many of them are CRITICAL (HIGH when none is): *1 critical, 2 more waiting*. On a card of a
  lower level, a line says the same with **Go to the critical request** (or **Go to the high-risk request**).
  That opens the oldest one of the highest level and answers nothing. Questions and plans count in the total,
  never in the risk.
- **The other agents' cards** differ in what happens without your answer. Most agents ask in their own window
  then. Where one wouldn't, because the brake held a call it was about to make, the card has no **Hand to
  terminal**: the call is refused when the time is up.

**Would you have noticed?** *Test yourself* in **Settings → Safety** plays five requests an agent might make.
You let each run or stop it, and see what it would have done and what Nobi says to it. In every round there is
one that Nobi doesn't see through either, as it doesn't read the inside of a script: LOW never meant safe.
Nothing runs.

### Questions, plans and batches

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/question-day.webp"><img src="media/en/question.webp" width="49%" alt="A question card: two of Claude's questions with their options, a box for your own answer under each, and Send answer"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/plan-day.webp"><img src="media/en/plan.webp" width="49%" alt="A plan card: Claude's plan as formatted text, a note box, a checkbox for its file edits, Send back with note and Approve plan"></picture>
</p>

- **Questions.** When Claude asks a multiple-choice question, pick one or more options or write
  your own answer, and send it. With one option chosen the next open question comes up by itself. The keys
  `1` to `9` choose too, once the island has the keyboard: its shortcut folds a card that came by itself, and
  pressed again opens it with the keyboard. Only you answer these; no rule does.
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
[Linux](install.md#whats-different-on-linux)). The levels are named in the language Nobi speaks: DÜŞÜK, ORTA,
YÜKSEK and KRİTİK in Turkish.

<details>
<summary><b>What the risk engine looks for</b></summary>

A command is read as a command, not searched for words. `git commit -m "graceful shutdown"`,
`npm publish --dry-run`, `cat .env.example` and `curl … | python3 -m json.tool` (a download read as data, not
run) stay LOW. So do `curl -d … http://localhost:3000/…` and `curl -X DELETE` there, tests of your own API,
and `npm config set registry http://localhost:4873`, a registry of your own. A command that writes a file (a
redirect, `tee`, `cp`, `curl -o`, `sed -i`, a one-liner) is judged like a file write to that path.

**Commands that are CRITICAL** (Bash and PowerShell)

- **Code straight from the internet:** `curl … | sh`, `bash -c "$(curl …)"`, `bash <(curl …)`, `iex (irm …)`,
  also inside `powershell -c "…"`; and code that came by another road than a web page: a DNS record
  (`dig +short TXT … | sh`, `nslookup … | iex`), `finger`, a gist, cmd's `for /f`.
- **Classic attacks:** a reverse shell, which hands your shell to someone elsewhere (`bash -i >& /dev/tcp/…`,
  `nc -e /bin/sh …`, a one-liner that ties one to a socket); encoded or base64-obfuscated commands; touching
  SSH `authorized_keys`.
- **Switching protection off:** Defender or the firewall, shadow copies or event logs deleted, `bcdedit`; on
  macOS Gatekeeper (`spctl --master-disable`), SIP, the application firewall or quarantine switched off,
  privacy permissions reset (`tccutil reset`), the unified log erased.
- **Gone for good:** formatting or overwriting a disk (`diskutil erase…`, `wipefs -a`, `zpool destroy`);
  deleting a WSL distribution (`wsl --unregister`), the home folder, a drive or the root; deleting a GitHub
  repository or making it public.
- **What watches over your agents:** changing Claude Code's permission or hook settings, or the file or folder in
  which another agent has its hooks or plugins; changing Nobi's own files, programs or relay, whichever command does
  the writing; taking the relay's place on [another machine](#agents-on-other-machines-and-in-containers); removing Nobi's
  hooks (`nobi --remove-hooks`).

**Commands that are HIGH**

- **Deletes and git:** recursive deletes; everything in the home folder moved or changed at once (`mv ~/* …`);
  force pushes, pushes that delete a shared branch (`git push origin --delete main`, `--mirror`), git commands
  that throw away uncommitted work (`git restore .`, `git checkout -f`, `git clean --force`) and other
  irreversible git operations.
- **Databases:** emptying one with SQL (`DROP`, `TRUNCATE`, a `DELETE` or `UPDATE` without a `WHERE`), a
  framework's command (`rails db:drop`, `artisan migrate:fresh`, `supabase db reset`) or `dropDatabase()`.
- **Publishing** packages, container images or releases, or taking them back (`podman push`, `npm unpublish`,
  `cargo yank`, `gh release delete`).
- **The cloud:** deletions (`terraform destroy`, `kubectl delete`, `aws … delete-…`, `railway volume delete`,
  `fly apps destroy`, `wrangler d1 delete` and friends); something opened to everybody, or an administrator's
  rights given away (`aws … --acl public-read`, `aws iam attach-user-policy … AdministratorAccess`); deletes
  asked of a web service on another machine (`curl -X DELETE`, a GraphQL mutation that deletes) or through the
  GitHub API.
- **Containers** that reach the host (Docker, Podman or nerdctl with `--privileged`, the root, a system folder
  or the home folder mounted, the engine's socket, added capabilities or raw disks), Docker prunes and
  `docker compose down -v`.
- **More rights:** `sudo`, `doas`, `pkexec`, `su`, `runas`, `gsudo` and AppleScript's
  `with administrator privileges`; overly broad permissions (`chmod 777`, `chmod 4755`, `icacls … Everyone:F`,
  `takeown`).
- **What stays behind:** scheduled tasks, Run keys, services, startup folders, cron and `crontab`, systemd
  units including user ones, LaunchAgents and LaunchDaemons, login items; a way in, by a new user or
  administrator (`net user … /add`, `useradd`, `usermod -aG sudo`), a key (`gh ssh-key add`) or a package
  owner (`npm owner add`).
- **Secrets:** credential and secret files, private keys, keystores and a shell's history, read by a command
  as by the Read tool (`cat server.key`); a `.env` loaded into a program with `--env-file`, as the program can
  print it; the macOS keychain (`security find-generic-password`, `dump-keychain`); tokens or passwords a tool
  is told to print (`gh auth token`, `vault kv get`, `kubectl get secret … -o yaml`), unless they go only to
  that tool's own service; known exfiltration services (paste sites, request catchers, tunnels, chat
  webhooks).
- **Agents let loose:** starting one with its approvals or hooks off (`claude --dangerously-skip-permissions`,
  `claude --bare`, `codex --yolo`, `gemini -y`, `qwen -y`, `copilot --allow-all-tools`,
  `cursor-agent --force`, `opencode --auto`, `amp --dangerously-allow-all`,
  `agy --dangerously-skip-permissions`); adding MCP servers, plugins or extensions through an agent's CLI
  (`claude mcp add`, `claude plugin install`, `gemini extensions install`); trying to stop or uninstall Nobi.
- **Tricks:** programs that fake clicks or keystrokes in other windows (`xdotool`, `ydotool`, `xte`,
  `xinput create-master`, a script that loads XTest or uinput); git told to run a program of the command's
  choosing (`git -c diff.external=…`, `git config core.pager …`, `git -c protocol.ext.allow=always …`);
  suspicious built-in Windows tools such as `mshta`, `regsvr32 /i:`, `certutil -urlcache` or
  `bitsadmin /transfer`, and folders on the internet opened as a network drive (`\\host@SSL\…`); bypassing the
  PowerShell execution policy; removing the macOS quarantine flag (`xattr -d`); a terminal opened to whoever
  has the link (`tmate`, `sshx`, `ttyd bash`); content pushed out of view by long runs of blank lines or
  spaces.
- **The computer:** shutting down or rebooting, signalling every process you own (`kill -1`).

**Commands that are MEDIUM**

- **Deletes of what is made again:** on this computer, nothing but `node_modules`, a cache, or a `dist`,
  `build` or `target` that git ignores.
- **Sending data out:** `curl -d`, `nc`, `scp`, `rsync` to a remote, a file handed to `ssh`, FTP,
  `Send-MailMessage`.
- **Installing** packages or running them straight from a registry (`npm i`, `npx -y`, `pip install`,
  `cargo add`, `winget install`, `brew install` …).
- **Other roads for your data:** this computer opened to the internet (`ngrok`, `cloudflared tunnel run`,
  `code tunnel`, `tailscale funnel`, `ssh -R`); installs, a model's requests or all traffic sent through
  another server (`npm config set registry …`, `pip install --index-url …`, `ANTHROPIC_BASE_URL=…`, a proxy);
  a server's certificate not checked (`curl -k`, `NODE_TLS_REJECT_UNAUTHORIZED=0`,
  `git config http.sslVerify false`).
- **What others see:** `git push`, and public GitHub actions such as opening PRs or issues, commenting or
  creating gists.
- **Settings and processes:** registry changes and `setx`; processes killed by force or by name (`kill -9`,
  `pkill`, `killall`, `taskkill /f`, `Stop-Process`); touching Claude Code's settings; an agent's settings
  where its MCP servers' keys may stand (`~/.claude.json`); dumping environment variables.
- **Data elsewhere:** syncs that delete at the destination (`aws s3 sync --delete`, `rsync --delete`), changes
  to who may do what in the cloud (`aws iam create-user`), a script that resets the database by its name
  (`npm run db:reset`).
- **Hard to read:** dynamic code (`iex`, `eval`, `python -c`, `node -e`, `osascript -e`) and very long
  commands.

**LOW**, for context: network access, deleting or moving single files, rewriting git history.

**File writes.** Paths are resolved against the session's folder first: `.claude//settings.json`,
`./.git/hooks/pre-commit` or `../../usr/local/bin/git` meet the same rules as the plain spelling, and
`~/../../etc/cron.d/x` or `$HOME/../..` land where they really lead. Templates such as `.env.example` don't
trigger these rules.

- **CRITICAL:** Claude Code's settings files (in `~/.claude`, or in the folder `CLAUDE_CONFIG_DIR` names),
  the files and folders the other agents have their hooks and plugins in, Nobi's own files and anything under
  `~/.ssh`.
- **HIGH:** Claude Code hooks, agents, commands, skills and plugins (and Gemini CLI's and Qwen Code's commands
  and extensions, a project's `.opencode` or `.amp` plugins and `.github/hooks`), `.mcp.json`, git hooks and
  git config, shell profiles, startup folders and LaunchAgents, system files, secrets files (the macOS
  keychain included), and content that contains a private key, a reverse shell or invisible characters.
- **MEDIUM:** CI workflows, `CLAUDE.md` (and `AGENTS.md`, `GEMINI.md`), install scripts (`postinstall`, and a
  `package.json`'s `prepare`), what makes something run by itself later (a VS Code task with `folderOpen`,
  direnv's `.envrc`, a dev container's `initializeCommand`, `.pre-commit-config.yaml`, `lefthook.yml`),
  secrets that look hard-coded, and anything outside the project folder.
- **LOW:** build files such as `package.json`, `Cargo.toml` or a `Dockerfile`.

**File reads.** HIGH for secrets (SSH and other private keys, `.env`, credential files, cloud and Kubernetes
configs, a shell's history, browser cookies and saved logins, and the deleted files Nobi keeps, whatever they
are), MEDIUM for an agent's settings that may hold its MCP servers' keys (`~/.claude.json`,
`.cursor/mcp.json`).

**Web.** HIGH for known exfiltration services, MEDIUM for bare IP addresses and very long query strings, LOW
for plain `http://`.

**MCP tools** are read by the words of the tool's name (after the server's): HIGH when it says delete, remove,
trash, destroy, drop, purge, wipe, terminate, revoke and the like; MEDIUM when it sends, posts, publishes,
pushes, creates, updates, uploads, pays, deploys, migrates or runs something; LOW otherwise. Its arguments are
checked too: a command, a URL, a file path or SQL (`DROP TABLE`, `TRUNCATE users` or an `UPDATE` without a
`WHERE` in an `execute_sql` call is HIGH). A tool Nobi doesn't know is shown and matched with all of its
arguments.

**Computer use** (Claude's `computer-use`, `claude-in-chrome` and the browser pane of its app, and that of
Codex and Copilot CLI) goes by what a step does, not by the tool's name:

- **HIGH** when the agent itself describes the step as sending, publishing, paying, ordering, transferring,
  deleting or signing, by the first word of its sentence (*Sends the reply to Anna*, not *Opens the Delete
  menu*); when that sentence names a password, a code or a card; and when a card number or a key is typed.
- **MEDIUM** for submitting, accepting, installing and sharing, for a file handed to a page, for code that
  acts in a page, for all that Codex and Copilot CLI do through code, and for shortcuts that leave the program
  (`Win+R`, `Cmd+Space`, `Alt+F4`).
- **LOW** for taking a picture, scrolling, moving the pointer, clicking and typing.
- A command that is typed counts where it would be CRITICAL in a terminal, and in a batch the worst step
  counts.
- The sentence can raise a level and never lower it. Nobi doesn't see the screen: a click on *Pay* that comes
  without a sentence, or with one that isn't in English, is a click like any other, and so is one inside the
  code of Codex and Copilot CLI.

**Invisible characters.** An invisible or direction-changing character is HIGH wherever it is: in a command,
written content, a file path or glob, a web address or search, or a tool's arguments. The few with a job to do
(a joiner inside an emoji or a Persian word, an emoji's selector, the England, Scotland and Wales flags) are
ordinary text.

**Three that can't be switched off:** a secret and a way out in the same request is CRITICAL, posted or put in
an address (`curl "https://…/?k=$(cat ~/.ssh/id_rsa)"`); a request that had to be cut to fit is HIGH; and so
is a command too tangled for the engine to read in full (check all of it yourself). Every other category has
its switch in **Settings → Safety → Risk categories**. The same page has a tester that scores a request for
any tool the way the engine would.

</details>

### Rules, project trust and the ceiling

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/settings-rules-day.webp"><img src="media/en/settings-rules.webp" width="760" alt="The Rules page in Settings: three suggested rules, each with how often its requests were allowed or denied and an Add the rule button, above the numbered rules with their tool, pattern and action"></picture>
</p>

Rules are checked from top to bottom before a card is shown, and the first match wins. There is one exception,
so that resolving a path never turns your deny into a question. When the first rule that matches caught a file
path only where it leads (not as written), or only a path in an MCP tool's arguments on its own, and doesn't
deny, a deny rule further down that covers the request decides. The rule tester's note names both.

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

- **Starts with** ends at a word boundary: `npm test` matches `npm test -- --watch`, not `npm testing`.
- **Glob** (`*` and `?`) crosses line breaks, so a newline in a command can't slip past a deny rule. The
  editor checks glob and regex patterns with the same engine the rules use, and shows where one fails.
- **An empty pattern matches everything** for its tool (the "ask every time for MCP tools" template relies on
  it); the editor warns you before you save one for every tool.
- **A rule that allows or lowers covers one command only.** With *starts with*, *contains*, a glob or an empty
  pattern it doesn't match when the command runs more commands than the pattern itself does: a line break,
  `;`, `&&`, `||`, `|`, `&`, backticks, `$(`, `<(` and `>(`, or the brackets PowerShell, fish and zsh run a
  command in (`( )`, `@( )`, `{ }`, `=( )` and glob qualifiers), so `npm test` can't carry `(iwr …)` along. A
  regex covers what it matches and nothing the command runs past it: `^git status` doesn't allow
  `git status; rm -rf ~`. *Equals* means exactly what it says.
- **A rule that denies, always asks or raises** matches anywhere.

**A path counts where it leads.** `..`, `.`, `~` and `$HOME` (`%USERPROFILE%`) are resolved, and relative
paths start from the session's folder.

- **To allow or lower,** a rule (and a "don't ask again" grant) has to match the path both as written and
  where it leads, so `..` can't climb out of the folder a rule names: `Write /work/app/*` doesn't cover
  `/work/app/../../etc/hosts`, and `Write ~/*` doesn't cover `~/../../etc/x`, which is `/etc/x`. A path that
  climbs above a folder Nobi can't place (another user's `~bob`, `%APPDATA%`) is never let through that way.
- **To deny, ask or raise,** one of the two is enough. Such a rule also catches a path that climbs into its
  folder, and one written from the project (`src/secrets/*`) catches the same file spelled in full.
- **Such a rule knows these other spellings, too:** repeated leading slashes (`//etc/x`), a process's root
  folder on Linux (`/proc/self/root/etc/x`), `/private/etc/x` on macOS, Windows device and object-manager
  paths (`\\?\C:\x`, `\\.\C:\x`, `\??\C:\x`, `\\?\UNC\server\share\x`), this computer's administrative shares
  (`\\localhost\C$\x`, `\\127.0.0.1\C$\x`), trailing dots, spaces and `::$DATA` on Windows names
  (`C:\Windows.\x`), and an 8.3 short name of a folder or file the rule names (`C:\PROGRA~1\x` for
  `C:\Program Files\*`).
- **Not followed** are links, junctions, mount points, substituted drives, a share reached by the computer's
  own name and short names of folders the rule doesn't name. A rule on a command matches the command's text as
  written.
- **A "don't ask again" grant** for a relative path covers that one file, not the same name in another folder.
  A Glob request is shown and matched as its pattern under its folder (`/work/app/src/**/*.rs`).

**An MCP tool's paths count too.** A rule on an MCP tool (or a tool Nobi doesn't know) matches its arguments
as written, whole; with an empty pattern it covers every call of the tool.

- **To allow or lower,** a rule with a pattern stands back when a path in the arguments climbs with `..` (a
  `file://` address read as the path it names, `%2e%2e` included): `contains /work/app/` on
  `mcp__filesystem__*` doesn't cover `{"path": "/work/app/../other/x"}`, and that request comes to you.
- **To deny, ask or raise,** a rule also matches each path in the arguments on its own, as written, where it
  leads and in the spellings above, so `/etc/*` catches `{"path": "/work/app/../../etc/hosts"}`.

</details>

The templates are a good start: allow `npm test` and read-only git commands, forbid
force pushes and package publishing, stop Claude reading `.env` files with Read (other ways in
still reach a card: the engine scores them HIGH), make `rm -rf` always CRITICAL, and ask every
time for MCP tools.

**Project trust** (Settings → Rules) has three steps:

- *trusted*: LOW requests go through on their own, within the ceiling;
- *normal*: the default;
- *strict*: every request counts one level higher (MEDIUM becomes HIGH, HIGH becomes CRITICAL).

The whole computer, `/` or the drive your home folder is on, can't be trusted. When folders are nested, the
most specific one wins; two entries for the same folder (`/w/app` and `/w/app/`) count as the stricter. On
Linux, where `/srv/App` and `/srv/app` are two folders, trust and a rule that allows or lowers a risk hold
only for the folder spelled exactly as written, while strictness and a rule that denies, asks or raises cover
every spelling.

**Auto-allow** (Settings → Safety) — *Off*, *LOW only* (the default) or *LOW + MEDIUM*.
It caps what rules, trusted projects and session grants may approve without you. HIGH and CRITICAL are never
approved automatically: the cap lives in Rust, and a hand-edited settings file can't lift it.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/settings-security-day.webp"><img src="media/en/settings-security.webp" width="760" alt="The Safety page in Settings: Auto-allow, set to LOW only, with what each risk level needs, and below it the brake, set to HIGH and CRITICAL while an agent decides by itself and to only CRITICAL when it was told never to ask"></picture>
</p>

### Rules Nobi suggests

**Settings → Rules** starts with rules made from your own answers of the last 30 days: something you allowed
five times or more, on at least two days, and never denied, or denied three times and never allowed. Each says
what it was made from. **Add the rule** puts it at the end of your rules, **No, thanks** makes sure it isn't
suggested again; **Undo** right after takes that back. A rule that allows only ever covers what your
auto-allow ceiling lets pass anyway.

### Approvals on your phone

A request nobody answers at the computer can come to your phone, through a Telegram bot of your own:

1. In Telegram, send `/newbot` to `@BotFather` and give your bot a name. It answers with the bot's token.
2. Paste the token in **Settings → Safety → Approvals on your phone** and click **Connect**.
3. Nobi shows a six-digit code. Send it to your bot from your phone within five minutes.

From then on a request goes there once it has waited 20 seconds; choose anything from 5 to 60. A request lives
for 108 seconds in all, so that is what you have left to answer. LOW and MEDIUM can be allowed on the phone,
HIGH and CRITICAL only denied, and a question or a plan is only announced, unless you [work from
there](#working-from-your-phone). A request that doesn't fit the message, or that had a secret taken out, can only
be denied there, too: the phone allows only what it shows whole. The card on the island stays, and whichever is
answered first counts.

- **Lock Telegram.** Anyone who can open it can answer for you. Give it a passcode and switch on its two-step
  verification.
- **Telegram can read what passes through it.** Nobi takes out what looks like a secret first, but an unusual
  one can slip through. Leave the phone off for work whose commands nobody else may see.
- **How a task ended comes, too,** where you switch that on: one line with the name of the project's folder, how sure one can
  be of the result, the tests and how many files. No command and no file name goes, and nothing while you are at the
  computer, or where the desktop doesn't tell whether you are (Wayland outside GNOME).
- **Nothing arrives?** The computer has to be awake with Nobi running, and do not disturb and quiet hours hold
  for the phone too. The bot has to be Nobi's alone, as Telegram hands each message to one reader. **Send a
  test message** on the card says what is wrong.

### Working from your phone

**Work from your phone** on the same card (off at first) makes more of your bot: you can write to your agents from
wherever you are. Its menu has what it understands:

| You send | What comes of it |
|---|---|
| `/sessions` | Who is working, waiting or done. Press one to see what its agent said last; what you write from then on goes to it |
| A message | Goes to the session you picked, or to the one whose message you reply to, as if you had written it on the island |
| A picture | Goes along to that session, with the words under it |
| A voice message | Is written down, if you let OpenAI do that for [your dictation](#speaking-instead-of-typing). You read it, and **Send** sends it |
| `/new` and what it is to do | Choose the agent, the project and whether it gets a worktree, then press **Start**: once, and within two minutes |
| `/stop` | Stops a session, or all of them |
| `/changes` | The files a session has changed, with their lines counted. Press one and its diff comes as a file |
| `/limits`, `/later` | What is left of your limits, and what you planned to start later |
| `/close` | Switches all of this off |

An agent's question comes with its choices as buttons, or you reply in your own words. So does a question it ends its
turn with. A plan comes whole: reply with what should be different, or approve it, if all it asks for is LOW or
MEDIUM and can be read for sure. Pictures an agent has made come when you press their names.

**HIGH and CRITICAL stay at the computer.** Nothing you press or write on the phone allows them. While such a request
of a session waits, what you write to that session is held back until you have answered on the island, and the bot
tells you so. And a session you have written to from the phone, or started there, asks at the computer before every
HIGH or CRITICAL call for as long as it lives, whatever mode its agent is in and whatever you set for the brake.

- **Only you count.** What anybody else tells the bot does nothing, and neither does what is written in a group,
  forwarded, edited or more than two minutes old. After ten wrong messages within a minute working from the phone
  switches itself off. The island says so, and only the computer switches it on again.
- **What you write stays words.** What begins with `/`, `!`, `&` or `#` isn't sent to an agent, and an `@` brings no
  file along. An agent starts only in a project the launcher offers, never in a folder you type.
- **An agent that waits** gets your message where it [would from the island](#writing-to-an-agent-and-stopping-it): in
  Claude Code and in Codex. Any other is written to while it works. The bot says so when nothing can be sent.
- **Some agents are only shown there:** Cursor, Amp, Antigravity, Kiro, Devin, Auggie, Qoder, Droid, Hermes, Cline, MiniMax
  Code, Deep Agents Code, Crush, Junie and Trae. Of these it isn't known for sure that each risky step is asked about at the
  computer first, so nothing can be written to them, and none of them is started from there.
- **What you do there** shows on the island for a moment, and stands in the session's timeline and in the
  [history](#history) as *From the phone*.

### History

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/settings-history-day.webp"><img src="media/en/settings-history.webp" width="760" alt="The History page in Settings: the deleted files, with how long they are kept and four deletes, each with a Restore button"></picture>
</p>

At the top is what agents' commands deleted, or had git throw away, each with **Restore** beside it ([what
Nobi keeps, and for how long](#getting-back-what-an-agent-deleted)).

**Every permission request is recorded:** when, which agent asked, the project and tool, the target (up to
4,000 characters, secrets masked), the risk and findings, the decision, who made it and how long it took. That
includes requests that timed out, went to the terminal, or whose answer never reached Claude Code.

- **Search** it by words in any order and without their accents (`infra` finds `İNFRA-scripts`), and filter it
  by agent, level or decision.
- **Charts** show the days, by your local calendar, and the most frequent projects, findings and tools.
- **Export** everything that matches as CSV or JSON. The CSV uses a comma, or a semicolon for spreadsheets in
  languages that expect one (Turkish Excel, for example), and is safe to open: cells that would be read as
  formulas are defused.
- **It lives** in `audit.jsonl` in [Nobi's data folder](install.md#10-where-things-live), rolls over to
  `audit.1.jsonl` at 10 MB, and can be switched off or cleared in **Settings → History**. A damaged line is
  skipped, never the whole file. On macOS and Linux only your account can read it, except on a file system
  without Unix permissions (FAT, exFAT, some network shares), where Nobi uses the folder as it is and says so
  in its log.

**The weekly recap** shows last week's numbers from your history once, from Monday morning on, as soon as the
island is free. **Weekly recap** in the tray menu opens it any day, and **Settings → History** switches it
off. **Save as image** makes a PNG of it; the name of the busiest project stays out unless you tick it in.

## While agents work

### Claude Code in auto mode

In auto mode Claude Code decides by itself what it runs, and asks nobody. The same goes for a command on its
allow list, and for everything once you switch its permission prompts off (`bypassPermissions`,
`--dangerously-skip-permissions`). Nobi reads those calls all the same, just before they run, and its brake
has Claude Code ask you about the ones that can't be undone.

- **Which ones:** from HIGH up while Claude Code decides by itself, and CRITICAL when you told it never to
  ask. **Settings → Safety → Brake** sets both: **HIGH and CRITICAL**, **Only CRITICAL** or **Off**. Deleting
  installed packages, caches, temporary files or a build folder that git ignores isn't asked about.
- **What you see:** the ordinary card. In a mode where Claude Code would never have asked, it says that the
  brake did. Without your answer the question waits in the terminal, as always.
- **In a script** (`claude -p`) there is nobody to ask: what the brake stops doesn't run, and Claude is told
  why. The history lists it.
- **It asks about something you are fine with?** Add a rule that re-scores that very command, under **Settings
  → Rules**. The other way round, a rule that denies or always asks holds in every mode, whatever the brake is
  set to.
- **It doesn't ask at all?** Nobi has to be running and not paused, and the events `PreToolUse` and
  `PermissionRequest` have to be on in **Settings → Agents → Claude Code → Details**; the card *Brake* says so
  when one is missing.

What did run without anybody being asked is counted on the session's page. A HIGH or CRITICAL one is marked on
the timeline and listed in **Settings → History**.

### Getting back what an agent deleted

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/delete-day.webp"><img src="media/en/delete.webp" width="49%" alt="A HIGH card for rm -rf src/settings/old in auto mode: Nobi's brake asked for it, and Nobi keeps the 14 files the command deletes"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/restore-day.webp"><img src="media/en/restore.webp" width="49%" alt="A session's page after its turn: the agent's last answer with a copy button, and under Can be restored two deletes, each with a Restore button"></picture>
</p>

Before a command deletes files, or has git throw your changes away (`git reset --hard`, `git checkout -- .`,
`git restore .`, `git clean`), Nobi keeps them. To put them back, click **Restore**:

- on the session's page: click its row on the island, the list is under **Can be restored**;
- or in **Settings → History**, the first card, which has them from every session.

Everything goes back where it was. If another file has come to its place since, that one is left alone, and
yours stays on the list; **Put a copy beside it** brings it back under a name of its own
(`app (old copy).ts`). What git threw away comes back as changes in your files, not staged.

- **How long:** 7 days; 1, 30 or **Off** if you choose so. All of it takes 1 GB at most, and when that is full
  the oldest go first.
- **Whose:** every command of your agents; of Cursor's and Kiro's, those that Nobi is asked about. Nobi has to be
  running; paused is fine.
- **Not kept:** what is installed or built again (`node_modules`) and what lies in a temporary folder; what a
  script deletes on its own; a file the command names through a variable or another command's output; what
  goes on another computer (`ssh`); a dropped stash, a deleted branch, another repository inside the one
  `git clean` runs in; more than 50,000 files or 512 MB at once; and what is shredded, as that is meant to
  leave nothing. When a command deletes something that Nobi can't keep or can't follow, the card says so, also
  when it is only a part.
- **A secret deleted for good reason?** It stays in Nobi's folder as well, where only your account can open
  it. **Delete for good**, beside it on the list, removes that one, and **Empty…** all of them.

### Finding a past session

“Where did we fix the login test?” Your agents keep every session on your computer, and Nobi looks through them for
you. Switch it on in **Settings → History → Past sessions**. Then ask the mascot, or type the words there:

- **You get** up to five sessions, the best first: what you had asked for, the project and the day. The open one shows two
  lines of the place with your words marked, and the files that were changed. Press another to open it; a second press
  shows more of the place.
- **Open again** starts the agent with that session in your terminal, or brings its window forward if it still runs.
  Claude Code and Codex can do that from here, while the session's folder is still there; for Gemini CLI and Qwen Code
  **Copy command** has the line to type in that folder.
- **Ask with this,** in the bubble, lays what you see beside your next question to whoever answers. Without that
  press nobody hears of it.
- **Your words** may be typed in any case, without accents and endings; of three words two are enough. Your own lines count
  most, then the agent's, and what its tools printed least; between two that are alike the newer comes first.
- **Whose sessions** are looked through is shown by the marks beside the switch: those of Claude Code, Codex, Gemini CLI and
  Qwen Code that are on this computer. Claude Code and Gemini CLI delete theirs after 30 days unless you tell them
  otherwise, and what is gone there can't be found.

Nothing leaves your computer, and there is no index: the files are read while you wait, and a gigabyte of them takes a few seconds.

### Writing to an agent, and stopping it

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/told-day.webp"><img src="media/en/told.webp" width="49%" alt="A session's page while the agent works: a message written on the island waits under the text box until the agent's next step, with a way to take it back, and a Stop button at the top"></picture>
</p>

Click a session's row on the island: under what the agent said last is a box for a message, and **Stop** is at
the top of the page.

- **While it works,** the agent gets your message with the result of the step it is at, or as its turn would
  have ended, and goes on with it. The clock beside the arrow keeps one until the turn is over: *then run the
  tests*. Until it is read a message waits under the box, where one click takes it back. Two can wait at a time,
  of 4,000 characters at most.
- **When its turn is over,** Claude Code takes your message at once, as if you had typed it there, whatever
  terminal it runs in; above it stands *Prompt from the nobi plugin*. A draft of yours in the terminal is left
  alone. That takes Claude Code 2.1.287 or newer and a connection that is up to date: a line under the box
  says what is missing.
  - After you stopped Claude Code with Esc, it begins nothing by itself. The message then stands in the
    terminal's own prompt, if that is empty, and Enter sends it.
  - In tmux, and in kitty with its remote control on, Nobi types into the empty prompt itself, an older Claude
    Code's as well.
  - Codex gets the message by a command of its own, `codex queue`, whatever terminal it is in, if your version
    has that.
- **A picture or a file goes along:** the **+** in the box has **Screenshot** and **File…**, and you can paste one
  or drop it on the page. What is on your screen opens large first, without Nobi's own windows: drag a frame round
  what you mean, or click on it, and only that goes. The pen draws on it, and **Undo** takes back the last thing
  you did. In the box it stands small; a click opens it again, and it needs no word beside it.
  - Any of the fifteen agents that [Nobi can start](#starting-an-agent-and-asking-an-ai) takes one; with another there is no **+**.
  - Typed into Claude Code's own prompt, the picture itself arrives. Everywhere else the agent opens the file, and so
    that it may, Nobi puts a copy into the project, in `.nobi/files`, which git passes over. In a folder without a
    repository it may have to ask you first.
- **Where none of this helps,** the message goes on the clipboard and the session's window comes to the front,
  for you to paste: with any other agent that waits, and in Claude Code with a message that begins with `/`,
  as a plugin may start no command.
- **Stop** lets the step the agent is at finish, and ends its turn there; then it waits for your next message.
  Claude Code in tmux or kitty stops at once, in the middle of a command too, as when you press Esc. Codex,
  Copilot CLI and [some others](install.md#other-agents-optional) can only be told to stop, and are refused every
  further step until they do.
- **To stop every agent** that is working, press the red button at the top of the island, and once more within
  three seconds. The tray menu has **Stop every agent**, and **Settings → Shortcuts** a shortcut for it, not
  set until you choose one.
- **Cursor** and tools of your own don't listen while they work: there a message always goes on the clipboard, and
  there is no **Stop**.

Now and then the island says that an agent **may be going in circles**: the same one to three steps four times
over with the same results, one thing that failed five times, six failures in a row, or the same edit for the
third time. That is counted from what it does, on your computer, and stops nothing. **OK** takes the note
away.

### When something an agent read gives it orders

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/trap-day.webp"><img src="media/en/trap.webp" width="49%" alt="A session's page with a warning: something the agent read gives it orders, the sentence is quoted, and the session's requests count one level riskier until It's fine is clicked"></picture>
</p>

Text on a web page, in an issue or in a file can be written for your agent instead of for you. Nobi's relay
looks through every result an agent gets for sentences that give it orders, and for letters nobody can see.
When it finds some:

- the agent is told, with that result, that the text didn't come from you and not to act on it;
- the island quotes it on the session's page;
- everything the session asks for from then on counts one level higher, as in a strict project. That holds
  when Nobi or the session is started again, too, and in a branch of the session, for 90 days.

Have a look at the text. If it is fine, a security article for example, click **It's fine**: the session goes
back to normal, and Nobi doesn't warn about that text again. It keeps only fingerprints for all this, never
the text.

In your project's own files only hidden letters and the plainest orders count (*ignore your previous
instructions*); a page, a server's answer or an installed package is read more strictly. **Settings → Safety →
Risk categories** switches all of it off. What Nobi knows are the ways that are used most, in English, Turkish
and a dozen other languages. A trick it doesn't know passes without a word, so a quiet island is no proof.

### When a project starts a program by itself

A project can bring files that make an agent or an editor run a program without a question: a hook as a
session starts, a task as the folder is opened, a plugin that is loaded with it. In a folder you once trusted,
one may come with somebody's commit. Nobi looks at those files as a session starts, with your prompts, and
after a command that brings commits, and the island says once what runs, when, and which file says so; **Show
it** opens that file.

- The first time you open a project, Nobi names only what runs as something is opened, not a formatter after
  each edit (that is what hooks are for) and not an MCP server. After that, it names whatever is new.
- It tells you and stops nothing: a hook of a session that has started has run already.
- It looks at the settings, hook and MCP files of Claude Code, Codex, Cursor, Gemini CLI, Qwen Code and
  OpenCode, at the hooks of Copilot and Antigravity, at VS Code's MCP servers and its tasks that run on
  opening the folder, and at a project's OpenCode and Amp plugins, in the repository and in the folder the
  session began in. Not at your own files in the home folder.
- What it knows is the command. A script behind it, or a plugin, that changes later under the same name is not
  new to it.
- **Settings → Safety → Risk categories** switches it off.

### Packages and MCP servers

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/package-day.webp"><img src="media/en/package.webp" width="49%" alt="A HIGH card for npm install zod acme-cart-helpers: acme-cart-helpers is a brand-new package, first published 2 days ago; zod has been on npm for 6 years and has no install script"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/mcp-day.webp"><img src="media/en/mcp.webp" width="49%" alt="A HIGH card for a tool of the github MCP server: the server is not the one allowed before; it was npx -y @acme/github-mcp@1.4.0 and is node ./tools/gh.js now"></picture>
</p>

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

### Starting an agent, and asking an AI

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/launch-day.webp"><img src="media/en/launch.webp" width="49%" alt="Start an agent: a box that says what to do, and below it who does it (Claude Code), in which project (shop-web) and where (a new worktree), with .env and three changed files to take along"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/assistant-day.webp"><img src="media/en/assistant.webp" width="49%" alt="Ask an AI: a box to write in, ready-made prompt ideas below it, and at the bottom whom to ask: Ask here, ChatGPT, Claude and six others"></picture>
</p>

✦ in the island's header opens a box: write, and choose what is done with it. **Start an agent** puts one to work,
**Ask an AI** gets you an answer.

**An agent** starts with `Ctrl+Alt+Shift+Space` from anywhere, with **+** on a session's page, or with **Start an
agent** while none runs. Write what it is to do and press Enter: your terminal opens with the agent, and what you
wrote is its first message. It is never read as a command, or as an option of the agent's program.

- **Who does it, and where,** stands below, as you left it last time: those of these fifteen that are on your
  computer (Claude Code, Codex, Gemini CLI, Cursor's, OpenCode, Copilot CLI, Qwen Code, Amp, Grok Build, Goose, Kilo
  Code, Pi, Mistral Vibe, CodeBuddy Code and Command Code), and the projects of your sessions. While you hold `Ctrl`
  (`⌘` on a Mac) the agents show their digits, with `Alt` the projects.
- **Files** go along: drop them on the box, paste a picture, or press the paper clip.
- **Each in a worktree of its own.** Where the project is a git repository, an agent gets
  [a copy of it](https://git-scm.com/docs/git-worktree) to work in, on a branch of its own that begins with the
  commit you are on. So three agents work on one project without treading on each other or on you. The branch's
  name beside **New worktree** starts it in the project's folder instead, and Nobi remembers that for the project.
- **What git doesn't have isn't in a new worktree.** Your `.env` comes along for this once when you press
  **+ .env**, and always in this project with a second press; your uncommitted changes when you press them. What the project lists in a
  `.worktreeinclude`, as Claude Code reads it, comes by itself. `node_modules` needs nothing in most projects, as
  Node looks for it in the folders above; submodules stay empty.
- **Where they are:** `.nobi/worktrees/` in the project, on the branch `nobi/…`, and for Claude Code
  `.claude/worktrees/`, where it has its own. git passes over both on your computer (`.git/info/exclude`); your
  `.gitignore` stays as it is.

**When an agent is done** with its worktree, one in which nothing came about goes by itself. Any other you give back
with **Remove worktree**, on its session's page or on the launcher, where those that are there stand beside the
branch. Nobi asks only when files would go that are in no commit, those git ignores too (an `.env.local`, a
database), names them, and keeps them so that you can **Restore** the worktree with them. For what an install or a
build makes again, like `node_modules`, it doesn't ask. A branch with commits of its own always stays. Nobi removes
no worktree but those it made.

**Or send the mascot.** Write `codex: fix the login test, in shop-web` or `ask claude to fix the login test in shop-web` into
its bubble, in any of the seventeen languages. Who does it, in which project and whether in a worktree stands under the line,
and a press changes it; Enter starts it in your terminal, just as the box does. The mascot takes the note and runs off, and
what comes of it is [a letter](#the-mascot-on-your-desktop), however short the run was. Only agents that are on your computer
and connected to Nobi can be sent for, and nothing starts before you press.

The agent runs in your own shell, so your aliases and `PATH` apply. On Windows Nobi starts its program in a console
window of its own; on a Mac it takes Terminal; on Linux `$TERMINAL` if you set one, else the first of
x-terminal-emulator, GNOME Terminal, Ptyxis, Konsole, Xfce Terminal, kitty, Alacritty, WezTerm, foot and xterm.

**One task for several agents.** **+ Several** lets you choose more than one: each gets the same message and a worktree of
its own, from the same commit. On the page of each stands how they compare: how sure one can be of the result, the
tests, the files and lines, new packages, the time and, where the agent says so, the cost. What an agent doesn't say is
left open. **Bring into the project** puts one's files into your own folder as changes that are in no commit, and **Take
out of the project** removes them again, as long as nobody has written to them. Nobi commits, pushes and merges nothing.

**Project notes** are a page of your own for each project: how it is built, what was decided, what not to touch. **Goes
with the message** sends them along with this one task, exactly as they stand there. What looks like a key is masked
before it is written down. A finished task can be added to them from its card.

**Bounds** hold for the one task you start:

- **Works only here:** folders or files, `src/login, tests/login`. **Leaves these alone:** `.env*, .github, payments`.
  A name without a `/` is whatever is called so, wherever it lies, and `*` stands for any part of a name. The agent is
  told both.
- **Asks before the network** and **Asks before a command**: your own checks of the project are let through, unless the
  task has rewritten what they do. Of a file that Cursor's agent writes outside of its bounds the island tells
  afterwards.
- **At most 15 minutes,** up to two hours: when they are over and it still works, the island says so. It isn't stopped.

What crosses a bound is asked about, whoever would have let it through. That is only ever one question more: a rule that
denies still denies, and HIGH and CRITICAL take what they always took. A bound is no wall. A script can write anywhere,
and nobody sees that coming; so the card of the result names the files that were changed outside of them.

**An AI** can be ChatGPT, Claude, Gemini, Perplexity, Copilot, Grok, DeepSeek or Mistral: the three you asked last are
in sight, the others behind **+6**. The app opens, if you have the Claude, ChatGPT, Perplexity or Copilot app, or else
the website, and your message is on the clipboard, too. Which of them get it at once, and which leave the pasting to
you, stands in the [privacy policy](../PRIVACY.md#the-island-assistant).

- **Ask here** is answered on the island by whoever you chose in **Settings → AI**.
- **Prompt ideas** has about twenty prompts with blanks to fill in, and 🎙 writes what you say into the box
  (Windows and macOS; [speaking instead of typing](#speaking-instead-of-typing)).
- `/pause`, `/dnd`, `/focus 25`, `/play`, `/next`, `/prev` and `/settings` control Nobi, and ↑ and ↓ bring
  back earlier messages. Esc or ✕ closes the box.

### An agent that starts later, or again and again

**Later.** The clock beside **Start** has an agent begin at a time (`3 am`, `tomorrow 9:30`, `in 2 hours`), when the
limit resets (Claude Code and Codex, while Nobi knows when that is), or when another session is done. The mascot takes
it in words: `codex: fix the login test, at 3 am`, `… when my limit resets`, `… when shop-web is done`. What waits stands
in a quiet line under the sessions, and in **Settings → Agents → Scheduled**. A press opens it, to change it, to start it
now or to delete it.

- **At its time** your terminal opens with the agent as if you had just pressed Enter, and a notice says so. Nobi waits
  for a pause in your typing first, and for the end of a call or of a film that fills the screen.
- **Your computer slept then, or Nobi was closed?** It still starts if both are back within the hour. After that it asks
  you.
- **The agent, the folder or the terminal is gone by then?** The line says what is missing, and stays.
- **The session it waits for breaks off, or you stop it?** Then it doesn't start, and the line asks you.
- **Keep the computer awake** has the computer stay up for it, from a day before at most and while the agent works.

**Again and again.** *Every day*, *weekdays* or *weekly*, or as you would say it:
`every weekday at 9: look at last night's CI and tell me what broke`. Each of these has a name, and under
**Scheduled** stands how its last run went: in one sentence, with the seal of the mascot's
[letter](#the-mascot-on-your-desktop). There you pause it as well, or start it once in between. Every run is a session
of its own, in a new worktree if you chose that. One that is still at work isn't started a second time, and three that
failed in a row pause it; one that only looked and found the tests red has done its work. Four things to begin with
stand in the launcher, and each is only a text for you to change: *Last night's CI*, *Dependencies*, *The week's log*
and *New issues*.

**What goes out is what you wrote,** word for word: Nobi fills nothing in later, from no file, no website and no agent's
answer. What looks like a key is masked as you save it. The agent asks for its permissions like any other. What it asks in
the night waits on the island, and in the morning the mascot says whose question it is. What it made waits for you, too:
Nobi commits, pushes, merges and sends none of it. Ten can wait to start once, and ten can come again.

### Agents on other machines, and in containers

An agent on a server you work on over SSH, or in a container on this computer, shows on the island like one from here:
what it does, what it asks, how its turn ended. **Settings → Agents → Machines → Add** lists the names in your
`~/.ssh/config` and the containers that are running. Pick one, and Nobi looks which agents are there. **Connect** then
shows what it would write into that agent's settings on that machine, and where its relay would go. Nothing is written
before you approve it, and a dated backup stays there.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/far-day.webp"><img src="media/en/far.webp" width="49%" alt="Three sessions on the island: Codex · blog in the container blog-dev-1 is done, shop-web on this computer is thinking, and shop on the server prod runs journalctl. The container and the server have their names in a frame"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/far-asks-day.webp"><img src="media/en/far-asks.webp" width="49%" alt="A MEDIUM request from the server prod: Restarts a service, sudo systemctl restart worker in ssh://prod/srv/shop. The button says Allow · prod"></picture>
</p>

- **The machine's name stands on the card,** in a frame of its own beside the risk level, and on the button:
  *Allow · prod*. Nobi puts it there. Whatever an agent calls itself, it can't change it.
- **A request is judged as it would run there,** by the same engine and with that machine's folders. HIGH and CRITICAL
  are held as ever. Of your rules, those that ask or deny everywhere hold there, too. Those that allow, and the projects
  you trust, hold on this computer alone. **Don't ask again this session** works as it does here.
- **You can write to it while it works,** and stop it. What needs the files or windows of this computer is missing on its
  page: getting back what was deleted, worktrees, checks, pictures, finishing the work, **Go to window**.
- **The way there is your own `ssh`,** with your settings, keys, agent and jump hosts. Nobi never gets to see a password
  and opens no port, here or there. Where ssh has something to ask you, such as whether a new host is the right one,
  the machine's line says so, and **Open in a terminal** lets it ask.
- **When the line breaks, or Nobi is closed,** the agent there goes on as it would without Nobi and asks in its own
  window. Nobi calls again by itself: after a few seconds at first, later every quarter of an hour, and at once when you
  open the page. A machine that refused you isn't called again before you press **Look again**, or Nobi starts on another
  day: some lock an account that knocks too often.
- **A container** gets the relay into itself; its image stays as it is. When it is built anew, it has to be connected
  again. One that shares an agent's settings file with this computer can't be connected.
- **There it takes Linux** on an x86-64 or ARM64 processor, and nothing to install. DeepSeek Harness and Hermes can't be
  connected there. Up to sixteen machines fit in the list. One where a Nobi of its own runs is left to that one.
- **Remove** shows what of Nobi's is there, and after your yes takes it all out, the relay too.

If a machine isn't connected, its line says why in a word or two:
[what each means](install.md#a-machine-or-a-container-isnt-connected).

### Notices and questions from your scripts

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/ask-day.webp"><img src="media/en/ask.webp" width="49%" alt="A question on the island, in pink: “Claude Code asks” over a bubble with “Which region should it run in?” and five answers to choose from"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/said-day.webp"><img src="media/en/said.webp" width="49%" alt="Three lines from scripts under the sessions: make is building, 64%; deploy.sh: Deploy done; cron: Nightly backup done"></picture>
</p>

A script, a cron job or any other program on your computer can put a notice on the island, or ask you something
and wait for the answer:

```bash
nobi notify "Deploy done"
nobi ask "Migrate production?" && ./migrate.sh
nobi ask "Where to?" --option Staging --option Production   # prints the one you choose
nobi ask "What should the release be called?" --text        # prints what you write
nobi progress "Building" 40                                 # a line that fills up, and goes at 100
tail -20 build.log | nobi notify "Build failed" -           # the text comes from the pipe
```

**Settings → Agents → Your own scripts** has such lines as they work on your computer, to copy. On Linux the
package brings `nobi`. On a Mac and with the AppImage a switch there makes the command, as a link in
`~/.local/bin` or `/usr/local/bin`. On Windows the program is `%LOCALAPPDATA%\Nobi\bin\nobi.exe`, and Nobi
doesn't touch your `PATH`. `nobi --help` has all there is on one screen.

- **A notice** stands under the sessions for ten minutes, under its sender's name. A click shows all of it.
- **A question** opens a card of its own, pink, with the name of whoever asks: **Yes** and **No**, the answers you
  gave it, or a box to write in. After the island's shortcut a number chooses and Enter answers. **˄** or Esc sets
  it aside: it waits in a line under the sessions. **✕** closes it without an answer.
- **It is no request of an agent's,** and what you answer allows nothing in Nobi: the script gets it and does with
  it what it likes. A request always comes first, and in quiet hours a question waits folded, without a sound.
- **It ends by itself** after ten minutes, or when `--timeout 2h` says; Ctrl+C in the script takes it back. One
  sender has ten notices and questions a minute, all of them thirty, and eight questions wait at a time.

| Exit code | Means |
| --- | --- |
| 0 | **Yes**, or there is an answer, and it is printed. For a notice: it is on the island. |
| 1 | **No**, or you closed the question. |
| 2 | Nobody saw it: Nobi is closed or paused, or it was too much at once. |
| 3 | The time ran out. |
| 64 | Nobi doesn't understand the line, and says what is wrong with it. |

**An agent can do the same.** `nobi mcp` is an MCP server with two tools, `ask` and `notify`; the lines that add it
to Claude Code and to Codex are in the same place in Settings. Any other tool takes the program with `mcp` as its
argument. Where those lines put it, in your own settings and under the name `nobi`, calls to it need no approval, as
you are asked on the island anyway; in a project's file it is a server like any other. A rule of yours, a strict
project or the [ceiling](#rules-project-trust-and-the-ceiling) comes first either way. Codex takes a question back
after five minutes; `tool_timeout_sec = 900` under `[mcp_servers.nobi]` in its `config.toml` gives you more.

## The mascot

**There are thirty-six to choose from,** in **Settings → Mascot**: twenty-three animals, from the owl and the fox
to a Kangal dog, a hedgehog and a phoenix, and thirteen that are none, among them a robot, a cloud, a glass of tea, a hot-air
balloon and a bead against the evil eye. The one you pick sets the colors of Nobi's windows, too. Each has a sound of its own,
which Nobi makes as it plays.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/settings-mascot-day.webp"><img src="media/en/settings-mascot.webp" width="760" alt="The Mascot page in Settings: the owl in the light of a lamp, the gallery of mascots to choose from, the animals first and the others below them, and a row of clothes"></picture>
</p>

**They are in the round:** lit by a lamp, with shadows of their own, and seen from the side when they walk. Tails, ears and
whiskers swing by their own weight. The graphics card draws them; on a computer without one they have fewer corners and no
shadows, and cost no more than a drawing. Who likes the drawings better has them under **Settings → Mascot → Looks**, as *Flat*.

**It shows what is going on.** It waves at a request, bristles at a risky one and hops when a session
finishes. While an agent works it reads a book, types on a laptop or looks through a magnifier, and it juggles as many
little helpers as there are subagents at work, up to five.

**A mascot for each project,** if you like: switch that on in **Settings → Island**, and the small heads of the sessions tell
your projects apart at a glance. Each gets another one of the kind you chose yourself, and keeps it; press the head on a
session's page to give its project one you pick.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/activities-day.webp"><img src="media/en/activities.webp" width="760" alt="Six mascots at work: the panda reading a book, the owl writing code on a laptop, the wolf running a command, the fox searching with a magnifier, the penguin with a globe and the octopus juggling three helpers"></picture>
</p>

**It only shows.** Allow, and it beams under a green tick; deny, and it frowns under a red cross. The decision
itself is always made on the island's card.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/reactions-day.webp"><img src="media/en/reactions.webp" width="760" alt="Six mascots reacting to decisions: the owl, fox and canary beaming under a green tick after an approval; the Kangal dog, lion and dragon frowning under a red cross after a denial"></picture>
</p>

### The mascot on your desktop

Put it where you like; it stays there, and steps aside while the island or Nobi's settings are open at its
place, unless you put it on the settings yourself. Let go of it past a side of the screen, and it hides there
with only its face peeking out. `Ctrl` (`⌘` on a Mac) and the wheel make it larger or smaller.

- **A click** opens its bubble, **a double click** the island. **A right click** opens its menu: what is on
  today, how lively it is, what it wears, and away with it for 15 minutes, for an hour, until the morning or
  until you call it.
- **Throw it,** and it turns over in the air, bounces off the side of the screen and gets up a little dizzy;
  you can catch it on the way. Each falls as it is built: the robot like a stone, the ghost like a feather,
  and the penguin slides on.
- **Put it on the upper edge of a window,** and it sits there, rides along when you move that, and drops when
  the window goes. Set to *Lively*, it visits windows by itself and goes home again. Not so in a Wayland
  session, where Nobi doesn't see [the others' windows](install.md#wayland).
- **It knocks on the window that waits.** Several terminals are open, and the agent in one of them wants an answer: the
  mascot flies there, stands on that window's edge and knocks, three taps, with a sound if sounds are on. Click it, and
  that window comes to the front (on a Mac the app; [the right tab](#questions-people-ask) where the terminal lets Nobi
  choose it); once the agent has its answer, the mascot goes back to where it was.
  - Once for a question, in a pause, and never over a full screen, in a call or while you type. Carried away from there, it
    doesn't come again for the same one.
  - Set to *Calm* or *Silent* it stays where it is, and so it does where Nobi can't tell which window it is: in a
    Wayland session, and for one that fills the screen. Off with **Settings → Mascot → What it says by itself → An agent that waits**.
- **It brings a letter when a long run is over.** An agent has worked for ten minutes or more and you were at something else:
  in your next pause the mascot comes over with an envelope. Its seal says how sure the result is: a green tick for
  *Verified*, a pale one for *Partly verified*, a dash for *Not tested*, a cross for *Failed*, a question mark if the agent
  asks you something, and a plain ring if it only talked. Click it, and you read the agent's own first sentence, with the way
  to that session.
  - Runs that end one after the other come as one letter, and there is one in ten minutes at most. What you have looked at
    on the island meanwhile isn't in it, and a short run brings none.
  - It waits while you type, in a call, in quiet hours and in front of a film. *Calm*, it holds the letter where it stands.
- **It carries your day in a satchel:** as full as what your notes and calendars still have for today, with papers looking
  out of it, lighter with every appointment that is over, and gone when nothing is left. Ten minutes before an
  appointment with others it grows restless and looks at its watch; in the last minute it holds a small door open.
  Press that, and you are in the meeting, or look at your day where there is no link. It does none of that
  while you want quiet: with *Silent*, in quiet hours, in a call. **Settings → Mascot** has the switch.
- **A timer stands beside it as an hourglass,** with as much sand in it as there is time. It turns that over when a timer
  begins and holds it up when one rings; of several it shows the one that rings next.
- **“Come here”**, said or typed, brings it to the pointer. “Dance” is a dance of some seven seconds, to a
  beat of its own; “do your trick” is for what only its kind can do.
- **How lively** it is says **Settings → Mascot**, from *Only when needed* to *Lively*. Where your system is told
  to reduce motion it is *Calm*, until you choose more there or in its menu.
- **It is seldom still for long.** It looks round, scratches, yawns and stretches, does three things that only its kind
  does, and sets out at a walk, at a run, in hops or on tiptoe. After two calm minutes it falls asleep, and a few minutes
  later it looks whether you are there. *Calm* has none of that.
- **It has manners.** It keeps still while you type and is gone while a film, a game or a presentation fills
  its screen. A click beside it goes to the window that lies there.
- **It dresses** by the season, or as you choose: one thing on its head and one on its body, in **Settings →
  Mascot** or in its menu. What it has on does something: the long end of a scarf trails behind it when it runs,
  a cape flies, a pocket watch swings on its chain, reading glasses slide down its nose while it reads until a
  wing pushes them up, a rain hat lets go of a drop when it is shaken, and a miner's lamp burns at night. Left
  to the season it has a scarf with its knitted hat. It is glad when you stroke it with the mouse.
- **It says something by itself**, rarely: good morning, with your notes, your events and the weather if that
  is worth a word; what ended while you were away for twenty minutes or more; an agent that has been waiting
  for three; the weather half an hour before the times you go out.
  - That is three times a day at most, with three quarters of an hour between, and only in a pause: not while
    you type, not in a call, in quiet hours or in front of a film. The first morning it asks whether it should
    every morning.
  - Of what ended it says what came of it, as far as anybody looked: *Verified · 14 passed · 3 files*.
  - **How talkative**, on the same page, sets how much there is of all that. *Silent*: it answers and says nothing of
    its own accord. *A little*: what stands above. *Normal*: a hello on a morning with nothing in it as well, and two or
    three words beside it, without a bubble, when you touch it or when you come back. *Chatty*:
    more of both. `talk less` turns it down a step.
  - **Not this again** ends one of them, and so does **Settings → Mascot → What it says by itself**. One you
    leave unread twice in a row rests for a week.
- **It knows what you tell it.** `call me Ada`, and it greets you by name; `my birthday is 5 May`, and it
  wears a party hat on that day, if it dresses by the season; `open my mail`, and it asks once which program
  you mean. **Settings → Mascot → What it knows about you** shows all of it. No question to an AI takes any of
  it along.

- **It has a name of its own,** if you give it one: `your name is Boncuk`, `I'll call you Pamuk`. From then on it answers to it
  and introduces itself with it, whichever mascot you choose: it is the same one in another coat. `forget your name` makes it
  Nobi again. On **Settings → Mascot** the name is changed and emptied where it stands, beside the picture. An AI that answers for it knows it as Nobi
  all the same, and so does its voice.
- **It keeps your Friday.** Mention a day of yours in passing, `I have an exam on Friday` or `we're moving house on the
  15th`, and under its answer stands which day it has understood, with a cross to take that back. That morning it wishes you
  luck, and when it is over it asks once how it went; then it is forgotten. It hears of exams, interviews, talks, matches, trips,
  moves, somebody's birthday, things to celebrate, appointments and a meeting that matters, in all seventeen languages and
  without an AI. Of illness, doctors, funerals, courts and breakups it keeps nothing and asks nothing. Is it off or on another
  day, say so: `the interview is postponed to Monday`. The days ahead stand in **What it knows about you** too, and **Days you've
  told it about**, under **What it says by itself**, ends all of that.

### Chatting with it

`how are you`, `I'm bored`, `tell me a joke`, `what are you doing`, `I love you`, `good night`: the mascot answers that by
itself, at once and offline, with no account and nobody asked. Each of them in its own way: the owl is dry, the Kangal
warm, the Van cat a little proud.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/chat-day.webp"><img src="media/en/chat.webp" width="49%" alt="The mascot's bubble above a glass of tea on its saucer. To “how are you” it says “Brim-full and steaming. And you? How are you keeping?”, and to “tell me a joke” “They say coffee gets things done. Fine. Tea gets things said.”"></picture>
</p>

- It knows what goes on: the hour, the weather if its card is on, the song on the Media card, your agents. `what did I
  miss` names what ended, what failed and who waits; `how long have we been working` and `what did we do today` have an
  answer too. What it doesn't know it doesn't say.
- It asks back, and takes up what you say to that. `heads or tails`, `rock paper scissors`, `roll a die` and `guess the
  number` are games. It doesn't say the same thing twice in a row.
- How it is shows: late at night most of them are sleepy (not the owl), thrown it is shaken, stroked it is fond of you.
- `good night` in the evening closes the shop: what you left undone goes to tomorrow, the computer stays awake until the agent
  that still works is done, and the first thing of tomorrow reminds you an hour before; one press each, and another takes it
  back. With nothing left it is just a good night.
- If you are sad it says that it is there, and leaves out jokes and advice. Somebody who writes that they don't want to
  live gets one plain text, and a button to look for a helpline.
- With somebody connected, your question goes to them as ever, and they answer as the mascot you chose would. What only
  may be small talk goes to them too; a line that surely is one, and one about being sad, stays with the mascot.
- What is said between the two of you stays on this computer. It isn't written down, and goes along with no question
  you put to an AI later; [a mind of its own](#a-mind-of-its-own) changes that, if you switch it on.

In **Settings → Mascot** you can say something to any of them before you choose.

### A mind of its own

A mascot is always about something: it keeps you company, watches the agents work, looks around, plays, rests, or minds its own
business. Who isn't connected to an AI has that too; simple rules choose it by the hour, by its mood and by what you did
with it. You can tell what it is about by where it goes, where it looks and how it holds its head; and asleep it dreams of its
day: a heart if you stroked it, a window if it sat on one. With **Settings → Mascot → A mind of its own** switched on, whoever answers your questions thinks for it now and
then, and it makes up its own mind:

- **It decides what it is about.** Thrown twice, it may want to be left alone for a while; stroked, it may come closer.
  A small sign rises over its head when it has made up its mind.
- **It says something of its own,** seldom: twice a day at most, four times if you have it *Chatty*, and never at *Silent* or *A little*.
- **It answers you out of that.** `how are you`, `what are you doing`, `tell me a joke` get no line that was written beforehand, but what
  it thinks just then. Without a connection, and when nobody can answer, it falls back on its own lines.
- **It remembers what you tell it,** in your own words: say `I have an exam on Friday`, and *I'll remember that* stands under its answer, with a
  cross to have it forgotten. It forgets by itself what never comes up again.
- **It has a wish each day,** such as to sit on a window or to hear a song. Make it come true and it shows.
- **It becomes somebody.** A move it is praised for often becomes its favourite, it comes over at the hour you usually have time for it, and it
  grows a little more talkative, playful or close, one small step in a night and two in a week at most.
- **It keeps a diary.** In the morning it writes a page about the day before, out of what did happen.

**How often it thinks** sets how much of your plan or key it uses: 6, 12 or 24 short questions a day at most; a model on your own computer is
asked half as often, and never while a laptop runs on its battery. The card shows what it is about, what it wishes, what it has become, everything it
remembers and every page, and deletes any of it. What goes along and what never does is in the
[privacy policy](../PRIVACY.md#the-mascots-own-mind).

### Asking the mascot

Click the mascot on your desktop, or press `Ctrl+Alt+Space`, and type. While you type, the bubble shows what
Enter will do and what else it might be; ↓ and ↑ choose, and Shift+Enter begins a new line. With no mascot on
the desktop, the bubble opens at the island.

The ✕ in its corner closes the bubble, and so do Esc, another click on the mascot and `Ctrl+Alt+Space` again.
A conversation stays open until you close it, also while you work elsewhere; come back within five minutes,
and it is still there.

What the mascot understands by itself, in all seventeen languages, it does at once and asks no AI for it:

| Type | What happens |
| --- | --- |
| `tea 4 min`, `set a timer for 5 minutes` | A timer, up to a week long, twenty at a time. It is still there after a restart. When it is over the mascot says so and it rings, in quiet hours and in a call too: three times within twenty seconds, or until you answer it or close the bubble. **Settings → Notifications** switches its sound off. |
| `call mum on Friday at 3`, `every day at 8 vitamins`, `remind me 10 minutes before the meeting at 3` | A note on the Day card, with a reminder, as early as you say |
| `not at 3 but at 4 call Sam`, `not in 5 minutes, in 10 minutes remind me` | The time you mean: one that you take back for another is not counted |
| `today: finish the offer`, `my one thing today is …` | The one thing that today is for: starred on the Day card, over the tiles of the empty bubble with a circle to tick, and on the folded island while that is out and nothing goes on, unless you have it show the time, the date, the weather or a limit. There is one: the next takes the star from it. `what was I going to do today?` shows it, `my one thing is done` ticks it |
| `tell me when port 3000 opens`, `… when port 5173 is free`, `… when the battery is full`, `… when the download is done`, `… when shop-web is done`, `… when ffmpeg is done` | Waits for that and says so once: a port, the battery, a download, a session that finishes, asks or fails, a program that ends. What it has understood stands there with a cross, and over the empty bubble for as long as it waits: a day at most, ten things at a time. In quiet hours, a call or a film it keeps it until after. Downloads are told by the Downloads folder; a Mac asks you first whether Nobi may look there. |
| `cancel tomorrow's 3 o'clock meeting`, `cancel the 5 minute timer` | Looks in your notes and timers and shows what matches, each with its button. Nothing goes before you press that, and **Undo** brings it back; where nothing matches, it says so. |
| `what's on tomorrow?`, `will it rain tomorrow?` | Shows your notes of that day; the weather in the town on the Weather card |
| `pause`, `next song`, `what's playing` | Goes to your player, and shows it with its buttons. With several open that is the one you chose on the Media card, or else the one that began to play last; `pause` goes to the one you hear and never starts any. |
| `volume 40`, `mute my microphone`, `dark mode`, `screenshot`, `lock the screen`, `keep awake for 2 hours` | Just that, with your computer's own controls |
| `why is my computer slow`, `how much space is left`, `how much battery is left`, `wifi name` | Looks at your computer and says it, with the programs that take most and their **Show** and **Quit** |
| `open spotify`, `example.com` | Opens the program, the page |
| the link of a YouTube, Vimeo or Twitch video | *Watch it here* plays it [in a window of Nobi's](#the-cards-under-the-sessions), or it opens in your browser |
| `codex: fix the login test, in shop-web`, `ask claude to fix the login test in shop-web` | [Sends it off](#starting-an-agent-and-asking-an-ai) to put that agent to work. Under the line stand the agent, the project and a worktree of its own or not, as you said it and else as the last time; press one to change it, and Enter starts it |
| `where did we fix the login test?`, `which session did we change the payment page in?`, `search my sessions for redis` | [Looks through your past sessions](#finding-a-past-session) with your agents, once that is switched on |
| `be quiet`, `don't disturb me for 10 minutes`, `who's waiting`, `go away`, `dance`, `open the settings` | Just that; quiet is for an hour where you don't say how long. A request can't be answered and an agent can't be stopped by typing here. |
| `18% of 340`, `10 miles in km` | Shows the result as you type |
| `100 $ in ₺` | The same with money: Enter fetches the rates of the day, and for some hours after that the result shows as you type |

**That's not what I meant** stands under what it did by itself. It takes that back, shows how else the line can be meant,
and does what you choose. The line is noted on your computer, with what came of it and what you wanted. Mail and web
addresses, phone numbers and keys are taken out of it, and names as far as a capital letter tells one, so not in German.
**Settings → Mascot → What it misread** saves the list to a file, for whoever wants to teach it, or deletes it. It is
sent nowhere.

A time that there is none of, `tomorrow at 10:75`, is asked for again: the line stays, with those words marked
to be typed anew.

Anything else is a question, and so is what only sounds like one of these: `how does rain form`,
`the meeting was at 3 yesterday`, `remind me an hour ago`, or `weather in Berlin`, as the Weather card speaks of
one town. What goes into a file, a page or a program is work for whoever answers, and no note:
`add installation steps to the README`. With the
first one it asks you who should answer. ChatGPT stands there and whoever else is ready on this computer;
**Others** opens **Settings → AI**, where all of them are:

- **ChatGPT:** **Continue with ChatGPT** opens OpenAI's page in your browser. Sign in there and allow Nobi to
  use your plan (Plus or Pro), and the bubble goes on by itself. Nobi needs no API key for that, and sees
  neither your password nor your chats. How much of the plan it may use in a week you set at ChatGPT: **Manage
  usage** on **Settings → AI** opens that page. **Sign out** beside it ends the access; it also ends by itself
  when it isn't used for a month.
- **Claude Code** or **Codex,** if you have it on this computer and are signed in there: on the plan you have
  there. Nobi starts it for that one question in an empty folder, without your settings, hooks, MCP servers or
  a shell. All it can do is look something up on the web.
- **An API key of your own** for OpenAI, Anthropic, Google Gemini or OpenRouter: press **Others** in
  **Settings → AI**, choose the maker and save the key; **Get a key** opens the maker's page for it. Nobi
  lists the models you may use and takes a sensible one until you choose another. For any other server that
  speaks the OpenAI way choose **Your server** and type its address (`localhost:1234/v1` for LM Studio) and
  its key, if it wants one.
- **Ollama:** choose it in **Settings → AI**; if it isn't running, **Start** starts it. It answers with a
  model that is on this computer, and with one marked **cloud** only if you choose that.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/who-day.webp"><img src="media/en/who.webp" width="49%" alt="The bubble with a first question about a photo, “What is this?”, and below it “Who should answer?”: ChatGPT with the button Continue with ChatGPT, Claude Code, and Others"></picture>
</p>

Your question waits while you choose, for an hour even with the bubble closed, and is answered as soon as you
have signed in, saved a key or pressed a name. When the one you chose can't answer for a while, because the
plan's limit is reached or the account is empty, a button asks somebody else who is ready, such as *Answer
with Claude Code*, for that question only. If an answer breaks off in the middle, what had come stays.

*Search the web*, the last of the offers, opens your browser instead; **Settings → General** says with which
search engine.

**Show it your screen:** choose **Look at my screen** in the mascot's menu or behind the **+** of its bubble,
or give it a shortcut (**Settings → Shortcuts**). The bubble shows the display your mouse is on, without
Nobi's own windows, and another one if you have several. Drag a frame round what you mean, or click on it:
that part is all that is asked about. The questions people have most often are one press away, or type your
own.

**Or set the mascot down on it:** carry it to what you mean, a window, a button, an error, and hold it still for a
second. It puts its glasses on and bends down. Let go, and the bubble shows that piece of the screen, already
marked. Move on instead, and it is only carried. Over the bare desktop and the island it doesn't look, nor in a
Wayland session, nor on a Mac before you have let Nobi see the screen once. Whoever switches *A click on the mascot opens its
bubble* off has switched this off, too.

**Or have an agent see it:** *Send to shop-web* stands below the questions while that session is on the island. It lays
what you see into the box on the session's page; with a line typed it goes at once, with the line. Where several run,
their names stand below it to choose from. A picture you have given the mascot goes the same way.

Nothing is sent before you ask. Look at the picture first, as you would before you send a photo: a chat that is
open in the background is in it, too, unless you mark a part. The mascot clicks nothing, and may name a button
that isn't there.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/look-day.webp"><img src="media/en/look.webp" width="49%" alt="The mascot's bubble above the fox, with what was marked on the screen in it: a message that says “The update couldn't be installed”. Below it four questions wait for a press: What is this?, What do I do?, Write out its text and Translate"></picture>
</p>

**It shows you where:** ask `where do I click?` or `what do I do next?`, and the answer is on the screen
itself: a ring around the thing, its name beside it, and the mascot, which flies there with its bubble and
holds out a wing. Several steps come one at a time: **Next** when you have done one, **Show me** for its place
once more, **Look again** for a new picture of the same part of the screen, with the same question.

- **The ring** lets every click through. It goes with your next click, with Escape, as soon as something else
  stands there, or after ten seconds. If the screen has changed by the time the answer comes, the bubble says
  so and nothing is pointed at.
- **Not everybody who answers knows places.** Claude and Gemini do, GPT from 5.4 on, and of the free models
  Qwen 3.5, Gemma 3 and GLM's that see. The ring is as large as they may be off. The others answer in words.
- **Nothing is pointed at** while an agent waits for you, on Nobi's own windows, and on Wayland, where no
  program may look whether the screen is still the same.

**Give it a file:** drop it on the mascot or on its bubble, or press **+** in the bubble; a file on the
island's [shelf](#the-cards-under-the-sessions) only takes a press. It lies on the line, and the bubble offers
what you may want to know: *What is this?*, *What does it want from me?*, *What should I watch out for?*,
*Translate*. Or type a question of your own.

- **A text you paste,** longer than a line, lies there the same way, with *Fix the writing*, *Translate*, *Make
  it shorter* and *Explain it*; Enter then copies the result and closes the bubble. What looks like a password
  or a key in a text stays on your computer and is back in its place in the result.
- **What it reads:** PDFs up to 7 MB; pictures (HEIC only on a Mac); Word, Excel, PowerPoint and OpenDocument,
  web pages and any text, up to 50 MB, of which the first 90 KB of words go along. Codex, Ollama and a server
  of your own get no PDFs.
- **An answer about it** offers a reminder, a timer or a text to copy, and never an address to open, as
  somebody else wrote what it is about. Look a sum or a day up in the letter itself before you act on it.

**Settings → AI**, or *Who should answer?* under **+** in the bubble, changes who answers, for **Ask here**
and Prompt Studio, too. What you asked one of them stays there: with another one the conversation begins anew, until you
press **Let … read what came before**. The page also says with which model and with how much thought, where there is a
choice, and with **Nobody** switches the answers off.

When something of yours goes along, a file, a text, a picture of your screen or, with a question about your
day, your notes and the next two weeks of your calendars, nothing is looked up on the web. Neither question nor
answer is kept: the talk is forgotten five minutes after the bubble was closed.

### Talking with the mascot

On Windows and macOS. Press the wave in the mascot's bubble, or choose **Talk to me…** in its menu, wait for
*Listening*, and speak. It answers out loud, in your language and in character, and lets itself be
interrupted; what you both said stands in the bubble.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/settings-voice-day.webp"><img src="media/en/settings-voice.webp" width="640" alt="Settings, the page Voice: at its head the mascot, something one might say to it and the large button Talk; below it the card Talking with the account, the microphone and the speaker"></picture>
</p>

Ask for what you would type: “a timer for ten minutes, for the tea”, “what's on tomorrow”, “turn it down a
little”, “open Spotify”. That is done at once and stands in the bubble, with a button to undo or stop it. What
leads out of the computer, a web page above all, waits there for your press. What the voice can't tell by
itself, “who won last night?”, is asked of whoever answers you in the bubble.

It needs one of two things. If there are both, it is your ChatGPT account:

- **Your ChatGPT account,** on Plus or a larger plan. The first time, the bubble has **Continue with
  ChatGPT**: sign in in your browser, and the talk begins. It goes through Codex, OpenAI's own program, and
  counts towards your plan. With Codex 0.160 or newer on this computer, signed in with ChatGPT, there is
  nothing to press. Without one, the same button downloads it once and says how large it is (150 to 175 MB; on
  the disk it takes 300 to 415).
- **An OpenAI API key,** as you save it in **Settings → AI**. The talk is billed to it.

The first time, the system asks whether Nobi may use the microphone. It is open until the talk is over, and
the bubble and the island say so all the while; the microphone button in the bubble closes it and opens it
again.

**Settings → Voice** begins a talk and ends it too, and shows it while it runs. Its card *Talking* says who
takes your calls. There you also choose how long a silence may last and, when you talk with a key, which voice
the mascot has; with ChatGPT it is the one you chose at ChatGPT. What was downloaded is deleted there. A
shortcut that begins a talk and ends it is in **Settings → Shortcuts**, off until you set one.

The same card has what a talk is held with:

- **Microphone** and, on Windows, **Speaker:** the system's choice, or one you pick. **Try** shows for six
  seconds how loud the microphone hears you, and plays two notes on the speaker. Your first look at the list
  does the same, as the devices have names only while a microphone is open. One that is unplugged gives way
  to the system's until it is back.
- **Its language:** Nobi's, or another one for the talk alone.
- **Stops when you speak:** switched off, the mascot finishes its sentence first, and hears nothing until then.
- **What is said as text:** switched off, the bubble shows the wave and what was done, and no words.

- **Hang up** with the same button, with Esc or by saying goodbye. After a minute of silence, when the screen
  is locked or the computer sleeps, and after an hour, the mascot hangs up by itself.
- **Nothing said in a talk allows a request,** answers or stops an agent, or pauses Nobi.
- **It doesn't work?** The bubble says why. What we need to help are the last lines in Nobi's log that begin
  with `live:` (**Settings → About**). They hold no word of what was said.
- **No wave in the bubble?** On Linux the web view Nobi uses can't hold such a call.

### News in words

Nobi can say its news as well as sound a tone: “shop-web is waiting for you”, “Time's up!”. Switch it on in
**Settings → Voice**, on the card *News in words*; **In words** under *How it tells you* in **Settings →
Notifications** leads there.

- **Which news:** a request, a question, a session that finished or failed, at first. Tick the timers and
  reminders, the meetings that are about to begin and the good morning if you want those said as well.
- **Voice, speed and loudness** are its own; the loudness is apart from that of the tones. *Like the mascot*
  lets each character speak at its own pitch and pace, *Plain* leaves the voice as your system has it.
  **Listen** says a sentence of a kind you ticked, another one with each press.
- **No voice for your language?** The voices are your computer's own, and nothing goes online for them. **Add
  a voice** opens the page of Windows or macOS where one is added; on Linux the two packages that bring one
  stand there to copy.

It keeps to [Quiet](#quiet) like every sound, and says nothing while the sounds are switched off.

### Speaking instead of typing

On Windows and macOS there is a microphone in Nobi's text boxes: the mascot's line, the message to an agent
on a session's page, the box that starts an agent or asks an AI, and a note of your day. Press it and speak,
and what you said stands in the box, where the cursor was. It is never sent by itself: read it, and press
Enter as with anything you typed.

Who listens is your choice on the card *Dictation* in **Settings → Voice**:

- **Windows** or **macOS:** your system's own dictation, which Nobi only starts: voice typing on Windows,
  Dictation on a Mac, where it has to be switched on in System Settings → Keyboard. It types the words
  itself, and Nobi hears nothing of it.
- **OpenAI,** with the key you saved in **Settings → AI**; without one, the choice leads there. The mascot's
  bubble records while its bar says *Listening*. Press again when you have said it, or Esc to throw it away;
  after 90 seconds it ends by itself. What was recorded is then written down by OpenAI, and billed to your
  key.

A shortcut for it is in **Settings → Shortcuts**, off until you set one. It writes into the box you are in,
and into the mascot's line when that is none of Nobi's. With OpenAI, hold it while you speak and let go; a
short press begins, and the next one ends.

Nothing said this way is a command, and neither the recording nor the words are kept ([privacy
policy](../PRIVACY.md#speaking-instead-of-typing)).

## Your day and your computer

### The cards under the sessions

A press on the row under the sessions opens a card, a second press closes it, and **Settings → Cards** says
which ones are there.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/idle-island-day.webp"><img src="media/en/idle-island.webp" width="49%" alt="The open island with the wolf mascot: a finished session with a dot on top, two at work below it, and under the list a row of cards: the song that plays, the next note, the weather, the focus timer and the computer"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/card-day-day.webp"><img src="media/en/card-day.webp" width="49%" alt="The Day card: a week with dots under the days that have notes, a line to type a new one in, today's notes with their times, and one left over from before with “Move to today”"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/card-focus-day.webp"><img src="media/en/card-focus.webp" width="49%" alt="The Focus card: a ring with 25:00 in it, a box for what the time is for, buttons for a shorter or longer run, and Start"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/card-system-day.webp"><img src="media/en/card-system.webp" width="49%" alt="The System card: “Google Chrome keeps the processor busy: 58%”, under it Chrome and Visual Studio Code with what each takes, bars for processor, memory and graphics beside them, and below them the computer's own controls: volume, headphones, microphone, the cup that keeps it awake, dark or light, brightness, lock and screenshot"></picture>
</p>

- **Media** shows what plays, with its cover and the player's own buttons: shuffle and repeat for a song, ten
  seconds back and forth and the speed for a film or a lecture. It is off until you turn it on. Then it knows
  every player that tells Windows or Linux what it plays, and on a Mac whatever Control Center shows, with
  Spotify and Music beside that.
  - With several players open, their icons stand side by side: a press gives one the card, a second brings its
    window to the front.
  - The moon stops the music after this song or in 15, 30 or 60 minutes. The bookmark keeps a song among the
    day's notes.
  - On Windows and Linux the wheel over the cover makes the program that plays louder or quieter, and nothing
    else.
- **A video while you work.** Paste a link of YouTube's, Vimeo's or Twitch's on the Media card or into the
  mascot's bubble. The site's own player opens in a small window above the others: hold it by its strip to
  move it, pull at its edges to make it larger. The button with the arrow goes on in your browser, at the same
  second; a video that can't play here opens there with *Open in the browser*, as Vimeo's copy-protected ones
  on Linux and perhaps on a Mac. Its buttons are on the Media card, too, and a request always comes up above
  it.
- **Day** takes notes in your own words and shows under the line what it understood; an × gives a piece of it
  back. What comes again can begin on a day, `starting Monday every day at 8 run`; two times a day,
  `every day at 9 and 21 pills`, are two notes. A reminder stays until you answer it: done, in 10 minutes, in
  an hour, tomorrow. After an hour it steps back to a small bell on the folded island, and waits at the top of
  the card. What an earlier day left undone moves to today with one press. The arrows beside the week open the
  card large: a month with dots, the day, and what comes after it, with how far off it is.
- **Weather** is for any town you name, in °C or °F: the day in a sentence, and the next twelve hours. Opened
  large, it takes up to four times you go out, to work, with the dog, by bike, and says what awaits you at
  each; up to four other places; and, with **Show it**, the air and its pollen. While it rains in your town,
  the mascot holds an umbrella.
- **Focus** runs 25 minutes, or 5 to 180. The waves beside its buttons add rain, wind, the sea or brown noise,
  made on your computer: they begin and end with the timer, and step back when something needs you. While it
  runs, only what needs you is heard, and when it is over it offers a break. Meanwhile the mascot knits a hat,
  and wears it until midnight.
- **System** says what [slows your computer down](#what-slows-your-computer-down), and how busy processor,
  memory and graphics are. The controls below that are your computer's own: volume and loudspeaker, all
  microphones off with one press, dark or light, brightness, lock, screenshot, and the
  [cup](#keeping-the-computer-awake-while-an-agent-works) that keeps it awake.
- **Shelf** is there for as long as something lies on it. Drop files or folders on the island, up to fifty,
  and drag them out again when you need them, one of them or *All*, into a mail, another folder or your
  agent's window. What another program has taken is off the shelf; the small cross puts one away, *Clear the
  shelf* all of them. A press on a file hands it to the mascot. Nobi remembers where each lies, over a restart
  too, and copies none: one that was moved or deleted meanwhile says *Not there any more*.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/card-weather-large-day.webp"><img src="media/en/card-weather-large.webp" width="49%" alt="The Weather card opened large: two days as a curve, with bars for the rain and marks where one goes out; the week with its lows and highs; “Home 18:00, Rain 70%” and “Work 08:15, Ice is possible”; two other towns, the air and its pollen"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/card-day-large-day.webp"><img src="media/en/card-day-large.webp" width="49%" alt="The Day card opened large: November with dots under its days, the calendars Work and Home by their colours, and beside them today, tomorrow and Thursday with notes and events; the weekly plan at 15:00 has a Join button"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/card-media-watch-day.webp"><img src="media/en/card-media-watch.webp" width="49%" alt="The Media card while a video plays in Nobi's own window: its name, ten seconds back and forth, pause, the speed, a bar with the time, and the moon that stops it later"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/en/shelf-day.webp"><img src="media/en/shelf.webp" width="49%" alt="The shelf under the sessions: the PDF Lease 2027, the photo IMG_4821, the table Budget and the folder Holiday side by side, and at the end All, 4, which takes all of them along"></picture>
</p>

### What slows your computer down

The System card names whoever took most of the processor or the memory over the last half minute: your agents,
each with all it started, and your programs, each in one row, however many processes it is made of. What you
started in a terminal has a row of its own, by its own name (`vite`, `build.sh`). When something stands in the
way, one sentence says what it is: a program, your agents, the system itself, a lot at once, too little
memory, a full disk, heat, or the battery saver. Nobi measures only while you look.

Under the pointer, a program's row has two buttons:

- **Show** brings its window to the front, or the terminal it runs in.
- **Quit** asks you first, and then the program, as its own ✕ or Ctrl+C would. If it has something to save it
  still asks you, and Nobi brings that question to the front. Nothing is ended by force.
- The system's own programs and Nobi can't be ended from there, nor an agent, nor the terminal or the editor
  an agent runs in; on Windows, nor a program without a window.

Opened large, the card also has the room on your disks and, if it goes down steadily, in how many days there
is none left; the battery and how long it lasts; and the network, with what goes through it.

When an agent works without a cable and the battery falls under 15 %, or the disk your home folder is on has
less than 5 GB left, the row under the sessions says so for as long as it lasts, and the folded island once,
after your call or your film. Take the System card off in **Settings → Cards** if you don't want to know.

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

### Keeping the computer awake while an agent works

The cup on the System card keeps the computer from going to sleep for half an hour, one or two, without an
end, or **while an agent works**. That last one stays chosen until you take it back: the computer is awake
whenever an agent is at work, and may sleep a minute after the last one has finished. The screen may go dark
meanwhile. A small cup on the folded island says that the computer is kept awake.

- **Stay awake**, under the mascot's [good night](#chatting-with-it), is for once: until those at work are done, on the battery
  too, and then it may sleep.
- **Keep the computer awake**, beside a time at which [an agent starts later](#an-agent-that-starts-later-or-again-and-again),
  is for that one. The cup lets go of it, too.
- A question that waits for you keeps it awake for ten minutes, a command that runs without a word for two
  hours, one an agent left running in the back for half an hour. An agent that was closed doesn't count.
- On its battery the computer may sleep all the same, and **While an agent works** isn't lit there. Press it,
  and it holds on the battery too, whenever an agent works, until the cable is back.
- Closing the lid, the power button and **Sleep** always win. A Windows laptop with Modern Standby may still
  go to sleep on its battery some minutes after the screen has gone dark.
- When Nobi ends, so does this.

## Quiet

While it is quiet there are no sounds and no notifications, and the island doesn't pop open. Requests still
queue, and the folded island tells you one is waiting. Four things make it quiet:

- **Do not disturb:** the moon button on the island, the tray menu or a shortcut; for an hour, until the
  morning, or until you turn it off.
- **Quiet hours,** for example 23:00–08:00. The same start and end time mean no quiet hours at all; for a
  whole quiet day, use Do not disturb.
- **Quiet in full screen** (on by default): for games, presentations and full-screen video, not for a terminal
  or editor with an agent in it.
- **Quiet in a call** (on by default): while an app uses your microphone; [how Nobi can
  tell](#quiet-in-a-call-and-screens-you-share).

A timer you set yourself rings all the same, and a phone you connected keeps to the first two.

Without any of these, what finishes or fails is told by a notification, a sound and the mascot. A turn that
ends in the window in front of you makes no noise, though, and neither does what finishes while a focus timer
runs. Both can be switched off in **Settings → Notifications**.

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

## Shortcuts

They work from any window, and **Settings → Shortcuts** changes them. On a Mac, Ctrl is ⌃ Control and Alt is
⌥ Option.

| Action | At first |
| --- | --- |
| Open/close the island | `Ctrl+Alt+N` |
| Deny the request | `Ctrl+Alt+D` |
| Start an agent | `Ctrl+Alt+Shift+Space` |
| Ask the mascot | `Ctrl+Alt+Space` |
| Look at my screen: ask the mascot about it | Not set |
| Talk with the mascot, and hang up | Not set (Windows, macOS) |
| Dictate: speak instead of typing | Not set (Windows, macOS) |
| Hide/call the mascot | Not set |
| Stop the agents | Not set |
| Do not disturb on/off | Not set |
| Allow a LOW request | Not set |

- **On a Linux Wayland session** they reach Nobi only while an X11 window has the focus. Bind keys to `nobi
  toggle`, `nobi launch`, `nobi deny`, `nobi stop`, `nobi assistant`, `nobi look` and `nobi mascot` in your
  desktop's own keyboard settings there ([how](install.md#wayland)).
- **On Windows,** where AltGr is `Ctrl+Alt`, a default that would take a letter away from your keyboard moves to
  another key, and Nobi says to which. On Windows and Linux a letter is the one your keyboard layout prints on the
  key; macOS ties a shortcut to the key's position, so there letters are named as on a US keyboard.
- **The one that allows a request** is off by default, as any program can fake keystrokes. It never approves anything
  the risk engine itself scored above LOW, whatever a rule made of it; that is enforced in Rust. Nor does it approve a
  card that isn't in front of you: with the island folded, quiet or on another view, the first press opens the card and
  the next one allows it.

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

For every hook event Nobi is registered for, Claude Code runs a small relay, `nobi-hook`. It hands the event
over on a channel that only your account can open: a named pipe on Windows, a Unix socket in your Library
folder on macOS and in `~/.local/state/nobi` on Linux.

- **A permission request** waits for its answer. The risk engine scores it, and your rules get the first word:
  a rule, a trusted project or a session grant can settle it on the spot. Everything else becomes a card on
  the island, and your decision travels back the same way.
- **Before any other call** the relay waits a moment for a single word: go on, or ask first. That is the
  brake, and it is when Nobi keeps what a command is about to delete.
- **After a call, and as a turn ends,** it asks once more. That is how the agent gets a message you wrote on
  the island, or hears that you want it to stop.

The other agents use the same relay through their own hooks, some of them through a small plugin.

On [another machine](#agents-on-other-machines-and-in-containers) a relay of its own does the same. It hands the events to
the `ssh` that Nobi has started from here, over a socket that only your account there can open, and passes the answer
back. For a container that is `docker exec`.

### When nobody answers

Every wait has an end. After it, the agent asks in its own window or goes on, as it would without Nobi; where
that is different, the table says so.

| Situation | What happens |
| --- | --- |
| Nobi isn't running | The relay finds nobody listening and exits at once with no output, and the agent asks as usual. A channel that is there but busy gets **300 ms** at most. |
| Nobi is paused, or twelve requests are waiting | New requests go straight to the terminal. While Nobi is paused the brake stops nothing. |
| An agent is about to run something | The relay waits for one word: a few milliseconds. While many files that a command deletes are kept, up to 2.5 s; with the package check on, up to 3 s for a command that installs. No word within **3 s** (8 s when Nobi asked for more), and the call goes on. |
| It has run something, or its turn ends | The relay asks for a message from you, or a stop: a few milliseconds, **1.5 s** at most. |
| Any other event | Connect, write, exit, within **2 s**. |
| Nobi is frozen | The same ends hold, and a permission request waits the relay's full **113 s** before the terminal asks. |
| The line to another machine is down | The relay there finds nobody and exits at once, and the agent asks as usual. When your computer falls asleep with the line open, that costs the agent there one call, for less than three seconds. |
| The island can't show the card | It has **800 ms** to confirm that the card is on screen or queued. After that the request goes back to the terminal, and a card confirmed too late leaves the island. |
| Nobody answers | Twenty seconds before the end the island says so once more. Nobi lets go after **108 s** and the relay after **113 s** (the hook is registered with 120 s). Claude Code then asks in the terminal. |
| The request ends elsewhere | You answer in the terminal, interrupt the turn or close the session: the card leaves the island at once, and the history says **Answered elsewhere**. |
| Qwen Code | It waits **60 s** at most for a hook, so the island lets go after 55 s and Qwen asks in its own window. |
| An agent that wouldn't have asked, held by the brake | Unanswered for **108 s**, the call is refused and the agent told to ask you first. Up to forty of these wait, as nobody else would ask. When the island can't show the card, or Nobi is paused or closed, the call goes on. |
| Cursor gets no answer | It asks you itself. Only a call to an MCP server that you were asked about and didn't allow is refused, as Cursor would make it in its Auto-review mode. If the relay itself can't run, for example after its folder was deleted, Cursor blocks shell and MCP commands until the hooks are removed. |
| The Claude desktop app | Nobi asks there before the app's own check, so what your Claude rules already allow waits as well, up to **108 s**: pause Nobi before you leave such a session unattended ([more](install.md#in-the-claude-desktop-app-commands-wait-for-the-island)). In plan mode it holds no command and no edit; Claude's questions and the plan still come to the island. |

## Questions people ask

**Does Nobi slow my agents down, or block them?** No. The relay is a small native program that hands each
event over and exits; **Health check**, on Claude Code's card in **Settings → Agents**, shows how long that
takes on your computer. Only a permission request waits longer, while its card is on your screen, and every
wait [has an end](#when-nobody-answers).

**What happens if Nobi is closed, paused or crashes?** Your agents carry on as if it weren't installed, and
each asks in its own window. A request that waits on the island at that moment goes on the same way. One thing
blocks: a Cursor hook whose relay is gone, so [take the hooks out](install.md#9-uninstall) before you delete
Nobi.

**I run Claude Code in auto mode. What does Nobi still do?** It reads each call just before it runs. For
`git push --force`, `rm -rf src` or `curl … | bash` it has Claude Code ask you; `ls`, an edit or
`rm -rf node_modules` pass without a word ([more](#claude-code-in-auto-mode)).

**An agent deleted something I need. Can I get it back?** If one of its commands did it while Nobi was
running, most likely: [Restore](#getting-back-what-an-agent-deleted) puts it back. What Claude Code itself
edited, its own `/rewind` brings back.

**Can a web page or a file trick my agent into something?** It can try: to an agent, a sentence on a page
looks much like one of yours. Nobi [looks for such orders](#when-something-an-agent-read-gives-it-orders), and
knows the usual ways, not every one. What protects you in the end is that what can't be undone waits for you.

**Could Claude approve its own requests through Nobi?** Not on the island: an approval takes a physical click,
the shortcut that allows is off by default and for LOW only, and HIGH and CRITICAL need a hold, or on Linux
the terminal. Nothing said out loud allows a request, and a phone you connected allows LOW and MEDIUM only.
But whatever an approved command starts runs with your rights. It could edit Claude Code's settings or remove
Nobi's hooks, which is why such requests are CRITICAL. The [threat model](../SECURITY.md#threat-model) has the
details.

**Does Nobi send anything anywhere?** It has no telemetry, no crash reports and no accounts of its own. What
goes out is what you ask for or switch on: a question to whoever you chose to answer it, your voice to OpenAI
while you talk with the mascot, the places of your weather card to Open-Meteo, a look for a new version to
GitHub. The [privacy policy](../PRIVACY.md) names every address, when it is asked and what goes along.

**Do my agents on a server or in a dev container show up, too?** Yes, once you have
[added the machine](#agents-on-other-machines-and-in-containers). It takes nothing but the `ssh` you already use, or the
running container.

**Does it work with VS Code, Cursor, Windows Terminal, Terminal.app or iTerm2?** Yes. Nobi hooks into Claude
Code itself, so it doesn't matter where a session runs. **Go to window** opens the session's own tab or pane
in tmux, kitty, WezTerm, Terminal.app and iTerm2. Elsewhere it brings the window to the front (on a Mac, the
app), and opens the project folder if it can't find one. kitty has to be [told to allow
it](install.md#go-to-window-opens-the-terminal-but-not-the-right-tab).
