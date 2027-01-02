# Changelog

All notable changes to Nobi are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [4.9.2] - 2027-01-02

### Fixed

- On Windows a turn with some hundreds of new files was too much to look at, and its page had neither its files nor **Commit**: the
  virus scanner looks at each file that Git writes for Nobi, one after the other. They now go into one, which for two thousand small
  files takes half a second instead of twenty and more. What 4.9.1 had done about it was not enough.
- The first turn of an agent that was started with its prompt just after Nobi itself could stay without its files and without
  **Commit**.
- After a commit on a new branch a session's page named the one before.
- The mascot on the page Voice wears what it has on its body, too.

## [4.9.1] - 2027-01-02

From a finished turn to a merged pull request on the island, agents that start later or every weekday, pictures both ways, the
search in old sessions, work from your phone, agents on your servers and in containers, and a page Voice that is worth its name.

### Added

- **From a finished turn to a merged pull request, without leaving the island.** In a git repository a session's page now shows
  how far its work has come: **Commit · PR · Checks · Tidy up**. What is done has its mark, what comes next is the button, each
  opens in its place, and nothing of it happens without your press.
  - **Commit.** The files this session has changed are ticked, yours and everybody else's aren't, and one that holds a key is
    named and left out. A new branch is proposed on `main`, and a message from what you asked for; whoever answers your questions
    can write it, from the files' names and numbers of lines, or from the changes if you tick that. What is committed is what
    stands there, not what was written since, and what you have staged stays staged.
  - **PR.** One press pushes the branch, another opens the pull request with the title and text that stand there, as a draft if
    you like, through your own `gh`. Without it, and on GitLab, Bitbucket, Gitea or Codeberg, the right page opens in the browser.
    Nothing is forced, and nothing is pushed to the branch everybody works on.
  - **Checks.** The island says once how they came out. One that failed leads to its page, or as a message into the box for the
    agent, for you to send.
  - **Tidy up.** Once it is merged the worktree goes as ever, its branch with it, and the project's folder is back on `main`.
  - **Your hooks run as if you had typed `git commit`,** as long as they are what they were when the agent came. Where one may
    have been changed or taken away, or the address a push goes to is another one, nothing runs: the command is yours for the
    terminal, or the agent's as a message. `SECURITY.md` has the whole of it.
- **An agent can start later.** The clock beside **Start** has it begin at a time (*3 am*, *tomorrow 9:30*, *in 2 hours*), when
  the limit resets, or when another session is done. Or write it to the mascot, `codex: fix the login test, at 3 am`, `… when my
  limit resets`, `… when shop-web is done`, in any of the seventeen languages. What waits stands in a quiet line on the island
  and in **Settings → Agents → Scheduled**, to be changed, started now or deleted. At its time it opens in your terminal as if
  you had just pressed Enter. If the computer slept or Nobi was closed, it starts within the hour or asks you.
- **And again and again.** *Every weekday at 9: look at last night's CI and tell me what broke*: a name, a time, a session and, if
  you like, a worktree of its own for each run, and how the last one went in one sentence with its seal. One that still works
  isn't started twice, and three failures in a row pause it. Four things to begin with are there for you to change. What it asks
  in the night waits for you, and the mascot's word in the morning says whose question it is.
- **A message can wait until the turn is over:** the clock beside the arrow on a session's page, *then run the tests*.
- **Pictures go along to an agent that runs.** The box on a session's page has a **+** now: a picture of your screen, whole or the
  part you drag a frame round, or a file; pasted and dropped ones lie in it, too. One colour of pen and **Undo** draw on a picture
  before it goes, and it needs no word beside it. Claude Code in tmux or kitty gets the picture itself, every other way the file.
  What the mascot's bubble shows (*Look at my screen*, what the mascot was set down on, a picture you gave it) goes to a session
  with *Send to shop-web*.
- **The pictures an agent made stand on its page,** charts, logos and screenshots, the replaced ones half before and half after;
  large with a slider between the two and the way to the folder. A finished row in the list has the last one at its end.
- **Where did we solve that?** Ask the mascot, *where did we fix the login test?*, or search in **Settings → History → Past
  sessions**: Nobi looks through the sessions that Claude Code, Codex, Gemini CLI and Qwen Code keep on your computer and shows up
  to five, the best first: what you had asked for, two lines of the place with your words marked, and the files that were changed.
  **Open again** takes a session of Claude Code or Codex up in your terminal (or brings its window forward if it still runs), and
  **Ask with this** lays the place beside your next question. In all seventeen languages. Off until you switch it on; read only
  while you wait, with no index, and nothing of it leaves your computer.
- **Work from your phone** (**Settings → Safety**, on the card *Approvals on your phone*, off at first). The Telegram bot that
  brings your requests now takes what you write, too. `/sessions` says who is working, waiting or done; press one to read its
  agent's last words, and what you write then goes to it. So does a reply to any message about a session, and a picture. `/new`
  starts an agent in one of your projects, after a **Start** that works once and for two minutes. `/stop` stops a session or all
  of them, `/changes` lists the files one has changed and sends the diff you press, `/limits` and `/later` say what is left of your
  limits and what starts later, and `/close` switches all of it off. The commands have Turkish names as well, and stand in the
  bot's menu in Nobi's language.
  - **Questions and plans can be answered there.** An agent's question comes with its choices as buttons, or you reply in your own
    words, also when it asks as its turn ends. A plan goes back with what should be different, or is approved if all it asks for is
    LOW or MEDIUM and can be read for sure.
  - **Voice messages** to the bot are written down by OpenAI, if you chose it for your dictation. You read the words first and
    press **Send**.
  - What you did from the phone shows on the island for a moment, and stands in the session's timeline and in the history as *From
    the phone*.
- **Agents on other machines show on the island.** **Settings → Agents → Machines** lists the names in your `~/.ssh/config` and the
  containers that run on this computer. Pick one, connect an agent there after the same reviewed diff as here, and what it does,
  asks and finishes stands on the island like everything else, with the machine's name in a frame of its own: on the row, the
  card, the page, in the history, on the phone, and on the button itself, *Allow · prod*.
  - **The way there is your own `ssh`,** with your keys, agent, jump hosts and known hosts. Nobi sees no password and opens no port,
    here or there. What only ssh can ask you, it asks in a terminal: **Open in a terminal**.
  - **Linux there, on x86-64 or ARM64, and nothing to install:** the small static relay comes with Nobi and goes there with your
    press. A newer Nobi offers the newer one, and **Remove** takes all of it out again.
  - **You can write to an agent there while it works, and stop it.** What needs this computer's files or windows is not on its page.
  - **Containers and dev containers** work the same way, through `docker exec`. Their images stay as they are.
  - When the line breaks, or Nobi is closed, the agent there goes on as it would without Nobi.
- **Nine more agents, thirty-three in all:** Oh My Pi, DeepSeek Harness, Hermes, Cline, MiniMax Code, Deep Agents Code, Crush,
  Junie and Trae. Their sessions show on the island, your rules refuse what they refuse elsewhere, and what you write to one
  reaches it. What Oh My Pi, DeepSeek Harness and Deep Agents Code ask can be answered on the island. The first six were tried
  with the real program; Crush, Junie and Trae are connected by their makers' documents (**Settings → Agents → Who can do what**).
- **Antigravity and Amp take a word now:** they can be refused a call, sent a message and stopped, by their makers' documents.
  Kimi Code reads what you write while it works, not only as its turn ends. Renew the connection to Amp for it.
- **Limits and balances** (**Settings → Agents**, each off at first). Kimi Code and Grok Build CLI say how much of their plan is
  used, by day, week or month; OpenRouter what its key may still spend; DeepSeek and Kimi's API what is left on the account. They
  stand where Claude Code's limits do, with the same word at 80 % and 95 %. What one doesn't say isn't shown.
- **The page Voice lives.** At its head the mascot stands with the wave of the talk and one large **Talk**: while you talk it shows
  who speaks, how loud you both are, and ends the talk from there too. Below it three cards, one thing each: *Talking*, *News in
  words*, *Dictation*.
  - **A talk has its microphone, its speaker and its language.** Choose the microphone and, on Windows, the speaker, or leave them
    to the system; one that is unplugged gives way to the system's until it is back. **Try** shows for six seconds how loud the
    microphone hears you, and plays two notes on the speaker. The talk can be in another language than Nobi, need not stop when
    you speak (*Stops when you speak*), and need not be written down (*What is said as text*).
  - **News in words is a card of its own.** Which news is said (a request, a question, a finished or failed session at first;
    timers and reminders, meetings and the good morning to tick), in which of your computer's voices, how fast, how loud, apart
    from the tones, and whether like the mascot or plain. **Listen** says a sentence of a kind you ticked. Without a voice for your
    language, **Add a voice** opens the page of Windows or macOS where one is added; on Linux the two packages stand there to copy.
- **Speak instead of type** (Windows, macOS). A microphone in Nobi's boxes, the mascot's line, a message to an agent, the box that
  starts one or asks an AI, a note of your day, writes what you say where the cursor stands. It is never sent by itself. Your
  system's own dictation listens at first; with an OpenAI key you can have OpenAI write it down instead, and then hold a shortcut
  while you speak (**Settings → Shortcuts**, *Dictate*, unassigned at first). The bubble shows all the while that it records, for
  90 seconds at most, and neither the recording nor the words are kept.
- **Seventeen more things to wear, two at a time.** For its head: fez, kalpak, headscarf with lace, chef's hat, graduation cap,
  flower crown, nightcap, miner's helmet, rain hat, reading glasses. For its body: scarf, bow tie, cape, backpack, pocket watch,
  headphones, knitted booties. One of each at once, in **Settings → Mascot** and in the mascot's menu. A scarf's long end trails
  when it runs, a cape flies, the watch swings on its chain, glasses slide down its nose while it reads and a wing pushes them up,
  and the miner's lamp burns at night.
- **Tell me when the download is done** works on a Mac, too, with Safari, Chrome, Firefox and the others; macOS asks you once
  whether Nobi may look into Downloads.
- The mascot and the day card know the small hours by their names: *3 de la madrugada*, *夜中の3時*, *凌晨3点*, *새벽 3시*.

### Changed

- **The app's icon is the owl in the round,** from 64 pixels up; smaller it stays the drawing.
- *How it tells you* in **Settings → Notifications** keeps tones or the mascot's voice; what is said in words moved to the page
  Voice, so that nothing stands twice. Settings you had stay as they were.
- The assistant's microphone listens the way you chose on the page Voice. macOS asks for the microphone with a sentence that names
  dictating and trying it as well.
- By the season the mascot has a scarf with its knitted hat and its beret, and a bow tie with its party hat.
- Dragon, goldfish, paper boat and hedgehog are lighter to draw.

### Fixed

- The wing that points at a request, waves or beats was cut off at the edge of the mascot's window on the desktop.
- What was typed into *Choose a test* on a session's page went into your terminal instead.
- *Every weekday at 9: stand-up*: a colon behind the hour no longer hides the time. In Polish *o 3 w nocy* is an hour again, and
  not three weeks.
- Hats show on the tortoise and the paper boat in the round, and go with a head that moves by itself. The Kangal's tail was hidden
  when it walked to the right, and a laptop was small under a long snout.
- A call of OpenCode 2 that waited on the island and that nobody answered was refused, though OpenCode 2 can ask about it in its own
  window. It asks there now.
- On Windows, Nobi's own copies of a folder, which go with the session, are no longer written through to the disk one by one. A turn
  with hundreds of new files was too much there all the same, until 4.9.2.
- Anybody can write to a Telegram bot, and enough very long messages could keep Nobi from reading the presses behind them. It now
  reads them in smaller portions.

### Security

- Nothing pressed or written on the phone allows a HIGH or CRITICAL call. While such a request of a session waits on the island,
  what you write to that session is held back, and the bot says so. A session that was ever told anything from the phone, or
  started there, asks at the computer before every call of that risk for as long as it lives, whatever mode its agent is in and
  whatever the brake is set to. Only the person who connected the phone is heard, in their own chat with the bot: no groups,
  no forwarded or edited messages, nothing older than two minutes. Ten wrong messages within a minute switch working from the
  phone off until you switch it on again at the computer. And a word from there goes only to agents that were tried and of whom it
  is known that every such call is asked about at the computer or refused, whatever their mode.
- The files in which the new agents keep their hooks, plug-ins and settings are guarded like those of the others, and starting one
  so that it asks nobody (`cline -y`, `hermes --yolo`, `mcode --permission full` …) is HIGH.
- **What a connected machine says is not believed.** Every event is made anew from a closed list. It can speak for no session but its
  own, reaches no file, window or program of this computer, and gets a share of the cards, sounds and history that it can't
  exceed. A request from there is scored by that machine's folders and held like any other; of your rules only those that ask or
  refuse hold there. `SECURITY.md` has the whole of it.
- An agent that starts the relay's own end on such a machine (`nobi-hook serve`), by which it could answer the others there, is
  CRITICAL.
- What you planned with your own press is the only thing that starts without one in that moment. Its words are fixed as you plan
  it, and nothing is ever filled in from a file, the web or an agent's answer. It has no right more than any other agent, and Nobi
  commits, pushes, merges and sends nothing of what it made.
- Whatever Nobi has git look at, it no longer runs the repository's own `gpg.program` for signatures in its history
  (`log.showSignature`), starts no housekeeping (`gc.auto`), and on git 2.54 and newer switches off hooks that stand in a
  repository's settings by the names they have there.
- On Windows a mere look at a path on a server (`\\server\share`) signs in there. Nobi no longer looks at one before anybody has
  decided on the call it stands in.
- An agent's picture never stands beside a request, lies on paper of its own, and is unpacked only once Nobi has read how large it
  is. What is shown of a past session is cleaned and masked before it is cut, and is plain text.
- The microphone is the bubble's during a talk or a dictation, and the settings window's for eight seconds after **Try**; the
  island never has it. A dictation ends after 90 seconds, with a locked screen and with a sleep. What is dictated goes to OpenAI
  only for whoever chose that and has said yes to OpenAI with a key.

## [4.9.0] - 2027-01-01

The mascots are three-dimensional now, all of them, and there are six new ones. They move more, by their own weight, and do
more for you: they bring you the result of a long run, knock on the window that waits, carry your day, and remember the Friday you
mentioned.

### Added

- **The mascots are in the round.** All thirty-six are figures now, with fur, feathers, glass and silk, lit by the lamp that stands
  over them, and they throw real shadows: a hat on a face, an arm on a belly. They turn to where they go and can be seen from every
  side.
  - Tails, ears, whiskers, feelers, pompoms and bellies swing after them by their own weight: on a walk, in a hop, in your hand.
  - Eleven movements that only a figure can make, among them a somersault, a cartwheel, a pirouette and a look over its shoulder.
  - What they wear, hold and bring along is in the round as well: eight pieces of clothing, the laptop, the book, the headphones,
    the knitting, the letter.
  - It is drawn by the graphics card. Without one the figures have fewer corners and no shadows of their own, and cost no more than
    the drawings did. **Settings → Mascot → Looks** has the drawings, as *Flat*.
- **Six new mascots,** thirty-six in all: a **hedgehog** that rolls itself up and runs as a ball, a **monk seal** that bounds along and
  balances a ball, a **honey bee** that dances the way to the flowers, a cube of **lokum** under its sugar, a **hot-air balloon**
  from Cappadocia with a burner that glows at night, and a **simit** that rolls instead of walking. Each has its own voice, nature, dance, hours,
  three small things and a number, in all 17 languages.
- **An agent that ends its turn with a question isn't called done any more.** *Shall I also update the tests?*: its row, its page,
  the folded island and the notice say that it asks and show the question, with a box for your answer right under it, and the
  mascot tilts its head until you have read it. The question is found on your computer, in the agent's last message, in any of
  the 17 languages. *Anything else?*, *Let me know if…* and the like stay what they are: a polite way to be done.
- **The mascot knocks on the window that waits.** When several terminals are open and the agent in one of them wants an answer,
  the mascot flies to that window, stands on its edge and knocks, with a sound (*Knock*, in the list with the
  others) if sounds are on. A click on it brings the window up (on a Mac the app, and in Terminal.app and iTerm2 the right tab), and after the answer it goes back to where
  it was. Once for a question, in a pause, and never over a full screen, into a call or beside your typing. Not in a Wayland session.
- **A long run comes back as a letter.** An agent has worked for ten minutes or more while you were at something else: in your
  next pause the mascot comes over with an envelope, and its seal says how sure the result is: verified, partly, not tested,
  failed, or it asks you something. A click shows the agent's own first sentence and leads to the session. Several runs that end
  one after the other are one letter. It takes the place of the word the mascot used to say then, and is switched with
  **Settings → Mascot → What it says by itself → What has ended meanwhile** (until now *What happened while you were away*).
- **Send the mascot for an agent.** `codex: fix the login test, in shop-web` or `ask claude to fix the login test in shop-web` in
  its bubble, in any of the seventeen languages: under the line stand the agent, the project and whether it gets a worktree of
  its own, and each is one press from being another. Enter starts it in your terminal, just as the island's box does; the
  mascot takes the note and runs off, and what comes of it comes back as a letter. Only agents that are on your computer and
  connected are offered, and nothing starts before you press.
- **A mascot for each project,** if you like: switched on in **Settings → Island**, the small heads of the sessions tell your
  projects apart. Each gets another one of the kind you chose yourself and keeps it, and a press on the head on a session's
  page gives its project one you pick. Off as Nobi comes.
- **Set the mascot down on what you mean.** Carry it to a window, a button or an error and hold it still for a second: it puts
  its glasses on and bends down. Let go, and its bubble shows that piece of the screen, already marked, with *What is this?* and
  *What do I do?* one press away. Nothing is sent before you press. A hand that goes on, throws it or lets go sooner carries it as
  ever. Not over the bare desktop or the island, not in a Wayland session, on a Mac only once Nobi may see the screen, and never
  for whoever wants no bubble from a click on the mascot.
- **Your day on its back.** With something on today, in your notes or your calendars, the mascot on the desktop wears a satchel that
  is as full as what is still to come, lighter with every appointment that is over, and gone when nothing is left. Ten minutes
  before an appointment with others it looks at its watch, and in the last minute it holds a small door open: a press joins the
  meeting, or shows your day where there is no link. No word and no sound, and nothing but the satchel with *Silent*, in quiet
  hours and in a call. **Settings → Mascot** has the switch.
- **An hourglass for a timer.** While a timer runs, the mascot on the desktop has an hourglass beside it whose sand is as far as
  the timer. It turns it over when a timer begins and holds it up when one rings.
- **The mascot keeps your Friday.** Mention a day of yours in passing, *I have an exam on Friday*: under its answer stands which
  day it has understood, and a cross takes it back. That morning it wishes you luck in its own voice, and when it is over it
  asks once how it went. Exams, interviews, talks, matches, trips, moves, birthdays, things to celebrate, appointments and a
  meeting that matters, in all 17 languages and without an AI; of illness, doctors, funerals, courts and breakups it keeps
  nothing. The days stand under *What it knows about you* in Settings → Mascot, and *Days you've told it about* ends it.
- **A name of its own for the mascot.** *Your name is Boncuk*, *I'll call you Pamuk*, in any of the 17 languages: it answers to
  it, introduces itself with it, and Settings → Mascot shows it. One name, whichever mascot you choose. *Forget your name*
  makes it Nobi again. No AI hears of it.
- **Tell me when.** *Tell me when port 3000 opens*, *when port 5173 is free*, *when the battery is full*, *when the download is
  done*, *when shop-web is done*, *when ffmpeg is done*: the mascot waits for that and says so once, in the bubble and in a
  notification. What it has understood stands there with a cross. It looks only while it waits, a day at most, and keeps what it
  has to say until a call, a film or the quiet hours are over. (Downloads on Windows and Linux.)
- **Good night closes the shop.** Say *good night* to the mascot in the evening and under its own stands what the day leaves, three
  lines at most: what you didn't get to (*To tomorrow*), the agent that is still at work (*Stay awake*, until it is done, and for
  that once), and what comes first tomorrow (a reminder an hour before). One press each, another takes it back. Nothing there,
  then it only says good night.
- **The one thing.** *Today: finish the offer*, *bugünün işi: teklifi bitirmek*, in any of the 17 languages: it is starred on the
  Day card and stays in sight, over the tiles of the mascot's bubble with a circle to tick, and as one short line on the folded
  island while that is out and nothing goes on. *What was I going to do today?* shows it, *my one thing is done* ticks it. A note of today that
  you star yourself does the same.
- **It gets tired with you.** Sit at the computer for long without a pause of five minutes, and the mascot yawns, sits down and goes
  slower; come back from one, and it is as fresh as you are. It says nothing about it, and nothing of it is written down.

### Changed

- **As many helpers as there are.** While subagents work, the mascot juggles one little helper for each of them, up to five; until
  now there were always three.
- **Where to search the web** is in **Settings → General** now.

### Fixed

- **macOS 11 to 13.2: the mascot's answers show in its bubble,** and Enter sends what you wrote to an agent in the island. Both
  asked the system's WebKit for something that came only with Safari 16.
- **Two displays of different scale:** a mascot that flies to a window on the other one comes down on its edge, and not beside it.
- An agenda that another program has changed is shown anew at once, whoever in Nobi was the first to read it.

## [4.8.0] - 2027-01-01

The mascot gets a mind of its own: it decides by itself what it is about, remembers what you tell it and becomes somebody over
the weeks. It is off until you switch it on.

### Added

- **A mind of its own for the mascot,** off until you switch it on in Settings → Mascot. Whoever answers your questions, a
  model on your own computer included, now and then thinks for the mascot, and it decides for itself: what it is about, whether it
  has something to say, what it wishes for today.
  - It remembers what you tell it, in your own words, with a cross beside it to have it forgotten, and lets go of what never comes up
    again. What one service heard it doesn't tell another.
  - It becomes somebody over the weeks: a favourite move, an hour at which it comes over, a little more talkative or playful or close.
  - It keeps a diary of what did happen, a page a day, to read in Settings.
  - In small talk it answers out of all that. Your name, your projects and what is on your screen never go along; nothing it
    comes up with can press a button, open anything or answer a request.
- **Every mascot is about something,** with or without an AI: it keeps you company, watches the work, looks around, plays, rests or minds
  its own business, and you can tell by where it goes, where it looks and how it holds its head. Asleep it dreams of its day.
- **The same touch or request isn't answered twice the same way.** Lifted again it enjoys the ride, called again it waves.
- **It feels that you put it on a window.**

### Security

- **On Linux,** the libraries Nobi speaks to the desktop with (notifications, one Nobi at a time) are the ones without the flaws
  that were published at the end of December (RUSTSEC-2026-0724, -0740 and -0741): another program of yours could have cut Nobi
  off from D-Bus or made it use up memory. Windows and macOS never had them.

## [4.7.0] - 2026-12-27

What an agent says it has done, and what has come of it: a card that tells the two apart. One task can go to several agents,
or on to another one, within bounds you set. And the mascots have come to life: eight new ones, all of them move twice as
much, mind what happens to them, and talk with you.

### Added

- **The mascot talks with you.** `how are you`, `I'm bored`, `tell me a joke`, `what are you doing`, `I love you`: until now
  each of these ended at the question who should answer it. Now the mascot answers by itself, at once, offline and
  without an account.
  - Every one of them has a way of its own to talk, and lines written for it: the owl is dry, the Kangal warm, the Van cat a
    little proud. It asks back, takes up the answer, plays heads or tails, and doesn't repeat itself.
  - It knows what goes on and makes nothing up: the hour, the weather, the song, what it did a moment ago, and of your agents
    what ended, what failed and who waits (`what did I miss`).
  - Somebody who is sad gets no joke and no advice; somebody in danger gets one plain text and a way to a helpline.
  - What is said to it stays on your computer: it isn't written down, and goes along with no question to an AI.
- **Eight new mascots,** thirty in all: a glass of tea on its saucer, a stag, a paper boat, a stork, a goldfish in its bowl,
  a tortoise, a squirrel and a phoenix. Each is made of something else and moves by it: the tea stays behind when the
  glass sets off and lies level when it leans, the boat folds where the others squash, the fish swims to the glass when
  something is worth a look, and all of the tortoise is inside when it takes fright.
- **They mind what happens to them.** A mascot looks at something at every moment, and its interest wanes: the mouse that
  comes near, a card, its own feet. It is fresh or tired by the hour, each in its own way, pleased by a stroke, giggly
  at a tickle, shaken after a throw and itself again some minutes later; and its body, its voice and its words are of
  one mind about it. It never holds anything against you, and it doesn't pine.
- **Two or three words beside it, without a bubble,** when you stroke it, lift it or throw it, when you come back, and when a
  long run is over. **How talkative** in Settings → Mascot has four steps, from *Silent* to *Chatty*; `talk less` turns it down.
- **Whoever answers your questions answers as the mascot you chose.** In the choice of words only: the answer is as exact as
  it was.
- **In Settings a mascot says who it is, and answers you,** before you choose it; and once more in its bubble, the first
  time that one opens. Over the empty island and the empty bubble each has words of its own.
- **“While you were away” says what came of it:** *Verified · 14 passed · 3 files*, where only *Done* stood.
- **What came of a turn, on the session's page.** Under the agent's answer stands how sure anybody can be of it: verified,
  partly verified, failed, not tested, out of date, or only the agent's word.
  - The files are those that really are others now, whatever wrote them: an edit, a patch, a script. Nobi has git look at
    the folder as the turn begins and as it ends, beside the repository; no index, branch or file in it is touched.
  - Each file goes back to what it was before the turn with a press, and comes again with another; so does one part of a
    file's change by itself. Never over anything that was written since.
  - **Your own check.** Choose the command that tests the project once (`npm test`, `cargo test`, …) and run it with a
    press. A result holds for the content it ran on: when a file is changed it is out of date, and when the change is
    taken back it holds again. The agent's own test run stands beside it and never counts as yours.
  - Two work trees of a project that couldn't be merged are told of, with the files, before anybody tries.
- **Hand a task over to another agent.** What was asked, what it changed, which tests ran and what failed goes to the
  one you choose, as text you see first, into the same folder or a work tree of its own.
- **One task for several agents.** Each works in a work tree of its own, from the same commit; side by side stand the
  tests, the files, the lines, the new packages, the time and, where the agent says so, the cost. What an agent doesn't
  say is left open and never taken for nothing. The one you like comes into your project with a press, and out again
  with another: no commit, no push, no merge.
- **Notes on a project**, a page of your own for each: how it is built, what was decided, what not to touch. They go
  along with a message only when you say so, exactly as they stand there. What looks like a key is masked before it is
  written down. Saved to a file, deleted or switched off in Settings.
- **Bounds for a task.** Folders it keeps to, files it leaves alone, a question before the network or before a command,
  and a time. Whatever crosses one is asked about, whoever would have let it through; what a script changed outside of
  them stands on the card of the result. They only ever add a question: a rule that denies still denies, and HIGH and
  CRITICAL take what they always took. Amp can't be stopped before a call, so of Amp the island says when
  it goes past one.
- **“That's not what I meant.”** Under what the mascot has done by itself with a line it read wrongly: it takes that back,
  shows how else the line can be meant, and does that instead. The line is noted on your computer, without
  addresses, phone numbers and keys, for whoever wants to teach it; in Settings you save the list to a file or delete it.
  It is never sent anywhere.
- **What you use Nobi for:** minimal, personal or developer. The setup asks, and General has it. It sets what you see of
  Nobi, and Settings begin with the pages that belong to it; the others are one press away. Nothing that guards you
  changes with it, and whoever chooses nothing keeps everything as it was.
- **Who can do what:** a table of all the agents on the page Agents, with what Nobi can do for each and the version it was
  tried with.
- **Files with settings come along into a work tree for this once, or always in this project.** Until now a press meant always.
- **What goes along with a question stands beside it**: how many of your notes and events the service gets with it.
- **The mascot takes a note or a timer off when you say so.** `cancel tomorrow's 3 o'clock meeting`, `yarın 3'teki
  toplantıyı iptal et`, `5 dk sayacı iptal et`, `stop the tea timer`: it looks in your notes and your timers and shows
  what fits the day, the hour, the length and the words, each with a button of its own. Nothing is deleted or stopped
  before that is pressed, and **Undo** brings it back. Where several fit it asks which one, and where nothing does it
  says so. `cancel the meeting tomorrow at 3` may as well be a reminder to call it off: it is one until such a meeting
  stands in your notes. What a calendar kept elsewhere has is not touched.
- **A reminder as early as you say:** `remind me 10 minutes before the meeting at 3`, `3'teki toplantıdan 10 dk önce
  hatırlat`. Until now only the Day card could set that.
- **Quiet for as long as you say:** `don't disturb me for 10 minutes`, `1 saat sessiz ol`, a day at most. It was
  always an hour.
- **The mascots have more of a life of their own.** Between two tricks each of them does small things every few
  seconds: it looks round, shifts its weight, scratches, yawns, hops, and three things that only its kind does (a cat
  washes its face, a robot runs a self-test, a ghost says boo). Never the same thing twice in a row, its own things
  first, and by the hour: late at night it yawns rather than hops and takes its time.
- **On the desktop it sets out more often and in more ways**: at a walk, at a run, in hops, on tiptoe, or down under
  its window's edge for a look about. Its feet go as fast as its window, softly off and softly to a stop; it leans
  back before the first step and on past the last, its tail comes after, and it has a shadow where it stands.
- **It naps instead of sleeping for good.** After its two calm minutes it still falls asleep and draws nothing; a few
  minutes later it looks whether somebody is there (the mouse has moved, nobody types, no quiet hour, call or film),
  and if so it yawns, stretches and is up for under a minute. After a long spell of the agents' work it stretches, and
  an ear turns to a mouse that begins to move beside it.

### Changed

- At *Normal* a trick comes after 30 seconds of rest at least (45 before), at *Lively* after 12 (16). *Calm*, *Only
  when needed*, less movement, typing, a quiet hour and a call keep it as still as they did.
- **What you asked one AI service stays with it.** Changed to another one, the conversation begins anew; a button says so
  and takes the earlier questions along when you want that.

### Fixed

- **Settings say “All is well” only once somebody looked.** The whole way from an agent to the island is tried as the
  first page opens, and a check that failed is heard there and in the side menu, wherever it was run. Several agents
  tried at the same moment no longer spoil each other's check, which called a connection broken that works.
- **No agent is offered that isn't there.** On a computer without one the launcher said “Start Claude Code”. Now it says
  that none was found, opens the maker's page on how Claude Code, Codex or Gemini CLI is installed, and looks again, in
  the user's own shell as well. The setup has the same button where there was nothing yet to connect.
- **Linux: the dialog that chooses a file or a folder fits on the screen.** It came 822 points high whatever there was
  room for, so on 1366x768 its buttons were below the edge. It no longer leaves a thread of its own behind either, and
  isn't covered by the island.
- **The settings window fits on small screens, and on large ones seen from close** (1366x768 at 125 %, 1280x720 at
  150 %), and comes back into sight when the display it was on has been unplugged.
- **What Codex edits is seen.** It hands its edits over as patches, and none of them showed: no changed files, nothing to
  look at first, no notice when two agents write to the same file. Each file of a patch now counts as an edit, in the
  risk of a request as well, and what a patch deletes can be restored.
- **What there is to look at first in a session no longer goes away after a dozen files.** A deleted test or a key in the
  code was told of only as long as its file was among the last twelve.
- **A shortcut that another program has isn't named in the news any more**, and the side menu marks Shortcuts as long as
  there is one.
- **Ubuntu, Debian: `sudo apt remove nobi` takes your hooks out with the package**, as the uninstaller on Windows does.
- **A time that is taken back for another one counts as the other.** `5 dk sonra değil 10 dk sonra hatırlat` set a
  timer of five minutes called “değil 10 dk sonra”, and `not in 5 minutes, in 10 minutes remind me` one of fifteen.
  It is ten minutes now, `yarın değil öbür gün toplantı` is on the day after tomorrow and `saat 3 değil 4'te ara` at
  four. “X değil Y”, “not X but Y”, “nicht X, sondern Y”, “no X sino Y”, “X, no, Y” and their like; where a time is
  taken back and no other is named, nothing is set.
- **What is over sets nothing.** `5 dk önce`, `1 saat önce hatırlat` and `vor 5 Minuten` started a timer called “önce”
  or “vor”. They are questions now, like `the meeting was at 3 yesterday`.
- **A time that there is none of is asked for again.** `Yarın saat 10:75 toplantı` and `yarın 25:00 toplantı` became a
  note for tomorrow with the time left in its text. The bubble says that there is no such time, or no such day (31
  February), and Enter leaves the line as it was typed, with those words marked to be typed anew.
- **Taking something off is no reminder to do so.** `Yarın saat 3'teki toplantıyı iptal et` made a new reminder for
  three o'clock, and `5 dk sayacı iptal et` offered a timer called “sayacı iptal et”.
- **Work on a file, a page or a program goes to whoever answers you.** `README dosyasına kurulum adımları ekle`, `Bu
  HTML sayfasına bir buton ekle` and `add installation steps to the README` were noted down. `alışveriş listesine süt
  ekle` still is a note, and `README'yi yarın 9'da gözden geçirmeyi hatırlat` a reminder.
- **Not to be disturbed is no timer.** `10 dakika sonra beni rahatsız etme` set a timer called “beni rahatsız etme”,
  and `don't call me in 10 minutes` one called “don't call me”. The first is quiet for ten minutes now; the second is
  said to whoever reads it, and nothing is set.
- **`5'e 10 kala ara` is at ten to five.** It was a note for five o'clock called “10 kala ara”.
- “Eine halbe Stunde” and “una mezz'ora” are half an hour, “yarın sabahki”, “pazartesi günkü” and “4 Ocak'taki” the
  day and the time they name.
- The eagle's middle crest feather no longer flips from side to side after it has turned its head.
- On the desktop the tails of the fox, the Van cat and the dragon are no longer cut off at the edge of the mascot's
  window when they wag.
- Called to another place on foot, the mascot takes steps on the way.
- **Linux: the mascot knows at once that it is carried.** Some window managers (Openbox) say where they have taken a
  window only once it is let go of, and until then it sat there as if nothing were happening.
- **The mascot's bubble fades as it closes.** It vanished at once, and could show for a moment what it had said last when
  it opened again. On Linux its window is no longer higher than the bubble in it.

## [4.6.8] - 2026-12-26

4.6.7 was tried on Windows, Ubuntu and macOS once it was out. This is what came to light there, mended.

### Fixed

- **Windows: a file that is dragged off the shelf no longer keeps everything waiting.** The open island stood in the
  way until the file was let go of, and a request that came meanwhile showed only then. `Esc` calls such a drag off
  whichever program has the keyboard; it could be ignored, and the file landed where the mouse was.
- **Ubuntu in a virtual machine: the open island folds once the mouse has left it, and so does a menu go.** After an
  update of Ubuntu nobody says any more that such a mouse has left, and both stayed.
- **macOS: a program on the shelf goes by its name.** It was called “Calculator.a…”, with its ending broken in two.

## [4.6.7] - 2026-12-26

4.6.6 was tried on Windows, Ubuntu and macOS once it was out. This is what came to light there, mended.

### Fixed

- **Ubuntu and macOS: the first click on the island after its menu does what a click does.** It was lost, and only the
  second one opened the island. On macOS the same is true after a file was dragged off the shelf.
- **The folded island stays for as long as its menu is open.** Called back from the edge, it was gone again after three
  seconds and left the menu hanging there.

## [4.6.6] - 2026-12-26

4.6.5 was tried from end to end on Windows, Ubuntu and macOS. This is what came to light there, mended.

### Fixed

- **A display that takes another scale leaves the island and the mascot whole:** a monitor is plugged in or out, a laptop
  wakes up at another one, or you change it in the system's settings. The island was cut in half and heard of no click,
  and the mascot stood there too small, too large or off the screen. Windows and Linux.
- **Ubuntu and GNOME: the island you call back from the edge takes your click at once.** It often heard of none until
  the clock had gone on by a minute.
- **Ubuntu and GNOME: the menu of a right click goes once the pointer has left it.** Neither `Esc` nor a click somewhere
  else reached it, and it stayed until something in it was chosen.
- **The mascot stands still while its menu is open.** It could stroll away from under it.
- **macOS: showing the desktop leaves the island and the mascot where they are.** They went aside with the windows, and
  a request that came then was seen by nobody.
- **macOS: the dialog to choose a folder or a file is a window of its own.** It hung on the island, in the middle of a
  grey field.
- **Windows: that dialog opens where all of it can be seen,** and no longer half under the island.
- **Windows and macOS: the title bar of the settings is as dark or as light as the page,** also when you have set that
  for Nobi alone.
- **“+ 1 changed file” is said of a file that has changed.** The launcher counted the folder its own worktrees are in.
- **Windows: the folder of a worktree goes with it.** It stayed behind, empty, when a program still stood in it.
- **Ubuntu: closing the password window of an update puts the update off.** It was called one that had failed.
- **Ubuntu: the menu in the top bar has its words from the start.** It could come up without any, right after signing in.
- **Lists that fit have no scroll bar:** your sessions with a script's lines below them, and the reasons to deny. And the
  z's of a sleeping mascot keep out of one another's way.

## [4.6.5] - 2026-12-25

Put agents to work from the island, see at a glance what they did and what they left running, and have your own
scripts ask you there, too.

### New

- **Start an agent from the island.** Press `Ctrl+Alt+Shift+Space`, write what it is to do, press Enter: your terminal
  opens with it, in the project you used last. Claude Code, Codex, Gemini CLI and twelve more can be started, whichever
  are on your computer. Files go along: drop them on the box, or paste a picture.
- **Each one gets a git worktree of its own,** so that three agents work on one project without treading on each other
  or on you. One in which nothing came about goes by itself. **Remove worktree** asks before a file goes that is in no
  commit, those git ignores among them, and **Restore** brings it back with them. Branches with commits stay.
- **Fifteen more agents, twenty-four in all:** Kilo Code, MiMo Code, Pi, ZCode, CodeBuddy Code, Grok Build CLI, Kimi
  Code, Mistral Vibe, Command Code, Goose, Qoder, Kiro, Devin CLI, Factory Droid and Auggie. **Settings → Agents** shows
  the ones on your computer first, and [the guide](docs/install.md#other-agents-optional) how far Nobi reaches with
  each. Any other tool with Claude Code's hooks can be connected by its name and its settings file.
- **Your scripts can ask you something.** `nobi ask "Migrate production?" && ./migrate.sh` waits for your answer on the
  island, `nobi notify` leaves a line there, and `nobi progress` one that fills up. Such a question has a card of its
  own, so that nobody takes it for an agent's request, and an answer allows nothing in Nobi. Agents can ask that way,
  too, over `nobi mcp`. [How to](docs/using.md#notices-and-questions-from-your-scripts)
- **What a session left running** stands on its page: its servers and watchers, a link to the port they wait at, and
  **Stop**, which doesn't wake the agent. In the list it says *Done · 1 still running*.
- **How full the context is, and what is left of your plan,** for every Claude Code session and without a status line
  (from Claude Code 2.1.287 on). From 60 % on **Compact** makes room with one press.
- **The first start shows what Nobi is for** before it asks for anything: a request to practise on comes to the
  island, and nothing runs, whatever you answer. The setup after it is one page instead of four steps. **Settings →
  About → Setup wizard** opens it for everybody else.

### Better

- **A session's page answers at a glance** what the session is at or what came of it, whether it needs you, and what it
  changed. The rest is quieter, or a press away.
- **The lantern does the work.** The island opens in its mascot's light, near things first. The light points at what a
  request is about, and closes on what will run while you hold **Hold · Allow**. A yes turns the button green, a no
  stays pressed, before the card goes; your answer is sent as fast as ever.
- **Less on a request's card:** no more lines that explain and warn on every one of them. A request you set aside runs
  down along the edge of the folded island.
- **One look throughout,** by day and by night, on the island, in the bubble and in the settings. Each page of the
  settings has your mascot at its head.
- **Connecting an agent leaves your settings file as it is:** a line for each hook goes behind yours, and your layout
  and your comments stay.
- **When a plan's limit is reached,** the island says when Claude Code goes on by itself: *Goes on by itself at 14:05*.
- **Linux:** a card for HIGH or CRITICAL has **Answer in terminal** where Allow stands elsewhere.
- **Pausing** has moved from the island's head into its own menu (a right click on it). The tray and **Settings →
  General** have it as before.
- **The website shows what Nobi does** instead of telling it: the real island answers a command, and a page puts Nobi
  beside [four others](https://tahap0l.github.io/nobi/compare.html), with what they have and it hasn't.

### Fixed

- **An MCP server that became another one is noticed by what its file says.** A file that was changed to one just as
  long, with its old time put back, passed for the one you had allowed.
- **Deleting a folder that `.gitignore` takes something out of again** (`out/*`, then `!out/results/`) is held like any
  other delete. Its name alone made it pass for a build's.
- **A request's card that goes to another display,** because its own was unplugged, counts as newly shown there: a click
  that was meant for something else can't answer it.
- **Windows: the island comes back** when a program ends while its window is being moved. It used to stay out of the way
  until the next window was moved.
- **Settings → General knows at once that an agent is connected.** It went on asking for one until you had been on
  another page.
- **Sessions of Grok Build, Devin and Cursor's app carry their own names.** They run the hooks in Claude Code's settings,
  and came up as Claude Code's.
- **The island no longer flashes up far too large** as it opens on a busy computer.
- **macOS: the card for what plays goes on without a picture** when the system doesn't hand out the player's. It waited
  for it, however long that took.
- **Linux: Settings has the keyboard as it opens.** `Tab` and `Esc` went to whatever was behind it.
- **Linux: the mascot on the folded island** is drawn for its size, not squeezed out of the large one, and as sharp as the
  words beside it on a screen of twice the scale. The light has no steps in it.
- **An export of the settings** no longer says where the island is on this desk, and one from 4.6.4 no longer moves it.
- **The privacy policy** names what the Windows installer may download, as it always has: WebView2, from Microsoft,
  where Windows lacks it.

### Removed

- **The voice commands,** where you held `Ctrl+Alt+V` and said “stop”, “deny” or “what's it doing?”. The key is free
  again, and the 80 MB they had downloaded are deleted at the first start. To stop an agent or deny a request there are
  the buttons and **Settings → Shortcuts**; to talk, press the wave in your mascot's bubble (Windows and macOS). On
  Linux, Nobi listens to nothing any more.
- **The code signing policy,** and the line about the Microsoft Store in **Settings → About** on Windows. Nobi's
  installers never had a code signing certificate, nor was it ever in the Store. The guide says [how to check a
  download](docs/install.md#2-download-and-verify).

## [4.6.4] - 2026-12-25

The island goes where you want it, and out of your way by itself: it no longer lies on the tabs of your browser. And on
Windows the empty box “Nobi listens” is gone, this time where it came from.

### The island's place

- **Drag it anywhere, on any screen.** Take the folded island, or the open one by its heading. Edges, corners and the
  middle draw it softly; with `Ctrl` held (`⌘` on a Mac) it stays exactly where you let go. Throw it, and it flies to
  the side you threw it to. Esc or the other mouse button puts it back while you hold it.
- **Eight places instead of six,** the left and the right side among them, in **Settings → Island → Position** and in
  a menu of the island's own: a right click on it. The same menu has **Back to where it was**, a rule for the program
  in front, and the mascot's menu.
- **It opens towards the side that has room,** and comes back to the screen you put it on, also after that was
  unplugged for a while. A request that comes while you carry it shows its card once you let go.

### Out of your way

- **Over tabs, a title or buttons the folded island is only a thin line** at the edge while an agent works, over the
  inside of a window a small one, and whole again under the mouse. In the open it leaves a dot. The line lights up
  when an agent is done. What waits for you is always in sight. **Settings → Island → Over other windows** has
  *Always* for whoever wants it as it was, and *Only when needed*; **In certain apps** says otherwise for a single
  program.
- **Out of the way** in its menu, or a turn of the mouse wheel over a folded island that lies on a window, sends it
  off until you call it or it has something to say.
- **A hidden island no longer takes a click.** What it left at the edge used to take those meant for a tab. Now they
  go to the window below, and the island comes when the mouse rests there for half a second; over the bare desktop it
  comes at once.

[The guide](docs/using.md#where-the-island-is) has it all. In a Wayland session the island goes to the place you
choose without being dragged, gives way only to the windows it can see, and may still take a click in the very moment
the mouse arrives ([more](docs/install.md#wayland)).

### Fixed

- **Windows: an empty box, “Nobi listens”, stood in the corner of the screen** as soon as the mouse had been over the
  desktop mascot, until somebody opened its bubble and closed it again. Nobi told Windows of the bubble's window that
  shared screens may show it, and said so while the window was still hidden; Windows 11 draws a box in its place then.
  That is said now when a window is shown, and only of one that had been kept out. 4.6.2 had made the box invisible
  without knowing where it came from, and 4.6.3 brought it back.
- **Windows: on a slow computer a mascot that was thrown quickly could still stay** where it was let go of. Its page
  has seen the whole throw, and says now how fast it went.

## [4.6.3] - 2026-12-24

Mendings only, found by using Nobi on three freshly installed systems. On a Mac it no longer quits by itself, and on a new
Windows the agents reach it.

### Fixed

- **macOS: Nobi quit by itself, ten minutes after the mascot's bubble was last used**, and three minutes after
  it had pointed at something. The window goes then to give its memory back, and WebKit could not let go of a window that
  had been made a panel under its feet. A test on a real Mac makes such windows and has them go again.
- **Windows: no agent reached the island on a computer without the Visual C++ runtime**, which a new Windows doesn't have.
  The relay needed its `vcruntime140.dll`, didn't start, and could not even say so. It brings along what it needs now,
  as the app always did.
- **Windows: a white strip with “Nobi” or “Nobi maskotu” on it lay over the island and the mascot** after a click on
  either. 4.6.2 had taken a title bar away from these windows that nobody saw, and Windows painted one instead.
- **Windows: the island folded by itself a second and a half after it was first opened.** The settings are made ready
  out of sight then, and their window took the keyboard for itself: to the island, someone had gone on to the settings.
- **Colours were missing in the settings of the app people install**, on all three systems: the marks for Allowed,
  Denied and Unanswered in History, a calendar's colour, how far a download is. The page's own policy refused them, though
  not in a build made to work on Nobi. A check keeps such styles out.
- **Windows: a mascot that was pulled away with a jerk stayed where it was**, when the mouse was out of its small window
  before it had moved for the first time, as on a slow computer.
- **GNOME: the notice of a request came down over the head of the request's own card**, which says how much is at
  stake. With the island in the middle of the top edge the card alone tells of it, unless you want every notification.
- **The scroll bar of a long talk with the mascot** ran into the round corners of its card.
- **Linux: a program that was updated while it runs is “gnome-shell” on the System card**, and no longer
  “gnome-shell (deleted)”.

## [4.6.2] - 2026-12-24

Mendings only. Windows shows no empty box any more, your mascot moves when you want it to, a password in a question stays
on your computer whichever way the question goes, and Nobi's windows wait for nobody.

### Windows

- **No more empty box titled “Nobi listens” under the mascot.** When something held Nobi's windows for a few
  seconds, Windows put a white box with a title bar in the place of the bubble. Nobi's floating windows have no title
  bar any more that could show, Windows no longer puts anything in their place, and a bubble that opens and stays empty
  is replaced by a new one. When WebView2, which draws Nobi's windows, stands still for good, Nobi ends it and starts again.
  Whatever keeps the windows from answering is in the log now, with the program they wait for.
- **With a terminal that runs as administrator in front, every *Allow* was refused** as if a program had pressed it.
  Windows keeps presses from ordinary programs then. The island comes to the front, asks to hold once more, and that one
  counts; your terminal is in front again once nothing waits. A press with a finger or a pen, which can't be
  verified, is no longer called a program's either.
- **Nobi's windows standing still while WebView2 made another one left nothing in the log.** It says so now, after some
  twenty seconds. Looking which program is in front no longer waits for Nobi's own windows either.

### Mascot

- **The mascot stood still, and nobody said why.** Where the system is told to reduce motion, on Windows with
  *Animation effects* off as “Adjust for best performance” leaves it, it neither strolled nor flew nor turned
  somersaults, while *How lively* had *Normal* chosen. The choice says *Calm* there now, in *Settings → Mascot* and in
  the mascot's menu, and *Normal* or *Lively* chosen there makes it move whatever the system says.
- **Linux: GNOME switches animations off by itself** in a virtual machine without a graphics card and in a remote
  session. Nobi took that for its user's wish; now it goes by the switch in GNOME's own settings.
- **In a Wayland session the mascot can be thrown** as anywhere, with somersaults, off the sides of the screen and into
  your hand. Windows it still doesn't sit on there, for Nobi can't see them.
- **Windows: carried, the mascot goes along,** its wings out. With *Show window contents while dragging* off only an
  outline did, and the mascot stood where it was until it was let go of.
- **A mouse that lay still beside the mascot, or on it,** kept it from strolling for as long as it lay there. And a
  stroll that was due in the middle of a trick was left out; now it comes after it.
- The mascot fell asleep along with the island, a minute after an agent's last word and in the middle of a dance if it
  was at one, and not after two calm minutes of its own. Asleep on its way it walked on on the spot. Sent off again
  within a few seconds it was gone in mid-wave.
- **What a recorder, a game bar or a colour filter lays over the whole screen** no longer counts as a film, for which
  the mascot goes away and Nobi is quiet, nor does it keep the mascot off the windows below.

### Privacy

- **A password in a question stays on your computer.** What was pasted and asked as “That's my question”, or typed, went
  out as it stood, and once more with each question after it, though the same text given for *Fix its writing* went
  without its passwords. What Nobi recognizes as a password, a key or a card number is taken out of all that goes
  along now, your notes too, and is back in the answer; nothing is looked up on the web for such a question.
- **A password told in a sentence is known, too.** “My wifi password is …”, “wifi şifresi …”, “la contraseña es …”:
  until now Nobi took it for one only behind a colon. In all 17 languages, and only where the word looks like a
  password; what is said about passwords goes along as it is.
- **Ask here and Prompt Studio keep passwords back, too.** Both sent what you wrote as it stood. As in the bubble,
  whoever answers now gets a mark in the place of a password, and the result on your computer has it back.
- **A card number said out loud isn't passed on.** What you say to the mascot goes to OpenAI's voice. What that
  hands on, to whoever answers you in the bubble, and what was said when you go on in writing, now go without
  passwords, keys and card numbers, like all you type.
- **No password in an address.** A message for ChatGPT, Claude or another AI on the web travels in the page's
  address, and that stays in the browser's history. One with a password in it is now only copied, for you to paste,
  *Search the web* leaves it out, and a page that an answer offers to open doesn't get it either.
- **What was asked on this computer doesn't leave it later.** What you had asked Ollama, LM Studio or your firm's server
  went along to whoever answered next, on the internet too. It stays where it was asked now, also when somebody else is
  chosen before the answer is there, and when a cloud model of Ollama's comes after a local one.
- **Another ChatGPT account hears nothing from before,** nor is a question asked with it that was put to the first one. One
  that waited for you to sign in goes to nobody any more once you have called that off and closed the bubble.
- **A question keeps to the file it was put with.** *Try again*, or choosing who answers, sent an old question with
  whatever file lay on the line by then. Now it goes with its own, and where that has gone the question stands in the line
  again, for you to send it with what lies there. Each question names the file it was about.
- **Look again looks at the screen you had seen.** With two screens, and the first picture put away, it took the one
  the mouse was on and sent that at once, unseen. A picture of another screen now waits for you to look at it and
  ask.
- **Nobody learns a calendar's secret address any more.** Where a calendar has moved, Nobi went on to the new place
  and named the old address there, as browsers do with a link. Whoever has that address can read the calendar.
- **The package check asks nobody about your firm's own packages,** also where Yarn, Bun, uv, Poetry, Pipenv or
  Cargo is told of the firm's registry. It knew only what is written for npm and pip, and asked the public
  registries for the others by name.
- **On your phone no command stays behind.** A request that still waited in Telegram when you quit Nobi, or was
  answered while there was no connection, stood in the chat for good.
- A picture that Codex was asked about, of your screen for one, no longer stays on the disk when Nobi is quit or
  crashes before the answer is there. One that did goes at the next start.
- **Linux: only you can read what the island keeps of your sessions.** Their folders, names and branches lie in the
  web view's own folder, and that was open to every account of the computer that can look into your home folder.
- **Linux: what is read aloud isn't in the list of running programs any more,** where every account of the computer
  could read it while it was handed over.
- The log no longer repeats what Claude Code or Codex say about an error when that has something of your question or
  your mail address in it.
- The call for a talk with your own key isn't passed on when OpenAI's answer points somewhere else, like every other
  request that carries a key.

### Stability

- **Nobi couldn't be quit, and answered no question any more,** when a Claude Code or Codex that had given its answer
  didn't end. It is given three seconds and then ended; on Windows nobody waits longer than that for *taskkill* either.
- **A talk through Codex that hung could keep Nobi from ending,** when Codex no longer read what it was told.
- **All windows stood still when the settings were closed while a long history was being read,** and an agent's answer
  waited for that as well.
- On a computer with one or two cores **no agent got through while a file dialog of Nobi's stood open.**
- **Linux: on a busy computer the windows stood still for a second or two, again and again.** Every few seconds Nobi
  looked for a compositor on the thread that all of its windows hang on. Another one looks now, and that one is only
  sent for when a compositor has come or gone.
- **Linux:** now and then the island, folded into the edge, didn't come any more when the pointer was there, and a strip
  of the edge took no clicks, until an agent or the shortcut brought it.
- **macOS and Linux:** with the file of its socket deleted, Nobi heard nothing more until it was started anew. It opens
  another one within half a minute.
- A slow disk no longer holds up the windows when a plan is approved.
- A voice that got stuck on one word could keep the mascot's bubble busy for many seconds.
- A bubble that was wanted in the very moment its window was put away didn't come.

### Times and timers

- **A time with a dot is read as one with a colon.** `Montag 10.30 Besprechung` and `Pazartesi 10.30 toplantı` became a
  note for 30 October next year; they are at half past ten on Monday. Such a number is a date only with its day first,
  and beside a weekday or “tomorrow” only where it is that day: `24.12 Geschenke` and `Cuma 25.12 yemek` stay what they
  were. Prices, versions and page numbers are left alone.
- **`04.00` is four in the morning.** A nought before the hour didn't count, and it was in the afternoon.
- **You may set a timer for up to a week, as the guide says.** `in 25 hours drink water` became a note for today without
  a time, `1 gün 2 saat sonra ara` one for tomorrow. The first is a timer now, the second a note with its day and time,
  and `timer 3 days` works, too. A long one says how many days are left: `2 days 1:59:59`.
- **What you tell the mascot not to do isn't done.** `don't set a timer for 5 minutes`, `5 dk sayaç kurma` and `cancel the
  5 minute timer` started one, and `don't remind me at 5` made a note. In all seventeen languages such a line is a
  question first now, and said out loud nothing comes of it by itself. `don't forget the meeting at 3` and `remind me not
  to eat at 5` are notes as before.
- **An hour in words counts behind a part of the day, with its half:** `tomorrow morning at eight`, `yarın sabah sekiz
  buçukta`, `jutro rano o ósmej`, `завтра в половине девятого`. They were at nine, or at no time at all.
- **`alarm 7` rings at seven,** and not in seven minutes; `alarm 7.15` at a quarter past.
- **Whoever wants to be woken means the morning.** `wake me at 6`, `6'da uyandır`, `um 6 wecken` and `réveil 7h15` were in
  the evening. Say `6 in the evening` or `today at 6` for that.
- **A day with a dot beside a time:** `meet at 10.30 on 26.12` and `buluşma 26.12 saat 10.30` are on 26 December in every
  language. And a number is never cut in two: `at 5.5 meeting` was at five, with “.5 meeting” left over.
- **`don't forget milk at 5` makes a note “milk”.** The words for not forgetting stay out of it.
- **What you add to a text is for your AI:** `add a chart to my report` and `mesaja gülücük ekle` became notes.
- **Smaller ones among them:** `31日21時` was read as Sunday, `in 2 Std. 15 Min.` as two hours, and Vietnamese lines lost
  their `tôi`.

### Other mendings

- **“All is well” while no agent could reach Nobi.** When another program was in its place, or its folder was a link or
  somebody else's, only the log said so. The island, *General* and *Agents* say it now, and why, until it is over.
- **A shortcut that another program has** was still offered on a request's card, as `Ctrl+Alt+D` on XFCE, where it shows
  the desktop. The card, the welcome and *Settings → Voice* name only those that reach Nobi: none on Wayland, where they
  work in some windows only. *Settings → Shortcuts* says which are taken, as before.
- **Settings:** closed and opened again, *Mascot* and *Voice* had no mascot any more. “You're up to date”, “Copied” or
  an address that was refused still stood there hours later. *General* counted “0 requests” in a history that was off or
  couldn't be read, and the tester on *Safety* kept its verdict when what may pass by itself was changed above it.
- **A model your ChatGPT account no longer has** still stood in *Settings → AI* as the chosen one, while another one
  answered. The page shows the one that answers.
- **Prompt Studio said “Copied”** of a text that had been changed since then. With the result deleted, the button wrote
  an empty text over what was on the clipboard.
- A question that is given up for the next one no longer goes on showing three dots, and keeps what had come of its answer.

### Tested

On Windows for the first time in a real desktop session, on one of GitHub's machines without a graphics card: the
mascot's walks, throws and tricks with *Animation effects* on and off, the bubble while WebView2 stood still, and what a
program hears of the mouse while one that runs as administrator is in front. On Linux in the same way under X11, and the
mascot in a Wayland session with GNOME's window manager. Not tried by hand: macOS, KDE, a real graphics card, two
displays, sound, and real accounts of ChatGPT and the others.

## [4.6.1] - 2026-12-24

Only for Linux. On Windows and macOS nothing changes.

### Fixed

- **Linux: the island wasn't there.** From 4.6.0 on Nobi turned the graphics card off for its windows once they had been
  made, to have less to draw. WebKit's page process crashed over that at the start, and the island stayed empty. Nobi
  leaves that to WebKit again, as 4.5.0 did.

### Changed

- **No release goes out any more that doesn't start on Linux.** The finished AppImage is started twice before, and a
  window whose page crashes stops the release.
- **What 4.6.0 says of the processor** was measured without the graphics card. As Linux really draws it, still without a
  card in the computer and with three agents at work: the folded island takes about a third of what it took in 4.5.0,
  opening and folding a fifth less, and the open one a little more.

### Tested

By hand on Linux only, on a virtual screen, this time with WebKit drawing as it does for everybody: ten starts, the
island, the mascot's bubble, the settings and a risky command, with WebKitGTK 2.52 and with the older one the AppImage
carries. A real graphics card wasn't tried.

## [4.6.0] - 2026-12-24

Your mascot can help you now. Click it and type `tea 4 min`, `call mum on Friday at 3` or `next song`, and it's done.
Ask it anything else, and your own ChatGPT, Claude Code or Codex answers, or an AI you have a key for. Show it your
screen, and it puts a ring round the place to click; drop a letter on it, and it says what that wants from you. On
Windows and macOS you can talk with it.

The cards under the sessions know more of your day: the calendars you keep elsewhere, with a button that joins the
meeting, the weather for the hours you go out, a video while you work, and what slows your computer down. What you write
on the island goes straight into a Claude Code that waits for you, in any terminal. An agent that clicks and types on
your computer is judged step by step, each request says in one line what it will do, and a risky one names what its
agent has just read. In a call Nobi keeps quiet. There are eight new mascots, none of them an animal.

What was tried with all this, and what wasn't, stands at the end of this version.

### Mascot and its AI

- **Ask the mascot.** Click it on your desktop, or press `Ctrl+Alt+Space`, and type: `what's on tomorrow?`,
  `open spotify`, `volume 40`, `18% of 340`, `100 $ in ₺`, or any of those above. It understands these by itself, on
  your computer and in all seventeen languages, and shows what Enter will do before you press it. Nothing you type there
  answers a request or stops an agent.
- **Your own ChatGPT, Claude Code or Codex answers the rest,** on the plan you have there and without an API key; for
  ChatGPT you sign in at OpenAI, in your browser. Your first question waits while you choose who it should be, and
  nothing is sent before that. The same one answers **Ask here** and improves your drafts in Prompt Studio. What an
  answer offers to do, a reminder or a page to open, is a button. [The guide](docs/using.md#asking-the-mascot) has it
  all.
- **Or an AI you have a key for:** OpenAI, Anthropic, Google Gemini, OpenRouter, or any server that speaks the OpenAI
  way (LM Studio, Groq, Mistral, your company's). Whoever had a key or a model of Ollama's in Prompt Studio keeps it.
  All who can answer stand side by side in **Settings → AI**, and in the bubble under **+** those who are ready: press
  one, and it answers from then on. When its limit is reached, a button asks another one for that question.
- **Talk with it,** on Windows and macOS. Press the wave in its bubble and speak: it answers out loud and in character,
  and lets itself be interrupted. Timers, notes, your day, the weather, the music and programs are done as you say them;
  a page to open waits for your press. The microphone is open only during the talk. It runs on OpenAI's voice model, on
  your ChatGPT plan or with your own OpenAI key. For the plan one press on **Continue with ChatGPT** is all: where
  OpenAI's Codex isn't on the computer it is downloaded, checked against its SHA-512, and can be deleted again on the
  card *Talking* in **Settings → Voice** ([more](docs/using.md#talking-with-the-mascot)).
- **Look at my screen.** A message nobody understands, a form in another language, a button without a name: choose it in
  the mascot's menu or behind the **+** of its bubble, or give it a shortcut. The bubble shows your screen as it is at
  that moment; draw a frame round what you mean, and ask. Nothing is sent before that.
- **It shows you where.** Ask about your screen `where do I click?` or `what do I do next?`, and the place is shown on
  the screen itself: a ring round the thing, its name beside it, and the mascot flies there and holds out a wing.
  Several steps come one at a time. The ring lets every click through, and when the screen has changed meanwhile the
  bubble says so and nothing is pointed at. Claude, Gemini and GPT from 5.4 on know places; most other models answer in
  words.
- **Give it a file.** Drop a PDF, a photo, a letter, a table or a text on the mascot or its bubble, and press what you
  want to know: what it is, what it wants from you, what to watch out for, or the same in your language. A day in it
  comes with a button for the reminder. Whatever stands in the file is never taken for a wish of yours.
- **Paste a text, press a word:** fix the writing, translate, shorter, explain. Enter copies the result. Passwords and
  keys in the text stay on your computer and are back in their places in the result.
- **Eight mascots that are no animals:** a robot, a ghost, an astronaut, a cloud, a lantern, a bead against the evil
  eye, a cactus and a mushroom, each with a face, a voice, a walk and a habit of its own.
- **Something to wear,** for all twenty-two: a woolly hat, a party hat, a crown, a cap, a beret, a flower, a bow or
  sunglasses. Left to the season, which it tells by the name of your time zone, a mascot puts on the woolly hat in
  winter, sunglasses in summer and the party hat at New Year, and goes without for most of the year.
- **Throw it, or set it on a window.** It turns over in the air, bounces off the side of the screen and gets up a little
  dizzy; on the upper edge of a window it sits, rides along, and drops when that goes. “Come here” brings it to the
  pointer, and “dance” is a dance of seven seconds, to a beat of its own for each of them. On Wayland it can neither be
  thrown nor sit on a window.
- **It has things to do.** While you focus it knits a hat, and wears it until midnight; while it rains in your town it
  opens an umbrella. It is glad when you stroke it with the mouse, puts its headphones on when a new song begins, and
  yawns after two hours of agents at work without a break.
- **It has manners.** It makes room for the open island and for Nobi's settings, keeps still while you type, is gone
  while a film, a game or a presentation fills its screen, and lets a click beside it through to the window there.
- **It says something by itself, rarely:** the day in the morning, what ended while you were away, an agent that has
  waited for minutes, the weather before you go out. In a pause, three times a day at most. The first morning it asks
  whether it may, and **Not this again** is one press. Whoever updates has all but that question off, and switches it on
  in **Settings → Mascot**.
- **It knows what you tell it:** `call me Ada`, `my birthday is 5 May`, and which program `open my mail` means. It wears
  a party hat on the day, and the same page forgets it all.
- **How lively it is** is one choice, from *Only when needed* to *Lively*, in the place of *Moving about* and *When it
  is there*; what you had chosen stays. Its menu is shorter and says what is on today.
- **Voice commands** understand many more ways to say them, and “don't stop” no longer stops. What plays gets quieter
  while Nobi listens, and is as loud as before afterwards.

### Island and its cards

- **Your other calendars.** Paste a calendar's secret address, from Google, Outlook, iCloud, Proton, Fastmail, Nextcloud
  or any that ends in `.ics`, and its events stand between your notes, in its colour. Nobi only reads. GNOME's calendars
  and the public holidays of 34 countries need no address ([how to](docs/using.md#your-other-calendars)).
- **Join.** Before a meeting begins, the folded island, the Day card, the mascot's bubble and, on Linux and Windows, the
  notification have a button that opens it. How early each calendar reminds you is up to you.
- **Notes in your own words, and notes that come again:** `Call mum tomorrow at 3`, `every Monday 9:30 team sync`,
  `every other Friday 9am water the plants`, and so in all seventeen languages, in the order each of them has:
  `Freitagnachmittag um 3 Zahnarzt`, `cuma öğleden sonra 3 gibi dişçi`, `周五下午3点开会`. What comes again may begin on a day,
  `starting Monday every day at 8 run`, and `every day at 9 and 21 pills` makes a note for each of the times. What Nobi
  understood stands under the line before you press Enter. A note can remind you up to a day early, and a star puts it
  first. The agenda holds 1,000 of them (300 before).
- **A reminder stays until you answer it:** done, in 10 minutes, in an hour, tomorrow. You find it on the folded island,
  on the Day card, in the bubble and, on Linux and Windows, on the notification itself. After an hour it steps back to a
  small bell. What came due while Nobi was closed waits there, without a sound.
- **The Day card, large:** the month, the chosen day, and what comes after it. What you deleted or put off can be undone.
- **Weather that speaks of your day.** Tell the card when you go out, up to four times, and it says what awaits you:
  *Rain at 18:00, take an umbrella*, *Ice is possible at 08:15*. It takes any town, in °C or °F, and shows the next twelve
  hours one by one. Large, it has two days as a curve, the week, four other places, and the air and its pollen, if you
  ask for them. The forecast is fetched a third as often, and stands through a night without a network.
- **The Media card has the buttons each player obeys:** shuffle, repeat, ten seconds back and forth, the speed, and a
  time bar to drag. With several players open, choose one by its icon. On a Mac it shows whatever Control Centre shows,
  a video in Safari or a podcast, without a permission, and Spotify and Music beside that. The moon stops the music
  after this song or in 15, 30 or 60 minutes, and the bookmark keeps a song among the day's notes. On Windows and Linux
  the wheel over the cover turns that player alone up and down.
- **Watch while you work.** Paste a YouTube, Vimeo or Twitch link on the Media card or into the bubble, and it plays in a
  small window above the others. A request always comes up above it.
- **The focus timer has a card of its own,** keeps finished work quiet and offers a break. Rain, wind, the sea or brown
  noise can go with it.
- **What slows your computer down.** The System card says it in a sentence, *Google Chrome keeps the processor busy:
  58%*, and names whoever takes most: your programs, by the names you know, and your agents. **Show** brings one to the
  front; **Quit** asks you, then the program, and never ends it by force. Large, the card has your disks, the battery
  and the network as well. Or ask the mascot: `why is my computer slow`, `how much space is left`.
- **Before an agent runs out of battery or of room,** the folded island says so, once: under 15 % without a cable, under
  5 GB on the disk.
- **Your computer's own controls** on the System card: the volume and which loudspeaker, all microphones off with one
  press, brightness, dark or light, lock, screenshot. The cup beside them keeps the computer awake, for a time or [while
  an agent works](docs/using.md#keeping-the-computer-awake-while-an-agent-works).
- **A shelf.** Drop files on the island and they lie there until you need them. Drag them out again, one by one or all
  at once, into a mail, another folder or your agent's window. Nobi keeps where a file lies and nothing else: it isn't
  copied, opened or sent. A press on one hands it to the mascot.
- **Quiet in a call.** While an app uses your microphone, nothing pops up, makes a sound or speaks; only a timer you set
  rings all the same. Do not disturb can end after an hour or in the morning, and a turn that ends in the window in
  front of you makes no sound.
- **The island your way:** its size (80 to 160 %), what it shows while nothing goes on (the time, the weather, the next
  note, a limit, or a thin line at the edge), whether it opens under the mouse, and, on Windows and macOS, whether it is
  in the screen you share.
- **The list of sessions** puts whoever needs you on top and keeps still otherwise. A session that rests takes one line,
  so eight fit where five did; one that is done and not looked at has a dot. The list is there again after a restart.
- **Settings, tidied up.** Every setting has one place and one name, with far fewer words around it, and what few people
  need is folded away. All agents are on one page, the cards on another, and who answers you on a third, **AI**. The
  search finds a single row by the words people type and lights it up.
- **You see who is who.** ChatGPT, OpenAI, Codex and OpenRouter have their own marks beside their names. For the other
  AIs and agents Nobi shows the icon your system has for the program, if that is installed, or else two letters.
- **An import changes only what the file speaks of,** and you see first which protections it would loosen. An import and
  a reset can be undone; the settings they replace are kept as `settings.bak-<date>.json`.
- **Less work for your computer.** On a Linux machine without a graphics card, where the processor paints everything,
  with agents at work the folded island takes less than half of what it took, the open one and opening it about a third
  less. The settings are loaded ahead only while there is memory for them.

### Agents and safety

- **Write to a Claude Code that waits for you.** What you write on its page is in the session at once, as your own
  message, whatever terminal it runs in, and its answer comes back to the same page. A line you have half typed in the
  terminal stays. It takes Claude Code 2.1.287 or newer and its connection renewed once, which adds a small plugin of
  Nobi's ([what it does](docs/install.md#5-connect-claude-code)). Until now only tmux and kitty could do it.
- **After this update, Claude Code, Codex and OpenCode say *Needs renewing*, once,** in **Settings → Agents**. All of
  them go on working as they are. For Claude Code, **Renew** on the card about what is new leads there; then type
  `/reload-plugins` into the sessions that are open, or start them again. Renewed, Codex also tells Nobi when you stop
  it with Escape and why a turn failed, and asks you to trust its hooks again; OpenCode 2 works, too. Sessions of these
  two want a restart.
- **What a request will do, in one line.** “Deletes a folder and everything in it”, “Publishes a package or release
  (public)”, “Makes a new file: 12 lines” stands above the command; under it, in the agent's words or yours, what it is
  for. An edit shows what goes and what comes. Notifications begin with the same line.
- **Just read.** On a HIGH or CRITICAL request, one more line names what its agent read just before from outside the
  project: *issue #812*, *Downloads/notes.txt*, a page. If you never wanted that command, this is where the idea may
  come from.
- **When an agent uses your computer.** Claude's computer use, Claude in Chrome, Codex and Copilot CLI click and type
  like you do. While one of them does, the folded island says so, with **Stop** beside it. A step that sends, pays,
  deletes or signs something, by the sentence the agent writes with it, or that has to do with a password or a card, is
  HIGH. Looking, clicking and typing are not asked about, in the Claude desktop app neither, where every one of them
  used to wait.
- **Questions by number and by voice.** Open the island with its shortcut, and the keys `1` to `9` choose an answer. With
  voice commands on, say the answer, look at what was chosen, and say “send it”. No voice allows a request or approves a
  plan.
- **A plan with its edits.** Approve a plan and tick **Don't ask again for file edits in this project**: from then on
  that session changes the project's files without asking, where the risk is LOW. **Settings → Rules** takes it back.
- **A project that starts programs by itself:** when you open one with an agent, Nobi tells you what it runs, a hook as
  a session starts or a task as the folder is opened. In a project it knows already it tells you what is new, an MCP
  server too.
- **Look at this first.** When a turn is over, its page points out what is worth a look before you trust it: tests that
  are gone, checks that were silenced, new packages, keys in a file.
- **A last call** twenty seconds before a request runs out: on the island, with a sound and in a notification.
- **Plan limits, also with a status line of your own.** Yours in Claude Code stays as it is, and the island shows the
  limits all the same (not on Windows). It knows Codex's, too, and tells you when one runs low.
- **OpenCode 2** works with the same plugin as 1, brake and messages included. Cursor's agent is called Grok Build now,
  and so it is here.
- **Risk scores that fit better.** Opening something to everybody, reading keys and keystores by command, and the known
  ways past an agent's own hooks score higher; what the next install or build makes again (`node_modules`, `dist`,
  caches) scores lower, and so does an address on your own computer (`localhost`), which no longer counts as the
  internet.
- **Card numbers are masked** in the history, in notifications and on the phone, and so is what an agent types while its
  own sentence names a password.
- **Comments in an agent's settings file stay.** Nobi used to leave such a file alone, for you to edit by hand.
- **A first request to practise with.** The setup, a step shorter now, sends you one, harmless or dangerous, the way an
  agent's would come. Nothing runs, whatever you answer.
- **Would you have noticed?** *Test yourself*, in **Settings → Safety** beside *Try the risk engine* and on the website,
  plays five requests an agent might make. Let each run or stop it, and see what it would have done and what Nobi says
  to it; in every round there is one that Nobi doesn't see through either. Nothing runs, and the drill steps aside when
  a real request comes.
- **Keys on Wayland.** `nobi toggle`, `deny`, `stop`, `assistant`, `look`, `listen` and `mascot` can be bound to keys in
  your desktop's own settings, where global shortcuts of X11 don't reach.
- **Nobi starts itself again** when it ended by accident, a few times an hour at most, and says so.
- **Where a download was built.** Every file of a release but `SHA256SUMS.txt` has a signed record in a public log that
  names the workflow and the commit it came from: `gh attestation verify <file> --repo tahap0l/nobi`.

### Fixed

- **Closing or pausing Nobi refuses nothing:** a request that waits goes on as if Nobi weren't there.
- **“Working” while the agent stood still:** after a request was handed over or ran out, when it was answered in the
  terminal, after Escape, and when an agent had only helpers left at work. What you wrote to it then waited for a step
  that never came. A failed turn says why.
- **Stop is heard in the Claude desktop app before the next call.** Until now it took effect only after one more.
- **Trusting the system's drive** (`C:\`) was trusting the whole computer: every LOW request of every project on it
  passed. It can't be trusted any more, as `/` never could.
- **Cursor's calls to MCP servers** that nobody had allowed went through in its Auto-review mode. They are refused.
- **The card promised files back** that Nobi couldn't keep, as those deleted on another computer (`ssh`).
- **The shortcuts that deny and allow** took a card that had only just come up.
- **Codex** in two terminals: a message typed for one session could have landed in the other.
- **A session that had read orders in somebody else's text** was judged like any other again once Nobi or the agent had
  been started anew.
- **The seventh request at once** was turned away without a word.
- **Larger text in the system's settings** cut the island off on the right, with *Allow* on the wrong side of the edge.
- **A window whose page had died** (out of memory, a graphics driver) stood there with buttons that did nothing, and
  requests went by unseen. Nobi notices, brings it back and shows what is waiting.
- **Rain was told an hour late.** “Rain from 15:00” means now that it begins at three, and what begins sooner says “Rain
  within the hour”.
- **The Media card's “Pause”** only switched over: pressed a moment too late, it started the music again.
- **A full-screen terminal** with an agent in it counted as a film, and Nobi kept quiet.
- **After a search in Settings** a press of Space could flip the first switch of the page instead of the one that was
  found.
- **A mascot behind the edge of a display that was unplugged** was nowhere to be seen. It hides behind the same edge of
  the display that is left, and goes back when the other one is there again.
- **A mascot at the foot of the screen** stood higher after the next start, and one that the mouse had woken never took
  a step again.
- **Plan limits** jumped back when an idle session reported old numbers. The alarms of the lion, the panda and the
  dragon sounded like “done”.
- **Windows and AltGr:** the default shortcuts took letters away from Polish, Czech, Hungarian and other keyboards. A
  default that is a letter on yours moves to another key, one you recorded yourself isn't taken, and Nobi says so.
- **Windows:** the pipe to the agents stopped listening for good after one failure. The graphics load is the busiest
  engine's, as in the Task Manager; a model that computes, or a film, read 0 %.
- **macOS:** the graphics load is read in the app. Before, a program was started every two seconds.
- **The folded island** cut its own longer messages; it says them to the end now, on a second line.
- **Amounts, colons and quotation marks** go by the language: `3,1 Go` and `Nobi : 2` in French, `3,1 ГБ` in Russian,
  „…“ in German.
- **Linux on Wayland:** clicks went through the island to the window below it, unless an X11 window was there. On GNOME,
  “Show desktop” hid it together with a request.
- **Linux:** called by its shortcut over the settings window, the island closed again at once. In a long list the scroll
  bar lay on the buttons at the end of a row. A black bar stood at the top of the screen for a moment as Nobi started.
  Nobi ended on a session without any X display.

### What was tried, and what wasn't

By hand on Linux only: the real app on a virtual screen and in a real GNOME 46 session on Wayland, with the real Claude
Code 2.1.357, Codex 0.180.0 and OpenCode 1.0.224, 1.2.27, 1.19.6 and a preview of 2. The model behind each was a
stand-in that asked for the commands.

- *Requests* came while a line was typed, a video's window stood in the place of the card, and the mascot was in the air
  or pointed at something: each had its card in front. The island's page was ended by force six times in eighteen
  seconds, and the next request had its card again. Nobi quit while three agents waited, and each went on asking in its
  own window.
- *A message to a Claude Code that waits* went into the real 2.1.287, 2.1.300 and 2.1.357 in a terminal, and into one
  that was started the way VS Code's panel and the Claude desktop app start it.
- *What the mascot's line understands* was counted. 346 everyday wishes in seventeen languages all did what they should;
  of 114 new sentences, written afterwards and read once, 100 were taken as they were meant. They are ours, not real
  users', and we speak only some of these languages well.
- *A talk* was held in the app itself on Windows and macOS, in CI: in the system's web view, with a pretend microphone
  and a far end of our own. There Nobi also fetched the real Codex 0.180.0 from npm's registry, started it, had it name
  the page to sign in on, and deleted it again. A talk through the real Codex was tried on Linux only, in Chrome and
  against a stand-in for OpenAI.
- *On a Mac,* in CI as well, Nobi saw what a test player played, in 32 to 230 ms and with its cover, and paused, skipped
  and sought in it.
- *Videos,* there too: Twitch and Vimeo played on all three systems, a copy-protected one of Vimeo's on Windows only.
  YouTube turns the computers of a data centre away, in their own browsers as well.
- *Nine minutes with everything on,* music, weather, four agents with 153 calls and the mascot about: 320 to 499 MB of
  memory in a build for developers, without growing, and no error in the log.
- Some 1,300 tests in Rust and 1,100 of the pages pass on Windows, macOS and Linux.

**Not tried:**

- Anything here by hand on Windows or macOS, where CI builds it, runs the tests, has Nobi update itself and holds the
  talk above.
- A message to a waiting session in VS Code's panel and in the Claude desktop app themselves.
- What a real model answers, or says out loud, and how well it knows a place on the screen. OpenAI, with an account,
  with a key and for a talk, Anthropic, Google and OpenRouter were stand-ins, built after their own documents.
- An agent that really works a computer, which Claude Code does on macOS and the Claude app on macOS and Windows: its
  calls came through the real relay, in the shape Claude's tools have. Cursor's own app.
- A calendar at its real provider, the weather and the exchange rates from their real addresses, and the credential
  stores of Windows and macOS with what is new in them.
- A file dropped on Nobi or dragged off its shelf, and a picture of the screen, on Windows, on macOS and on Wayland;
  pointing at the screen, on Windows and macOS; “Not in shared screens” anywhere.
- A real person's voice, a real microphone and real loudspeakers, and with them the quiet in a call; any player but
  Chrome, VLC and mpv, and on a Mac any real one; a video of YouTube's; a screen whose brightness can be set, a battery
  and a Wi-Fi's name; a program ended from the System card on Windows, on macOS and on Wayland; how the island looks
  with a real graphics card on Linux, where it draws itself now; KDE; two displays.

What changed before 4.6.0 is in [an older copy of this file](https://github.com/tahap0l/nobi/blob/35ed437443d0969df7b1848545511be211adf0d5/CHANGELOG.md).

[Unreleased]: https://github.com/tahap0l/nobi/compare/v4.9.2...HEAD
[4.9.2]: https://github.com/tahap0l/nobi/compare/v4.9.1...v4.9.2
[4.9.1]: https://github.com/tahap0l/nobi/compare/v4.9.0...v4.9.1
[4.9.0]: https://github.com/tahap0l/nobi/compare/v4.8.0...v4.9.0
[4.8.0]: https://github.com/tahap0l/nobi/compare/v4.7.0...v4.8.0
[4.7.0]: https://github.com/tahap0l/nobi/compare/v4.6.8...v4.7.0
[4.6.8]: https://github.com/tahap0l/nobi/compare/v4.6.7...v4.6.8
[4.6.7]: https://github.com/tahap0l/nobi/compare/v4.6.6...v4.6.7
[4.6.6]: https://github.com/tahap0l/nobi/compare/v4.6.5...v4.6.6
[4.6.5]: https://github.com/tahap0l/nobi/compare/v4.6.4...v4.6.5
[4.6.4]: https://github.com/tahap0l/nobi/compare/86721e272ffd...v4.6.4
[4.6.3]: https://github.com/tahap0l/nobi/compare/6b3198061c6b...86721e272ffd
[4.6.2]: https://github.com/tahap0l/nobi/compare/6571013bffd3...6b3198061c6b
[4.6.1]: https://github.com/tahap0l/nobi/compare/696cc627b25e...6571013bffd3
[4.6.0]: https://github.com/tahap0l/nobi/commit/696cc627b25e01ad241348e9eddabb3e3ccab424
