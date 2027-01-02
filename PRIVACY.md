# Nobi Privacy Policy

**English** · [Türkçe](#nobi-gizlilik-politikası)

**Last updated: January 2, 2027**

Nobi is a desktop application that helps you review AI coding-agent permission requests and prepare messages
for AI agents, with a mascot that lends a hand with the rest of the day. It runs on your computer and does
not require an account.

## Information and local storage

Nobi does not send telemetry, analytics or crash reports, and looks for updates by itself only if you switch
that on. Prompt drafts and rewritten messages are not saved to history. Before request text is written to
history or shown in a notification, Nobi masks recognized secrets such as API tokens, passwords, private
keys and bank card numbers. The approval card shows the request in full so you can review what you are
approving. The weekly recap is counted from that history on your computer, and its image is drawn there and
saved only where you choose. Sound files you put in Nobi's sounds folder are read from there and sent
nowhere. What Nobi says in words is spoken by a voice of your computer's own, on your computer.

What Nobi keeps stays on your computer ([where it is](docs/install.md#10-where-things-live)):

- **The request history** (`audit.jsonl`): what was asked, how risky it was, what became of it and when, in
  which project's folder and by which agent. It stays until you clear it; past 10 MB, the oldest part goes.
- **Your settings** (`settings.json`), among them the places whose weather you look at, the times you go out,
  the programs in front of which you want the island otherwise, the microphone and the speaker you chose for a
  talk, by the name your system has for them, and, instead of its name, a number made of the
  screen you put it on; and your **agenda notes** (`agenda.json`); a note you ticked off goes 30 days after
  its date, a tick of one that comes again after 7. **Timers** (`timers.json`) go when they are over, and so does
  what the mascot is to **tell you of** (`untils.json`: a port, a level of the battery, the name of a program with the numbers of its
  processes, the name of a session, or the names of the files that were being downloaded), after a day at most. For that it calls that port on your own computer, looks whether the program still runs, or reads the names of the files
  in your Downloads folder, not what is in them (macOS asks you first); only while it waits. Copies
  made of the settings before an import or a reset, and of an agent's settings before Nobi changes them, stay
  until you delete them. With **A mascot for each project** switched on, which one each has, by its folder, lies in the
  storage of the island's page; switched off, that is gone.
- **What the mascot knows about you** (`me.json`), because you told it: what to call you, your birthday
  without the year, which program a word of yours means, and the days ahead that you have mentioned to it (*exam, Friday*):
  your own words for it, the day, and the hour if you said one, at most 20 of them. Such a day goes once the mascot has asked
  how it was, or when nobody asks any more, after eight days at most. Of a line with a word for an illness, a death, a court or a
  breakup in it nothing is kept. Beside that, while the mascot is on your
  desktop, when you last touched the keyboard or the mouse, by which it tells a morning from a break, and
  when and how often it has said something by itself. No question to an AI takes any of it along, and an
  export of your settings leaves it out. **Forget all of it** in **Settings → Mascot** empties the file.
- **Which of its own lines the mascot has said** (in the storage of its bubble's page), so that you don't hear the same
  one again soon: a number for each, and the day of the last hello. What you say to it in small talk is answered on this
  computer, written down nowhere but for a day ahead of you (above), and goes along with no question to an AI; of a talk with somebody who is sad not even
  its own lines are counted. What your agents are doing it asks of the island as the bubble opens, and keeps in memory.
  Beside that lies how the mascot feels: three numbers, and the last eight things that happened to it (a stroke, a throw)
  with their times, without a word that was typed or said; what it is and lately was about, each one of six words with its times; and six
  numbers for the day it dreams of, one for each sign (a heart for a stroke, a window for one it sat on). With its own
  mind switched on, all this is as described [below](#the-mascots-own-mind).
- **What the mascot remembers, and its diary** (`mind.json`), once you switch on its own mind: up to 40 things you told it, in
  your own words, each with its day and whom you had told it; 20 things that happened (*sat on a window for the first
  time*); its diary of the last 90 days; the last 20 lines it said of its own accord; and how often it thought today. In
  the storage of the island's page lie what happened to it in the last two days, with the times, and what it has become:
  its favourite move, the hour you usually come, and three leanings. An export of your settings leaves all of it out.
  You see it, and delete it one by one or all together, in **Settings → Mascot → A mind of its own**.
- **Your other calendars,** if you add any: their names, colors and reminders and the mail address they
  belong to, where the calendar's address or GNOME says so, by which Nobi knows the invitations you declined
  (`calendars.json`), and the last copy of each (`calendars`), so that the day is there without a
  connection. Beside the copies stands which events you joined or closed, until each is over, so that a
  restart doesn't announce them again (`calendars/over.json`). **Remove** deletes all of it.
- **What lies on the island's shelf** (`shelf.json`): where each file lies and whether it is a folder, until
  you take it out or put it away. The file itself stays where it is: Nobi doesn't copy, read or send it, and
  only looks whether it is still there while the shelf is open. If you hand one to the mascot, what is said
  below about a file you give it holds.
- **Files an agent deleted** (`undo`), for the days you choose, as described below.
- **The worktrees Nobi made for agents** (`worktrees.json`): the project's folder, the worktree's name and branch,
  the agent, since when it is there, and which files came along into it. The name is made of the first words of what
  you asked, without what looks like a key, and stands in the branch and the folder, too. One that is gone is
  forgotten a month later.
- **What is to start later, or again and again** (`planned.json`): what you wrote, with what looks like a key masked, the
  name you gave it, the agent, the project's folder, the bounds of the task, which files come along and where they lie, and
  the time, or the session it waits for, by its id and name. If it couldn't start, why; of the last run its time, its folder,
  its session's id and how it ended, in one word. What the agent said as it ended is shown and not kept. What was to start
  once goes as it starts; the rest when you delete it in **Settings → Agents → Scheduled**.
- **Your other machines** (`far.json`), if you add any: the name, whether it is a container, its number and the account
  there, whether it is switched on, which agents are connected and the relay's version, and when one last refused you.
  **Remove** in **Settings → Agents → Machines** takes it off the list.
- **What an agent's turn began and ended with** (`turns`), in a git repository: the files as git keeps them, beside your
  repository and never in it, so that you see what the turn changed and can take it back. While the page of a result is
  open, the project's other worktrees, your own folder among them, are taken the same way, to find what clashes. Files
  over 5 MB are left out, and so is what git ignores as the turn begins. A session's goes with it, all of it when Nobi
  ends (after a crash, when it starts again), and none is taken while **Settings → History → Deleted files** keeps none.
- **The checks you chose for a project** (`checks.json`): the project's folder, the command and where its program lies.
  What a check said is shown and not kept.
- **The pull requests you opened from the island** (`finish.json`): the project's folder, the branch and the repository,
  the pull request's number, title and address, how its checks stand, and when Nobi last had somebody look, so that it
  can tell you how they came out and the way to tidying up is there the next day. One goes as you tidy up or press its
  cross, and after thirty days.
- **Your notes on a project** (`projects`), a page for each, as you wrote it, with what looks like a key masked. It goes
  to an agent only with a message you send it along with. **Settings → Rules** deletes them all.
- **The bounds you gave a task** (`bounds.json`): its folder, its session's id, the number of its agent's process and
  what you set, for two weeks; of a task without any only the folder, until its session is heard from. Of a session you
  worked with from your phone its folder and id, for three months, so that it goes on asking at the computer.
- **Lines the mascot read wrongly** (`misread.json`), because you pressed **That's not what I meant**: the line, the
  language, what came of it and what you wanted; the last 200. Mail and web addresses, phone numbers and keys are taken
  out of the line first, and names as far as a capital letter tells one: not in German, nor where there are no capital
  letters, nor one you wrote small. Nobi sends it nowhere. **Settings → Mascot** saves the list to a file or deletes it.
- **What you pasted for an agent** (`launch`), a picture for the most part, for a day, or for as long as it is to go along with one that
  starts later.
- **What you send along to an agent that runs** (`enclosed`): pictures of your screen, and what you pasted into the box on
  its session's page or gave it from the mascot's bubble, until the session is over, for a day at most, or until you take it
  out of the box. A file that you picked or dropped stays where it is. For an agent that opens the file by itself a copy
  lies in the project, in `.nobi/files`, which git passes over; it goes with the session, or after a week if Nobi was
  closed meanwhile. What an agent has written in since stays.
- **Fingerprints**, from which nobody can read what they were made of: of the MCP servers your agents
  use, with their command or address, secrets masked, so that Nobi can tell you when one is not the one
  you allowed before (`mcp-servers.json`); of the lines you called fine and the suggested rules you
  turned down, the last 500 of each, so that you aren't told again (`fine-texts.json`,
  `unwanted-rules.json`); of sessions that read orders meant for an agent, and of those orders, for 90
  days (`wary-sessions.json`); and of what a project has run by itself, for the last 400 project folders
  (`self-starts.json`).
- **What the island shows again when it starts:** the folder, name, branch, terminal and process numbers
  of up to 24 sessions on its list, of the agents that don't keep that themselves, as Claude Code does;
  the last plan limits of Claude Code, Codex and the others you switched on; the last eight folders you started an agent in, and
  what you chose for each project there; the folders and agents of the last twelve tasks you gave to several at once
  (not the task); whom you asked last from the island (the place, not the question);
  and which week's recap and which version's news you have seen.
- **How much room your disk had,** one number a day for the last 30 days, and whether you were told that it
  is nearly full (`machine.json`): from these the System card says in how many days there is none left.
- **A log** of what happened, without the requests themselves (`nobi.log`), when Nobi last looked for a new
  version (`update.json`), and when it last ended by accident (`accident.txt`).

To show your sessions, Nobi reads a little of what the agents write down on your computer. Of a Claude Code
session: its title (the one you gave it with `/rename`, or the one Claude Code made), the folder it started
in and the id of its first message, all from the start and end of its transcript, and the small file Claude
Code keeps on each running session (its folder, name, state and times). Of a Codex session: the last line
that says how full its context and your plan are. Nothing else from a transcript is kept or passed on, and a
title is not written to history; when you search your [past sessions](#your-past-sessions), Nobi reads more. The branch beside a session is read from its folder's `.git`. Where Nobi
has no mark for an AI or an agent, it asks your system for the icon of its program, if that is installed,
and keeps it in memory only. Which agents are on this computer Nobi tells by their programs and folders, and
which sessions still run, and in which terminal, by the list of running programs. When a turn ends, or
something fills the screen, it asks the system which window is in front, to stay quiet if it is the agent's
own; that is never kept. It asks the same when you send a prompt, so that the mascot finds that window when the
agent waits there: its number stays in memory until the session ends, and no title is read.

What a session left running, a server for instance, Nobi looks up while you have the session in front of you,
and once as its turn ends: which programs its agent started, how they were started, and at which ports of
this computer they wait. One that nobody owns any more it tells by the session's number, which some agents put
into the environment of all they start; nothing else is taken from there. None of this is kept.

So that the island doesn't lie on what you work with, and the mascot on your desktop can go when something
fills its screen, can sit on a window and ride along, and can knock on the one an agent waits in, Nobi asks the
system where the windows are and which
program each belongs to, never for their titles or for what is in them. On a Mac, from the first time the
mascot sits on one until Nobi ends, the system also tells Nobi that a mouse button went down in another
program, and Nobi takes nothing from that but that it did. Where the pointer is Nobi looks up while the island
or the mascot is on the screen, so that a click lands where it should and the mascot can look at it, and while
the island is hidden now and then, more often as the mouse comes near, so that it can come when you rest the
mouse at its edge; and with it whether a mouse button is down or has just been, as such a press is meant for
the window there. While you carry the island or the mascot it looks at the same, to know when and how fast you
let go, and for the island at `Ctrl` or `⌘` as well. So that the mascot keeps still while you type, it asks
how long ago the keyboard or the mouse was last touched, never which key, nor in which program. None of this
is sent, and none of it is written down but when you last touched either (`me.json`, above).

About a request Nobi may look at your files too: how many lines a file has that is to be written over,
whether a `.gitignore` names a folder that is to be deleted, which MCP servers are in the configuration
files of Claude Code, Codex and Cursor, and, as a session starts, with your prompts and when commits come
in, which programs a project has an agent or an editor run by itself (`.claude/settings.json`,
`.vscode/tasks.json` and files like them).

What an agent said last in a session is shown on its page and, in short, in the notification that it
finished; Nobi keeps it in memory until it closes and writes it nowhere. When you start an agent from the
island or send the mascot for one, the first message you typed goes to that agent only and is neither kept nor logged, but for the few
words its worktree is called after (on a Mac it passes through a private file that removes itself). The agent
takes it as it is started: on macOS and Linux other accounts of the computer can read it in the list of running
programs while that session runs. Files you give it are named to it where they lie; for an agent that reads only
in its own folder they are copied into `.nobi/files` there, and go with the worktree, or else a week later at the
next start.

What a tool gave an agent (a file's text, a page, a command's output) is read by Nobi's relay on your
computer, in the process the agent starts for it, to see whether the call failed, whether the same came
of it as before, and whether it holds orders for the agent. The text itself goes no further: the app
gets a yes or no, a number that says nothing about the text, and the one line that gives orders, where
there is one, to show it to you. Suggested rules are worked out from your history, on your computer.

What an agent read from outside its project is kept by name, for the last two of your messages, to stand on
the card of a risky request: the host of a page (on GitHub and sites like it with the project), the number
of an issue, the name and folder of a file, the name of an MCP server, the words of a search. It is in
memory only.

What a script or an agent puts on the island with `nobi notify`, `nobi ask` or Nobi's MCP server stays on this
computer: Nobi has it in memory, a notice for ten minutes and a question until it is answered or its time is
over, and your answer goes to whoever asked. None of it is written down or sent. When an agent asks for
permission for such a call, that request stands in the history like any other, and if you have notifications
on, they show the words, secrets masked.

A message you write to an agent on the island goes to that agent and nowhere else: through its hook, through
the small plugin of Nobi's that Claude Code loads, typed into its terminal, by Codex's own command, or by
your clipboard. That plugin reads nothing of your conversation and sends nothing anywhere. It hands your
message in, compacts the conversation or ends a command when you press for it, and tells Nobi, on your
computer, what Claude Code tells a status line: how full the context is, how much of your plan is used, what
the session has cost. Nobi keeps the message in memory until it is delivered. While Codex's command runs, for a
moment, the message stands in the list of running programs, where on macOS and Linux other accounts of the
computer can read it. The agent sends it to its own model's provider, as it does with everything you type
there.

## What an agent deletes

Before an agent's command deletes files, or has git throw away changes, Nobi keeps those files so that you
can restore them: in a folder of its own on your computer that only your account can open. They are the
files themselves, whatever is in them, a secret included, and are not masked. They stay for 7 days unless
you choose 1 or 30, take 1 GB at most, and are never sent anywhere. **Settings → History** shows what is
there, deletes one of them or all, and switches this off. Uninstalling Nobi leaves the folder unless you
have it delete the application's data; empty it first, or delete it yourself
([where it is](docs/install.md#10-where-things-live)).

## Your past sessions

Once you switch on **Settings → History → Past sessions**, you can ask the mascot, or search there, where you did
something with an agent before. Only then, and only while it looks, does Nobi read the files in which Claude Code,
Codex, Gemini CLI and Qwen Code keep your sessions on this computer (`~/.claude/projects`, `~/.codex/sessions`,
`~/.gemini/tmp` and `~/.qwen/projects`, or where you have moved them). It changes nothing in them, asks no agent, makes
no copy or index of them, and sends nothing anywhere. What it finds (your line, two lines of the place, the names of
the files that were changed, the project and the day) stands in the bubble or on that page, with what Nobi recognizes
as a password, a key or a card number masked. It is in memory only, until the bubble has been closed for five minutes
or you leave the page. No AI hears of it, nor does the voice you talk with. Only if you press **Ask with this** does
the place you see go along with your next question, like a text you give the mascot. **Open again** starts the agent
with that session in your terminal, in its folder.

## What you ask the mascot

What you type into the mascot's bubble is read on your computer first: a note, a timer, a sum, the volume, a
program to open go to nobody. The rest is a question, and it goes to the one you chose to answer. You choose
by signing in, by saving a key, or by pressing a name, when you first ask or in **Settings → AI**; before that
nothing is sent. A question you ask before you have chosen waits in the bubble and goes out as soon as you do;
when the bubble has been closed for an hour it is forgotten, with what you gave along. When the one you chose
can't answer for a while, a button may name somebody else: pressing it sends this one question there, with all
that goes along with it. With the question go a few lines that tell the model how to answer, the date, the
time and your time zone, and what was said before in the same talk; but what you asked a model on this
computer goes to nobody outside it, what you asked a server of your own to no other, and once somebody signs
in with another ChatGPT account, nothing from before goes along. Your notes of the days to come, and what your
other calendars have in the next two weeks (when, what and where), go along only with a question about your
day. What Nobi recognizes in any of this as a password, a key or a card number is taken out first and put back
into the answer on your computer, but not into an address the answer offers to open; an unusual one can slip
through.

- **ChatGPT:** You sign in at OpenAI, in your browser (auth.openai.com), and allow Nobi to use your plan.
  Nobi sees neither your password nor your chats. It learns your account's number and your email address,
  which it shows in Settings, and keeps them in `chatgpt.json` with a made-up number that stands for this
  computer at OpenAI. What keeps you signed in is in your operating system's credential store. Questions go
  to OpenAI's API (api.openai.com), and Nobi asks it not to keep them; it also asks there which models your
  plan allows. **Sign out** deletes the access on your computer and ends it at OpenAI; the file stays, so
  that the next sign-in finds the same account, until you delete it or sign in with another one.
- **Claude Code or Codex on your computer:** The question goes to that program, which sends it to its own
  maker on the plan you have there. Claude Code adds its version, your system's, and the empty folder of
  Nobi's it runs in, whose path has the name of your account on this computer in it. When it is on show in
  **Settings → AI**, Nobi asks the program whether you are signed in (`claude auth status`, `codex login
  status`) and takes nothing else from its answer. What Codex writes down for itself while it answers lies
  in a folder of Nobi's and is deleted as it ends.
- **OpenAI, Anthropic, Google Gemini or OpenRouter, with an API key of your own:** Straight from your
  computer to the one you chose (api.openai.com, api.anthropic.com, generativelanguage.googleapis.com or
  openrouter.ai). Nobi asks OpenAI and Google not to keep question and answer; OpenRouter passes both on to
  whoever runs the model. With the key Nobi also asks there which models you may use.
- **A server of your own choosing** that speaks the same way as OpenAI (LM Studio, Groq, Mistral, your
  company's): To the address you typed, and to no other.
- **Ollama:** To Ollama on your computer. If you choose a model marked **cloud**, Ollama sends it on. Nobi
  writes to Ollama's address (`127.0.0.1:11434`) without checking which program listens there; on a computer
  other people also sign in to, start Ollama before you ask (see [SECURITY.md](SECURITY.md)).

An API key goes into your operating system's credential store and from there only to the one it belongs to. It
stands in no file of Nobi's, in no log and in no error message, and no window of Nobi gets it back. **Remove**
in **Settings → AI** deletes it.

Whoever answers may look something up on the web with a search of its own. Once something of yours went along,
your notes, a file, a text, a picture of your screen or a question a password was taken out of, nothing is
looked up in that talk any more. Each service handles what it receives under its own terms. Nobi keeps neither
question nor answer: they are forgotten once the bubble has been closed for five minutes, or for an hour while
a question still waits for you to choose who answers, and the log says at most why there was no answer.

**Search the web** in the bubble opens your browser with your words in the address of the search engine you
chose, without what Nobi recognizes in them as a password, a key or a card number.

**A picture of your screen.** Nobi takes one when you choose *Look at my screen*, in the mascot's menu,
behind the **+** of its bubble or by your shortcut, press **Look again**, press **Screenshot** behind the
**+** on a session's page, or hold the mascot still over something until it bends down and let go of it
there, and at no other time: of the display your mouse is on, or of the one you switch to. The mascot, its bubble and the island are left out (on Windows 10 before
version 2004 they are in it). The bubble shows you the picture. When you ask, exactly what you see there
goes along with your question: the whole screen or the part you marked, drawn anew, at most 2,000 pixels
long, and, if you used the shortcut or clicked on a place, where in the picture that was. Nobi keeps the
picture in memory only, until you put it away, take another one, or the bubble has been closed for five
minutes (an hour while the question about it waits). On Wayland the desktop takes it and hands Nobi a
file, which Nobi deletes when it has read it. A password that stands on the screen in plain letters is in
the picture, too.

You can send such a picture to an agent instead, from the bubble or with **Screenshot** behind the **+** on its
session's page, which takes one the same way and shows it to you there. What you see of it goes to the agent with your
message, as a file (`enclosed`, above), and from there to whoever runs its model.

**Pictures an agent has made** are read to show them to you, from the project or the temporary folder where they lie, and
from what Nobi keeps of a turn's beginning. They are kept nowhere else and sent nowhere.

**Look again** under an answer takes a new picture, of the same part of the same screen, and sends it at
once with the same question and the steps you have done. If that screen is gone or another size by then, the
bubble shows you the new picture, and nothing goes out before you ask. To show you a place, Nobi remembers
for as long as it has a picture where the edges in it were, and compares that with the small piece of the
screen it points at, before it does so and as long as the ring is there. That happens on your computer, in
memory, and nothing of it is written down or sent.

**A file or a text you give the mascot,** dropped, chosen with **+** or pasted, goes along with your
question, with its name, to the one who answers and to nobody else. Nobi remembers where the file lies until
you give it another one, put it away, or the bubble has been closed for five minutes (an hour while the
question about it waits), and makes no copy.

- **A PDF** goes as it is, up to 7 MB. Codex, Ollama and a server of your own get no PDFs; with them it stays
  where it is.
- **A picture** is drawn anew on your computer, at most 2,000 pixels long, and only that goes. What a camera
  writes into a photo, such as where and when it was taken, is not in it any more. Codex takes a picture
  only as a file: it lies in a folder only your account can open for as long as Codex answers, and is
  deleted then.
- **Of a document, a table, a web page or a text** the words go, 90 KB of them at most. What Nobi recognizes
  as a password, a key or a card number is taken out first and put back into the answer on your computer; an
  unusual one can slip through, and in a PDF or a picture Nobi can't see any.

Nothing of it is written to history or to the log.

**What money is worth.** When you ask something like `100 $ in ₺` and press Enter, Nobi gets the rates of
the day from api.frankfurter.dev, which gathers what central banks publish. It asks for all of them at once
and does the sum itself, so nobody learns which currency you wanted or how much of it; the service sees your
connection's IP address. The rates stay in memory and are not written down.

## The mascot's own mind

**A mind of its own** in **Settings → Mascot** is off until you switch it on, and works only while somebody you chose
answers your questions. Then Nobi asks that same one, without being asked by you, and nobody else:

- **Now and then, what the mascot should be about next:** at most 6, 12 or 24 times a day, as you set it, and half as often
  where a model on this computer answers. What goes along is put together from sentences of Nobi's own: which mascot it is
  and how it feels, the hour and the weekday, what happened to it in the last hours (*2 min ago: the user stroked you*),
  what it did today, and its wish for the day. Where it may say something, up to four things you told it go along, and what
  it said lately. Of your agents it says at most that they work, have finished or have failed: never which, where or on
  what. Never which song plays, what is open on your screen, or your name.
- **Once a day, a page of its diary,** from what happened to it the day before, and up to three things you told it that day.
- **What you say to it in small talk** (*how are you*, *tell me a joke*), which otherwise is answered on your computer. Along
  go what it is about, how it feels, and up to six things that it remembers of you. A line by which Nobi can tell that
  somebody is ill, sad, angry or in danger is answered on your computer as before, and so is what comes after it for a while.

**What you told one service it doesn't tell another.** What the mascot remembers goes only to the one you had told it, and to a
model on your computer, until you press **Share with …** in Settings. It keeps nothing that Nobi recognizes as a password, a key or
a card number. Under an answer that made it remember something stands *I'll remember that*, with a cross that has it
forgotten; with **Remember what I tell it** switched off nothing new comes in, and none of it goes along.

What comes back is read for words from a fixed list and for one short line. Nothing in it can run anything, open
anything, or answer a request.

## Ask here and Prompt Studio

**Ask here** on the island and **Improve message** in Prompt Studio go to the same one as a question to the
mascot, when you press them and not before, and nothing is looked up on the web for them. With a draft go the
agent it is meant for and a few lines that say how to improve it. What Nobi recognizes as a password, a key
or a card number is taken out first and put back into the result on your computer; an unusual one can slip
through. You see the result and decide whether to copy it; nothing is sent to that agent. Neither question,
draft nor result is saved.

## Commits and pull requests

What you press for on a session's page under **Commit**, **PR**, **Checks** and **Tidy up** is done by your own `git` and,
on GitHub, by your own `gh`, with the sign-ins they have. Nobi itself speaks to no server for it and doesn't see those
sign-ins. A commit stays on your computer. **Push** has `git` send the branch to your repository's own server, which is
asked first which branch everybody works on. Opening **PR** has `gh` ask GitHub where a pull request of yours would go
and whether there is one already, and **Open the PR** sends the title and the description that stand there. How the checks
of one stand `gh` asks while its page is open, and now and then while they run, for a day at the most. The data on its
own use that `gh` would send is switched off for what Nobi has it do (`GH_TELEMETRY`).

**Write it for me** has whoever answers your questions write a commit's message, once you press it: the names of the
ticked files go along and how many lines came and went in each, and the changes themselves only where you tick that,
without what Nobi recognizes as a key.

## Limits and balances

Each of these is off until you switch it on under **Limits and balances** in **Settings → Agents**. Nobi then asks it
what is left of your plan or on your account: as you switch it on, and as an agent's turn ends, every ten
minutes at most.

- **Kimi Code and Grok Build CLI** are asked through their own programs on your computer, with the sign-in
  they have, which Nobi doesn't see; the program asks its own maker. Kimi Code answers on a server it opens
  on this computer for that moment (`kimi web`), Grok Build CLI by a command (`grok usage`).
- **OpenRouter** is asked about the key you saved for it in **Settings → AI** (openrouter.ai): how much it may
  spend and how much of that is spent.
- **DeepSeek and Kimi's API** are asked for your balance (api.deepseek.com, api.moonshot.ai), each with a key
  you give for that. It lies in your operating system's credential store, is used for nothing else, and is
  deleted when you switch the line off.

Nothing of yours goes along but the key. As with any request, these services see your connection's IP address.
Of the answers, the island remembers how full a plan is for its next start; the amounts are kept in memory only.

## Agents on other machines

Nothing of this happens before you add a machine or a container in **Settings → Agents → Machines**. While you choose one,
Nobi reads the names in your `~/.ssh/config`, and asks the Docker on this computer which containers are running.

From then on Nobi connects to it with your own `ssh`, as you do, or with `docker exec`. That machine sees what it sees of any
sign-in of yours. Nobi doesn't get to see your keys and passwords. While Nobi runs and one of its agents is connected,
the connection stays open.

- **What goes there:** once you approve it, the small relay and the lines in the agent's settings; then your answers to its
  requests, and the messages you write to it.
- **What comes back:** what the agents there do and ask, as it does from those on this computer: what you wrote to them, the
  commands, the lines they changed, how their turn ended. When you look at a machine, also the settings files of its agents,
  which Nobi keeps in memory only.
- **Where it stays:** on this computer, treated like everything else here. Requests are in the history, under the machine's
  name. To your phone goes what goes there for an agent on this computer, if you switched that on.

On that machine lie the relay (`~/.local/share/nobi/far`), the lines in the agents' settings and their dated copies. **Remove**
takes out all but the copies.

## Optional package check

Off until you switch it on in **Settings → Safety**. When an agent asks to install packages from npm,
PyPI or crates.io, Nobi asks the registry the command would ask anyway (registry.npmjs.org, pypi.org or
crates.io) about them by name. The ones it knows are then looked up, by name and version, on the open
list of malicious packages at api.osv.dev. As with any request, these services see your connection's IP
address; nothing about the command, your project or your computer is sent. When the command names a
registry of its own, or the settings of npm, pnpm, Yarn, Bun, pip, uv, Poetry, Pipenv or Cargo do,
nobody is asked about those packages. Answers are kept in memory for ten minutes and are not written
down.

## Optional approvals on your phone

Off until you connect a phone in **Settings → Safety**. From then on Nobi sends the requests nobody answers
at the computer to a Telegram bot you made yourself, through api.telegram.org, and asks there which button
you pressed, only while such a request waits or a phone is being connected. A message holds the request's
text (the command, or the file and what goes into it), the names of the tool, the agent and the project
folder, and the risk with its reasons. What looks like a secret is taken out first; an unusual one can slip
through. A question or a plan is only announced, without its text. Where you switch that on, how a task ended goes there
as well while you are away: the name of the project's folder, how sure one can be of the result, the tests and how many files. Telegram carries and stores these
messages and can read them, under its own privacy policy. When a request is over, or Nobi is quit, Nobi
replaces its message with one line that no longer holds the command; without a connection it tries again
for some ten minutes, and after a crash the message stays until you delete it. The bot's token and name,
your chat's number and your first name are kept in your operating system's credential store; **Disconnect**
deletes them there. The bot and the chat stay in Telegram until you delete them.

With **Work from your phone** switched on there as well (off at first), Nobi asks api.telegram.org all the while
whether you have written to the bot, over one connection that is held open for up to 50 seconds at a time. What you ask
for there goes to the chat: the names of the projects and agents of your open sessions, how each stands and what its
agent said last; the names of the files a session has changed with their lines counted, and the diff or the picture whose
name you press; what is left of your limits; and when what you planned starts, with which agent and in which project. By
themselves come an agent's questions and plans, with their text, and what it asks as its turn ends. Titles of sessions,
your own messages and whole files aren't sent. What looks like a secret is taken out of every text first. What you write
there, or a picture you send, goes to the agent you wrote to as a message from the island does, and the picture lies here
as one of those does (`enclosed`, above). A voice message is written down only if you chose OpenAI for
[speaking instead of typing](#speaking-instead-of-typing): Nobi then fetches it from Telegram and sends it to OpenAI in
the same way. The history has what you did from there, and `bounds.json` the sessions you wrote to or started (above);
Nobi keeps nothing else of it.

## Talking with the mascot

On Windows and macOS you can talk with the mascot. The microphone opens when you press the wave in its
bubble or choose **Talk to me…** in its menu, and not before. It stays open until the talk is over, and what
it hears goes straight from your computer to OpenAI, whose voice model answers. The bubble and the island
show the whole time that it is open, and each has a button that ends the talk. Muting closes the microphone
itself.

**Try** beside the microphone in **Settings → Voice** opens it for six seconds, or until you press again, and
shows how loud it hears you. So does your first look at the list of microphones there, as the system names
them only while one is open. Nothing of that is recorded, kept or sent.

OpenAI receives the sound of your microphone and a short text that says who the mascot is, which language
Nobi speaks, what day and time it is and what you two wrote in the bubble just before, without what was
about your notes or a file. When you ask for something, it also gets what came of that, as the voice has to
say it: that a timer is set, what plays, the weather in your town, or your notes and calendars for a day
when you ask for them. Nothing of your files, your projects or your agents goes along. A password, a key or
a card number that you say reaches OpenAI as you say it. What the voice can't tell by itself is asked of
whoever answers you in the bubble, with what was said before in the talk, and there Nobi takes them out as
it does with what you type; once your notes or calendars were read out, what the voice says from then on is
left out of that.

With the call goes what such a connection needs, the addresses your computer has in its own networks, and as
the sound travels directly between your computer and OpenAI's servers, they see your connection's IP
address.

Nobi calls OpenAI in one of two ways:

- **Through Codex,** OpenAI's own program, signed in with ChatGPT. Nobi starts it for the talk and ends it
  afterwards; also for a moment to sign in or out, and when you open **Settings → Voice**, to see who would
  take the call. While it runs it asks OpenAI (chatgpt.com, and auth.openai.com for the sign-in) for what it
  needs. The sign-in stays with Codex: Nobi asks it whether somebody is signed in with ChatGPT and on which
  plan, and reads neither its files nor its tokens. The talk counts towards your ChatGPT plan, under the
  terms and data settings of your ChatGPT account.
- **With your own OpenAI API key** (api.openai.com, and the servers its answer names for the sound), if
  there is one in your operating system's credential store and no such Codex. The talk is billed to that
  key, under OpenAI's terms for its API, and Nobi asks OpenAI not to store it.

If nobody is signed in, **Continue with ChatGPT** opens OpenAI's page for that (auth.openai.com) in your
browser. What comes of it goes from there to Codex on this computer, not through Nobi. The sign-in then lies
in Codex's own folder (`.codex` in your home), for every program that uses that; if you have neither Codex
nor this folder, or if somebody is signed in there with a key, it lies in Nobi's. From then on Codex also
answers what you type to the mascot, if you have chosen nobody yet.

If there is no Codex on this computer, or one that can't start, the same press first downloads OpenAI's own
from npm's registry (registry.npmjs.org), once, and anew when a later Nobi knows a newer one; the button
says how large it is. The registry receives your connection's IP address, as with any download, and learns
that it is Nobi that asks, and for which system. The program lies in Nobi's folder. On the card *Talking* in
**Settings → Voice**, **Sign out** deletes a sign-in that lies in Nobi's folder and has Codex end it at
OpenAI, if Codex is still there and OpenAI can be reached. **Delete** takes the program off your computer,
and that sign-in with it.

Nobi makes no recording. What was said stands in the bubble until that has been closed for five minutes, and
is kept nowhere. Codex keeps a log of its own while it runs, and an older one writes what is said into it.
Nobi has it keep that in a folder of Nobi's that only you can open, and deletes it as soon as Codex has
ended; after a crash, the next time Nobi starts. Nobi's own log has one line for a talk: which way it went,
how many seconds it took and why it ended, with the message of OpenAI or Codex if they refused it.

A talk ends when you hang up, with the same button, with Escape or with a goodbye. It ends by itself after a
minute in which nobody said anything, or as long as you set instead, when the screen is locked, the computer
sleeps or the connection breaks, and after an hour.

## Speaking instead of typing

On Windows and macOS, the microphone button in one of Nobi's text boxes (the mascot's line, a message to an
agent, the box that starts one, a note) and the shortcut you can set for it write what you say into that box.
Nothing is sent from the box by that. Who listens is your choice in **Settings → Voice**:

- **Your operating system's own dictation,** at first. Nobi starts it and hears nothing of it.
- **OpenAI,** if you choose it and have saved an OpenAI API key in **Settings → AI**. The microphone then
  opens in the mascot's bubble with your press, and the bubble shows the whole time that it is open. It
  closes when you press again, let go of the key you held or press Escape, and after 90 seconds. What was
  recorded goes from your computer to OpenAI (api.openai.com) in one request with your key, with the name of
  the model that is to write it down and, for an older model, the language Nobi speaks; the words come back
  into the box. It is billed to that key, under OpenAI's terms for its API.

Nobi keeps neither the recording nor the words. Its log has one line for it: who listened, for how many
seconds, and a word for what went wrong.

## When you are in a call

To keep quiet while you are in a call, Nobi asks the system whether some app is using the microphone: just
before it would make a sound or open, and once a minute while the island is on the screen. The system
answers with the names of those programs (on Linux with the microphones in use). Nobi keeps them in memory,
to tell a call from a program that always listens, and nowhere else. It doesn't open the microphone for
this, and hears nothing. Switch **In a call** off under **Settings → Notifications**, and it doesn't ask.

## Optional cards on the island

**Weather** is off until you choose a place. Then Open-Meteo (api.open-meteo.com) receives the coordinates
of that place and your connection's IP address: every half hour at most while something on your screen shows
the weather, and once an hour besides while a mascot is in sight, so that it knows when to open its
umbrella. The same goes for other places you add on the large card, while that is open. If you press **Show
it** beside *Air and pollen* there, air-quality-api.open-meteo.com receives the same coordinates, every six
hours at most and only while the card is open. If you look for a town that is not on the list,
geocoding-api.open-meteo.com receives the name you typed and the language Nobi speaks, when you press
**Find** or Enter and not before. Where you have chosen no place yet, Nobi offers the city your computer's
clock goes by, and looks it up only when you press it. The times you go out stay on your computer; where you
are and what your agents do is never sent. With the card put away nothing is asked. Open-Meteo says that its
logs can hold the coordinates and your IP address and are deleted after 90 days, and that the free service
Nobi uses is for non-commercial use ([its terms](https://open-meteo.com/en/terms)).

**Your other calendars** are off until you add one (**Settings → Cards → Day**). The address a calendar is
read at is as good as a password: it is in your operating system's credential store, and no window of Nobi
gets it back. Nobi reads the calendar from that address, over an encrypted connection only: when it starts,
about every half hour, after your computer slept, and when you open the Day card. It sends nothing but the
request, which names Nobi and says which copy it has already; whoever runs the calendar sees your
connection's IP address. **Join** opens the meeting's address in your browser, and only when you press it,
and *Where is the address?* the help page of the service. On GNOME you can add the desktop's own calendars,
too: Nobi asks the desktop's service on your computer for them. Public holidays come from a table in the
app.

**Media and System** ask nobody online. The media card reads what plays, and in which player, from the
operating system on your device, without sending or storing it. On a Mac a small helper that comes with Nobi
asks the system: Nobi puts it into its own folder (`mediaremote`), it runs for a moment, prints the answer
and ends; whether this macOS answers it stands in `mediaremote.json`. A song you keep with its bookmark
becomes a note in your agenda, like any other. The system card reads on your device how busy processor, memory and
graphics are, which programs and which of your agents take most of that, the room on your disks, the
battery, and the name of your network with how much goes through it. It does so only while it is on screen
or when you ask the mascot about your computer; 40 seconds later Nobi has forgotten the programs, and which
ones ran is written nowhere. In a talk with the mascot these answers stand in its bubble, and the voice at
OpenAI isn't told them. By itself Nobi looks at the battery and at the room on your disk every three
minutes, to tell you once when either runs low. Whether there is internet it asks the system, and nobody
outside. The controls below that (sound, microphones, brightness, dark or light, the lock, a screenshot,
staying awake) are your computer's own, on the card as in the mascot's bubble. Nobi hears and records
nothing for them, and takes no picture itself: the screenshot is your system's own program.

## Watching a video

Nothing of this happens until you open a link of YouTube's, Vimeo's or Twitch's in Nobi's own window. Then
the site's own player is loaded there, straight from the site, as if you had opened a page that shows it:

- **YouTube:** `www.youtube.com` and `www.youtube-nocookie.com`. The player itself fetches pictures, video
  and advertisements from other servers of Google's, such as i.ytimg.com and googlevideo.com.
- **Vimeo:** player.vimeo.com, asked not to track (`dnt`), and the servers it keeps its videos on.
- **Twitch:** player.twitch.tv, and the servers it keeps its streams on.

The site receives your connection's IP address, which video or channel it is, where it begins, and
`https://io.github.tahap0l.nobi/` as the name of the app that shows its player; YouTube also the language
Nobi speaks. It gets no cookies from before, and what it stores is gone when the window closes. Nobi sends
nothing about your agents, your computer or your settings, and keeps no list of what you watched; only the
window's place and size stay on your computer (`cinema.json`). What the site does with what it receives
stands in its own terms and policy: [YouTube's terms](https://www.youtube.com/t/terms), [Google's privacy
policy](https://policies.google.com/privacy), [Vimeo's](https://vimeo.com/privacy),
[Twitch's](https://www.twitch.tv/p/legal/privacy-notice/).

## The island assistant

When you send a message to an AI app from the assistant, Nobi sends nothing to that service
itself: it opens the app or your browser and copies the message to the clipboard. Where the message
goes from there depends on what you picked:

- **ChatGPT, Claude, Perplexity, Copilot or Grok on the web:** The message travels inside the page's
  address. It reaches that service as soon as your browser opens the page, and it is written to your browser
  history. The service may answer it right away: Perplexity runs the search at once, and the chat services
  may send what they are handed.
- **The ChatGPT and Perplexity desktop apps:** The message travels inside the link that opens the app, and
  the app may send it as soon as it opens.
- **The Claude desktop app:** The message goes into the app's text box; sending is up to you.
- **Gemini, DeepSeek, Mistral and the Copilot app:** The page or app opens without the message; you paste it
  from the clipboard and send it yourself. The same goes for a message too long for an address, and for one
  in which Nobi recognizes a password, a key or a card number.

**Ask here** is answered by the one you chose in **Settings → AI**. Who listens when you speak into its box
instead of typing is said [above](#speaking-instead-of-typing).

## Updates

When you click **Check for updates** in **Settings → About**, Nobi asks GitHub's API (api.github.com) for
its latest release, and, when that refuses to answer, the page of the latest release on github.com. **Tell
me about new versions**, there and at the end of the welcome wizard, does the same once a day; it is off
until you turn it on. GitHub receives your connection's IP address, as with any request; nothing about your
computer, your install or your agents is sent, not even the version you run.

Nothing is downloaded until you click **Update now** (or **Update** on the island). Nobi then fetches the
list of that release's files and the one for your system from there too, checks its signature and installs
it. When it last asked, and which version it was told, stay on your computer in an `update.json` file.

## Installer

The installer itself collects and sends no information. On a Windows without WebView2, which draws
Nobi's windows, it downloads Microsoft's installer for it (go.microsoft.com), which fetches the rest
from Microsoft. As with any download, Microsoft sees your IP address.

## Your choices

You can use Nobi with nobody to answer you, have a model on your own computer answer, or choose somebody
else with your account or your own key. In **Settings → AI** you can sign out of ChatGPT and remove a saved
key. You can switch the package check off and disconnect your phone in **Settings → Safety**, and
remove a calendar or put the weather away in **Settings → Cards**. You control the local history, what is
kept of deleted files and the settings from the app.

## This website

The website (<https://tahap0l.github.io/nobi/>) is published on GitHub Pages: GitHub serves the
pages and keeps its own record of visits (IP addresses included) under GitHub's privacy statement.
The site has no cookies, analytics or ads. It remembers the language, the mascot and the day or
night look you pick in your browser only. The live demo runs entirely in your browser and sends
nothing anywhere.

## Changes and contact

This policy may be updated when Nobi's data practices change. For questions or privacy requests,
open an issue at <https://github.com/tahap0l/nobi/issues>.

---

# Nobi Gizlilik Politikası

[English](#nobi-privacy-policy) · **Türkçe**

**Son güncelleme: 2 Ocak 2027**

Nobi, yapay zekâ kodlama ajanlarının izin isteklerini incelemene ve ajanlara göndereceğin mesajları
hazırlamana yardımcı olan bir masaüstü uygulamasıdır; maskotu da günün geri kalanında el uzatır.
Bilgisayarında çalışır ve hesap açmanı gerektirmez.

## Bilgiler ve yerel kayıtlar

Nobi telemetri, analiz ya da çökme raporu göndermez; sen açmadıkça kendiliğinden güncelleme de aramaz. Mesaj
taslakları ve düzeltilmiş metinler geçmişe kaydedilmez. İstek geçmişe yazılmadan veya bildirimde
gösterilmeden önce API anahtarı, parola, özel anahtar ve banka kartı numarası gibi tanınan sırlar
maskelenir. Onay kartı, neye izin verdiğini inceleyebilmen için isteği eksiksiz gösterir. Haftalık özet
bilgisayarındaki bu geçmişten sayılır; görseli de orada çizilir ve yalnızca senin seçtiğin yere kaydedilir.
Nobi'nin sesler klasörüne koyduğun ses dosyaları oradan okunur ve hiçbir yere gönderilmez. Nobi'nin sözle
söylediklerini bilgisayarının kendi seslerinden biri, bilgisayarında okur.

Nobi'nin sakladıkları bilgisayarında kalır ([nerede durdukları](docs/kurulum.md#10-dosyalar-nerede)):

- **İstek geçmişi** (`audit.jsonl`): ne istendiği, ne kadar riskli olduğu, ne zaman ne karar verildiği,
  hangi projenin klasöründe ve hangi ajandan geldiği. Sen silene kadar durur; 10 MB'ı aşınca en eski bölümü
  gider.
- **Ayarların** (`settings.json`); havasına baktığın yerler, dışarı çıktığın saatler, önündeyken adayı başka
  türlü istediğin programlar, konuşma için seçtiğin mikrofon ve hoparlör (sisteminin onlara verdiği adla) ve
  adayı koyduğun ekranın adı yerine ondan üretilen bir sayı da içinde; ve
  **ajanda notların** (`agenda.json`); işaretlediğin bir not tarihinden 30 gün, tekrar eden bir notun tiki 7
  gün sonra silinir. **Sayaçlar** (`timers.json`) süreleri dolunca gider; maskotun
  **haber vereceği** şeyler de (`untils.json`: bir port, pilin bir düzeyi, bir programın adı ve süreç numaraları, bir oturumun adı ya da o sırada inen
  dosyaların adları) en geç bir gün sonra.
  Bunun için, yalnızca beklerken, kendi bilgisayarındaki o portu çağırır, programın hâlâ çalışıp çalışmadığına bakar ya da
  İndirilenler klasöründeki dosyaların adlarını okur; içlerini değil; macOS bunu önce sana sorar. İçe aktarmadan ya da sıfırlamadan
  önce bu ayarlardan, değiştirmeden önce de bir ajanın ayarlarından alınan kopyalar sen silene kadar kalır.
  **Her projeye kendi maskotu** açıkken hangi klasörün hangi maskotu aldığı adanın sayfasına ait depoda durur;
  kapatınca silinir.
- **Maskotun senin hakkında bildikleri** (`me.json`), sen söylediğin için: sana ne diyeceği, yılı olmadan
  doğum günün, bir sözünle hangi uygulamayı kastettiğin ve ona laf arasında söylediğin, önündeki günler (*sınav, cuma*):
  senin sözlerinle, günü ve söylediysen saatiyle, en çok 20 tane. Böyle bir gün, maskot nasıl geçtiğini sorunca ya da artık
  sorulmayacaksa, en geç sekiz gün sonra silinir. İçinde hastalık, ölüm, mahkeme ya da ayrılık geçen bir satırdan hiçbir şey
  tutulmaz. Bir de, maskot masaüstündeyken, klavyeye ya da
  fareye en son ne zaman dokunduğun, sabahı bir moladan ayırabilsin diye, ve kendiliğinden ne zaman, kaç kez
  konuştuğu. Hiçbiri yapay zekâya giden bir soruyla gitmez, ayarlarını dışa aktarınca dosyaya yazılmaz.
  **Ayarlar → Maskot**'taki **Hepsini unut** dosyayı boşaltır.
- **Maskotun kendi sözlerinden hangilerini söylediği** (balonunun sayfasına ait depoda), aynısını kısa sürede yeniden
  duymayasın diye: her söz için bir sayı ve son selamın günü. Sohbet ederken ona yazdıkların bu bilgisayarda cevaplanır,
  önündeki bir gün (yukarıda) dışında hiçbir yere yazılmaz, yapay zekâya giden bir soruyla da gitmez; üzgün olan biriyle konuşurken kendi söyledikleri bile
  sayılmaz. Ajanlarının ne yaptığını balon açılırken adaya sorar ve yalnızca bellekte tutar. Bunun yanında maskotun nasıl
  hissettiği durur: üç sayı ve başından geçen son sekiz şey (okşanmak, fırlatılmak) saatleriyle; yazılan ya da söylenen
  hiçbir söz yok. Bir de şimdi ve az önce neyle meşgul olduğu, altı sözden biri, saatleriyle; ve rüyasında göreceği gün için altı
  sayı, her işarete bir tane (okşanınca kalp, oturduğu pencere için pencere). Kendi aklı açıkken bütün bunlar
  [aşağıda](#maskotun-kendi-aklı) anlatıldığı gibidir.
- **Maskotun hatırladıkları ve günlüğü** (`mind.json`), kendi aklını açınca: ona anlattıklarından en çok 40'ı, senin
  sözlerinle, günüyle ve kime söylediğinle; başından geçen 20 şey (*ilk kez bir pencereye oturdu*); son 90 günün günlüğü;
  kendiliğinden söylediği son 20 söz; bugün kaç kez düşündüğü. Adanın sayfasına ait depoda da son iki günde başından
  geçenler saatleriyle ve nasıl biri olduğu durur: en sevdiği hareket, genelde geldiğin saat, üç eğilim. Ayarlarını dışa
  aktarınca hiçbiri dosyaya yazılmaz. Hepsini **Ayarlar → Maskot → Kendi aklı**'nda görür, tek tek ya da topluca silersin.
- **Öteki takvimlerin,** eklersen: adları, renkleri, hatırlatmaları ve, takvimin adresi ya da GNOME
  söylüyorsa, ait oldukları e-posta adresi; Nobi reddettiğin davetleri ondan tanır (`calendars.json`). Bir
  de gün bağlantı yokken de görünsün diye her birinin son kopyası (`calendars`). Kopyaların yanında, yeniden
  başlayınca bir daha söylenmesin diye, hangi etkinliğe katıldığın ya da hangisini kapattığın etkinlik
  bitene kadar durur (`calendars/over.json`). **Kaldır** hepsini siler.
- **Adanın rafında duranlar** (`shelf.json`): her dosyanın yeri ve klasör olup olmadığı, sen onu alana ya da
  kaldırana kadar. Dosyanın kendisi yerinde kalır: Nobi onu kopyalamaz, okumaz, göndermez; yalnızca raf
  açıkken yerinde durup durmadığına bakar. Birini maskota verirsen aşağıda ona verdiğin dosya için
  yazılanlar geçerlidir.
- **Ajanların sildiği dosyalar** (`undo`), seçtiğin gün kadar; aşağıda anlatılıyor.
- **Nobi'nin ajanlar için açtığı worktree'ler** (`worktrees.json`): projenin klasörü, worktree'nin adı ve dalı, ajan,
  ne zamandır orada olduğu ve yanına hangi dosyaların geldiği. Ad, istediğinin ilk sözcüklerinden, anahtara benzeyen
  bir şey alınmadan yapılır; dalın ve klasörün adında da durur. Kaldırılan bir worktree bir ay sonra unutulur.
- **Sonra ya da düzenli olarak başlayacaklar** (`planned.json`): yazdığın, anahtara benzeyen yerler maskelenmiş olarak;
  ona verdiğin ad, ajan, projenin klasörü, işin sınırları, hangi dosyaların birlikte gideceği ve yerleri, saati ya da
  bitmesini beklediği oturumun kimliği ve adı. Başlayamadıysa nedeni; son çalışmanın saati, klasörü, oturumunun kimliği ve
  tek sözcükle nasıl bittiği. Ajanın bitirirken ne dediği gösterilir, saklanmaz. Bir kez başlayacak olan başlayınca,
  ötekiler sen **Ayarlar → Ajanlar → Zamanlanmış**'ta silince gider.
- **Öteki makinelerin** (`far.json`), eklersen: adı, konteyner olup olmadığı, konteynerin numarası ve oradaki hesap, açık
  olup olmadığı, hangi ajanların bağlı olduğu, relay'in sürümü ve en son ne zaman girişini reddettiği. **Ayarlar →
  Ajanlar → Makineler**'deki **Kaldır** onu listeden çıkarır.
- **Bir ajanın turunun başındaki ve sonundaki hâl** (`turns`), bir git deposunda: dosyalar, git'in sakladığı biçimde,
  deponun içinde değil yanında; turun neyi değiştirdiğini görebilesin ve geri alabilesin diye. Bir sonucun sayfası
  açıkken projenin öteki worktree'leri de, senin klasörün aralarında, çakışanı bulmak için aynı biçimde alınır. 5 MB'tan
  büyük dosyalar ve tur başlarken git'in yok saydıkları alınmaz. Bir oturumunki onunla, hepsi Nobi kapanınca (çökerse
  yeniden açılınca) gider; **Ayarlar → Geçmiş → Silinen dosyalar** hiçbir şey saklamıyorsa hiç alınmaz.
- **Bir proje için seçtiğin denetimler** (`checks.json`): projenin klasörü, komut ve programının yeri. Bir denetimin
  yazdığı gösterilir, saklanmaz.
- **Adadan açtığın PR'lar** (`finish.json`): projenin klasörü, dal ve depo, PR'ın numarası, başlığı ve adresi,
  denetimlerinin durumu ve Nobi'nin en son ne zaman baktırdığı; sonucu sana söyleyebilsin ve temizleme adımı ertesi gün
  de yerinde dursun diye. Bir PR temizleyince ya da çarpısına basınca, en geç otuz gün sonra gider.
- **Bir proje hakkındaki notların** (`projects`), her biri için bir sayfa, senin yazdığın gibi; anahtara benzeyen yerler
  maskelenmiş olarak. Bir ajana ancak sen onu bir mesajla gönderirsen gider. **Ayarlar → Kurallar** hepsini siler.
- **Bir işe koyduğun sınırlar** (`bounds.json`): klasörü, oturumunun kimliği, ajanının işlem numarası ve ayarladıkların,
  iki hafta; sınırsız bir işin yalnızca klasörü, oturumundan ses gelene kadar. Telefonundan çalıştığın bir oturumun
  klasörü ve kimliği üç ay durur ki bilgisayarda sormayı sürdürsün.
- **Maskotun yanlış anladığı satırlar** (`misread.json`), **Bunu kastetmedim**'e bastığın için: satır, dili, ne yapıldığı
  ve ne istediğin; son 200'ü. E-posta ve web adresleri, telefon numaraları ve anahtarlar önce satırdan çıkarılır; isimler
  de büyük harften anlaşıldığı kadar: Almancada, büyük harfi olmayan yazılarda ve küçük yazdığın bir adda değil. Nobi
  bunu hiçbir yere göndermez. **Ayarlar → Maskot** listeyi bir dosyaya kaydeder ya da siler.
- **Bir ajan için yapıştırdıkların** (`launch`), çoğu zaman bir resim; bir gün, ya da sonra başlayacak birinin yanında
  gidecekse o başlayana kadar.
- **Çalışan bir ajana mesajınla gönderdiklerin** (`enclosed`): ekranının resimleri ve oturumunun sayfasındaki kutuya
  yapıştırdıkların ya da maskotun balonundan verdiklerin; oturum bitene kadar, en çok bir gün, ya da sen kutudan çıkarana
  kadar. Seçtiğin ya da bıraktığın bir dosya yerinde kalır. Dosyayı kendisi açan bir ajan için projede, git'in görmediği
  `.nobi/files` klasöründe bir kopya durur; oturumla birlikte, Nobi bu arada kapandıysa bir hafta sonra gider. Bir
  ajanın sonradan içine yazdığı kalır.
- **Parmak izleri.** Kimse bunlardan neyin izi olduklarını okuyamaz: ajanlarının kullandığı MCP
  sunucularınınki, sırları maskelenmiş komutları ya da adresleriyle, biri daha önce izin verdiğin
  değilse sana söyleyebilmek için (`mcp-servers.json`); sorun yok dediğin satırlarınki ve istemediğin
  kural önerilerininki, her birinin son 500'ü, sana yeniden söylenmesin diye (`fine-texts.json`,
  `unwanted-rules.json`); ajana verilmiş emir okuyan oturumlarınki ve o emirlerinki, 90 gün
  (`wary-sessions.json`); bir projenin kendiliğinden çalıştırdıklarınınki, son 400 proje klasörü için
  (`self-starts.json`).
- **Adanın açılınca yeniden gösterdikleri:** listesindeki en çok 24 oturumun klasörü, adı, dalı,
  terminali ve işlem numaraları, bunu Claude Code gibi kendisi tutmayan ajanlar için; Claude Code'un,
  Codex'in ve açtığın diğerlerinin son plan limitleri; ajan başlattığın son sekiz klasör ve orada her proje için
  seçtiklerin; birkaç ajana birden verdiğin son on iki işin klasörleri ve ajanları (işin kendisi değil); adadan son
  kimlere sorduğun (soruların değil); hangi haftanın özetini ve hangi sürümün
  yeniliklerini gördüğün.
- **Diskinde ne kadar yer olduğu,** son 30 gün için günde bir sayı, bir de dolmak üzere olduğunun sana
  söylenip söylenmediği (`machine.json`): Sistem kartı diskin kaç günde dolacağını bundan çıkarır.
- **Bir günlük:** isteklerin kendisi olmadan, neler olduğu (`nobi.log`); Nobi'nin yeni sürüme en son ne
  zaman baktığı (`update.json`) ve en son ne zaman kazayla kapandığı (`accident.txt`).

Oturumlarını gösterebilmek için Nobi, ajanların bilgisayarına yazdıklarından birazını okur. Bir Claude Code
oturumundan: başlığını (`/rename` ile verdiğin ya da Claude Code'un verdiği), başladığı klasörü ve ilk
mesajının kimliğini, hepsini oturum kaydının (transcript) başından ve sonundan, bir de Claude Code'un
çalışan her oturum için tuttuğu küçük dosyayı (klasörü, adı, durumu ve saatleri). Bir Codex oturumundan:
bağlamının ve planının ne kadar dolduğunu söyleyen son satırı. Kayıttaki başka hiçbir şey saklanmaz ya da
aktarılmaz, başlık da geçmişe yazılmaz; [geçmiş oturumlarında](#geçmiş-oturumların) ararken Nobi daha çoğunu okur. Oturumun yanındaki dal, klasörünün `.git`'inden okunur. Nobi'de bir
yapay zekânın ya da ajanın logosu yoksa ve programı kuruluysa, simgesini sisteminden ister ve yalnızca
bellekte tutar. Nobi hangi ajanların bilgisayarında olduğunu programlarından ve klasörlerinden, hangi
oturumların sürdüğünü ve hangi terminalde olduklarını çalışan programların listesinden bilir. Bir tur
bitince ya da bir şey ekranı kaplayınca önde hangi pencerenin olduğunu sisteme sorar, ajanınkiyse sessiz
kalmak için; bu hiçbir zaman saklanmaz. Sen bir istek gönderince de sorar: ajan orada beklerse maskot o pencereyi
bulsun diye. Pencerenin numarası oturum bitene kadar bellekte durur, başlığı okunmaz.

Bir oturumun arkada çalışır bıraktığına, örneğin bir sunucuya, Nobi o oturum önündeyken ve turu bitince bir kez
bakar: ajanın hangi programları başlattığına, nasıl başlatıldıklarına ve bu bilgisayarın hangi portlarında
beklediklerine. Artık kimsenin olmayanı, bazı ajanların başlattıkları her şeyin ortamına koyduğu oturum
numarasından tanır; oradan başka hiçbir şey almaz. Bunların hiçbiri saklanmaz.

Ada üstünde çalıştığın şeyi kapatmasın, masaüstündeki maskot bir şey ekranını kaplayınca gidebilsin, bir
pencereye oturup onunla gezebilsin, ajanın beklediği pencereyi tıklatabilsin diye Nobi sisteme pencerelerin nerede durduğunu ve hangi programın
olduklarını sorar; başlıklarını ve içlerinde ne olduğunu hiç sormaz. Mac'te, maskot ilk kez bir pencereye
oturduktan sonra Nobi kapanana kadar, sistem Nobi'ye başka bir programda fare düğmesine basıldığını da haber
verir; Nobi bundan yalnızca basıldığını alır. İmlecin yerine, ada ya da maskot ekrandayken, tıklaman yerini
bulsun ve maskot ona bakabilsin diye bakar; ada gizliyken de arada bir, fare yaklaşınca daha sık, fareyi
kenarında beklettiğinde gelebilsin diye. Bununla birlikte bir fare düğmesinin basılı olup olmadığına ya da az
önce basılıp basılmadığına bakar; çünkü oradaki bir basış alttaki pencere içindir. Adayı ya da maskotu taşırken,
ne zaman ve ne hızla bıraktığını bilmek için aynı şeylere bakar, adada `Ctrl` ya da `⌘` tuşuna da. Sen
yazarken maskot kıpırdamasın diye klavyeye ya da fareye en son ne kadar önce dokunulduğunu sorar; hangi tuşa
ya da hangi programda basıldığını hiç sormaz. Bunların hiçbiri gönderilmez; yazılan da yalnızca en son ne
zaman dokunduğundur (yukarıdaki `me.json`).

Bir istek için dosyalarına da bakabilir: üzerine yazılacak dosyanın kaç satır olduğuna, silinecek
klasörün bir `.gitignore`'da geçip geçmediğine, Claude Code'un, Codex'in ve Cursor'un ayar dosyalarında
hangi MCP sunucularının olduğuna ve, oturum başlarken, sen mesaj yazınca ya da commit geldiğinde, bir
projenin ajana ya da düzenleyiciye kendiliğinden hangi programları çalıştırttığına
(`.claude/settings.json`, `.vscode/tasks.json` ve benzerleri).

Ajanın bir oturumda son söylediği, o oturumun sayfasında ve kısaca "bitti" bildiriminde gösterilir; Nobi
onu kapanana kadar bellekte tutar, hiçbir yere yazmaz. Adadan bir ajan başlattığında ya da maskotu gönderdiğinde yazdığın ilk mesaj
yalnızca o ajana gider; worktree'sine ad olan birkaç sözcük dışında saklanmaz ve kayda geçmez (Mac'te kendini
silen, yalnızca sana açık bir dosyadan geçer). Ajan onu başlatılırken alır: macOS'ta ve Linux'ta, o oturum
sürdükçe bilgisayarın öteki hesapları onu çalışan programların listesinde okuyabilir. Verdiğin dosyalar ona
bulundukları yerle söylenir; yalnızca kendi klasöründe okuyan bir ajan için oradaki `.nobi/files`'a kopyalanır,
worktree ile birlikte, yoksa bir hafta sonra, bir sonraki başlatmada silinir.

Bir aracın ajana verdiğini (bir dosyanın metni, bir sayfa, bir komutun çıktısı) Nobi'nin aktarıcısı
bilgisayarında, ajanın bunun için başlattığı işlemde okur: çağrı başarısız mı oldu, sonuç öncekiyle aynı
mı, içinde ajana verilmiş emir var mı diye bakar. Metnin kendisi oradan öteye gitmez: uygulamaya bir
evet ya da hayır, metin hakkında hiçbir şey söylemeyen bir sayı ve varsa sana göstermek için emir veren
tek satır ulaşır. Önerilen kurallar bilgisayarında, kendi geçmişinden çıkarılır.

Ajanın projesinin dışından okuduklarının, riskli bir isteğin kartında dursun diye, yalnızca adı tutulur, o
da son iki mesajın boyunca: bir sayfanın alan adı (GitHub ve benzeri sitelerde projesiyle birlikte), bir
issue'nun numarası, bir dosyanın adı ve klasörü, bir MCP sunucusunun adı, bir aramanın sözcükleri. Bunlar
yalnızca bellekte durur.

Bir betiğin ya da ajanın `nobi notify`, `nobi ask` ya da Nobi'nin MCP sunucusuyla adaya yazdıkları bu
bilgisayardan çıkmaz: Nobi bir bildirimi on dakika, bir soruyu sen yanıtlayana ya da süresi dolana kadar
bellekte tutar, yanıtın da yalnızca sorana gider. Hiçbiri bir yere yazılmaz ya da gönderilmez. Bir ajan böyle
bir çağrı için izin isterse o istek, ötekiler gibi geçmişte durur; bildirimleri açtıysan yazılanlar, sırları
maskelenmiş olarak onlarda da görünür.

Adada bir ajana yazdığın mesaj yalnızca o ajana gider: hook'uyla, Claude Code'un yüklediği küçük Nobi
eklentisiyle, terminaline yazılarak, Codex'in kendi komutuyla ya da panonla. O eklenti konuşmandan hiçbir
şey okumaz, hiçbir yere bir şey göndermez. Mesajını içeri verir, sen bastığında konuşmayı sıkıştırır ya da bir
komutu bitirir, bir de Claude Code'un bir durum satırına söylediğini, senin bilgisayarında, Nobi'ye söyler:
bağlamın ne kadar dolduğunu, planından ne kadar kullanıldığını, oturumun maliyetini. Nobi mesajı ulaşana kadar
bellekte tutar. Codex'in komutu çalıştığı o kısa an mesaj, çalışan programların listesinde durur; macOS'ta ve
Linux'ta bilgisayardaki başka hesaplar onu orada okuyabilir. Ajan, oraya yazdığın her şeyde olduğu gibi,
mesajı kendi modelinin sağlayıcısına gönderir.

## Ajanın sildikleri

Bir ajanın komutu dosya silmeden ya da git'e değişiklik attırmadan önce Nobi o dosyaları geri alabilmen için
saklar: bilgisayarında, yalnız senin hesabının açabildiği kendi klasöründe. Bunlar dosyaların kendisidir;
içlerinde ne varsa, bir sır da olsa, maskelenmeden durur. 1 ya da 30 günü seçmediysen 7 gün kalır, en çok
1 GB yer tutar ve hiçbir yere gönderilmezler. **Ayarlar → Geçmiş** orada ne olduğunu gösterir, birini ya da
hepsini siler ve bunu kapatır. Nobi'yi kaldırmak, uygulama verilerini de sildirmedikçe klasörü bırakır; önce
boşalt ya da kendin sil ([nerede olduğu](docs/kurulum.md#10-dosyalar-nerede)).

## Geçmiş oturumların

**Ayarlar → Geçmiş → Geçmiş oturumlar**'ı açarsan, daha önce bir ajanla neyi nerede yaptığını maskota sorabilir ya da
orada arayabilirsin. Nobi; Claude Code, Codex, Gemini CLI ve Qwen Code'un oturumlarını bu bilgisayarda tuttuğu
dosyaları (`~/.claude/projects`, `~/.codex/sessions`, `~/.gemini/tmp` ve `~/.qwen/projects` ya da nereye taşıdıysan)
ancak bu açıkken ve yalnızca ararken okur. İçlerinde hiçbir şeyi değiştirmez, hiçbir ajana sormaz, kopyalarını ya da
dizinlerini çıkarmaz, hiçbir yere bir şey göndermez. Buldukları (senin satırın, o yerden iki satır, değişen dosyaların
adları, proje ve gün) balonda ya da o sayfada durur; Nobi'nin parola, anahtar ya da kart numarası olarak tanıdıkları
maskelenir. Yalnızca bellektedirler: balon kapanalı beş dakika olunca ya da sen sayfadan çıkınca giderler. Hiçbir yapay
zekâ bunlardan haberdar olmaz, sesli konuştuğun da olmaz. Ancak **Bununla sor**'a basarsan gördüğün yer, maskota
verdiğin bir metin gibi, bir sonraki sorunla birlikte gider. **Yeniden aç**, ajanı o oturumla terminalinde, oturumun
klasöründe başlatır.

## Maskota sordukların

Maskotun balonuna yazdığın önce bilgisayarında okunur: bir not, bir sayaç, bir hesap, ses düzeyi, açılacak bir
program kimseye gitmez. Kalanı bir sorudur ve yanıtlaması için seçtiğine gider. Seçim, giriş yaparak, bir
anahtar kaydederek ya da ilk sorunda veya **Ayarlar → Yapay zekâ**'da bir ada basarak olur; ondan önce hiçbir
şey gönderilmez. Seçmeden önce sorduğun soru balonda bekler ve sen seçince gider; balon kapanalı bir saat
olunca, yanında verdiklerinle birlikte unutulur. Seçtiğin bir süre yanıt veremiyorsa bir düğmede başka birinin
adı yazabilir: ona basınca yalnızca o soru, yanında gidenlerle birlikte, ona gider. Soruyla birlikte modele
nasıl yanıt vereceğini söyleyen birkaç satır, tarih, saat, saat dilimin ve aynı konuşmada daha önce
söylenenler gider; ama bu bilgisayardaki bir modele sorduğun dışarıdaki kimseye, kendi sunucuna sorduğun da
başka bir yere geçmez; başka bir ChatGPT hesabıyla giriş yapılınca öncekilerden hiçbir şey gitmez. Önündeki
günlerin notları ve öteki takvimlerindeki iki hafta (ne zaman, ne, nerede) yalnızca gününle ilgili bir soruyla
gider. Nobi'nin bunların içinde parola, anahtar ya da kart numarası olarak tanıdıkları önce çıkarılır, yanıtta
bilgisayarında yerine konur, yanıtın açmayı önerdiği bir adreste ise konmaz; alışılmadık biri gözden
kaçabilir.

- **ChatGPT:** OpenAI'de, tarayıcında (auth.openai.com) giriş yapar ve Nobi'nin planını kullanmasına izin
  verirsin. Nobi parolanı da sohbetlerini de görmez. Hesabının numarasını ve Ayarlar'da gösterdiği e-posta
  adresini öğrenir; bunları, OpenAI'de bu bilgisayarın yerine geçen uydurma bir numarayla birlikte
  `chatgpt.json`'da tutar. Oturumunu açık tutan bilgi işletim sisteminin parola kasasındadır. Sorular
  OpenAI'nin API'sine (api.openai.com) gider ve Nobi onları saklamamasını ister; planının hangi modellere
  izin verdiğini de oraya sorar. **Çıkış yap** erişimi bilgisayarından siler ve OpenAI'de bitirir; dosya,
  bir sonraki giriş aynı hesabı bulsun diye, sen onu silene ya da başka bir hesapla girene kadar kalır.
- **Bilgisayarındaki Claude Code ya da Codex:** Soru o programa gider; program onu, oradaki planınla, kendi
  üreticisine gönderir. Claude Code buna kendi sürümünü, sisteminin sürümünü ve çalıştığı klasörü ekler:
  Nobi'nin boş bir klasörüdür, yolunda bu bilgisayardaki hesabının adı geçer. **Ayarlar → Yapay zekâ**'da o
  gösterilirken Nobi programa oturumunun açık olup olmadığını sorar (`claude auth status`, `codex login
  status`) ve yanıtından başka bir şey almaz. Codex'in yanıtlarken kendisi için yazdıkları Nobi'nin bir
  klasöründe durur, o kapanınca silinir.
- **Kendi API anahtarınla OpenAI, Anthropic, Google Gemini ya da OpenRouter:** Bilgisayarından doğrudan
  seçtiğine gider (api.openai.com, api.anthropic.com, generativelanguage.googleapis.com ya da
  openrouter.ai). Nobi, OpenAI ve Google'dan soruyu ve yanıtı saklamamalarını ister; OpenRouter ikisini de
  modeli çalıştırana iletir. Bu anahtarla hangi modelleri kullanabildiğin de oraya sorulur.
- **Senin seçtiğin bir sunucu,** OpenAI ile aynı dili konuşan (LM Studio, Groq, Mistral, şirketininki):
  Yazdığın adrese gider, başka hiçbir yere gitmez.
- **Ollama:** Bilgisayarındaki Ollama'ya gider. **Cloud** etiketli bir model seçersen Ollama onu dışarı
  gönderir. Nobi, Ollama'nın adresine (`127.0.0.1:11434`) orada hangi programın dinlediğine bakmadan yazar;
  başka kişilerin de oturum açtığı bir bilgisayarda sormadan önce Ollama'yı başlat (bkz.
  [SECURITY.md](SECURITY.md)).

API anahtarı işletim sisteminin parola kasasına, oradan da yalnızca ait olduğu yere gider. Nobi'nin hiçbir
dosyasında, kaydında ya da hata metninde durmaz; Nobi'nin hiçbir penceresi onu geri alamaz. **Ayarlar → Yapay
zekâ**'daki **Kaldır** onu siler.

Yanıtlayan, kendi aramasıyla web'de bir şey arayabilir. Sana ait bir şey, notların, bir dosya, bir metin,
ekranının resmi ya da içinden parola çıkarılmış bir soru bir kez gittiyse o konuşmada artık hiçbir şey
aranmaz. Her servis aldığını kendi koşullarına göre işler. Nobi soruyu da yanıtı da saklamaz: balon kapanalı
beş dakika, bir soru kimin yanıtlayacağını seçmeni bekliyorsa bir saat olunca unutulurlar; günlüğe en fazla
neden yanıt gelmediği yazılır.

Balondaki **Web'de ara**, seçtiğin arama motorunun adresinde sözlerinle tarayıcını açar; Nobi'nin onların
içinde parola, anahtar ya da kart numarası olarak tanıdıkları adrese yazılmaz.

**Ekranının resmi.** Nobi bir resmi yalnızca sen maskotun menüsünden, balonundaki **+**'nın altından ya da
kısayolunla *Ekranıma bak*'ı seçince, **Yeniden bak**'a ya da bir oturumun sayfasındaki **+**'nın altında
**Ekran görüntüsü**'ne basınca ya da maskotu bir şeyin üstünde eğilene kadar tutup oraya bırakınca alır,
başka hiçbir zaman almaz: farenin bulunduğu ekranınkini ya da geçtiğin
ekranınkini. Maskot, balonu ve ada resme girmez (Windows 10'un 2004'ten eski sürümlerinde girer). Balon
resmi sana gösterir. Sorunca sorunla birlikte tam olarak orada gördüğün gider: ekranın tamamı ya da
çerçevelediğin yer, uzun kenarı en çok 2.000 piksel olacak şekilde yeniden çizilmiş olarak; kısayolu
kullandıysan ya da bir yere tıkladıysan bunun resmin neresi olduğu da. Nobi resmi yalnızca bellekte tutar:
sen kaldırana, yenisini alana ya da balon kapanalı beş dakika (onunla ilgili soru bekliyorsa bir saat)
olana kadar. Wayland'de resmi masaüstü alır ve Nobi'ye bir dosya verir; Nobi onu okuyunca siler. Ekranda
açık harflerle duran bir parola resimde de görünür.

Böyle bir resmi bunun yerine bir ajana da gönderebilirsin: balondan ya da oturumunun sayfasındaki **+**'nın altında
**Ekran görüntüsü** ile; o da resmi aynı yoldan alır ve orada sana gösterir. Gördüğün, mesajınla birlikte bir dosya olarak
(yukarıdaki `enclosed`) ajana, oradan da modelini çalıştırana gider.

**Bir ajanın yaptığı resimler** sana gösterilmek için okunur: durdukları projeden ya da geçici klasörden ve Nobi'nin bir
turun başından sakladıklarından. Başka bir yerde tutulmaz, hiçbir yere gönderilmez.

Bir yanıtın altındaki **Yeniden bak**, aynı ekranın aynı yerinin yeni bir resmini alır ve aynı soruyla,
yaptığın adımlarla birlikte hemen gönderir. O ekran artık yoksa ya da boyutu değiştiyse balon yeni resmi
sana gösterir, sen sormadan bir şey gitmez. Sana bir yeri gösterebilmek için Nobi, elinde resim oldukça
onda kenarların nerede olduğunu aklında tutar ve ekranın göstereceği küçük parçasıyla karşılaştırır;
göstermeden önce ve halka orada durdukça. Bu bilgisayarında, bellekte olur; hiçbiri yazılmaz ya da
gönderilmez.

**Maskota verdiğin dosya ya da metin,** bıraktığın, **+** ile seçtiğin ya da yapıştırdığın, sorunla
birlikte, adıyla, yanıtlayana gider, başka kimseye gitmez. Nobi dosyanın yerini, sen başka bir dosya verene,
onu kaldırana ya da balon kapanalı beş dakika (onunla ilgili soru bekliyorsa bir saat) olana kadar aklında
tutar; kopyasını çıkarmaz.

- **PDF** olduğu gibi gider, en çok 7 MB. Codex'e, Ollama'ya ve kendi sunucuna PDF gitmez; yanıtı onlar
  veriyorsa dosya yerinden ayrılmaz.
- **Resim** bilgisayarında, uzun kenarı en çok 2.000 piksel olacak şekilde yeniden çizilir ve yalnızca bu
  gider. Fotoğraf makinesinin içine yazdıkları, örneğin nerede ve ne zaman çekildiği, artık içinde değildir.
  Codex resmi ancak dosya olarak alır: yanıt verdiği sürece yalnız senin hesabının açabildiği bir klasörde
  durur, sonra silinir.
- **Belgenin, tablonun, web sayfasının ya da metnin** sözleri gider, en çok 90 KB. Nobi'nin parola, anahtar
  ya da kart numarası olarak tanıdıkları önce çıkarılır, yanıtta bilgisayarında yerine konur; alışılmadık
  biri gözden kaçabilir, bir PDF'in ya da resmin içindekini ise Nobi göremez.

Bunların hiçbiri geçmişe ya da günlüğe yazılmaz.

**Bir paranın kaç ettiği.** `100 $ kaç ₺` gibi bir şey sorup Enter'a bastığında Nobi günün kurlarını, merkez
bankalarının yayımladıklarını toplayan api.frankfurter.dev'den alır. Hepsini birden ister, hesabı kendisi
yapar; hangi parayı ve ne kadarını sorduğunu kimse öğrenmez. Servis bağlantının IP adresini görür. Kurlar
bellekte durur, bir yere yazılmaz.

## Maskotun kendi aklı

**Ayarlar → Maskot**'taki **Kendi aklı** sen açana kadar kapalıdır ve yalnızca sorularını yanıtlaması için seçtiğin biri varken
çalışır. O zaman Nobi, sen sormadan da, yalnızca ona sorar:

- **Arada bir, maskotun bundan sonra neyle meşgul olacağını:** ayarına göre günde en çok 6, 12 ya da 24 kez; bu bilgisayardaki
  bir model yanıtlıyorsa bunun yarısı kadar. Giden, Nobi'nin kendi cümlelerinden kurulur: hangi maskot olduğu, nasıl
  hissettiği, saat ve haftanın günü, son saatlerde başından geçenler (*2 dakika önce: kullanıcı seni okşadı*), bugün ne
  yaptığı ve günlük dileği. Bir şey söyleyebileceği zaman ona anlattıklarından en çok dördü ve son söyledikleri de gider.
  Ajanların için en fazla çalıştıkları, bitirdikleri ya da hata verdikleri söylenir: hangisi, nerede ve ne üzerinde
  olduğu hiçbir zaman. Hangi şarkının çaldığı, ekranında ne açık olduğu ve adın da hiçbir zaman gitmez.
- **Günde bir kez günlüğünün bir sayfasını,** önceki gün başından geçenlerden ve o gün ona anlattıklarından en çok üçünden.
- **Sohbet ederken ona yazdıklarını** (*nasılsın*, *bana bir şaka yap*); bunlar yoksa bilgisayarında cevaplanır. Yanında neyle
  meşgul olduğu, nasıl hissettiği ve senden hatırladığı en çok altı şey gider. Nobi'nin, birinin hasta, üzgün, kızgın ya da
  tehlikede olduğunu anladığı bir satır, bir süre de ardından gelenler, eskisi gibi bilgisayarında cevaplanır.

**Bir servise anlattığını ötekine söylemez.** Maskotun hatırladığı yalnızca onu söylediğin servise ve bilgisayarındaki bir modele
gider; Ayarlar'da **… ile paylaş**'a basana kadar. Nobi'nin parola, anahtar ya da kart numarası olarak tanıdığı hiçbir şeyi
saklamaz. Bir şeyi aklında tuttuğu cevabın altında *Aklımda* yazar, yanındaki çarpı onu unutturur; **Söylediklerimi
hatırlasın** kapalıyken yeni bir şey eklenmez, olanlar da hiçbir soruyla gitmez.

Gelen yanıt, belli bir listedeki sözler ve tek bir kısa cümle için okunur. İçindeki hiçbir şey bir şey çalıştıramaz,
açamaz ya da bir isteği yanıtlayamaz.

## Burada sor ve Mesaj Atölyesi

Adadaki **Burada sor** ve Mesaj Atölyesi'ndeki **Mesajı iyileştir**, maskota sorduklarınla aynı yapay zekâya
gider; sen basınca, öncesinde değil. Bunlar için web'de bir şey aranmaz. Taslakla birlikte hangi ajan için
olduğu ve nasıl düzeltileceğini söyleyen birkaç satır gider. Nobi'nin parola, anahtar ya da kart numarası
olarak tanıdıkları önce çıkarılır, sonuçta bilgisayarında yerine konur; alışılmadık biri gözden kaçabilir.
Sonucu görür, kopyalayıp kopyalamamaya sen karar verirsin; o ajana hiçbir şey gönderilmez. Soru da taslak da
sonuç da kaydedilmez.

## Commit'ler ve PR'lar

Bir oturumun sayfasında **Commit**, **PR**, **Denetimler** ve **Temizle** altında bastıklarını kendi `git`'in, GitHub'da da
kendi `gh`'n, içlerindeki oturumlarla yapar. Nobi bunun için hiçbir sunucuyla kendisi konuşmaz ve o oturumları görmez.
Commit bilgisayarında kalır. **Gönder**, dalı `git` ile deponun kendi sunucusuna yollar; önce sunucuya herkesin hangi
dalda çalıştığı sorulur. **PR**'ı açınca `gh`, GitHub'a PR'ının nereye gideceğini ve açık bir PR olup olmadığını sorar;
**PR aç**, orada yazan başlığı ve açıklamayı gönderir. Bir PR'ın denetimlerinin durumunu `gh` sayfası açıkken, sürdükleri
sürece de arada bir, en çok bir gün boyunca sorar. `gh`'nin kendi kullanımıyla ilgili göndereceği veriler, Nobi'nin ona
yaptırdıkları için kapalıdır (`GH_TELEMETRY`).

**Yazdır**'a basınca commit mesajını sorularına cevap veren yapay zekâ yazar: işaretli dosyaların adları ve her birinde
kaç satırın eklenip silindiği gider; değişikliklerin kendisi ancak sen işaretlersen, içlerinde Nobi'nin anahtar olarak
tanıdıkları olmadan gider.

## Limitler ve bakiyeler

Bunların hepsi, **Ayarlar → Ajanlar**'da **Limitler ve bakiyeler** altında sen açana kadar kapalıdır. Açtığına Nobi,
planında ya da hesabında ne kaldığını sorar: açtığın anda ve bir ajanın turu bitince, en çok on dakikada bir.

- **Kimi Code ve Grok Build CLI** bilgisayarındaki kendi programlarıyla, içlerindeki oturumla sorulur; Nobi o
  oturumu görmez. Program kendi üreticisine sorar. Kimi Code'un cevabı o an için bu bilgisayarda açtığı
  bir sunucudan (`kimi web`), Grok Build CLI'ınki bir komuttan (`grok usage`) gelir.
- **OpenRouter**'a **Ayarlar → Yapay zekâ**'da kaydettiğin anahtar sorulur (openrouter.ai): ne kadar
  harcayabildiği ve bunun ne kadarının harcandığı.
- **DeepSeek'e ve Kimi'nin API'sine** bakiyen sorulur (api.deepseek.com, api.moonshot.ai), her birine bunun
  için verdiğin bir anahtarla. Anahtar işletim sisteminin parola kasasında durur, başka hiçbir şey için
  kullanılmaz ve satırı kapatınca silinir.

Anahtardan başka sana ait hiçbir şey gitmez. Her istekte olduğu gibi bu servisler bağlantının IP adresini görür.
Cevaplardan yalnızca bir planın ne kadar dolduğunu ada sonraki açılışı için hatırlar; tutarlar yalnızca bellekte kalır.

## Başka makinelerdeki ajanlar

Sen **Ayarlar → Ajanlar → Makineler**'de bir makine ya da konteyner ekleyene kadar bunların hiçbiri olmaz. Seçerken Nobi
`~/.ssh/config`'indeki adları okur, bu bilgisayardaki Docker'a da hangi konteynerlerin çalıştığını sorar.

Ondan sonra Nobi oraya senin yaptığın gibi, senin kendi `ssh`'ınla ya da `docker exec` ile bağlanır. O makine, her girişinde
ne görüyorsa onu görür. Nobi anahtarlarını ve parolalarını görmez. Nobi çalıştığı ve orada bağlı bir ajan olduğu sürece
bağlantı açık kalır.

- **Oraya giden:** sen onaylayınca küçük relay ve ajanın ayarlarındaki satırlar; sonra isteklerine verdiğin cevaplar ve ona
  yazdığın mesajlar.
- **Oradan gelen:** oradaki ajanların yaptıkları ve sordukları, bu bilgisayardakilerden ne geliyorsa o: onlara yazdıkların,
  komutlar, değiştirdikleri satırlar, turlarının nasıl bittiği. Bir makineye baktığında ajanlarının ayar dosyaları da gelir;
  Nobi onları yalnızca bellekte tutar.
- **Kaldığı yer:** bu bilgisayar; buradaki her şeyle aynı kurallara tabidir. İstekler geçmişte makinenin adıyla durur.
  Telefonu açtıysan, oraya bu bilgisayardaki bir ajan için ne gidiyorsa bunlar için de o gider.

O makinede relay (`~/.local/share/nobi/far`), ajanların ayarlarındaki satırlar ve bunların tarihli kopyaları durur. **Kaldır**,
kopyalar dışında hepsini çıkarır.

## İsteğe bağlı paket denetimi

**Ayarlar → Güvenlik**'te sen açana kadar kapalıdır. Bir ajan npm, PyPI ya da crates.io'dan paket kurmak
istediğinde Nobi bu paketleri, komutun zaten soracağı kayda (registry.npmjs.org, pypi.org ya da
crates.io) adlarıyla sorar. Orada bulunanlar, adları ve sürümleriyle, api.osv.dev'deki zararlı
paketlerin açık listesinde aranır. Her istekte olduğu gibi bu servisler bağlantının IP adresini görür;
komutun, projen ya da bilgisayarın hakkında hiçbir şey gönderilmez. Komut ya da npm, pnpm, Yarn, Bun,
pip, uv, Poetry, Pipenv veya Cargo'nun ayarları kendi kayıt sunucusunu gösteriyorsa o paketler kimseye
sorulmaz. Cevaplar on dakika bellekte tutulur, bir yere yazılmaz.

## İsteğe bağlı telefondan onay

**Ayarlar → Güvenlik**'te bir telefon bağlayana kadar kapalıdır. Bağladığında Nobi, bilgisayarda
cevaplanmayan istekleri api.telegram.org üzerinden senin açtığın bir Telegram botuna gönderir ve hangi
düğmeye bastığını oraya sorar; bunu yalnızca böyle bir istek beklerken ya da telefon bağlanırken yapar.
Mesajda isteğin metni (komut ya da dosya ve içine yazılacak olan), aracın, ajanın ve proje klasörünün adı,
risk ve gerekçeleri bulunur. Gizli görünen değerler önce çıkarılır; alışılmadık bir tanesi gözden kaçabilir.
Bir soru ya da plan, metni olmadan yalnızca haber verilir. Açarsan, sen yokken bir işin nasıl bittiği de gider: proje
klasörünün adı, sonuçtan ne kadar emin olunabileceği, testler ve dosya sayısı. Bu mesajları Telegram taşır ve saklar, kendi
gizlilik politikasına göre okuyabilir. İstek bitince ya da sen Nobi'yi kapatınca Nobi mesajı, komutu
içermeyen tek bir satırla değiştirir; bağlantı yoksa on dakika kadar yeniden dener, Nobi çökerse mesaj sen
silene kadar kalır. Botun anahtarı ve adı, sohbetinin numarası ve adın işletim sisteminin parola kasasında
tutulur; **Bağlantıyı kaldır** onları oradan siler. Bot ve sohbet, sen silene kadar Telegram'da kalır.

Orada **Telefondan çalış** da açıksa (başta kapalıdır) Nobi, bota bir şey yazıp yazmadığını api.telegram.org'a sürekli
sorar; bunun için her seferinde en çok 50 saniye açık tutulan tek bir bağlantı kullanır. Orada istediklerin sohbete
gider: açık oturumlarının proje ve ajan adları, ne durumda oldukları ve ajanlarının son sözü; bir oturumun değiştirdiği
dosyaların adları ve satır sayıları, adına bastığın fark ya da resim; limitlerinden ne kaldığı; planladıklarının ne
zaman, hangi ajanla ve hangi projede başlayacağı. Kendiliğinden gelenler, ajanların metinleriyle birlikte soruları ve
planları, bir de turlarını bitirirken sorduklarıdır. Oturumların başlıkları, kendi mesajların ve dosyaların bütünü
gönderilmez. Gizli görünen değerler her metinden önce çıkarılır. Orada yazdığın bir mesaj ya da gönderdiğin bir
resim, adadan gönderilen gibi yazdığın ajana gider; resim burada da onlar gibi durur (yukarıdaki `enclosed`). Sesli bir
mesaj ancak [yazmak yerine konuşmak](#yazmak-yerine-konuşmak) için OpenAI'ı seçtiysen yazıya dökülür: Nobi onu
Telegram'dan alır ve aynı şekilde OpenAI'a gönderir. Oradan yaptıkların geçmişte, yazdığın ya da başlattığın oturumlar
da `bounds.json`'da durur (yukarıda); Nobi bundan başka bir şey saklamaz.

## Maskotla konuşmak

Windows'ta ve macOS'ta maskotla konuşabilirsin. Mikrofon, sen balonundaki dalgaya basınca ya da menüsünden
**Konuşalım…**'ı seçince açılır, daha önce değil. Konuşma bitene kadar açık kalır ve duyduğu ses
bilgisayarından doğrudan OpenAI'ye gider; yanıtı OpenAI'nin ses modeli verir. Balon da ada da mikrofonun
açık olduğunu hep gösterir, ikisinde de konuşmayı bitiren bir düğme vardır. Sesini kapatınca mikrofonun
kendisi kapanır.

**Ayarlar → Konuşma**'da mikrofonun yanındaki **Dene**, onu altı saniyeliğine ya da sen bir daha basana kadar
açar ve seni ne kadar duyduğunu gösterir. Oradaki mikrofon listesine ilk bakışın da öyledir: sistem onların
adını yalnızca biri açıkken söyler. Bundan hiçbir şey kaydedilmez, saklanmaz, bir yere gönderilmez.

OpenAI, mikrofonunun sesini ve kısa bir metin alır: maskotun kim olduğunu, Nobi'nin hangi dili konuştuğunu,
günü ve saati, bir de hemen önce balonda yazıştıklarınızı söyler; notlarınla ya da bir dosyayla ilgili
olanlar bunun dışındadır. Bir şey istediğinde, ses söyleyebilsin diye bundan ne çıktığı da gider: sayacın
kurulduğu, ne çaldığı, şehrinin havası ya da sorarsan bir günün notları ve takvimleri. Dosyalarından,
projelerinden ya da ajanlarından hiçbir şey gitmez. Söylediğin bir parola, anahtar ya da kart numarası
OpenAI'ye söylediğin gibi ulaşır. Sesin kendisinin bilemediği, balonda sana kim yanıt veriyorsa ona,
konuşmada daha önce söylenenlerle birlikte sorulur; Nobi bunları orada, yazdıklarında olduğu gibi çıkarır;
notların ya da takvimlerin bir kez okunduysa sesin ondan sonra söyledikleri buna katılmaz.

Aramayla birlikte böyle bir bağlantının gerektirdiği de gider: bilgisayarının kendi ağlarındaki adresleri.
Ses, bilgisayarınla OpenAI'nin sunucuları arasında doğrudan taşındığı için onlar bağlantının IP adresini de
görür.

Nobi OpenAI'yi iki yoldan biriyle arar:

- **Codex ile,** OpenAI'nin kendi programı, ChatGPT ile oturum açılmış olarak. Nobi onu konuşma için
  başlatır, bitince kapatır; giriş ve çıkış yaparken, bir de **Ayarlar → Konuşma**'yı açtığında aramayı
  kimin alacağına bakmak için kısa bir an çalıştırır. Codex çalışırken kendisine gerekeni OpenAI'ye sorar
  (chatgpt.com, oturum için auth.openai.com). Oturum Codex'te kalır: Nobi ona yalnızca ChatGPT ile oturum
  açılıp açılmadığını ve hangi planda olduğunu sorar; dosyalarını da anahtarlarını da okumaz. Konuşma
  ChatGPT planından sayılır ve ChatGPT hesabının koşullarıyla veri ayarları geçerlidir.
- **Kendi OpenAI API anahtarınla** (api.openai.com ve yanıtının ses için adını verdiği sunucular), işletim
  sisteminin parola kasasında bir anahtar varsa ve böyle bir Codex yoksa. Ücret o anahtara yazılır,
  OpenAI'nin API koşulları geçerlidir ve Nobi OpenAI'den konuşmayı saklamamasını ister.

Oturum açık değilse **ChatGPT ile devam et**, tarayıcında OpenAI'nin giriş sayfasını (auth.openai.com) açar.
Girişin sonucu oradan bu bilgisayardaki Codex'e gider, Nobi'den geçmez. Oturum Codex'in kendi klasöründe (ev
klasöründe `.codex`), onu kullanan her program için durur; sende Codex de bu klasör de yoksa ya da orada bir
anahtarla oturum açıksa Nobi'nin klasöründe. Ondan sonra, daha kimseyi seçmediysen, maskota yazdıklarını da
Codex yanıtlar.

Bu bilgisayarda Codex yoksa ya da olan başlamıyorsa aynı düğme önce OpenAI'nin kendi Codex'ini npm'in
kaydından (registry.npmjs.org) bir kez indirir, sonraki bir Nobi daha yenisini bilirse bir kez daha; ne
kadar olduğu düğmede yazar. Kayıt, her indirmede olduğu gibi, bağlantının IP adresini alır; soranın Nobi
olduğunu ve hangi sistem için sorduğunu da öğrenir. Program Nobi'nin klasöründe durur. **Ayarlar →
Konuşma**'daki *Sohbet* kartında **Çıkış yap**, Nobi'nin klasöründe duran oturumu siler; Codex hâlâ
yerindeyse ve OpenAI'ye ulaşılabiliyorsa oturumu orada da kapattırır. **Sil**, programı da bu oturumu da
bilgisayarından kaldırır.

Nobi ses kaydı yapmaz. Konuşulanlar, balon kapanalı beş dakika olana kadar balonda durur ve hiçbir yerde
saklanmaz. Codex çalışırken kendine bir günlük tutar, eski sürümleri konuşulanları da ona yazar. Nobi bu
günlüğü kendi klasöründe, yalnızca senin açabildiğin bir yerde tutturur ve Codex kapanır kapanmaz siler;
Nobi çökerse bir sonraki açılışında. Nobi'nin kendi günlüğünde bir konuşma için tek satır bulunur: hangi
yoldan gittiği, kaç saniye sürdüğü ve neden bittiği; OpenAI ya da Codex reddettiyse onların iletisi de.

Konuşma sen kapatınca biter: aynı düğmeyle, Escape ile ya da vedalaşarak. Bir dakika, ya da onun yerine
belirlediğin süre, kimse konuşmazsa, ekran kilitlenirse, bilgisayar uyursa, bağlantı koparsa ve bir saat
dolunca kendiliğinden de biter.

## Yazmak yerine konuşmak

Windows'ta ve macOS'ta, Nobi'nin yazı kutularındaki (maskotun satırı, bir ajana mesaj, ajan başlatan kutu,
bir not) mikrofon düğmesi ve ona atayabileceğin kısayol, söylediklerini o kutuya yazar. Kutudan bununla
hiçbir şey gönderilmez. Kimin dinleyeceğini **Ayarlar → Konuşma**'da sen seçersin:

- **İşletim sisteminin kendi diktesi,** baştan. Nobi onu başlatır, ondan hiçbir şey duymaz.
- **OpenAI,** onu seçersen ve **Ayarlar → Yapay zekâ**'da bir OpenAI API anahtarı kaydettiysen. O zaman
  mikrofon, sen basınca maskotun balonunda açılır; balon açık olduğunu hep gösterir. Bir daha basınca, basılı
  tuttuğun tuşu bırakınca ya da Escape'e basınca, bir de 90 saniye dolunca kapanır. Kaydedilen ses
  bilgisayarından OpenAI'ye (api.openai.com) anahtarınla, tek istekte gider; yanında onu yazıya dökecek
  modelin adı, eski bir modelde de Nobi'nin konuştuğu dil vardır. Sözler kutuya geri gelir. Ücret o anahtara
  yazılır, OpenAI'nin API koşulları geçerlidir.

Nobi ne kaydı ne de sözleri saklar. Günlüğünde bunun için tek satır bulunur: kimin dinlediği, kaç saniye
sürdüğü ve bir şey ters gittiyse ne olduğunu söyleyen bir sözcük.

## Görüşmedeyken

Görüşmedeyken susabilmek için Nobi sisteme, bir uygulamanın mikrofonu kullanıp kullanmadığını sorar: ses
çıkarmadan ya da açılmadan hemen önce ve ada ekrandayken dakikada bir. Sistem o programların adını söyler
(Linux'ta kullanılan mikrofonları). Nobi bunları, görüşmeyi hep dinleyen bir programdan ayırmak için
yalnızca bellekte tutar; bunun için mikrofonu açmaz, hiçbir şey duymaz. **Ayarlar → Bildirimler**'de
**Görüşmede**'yi kapatırsan sormaz.

## Adadaki isteğe bağlı kartlar

**Hava** sen bir yer seçene kadar kapalıdır. Seçince Open-Meteo (api.open-meteo.com) o yerin koordinatlarını
ve bağlantının IP adresini alır: ekranında havayı gösteren bir şey varken en çok yarım saatte bir, bir
maskot göründüğü sürece de, şemsiyesini ne zaman açacağını bilsin diye saatte bir. Büyütülmüş karta
eklediğin başka yerler için de, o kart açıkken, aynısı geçerlidir. Orada *Hava ve polen* satırında
**Göster**'e basarsan aynı koordinatları air-quality-api.open-meteo.com alır; en çok altı saatte bir ve
yalnızca kart açıkken. Listede olmayan bir yeri ararsan yazdığın adı ve Nobi'nin konuştuğu dili
geocoding-api.open-meteo.com alır; bunlar sen **Ara**'ya ya da Enter'a basınca gider, daha önce değil. Daha
yer seçmediysen Nobi bilgisayarının saatinin uyduğu şehri önerir ve onu ancak üstüne basınca arar. Dışarı
çıktığın saatler bilgisayarında kalır; nerede olduğun ve ajanlarının ne yaptığı hiç gönderilmez. Kart
kaldırılmışsa hiçbir şey sorulmaz. Open-Meteo, kayıtlarında koordinatların ve IP adresinin bulunabildiğini,
bunların 90 gün sonra silindiğini ve Nobi'nin kullandığı ücretsiz hizmetin ticari olmayan kullanım için
olduğunu söylüyor ([koşulları](https://open-meteo.com/en/terms)).

**Öteki takvimlerin** sen bir tane ekleyene kadar kapalıdır (**Ayarlar → Kartlar → Gün**). Bir takvimin
okunduğu adres parola değerindedir: işletim sisteminin parola kasasında durur, Nobi'nin hiçbir penceresi onu
geri alamaz. Nobi takvimi o adresten, yalnızca şifreli bağlantıyla okur: açılışta, yaklaşık yarım saatte
bir, bilgisayarın uykudan uyanınca ve Gün kartını açtığında. İstekten başka bir şey göndermez; istek
Nobi'nin adını ve elindeki kopyanın hangisi olduğunu söyler, takvimi sunan da bağlantının IP adresini görür.
**Katıl** toplantının adresini, *Adres nerede?* de servisin yardım sayfasını yalnızca sen basınca
tarayıcında açar. GNOME'da masaüstünün kendi takvimlerini de ekleyebilirsin; Nobi onları bilgisayarındaki
masaüstü hizmetinden ister. Resmî tatiller uygulamanın içindeki bir tablodan gelir.

**Medya ve Sistem** internete hiç sormaz. Medya kartı neyin, hangi oynatıcıda çaldığını işletim sisteminden
cihazda okur; göndermez ve saklamaz. Mac'te bunu sisteme Nobi ile gelen küçük bir yardımcı sorar: Nobi onu
kendi klasörüne (`mediaremote`) koyar, bir anlığına çalışır, yanıtı yazar ve biter; bu macOS'un ona yanıt
verip vermediği `mediaremote.json`'da durur. Yer imiyle eklediğin şarkı ajandanda sıradan bir nottur. Sistem
kartı işlemcinin, belleğin ve ekran kartının ne kadar dolu olduğunu, bunun çoğunu hangi programların ve hangi
ajanlarının kullandığını, disklerinde kalan yeri, pili, ağının adını ve ağdan ne kadar veri geçtiğini cihazda
okur. Bunu yalnızca kart ekrandayken ya da maskota bilgisayarını sorduğunda yapar; 40 saniye sonra programları
unutur, hangilerinin çalıştığını hiçbir yere yazmaz. Maskotla konuşurken bu yanıtlar balonunda yazar,
OpenAI'deki sese söylenmez. Nobi kendiliğinden yalnızca üç dakikada bir pile ve diskinde kalan yere bakar,
biri azalınca sana bir kez söylemek için. İnternet olup olmadığını sistemden öğrenir, dışarıda kimseye sormaz.
Altındaki düğmeler (ses, mikrofonlar, parlaklık, koyu ya da açık görünüm, kilit, ekran görüntüsü, uyanık
tutma) kartta da maskotun balonunda da bilgisayarının kendi düğmeleridir. Nobi bunlar için hiçbir şey dinlemez
ve kaydetmez, ekranın resmini de kendisi çekmez: ekran görüntüsünü sisteminin kendi programı alır.

## Video izlemek

Nobi'nin kendi penceresinde bir YouTube, Vimeo ya da Twitch bağlantısı açana kadar bunların hiçbiri olmaz.
Açınca sitenin kendi oynatıcısı, onu gösteren bir sayfayı açmışsın gibi, doğrudan siteden yüklenir:

- **YouTube:** `www.youtube.com` ve `www.youtube-nocookie.com`. Oynatıcının kendisi resimleri, videoyu ve
  reklamları Google'ın i.ytimg.com ve googlevideo.com gibi başka sunucularından alır.
- **Vimeo:** izleme yapmaması istenerek (`dnt`) player.vimeo.com ve videolarını tuttuğu sunucular.
- **Twitch:** player.twitch.tv ve yayınlarını tuttuğu sunucular.

Site bağlantının IP adresini, hangi video ya da kanal olduğunu, nereden başladığını ve oynatıcısını gösteren
uygulamanın adı olarak `https://io.github.tahap0l.nobi/` adresini görür; YouTube ayrıca Nobi'nin konuştuğu
dili. Önceden kalmış bir çerez almaz, bıraktıkları da pencere kapanınca silinir. Nobi ajanların,
bilgisayarın ya da ayarların hakkında hiçbir şey göndermez, ne izlediğinin listesini tutmaz; yalnızca
pencerenin yeri ve boyu bilgisayarında kalır (`cinema.json`). Sitenin aldıklarıyla ne yaptığı kendi
koşullarında ve politikasında yazar: [YouTube koşulları](https://www.youtube.com/t/terms), [Google gizlilik
politikası](https://policies.google.com/privacy), [Vimeo](https://vimeo.com/privacy),
[Twitch](https://www.twitch.tv/p/legal/privacy-notice/).

## Ada asistanı

Asistanda bir yapay zekâ uygulaması seçip gönderdiğinde Nobi o servise kendisi bir şey göndermez:
uygulamayı ya da tarayıcını açar ve mesajı panoya kopyalar. Mesajın oradan nereye gittiği seçtiğin
yere bağlıdır:

- **Web'de ChatGPT, Claude, Perplexity, Copilot ya da Grok:** Mesaj sayfanın adresinin içinde gider.
  Tarayıcın sayfayı açtığı anda mesaj o servise ulaşır ve tarayıcı geçmişine de yazılır. Servis
  mesajı hemen cevaplayabilir: Perplexity aramayı hemen yapar, sohbet servisleri de kendilerine
  verilen mesajı gönderebilir.
- **ChatGPT ve Perplexity masaüstü uygulamaları:** Mesaj uygulamayı açan bağlantının içinde gider;
  uygulama mesajı açılır açılmaz gönderebilir.
- **Claude masaüstü uygulaması:** Mesaj uygulamanın yazı kutusuna gelir; göndermeye sen karar
  verirsin.
- **Gemini, DeepSeek, Mistral ve Copilot uygulaması:** Sayfa ya da uygulama mesajsız açılır; mesajı
  panodan sen yapıştırır ve gönderirsin. Bir adrese sığmayacak kadar uzun bir mesaj için de, Nobi'nin
  içinde parola, anahtar ya da kart numarası tanıdığı bir mesaj için de böyledir.

**Burada sor**'u, **Ayarlar → Yapay zekâ**'da seçtiğin yapay zekâ yanıtlar. Kutusuna yazmak yerine
konuştuğunda kimin dinlediği [yukarıda](#yazmak-yerine-konuşmak) yazar.

## Güncellemeler

**Ayarlar → Hakkında**'da **Güncellemeleri denetle**'ye bastığında Nobi son sürümünü GitHub'ın API'sine
(api.github.com), o cevap vermezse github.com'daki son sürüm sayfasına sorar. Aynı yerdeki ve karşılama
sihirbazının sonundaki **Yeni sürüm çıkınca haber ver** bunu günde bir kez yapar; sen açana kadar kapalıdır.
Her istekte olduğu gibi GitHub bağlantının IP adresini görür; bilgisayarın, kurulumun ya da ajanların
hakkında hiçbir şey, kullandığın sürüm bile gönderilmez.

**Şimdi güncelle** (adada **Güncelle**) demeden hiçbir şey indirilmez. Dediğinde Nobi o sürümün dosya
listesini ve sistemine uygun dosyayı da oradan alır, imzasını doğrular ve kurar. En son ne zaman sorduğu ve
hangi sürümü öğrendiği bilgisayarındaki `update.json` dosyasında kalır.

## Kurulum dosyası

Kurulum dosyasının kendisi bilgi toplamaz ve göndermez. Windows'ta Nobi'nin pencerelerini çizen WebView2
yoksa Microsoft'un onun için hazırladığı kurulum dosyasını (go.microsoft.com) indirir, kalanını da o
Microsoft'tan alır. Her indirmede olduğu gibi Microsoft IP adresini görür.

## Seçimlerin

Nobi'yi yapay zekâya hiç sormadan kullanabilir, soruları kendi bilgisayarındaki bir modele yanıtlatabilir ya
da hesabınla veya kendi anahtarınla başkasını seçebilirsin. **Ayarlar → Yapay zekâ**'da ChatGPT'den çıkış
yapabilir, kayıtlı bir anahtarı kaldırabilirsin. Paket denetimini kapatabilir, telefonunun bağlantısını
**Ayarlar → Güvenlik**'ten, bir takvimi ya da hava kartını **Ayarlar → Kartlar**'dan kaldırabilirsin. Yerel
geçmişini, silinen dosyalardan saklananları ve ayarlarını uygulama içinden yönetirsin.

## Bu web sitesi

Web sitesi (<https://tahap0l.github.io/nobi/>) GitHub Pages'te yayınlanır: sayfaları GitHub sunar
ve ziyaretlerin kaydını (IP adresi dahil) GitHub'ın gizlilik bildirimine göre tutar. Sitede çerez,
analiz ya da reklam yok. Seçtiğin dili, maskotu ve gündüz ya da gece görünümünü yalnızca
tarayıcında hatırlar. Canlı demo tamamen tarayıcında çalışır ve hiçbir yere bir şey göndermez.

## Değişiklikler ve iletişim

Nobi'nin veri uygulamaları değişirse bu politika güncellenebilir. Soru veya gizlilik talebi için
<https://github.com/tahap0l/nobi/issues> adresinden issue açabilirsin.
