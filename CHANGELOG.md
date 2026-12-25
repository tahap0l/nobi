# Changelog

All notable changes to Nobi are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

The app had another name before 3.0.0. The entries before it use today's name, for its files, folders
and commands too.

## [Unreleased]

### Removed

- **The voice commands**: holding `Ctrl+Alt+V` to say “stop”, “deny” or “what's it doing?”. If you want to talk, talk with
  the mascot: press the wave in its bubble (Windows and macOS). It answers, sets timers, opens programs and more, but
  answers no request and stops no agent: for that there are the buttons and the shortcuts under **Settings →
  Shortcuts**, *Stop the agents* and *Deny the request* among them.
- **`Ctrl+Alt+V` is free again**, for other programs or, if you set it there, to begin and end a talk with the mascot. A
  key that you bound to `nobi listen` on Wayland now only opens the island.
- **The 80 MB they had downloaded** are deleted by themselves at the first start. Your settings stay as they are.

### Fixed

- **A request's card that goes to another display**, because its own was unplugged, counts as newly shown there: a click
  that was meant for something else can't answer it.
- **Windows: a program that ended while its window was being moved** left the island out of the way for good, until the
  next window was moved.
- **An export of the settings** no longer says where the island is on this desk.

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

## [4.5.0] - 2026-12-23

Nobi has a voice now, and an ear for yours. Each mascot tells the news in a sound of its own. Hold a shortcut and
say “stop” or “what's it doing?”, and it's done; what you say never leaves your computer. The mascot on your
desktop wanders about, hides behind the edge of the screen and comes when called. Everything wears a new look,
light by day and dark by night, and the settings no longer freeze under your hand. From 4.4.0, one click installs it.

**What was tested where.** By hand on Linux only, with the real app on a virtual screen.

- *Voice commands:* each of the nineteen was said to the app and did what it should, some with the shortcut held, some
  with it tapped; a few from the island's button, from the mascot's menu and over a waiting request. So were an
  ordinary sentence, silence and a microphone that is switched off. The file was fetched over a slow line, one that
  stalled and one that broke, and with a byte changed. The microphone was a stand-in that played synthetic voices. How
  well those are understood was counted: of 1,812 commands in fifteen languages, 91 % were taken at once and another 4
  % after the question “which one did you mean?”; 0.7 % were taken for a different one, and so were 4 of 488 ordinary
  sentences. Korean, Vietnamese and Ukrainian did worst. In CI, Windows' English voice was understood 41 times in 41,
  and a Mac's voices, in all seventeen languages, 657 times in 664.
- *The mascots' voices* were measured (how loud, how long, how high), not judged by ear.
- *The desktop mascot* was dragged, sent away and called back, hidden at both sides of the screen, and made bigger and
  smaller with the slider and the wheel.
- *Freezing:* every control in Settings was moved on a disk made slow on purpose (40 ms for each file), while the
  thread that draws the windows was timed. On such a disk a pause of 0.4 s is left as Settings first opens.
- The new pages were looked at in all seventeen languages, by day and by night, in the smallest window and under
  a contrast theme.

**Not tried:** a real person's voice and a real microphone; anything here by hand on Windows or macOS, where CI
builds it, runs the tests and has Nobi update itself; two displays.

### Added
- **Voice commands.** Hold `Ctrl+Alt+V` and say “stop”, “deny”, “what's it doing?”, “who's waiting?”, “be quiet”, “come
  back” or one of a dozen more, in any of Nobi's seventeen languages; or tap it, and Nobi knows when you are done. The
  island and the mascot listen, visibly, and say what they understood. A small copy of OpenAI's Whisper does that on
  your computer: the sound stays in memory for a moment, and no text is made of it. **No command allows a request,**
  as a voice may come out of a video, and pausing Nobi takes a click. Off until you switch it on under **Settings →
  Voice commands**, which downloads the 80 MB file it takes, once, from Nobi's own releases.
- **A voice for every mascot.** The owl hoots, the wolf howls, the octopus bubbles: when something needs you, is done or
  looks dangerous, each says so in its own way. Nobi works the sounds out as they play; there is no recording in it.
  If you like, it adds a short sentence in the voice your computer has.
- **The desktop mascot goes away when you want it to.** A right click on it, on the desktop or on the island, brings
  up its menu: hide it for 15 minutes, an hour, until the morning or until you call it; have it come only when
  something is asked of you; or let it stand behind a side of the screen with only its face showing. The tray, a
  shortcut and your voice call it back.
- **It has a life of its own.** Left alone it goes for a stroll and comes back, stretches, sneezes, watches a
  firefly or does the one trick only its kind does. Its eyes follow the mouse, and it types along while you write on
  the island. `Ctrl` and the wheel make it bigger or smaller. Under your mouse, in quiet mode and with reduced
  motion it stays put.
- **By day and by night.** The island and the settings are light or dark, as your computer is, by the clock, or
  always one of the two.
- **Four new pages in Settings:** Mascot, Island, Voice commands and Shortcuts. General says how Nobi stands and
  what needs you. New there: which pages the island shows, which AI the assistant starts with, what you allowed
  for a session (with a way to take it back), the keys inside Nobi, and links to help.

### Changed
- **A new look.** The mascot holds a lantern: its light falls on what matters and takes the colour of the risk. The
  island is a little larger, with letters that are easier to read. The settings, the welcome, the picture of the
  week and the website match it.
- **Some settings have moved:** where the island sits, its cards and the assistant are under **Settings → Island**, the
  mascot under **Settings → Mascot**, and the shortcuts, which were under Notifications, have a page of their own.
- The history has a heading for each day and names each entry by what was asked for; the other agents are short cards
  with their details on demand.
- Every picture in the readmes and on the website is there by day and by night.

### Fixed
- **Freezing in Settings.** Dragging the mascot's size slider wrote the settings to the disk and made the mascot's
  window anew at every step, on the thread that draws all windows, and then drew the page again under your hand.
  Nothing of Nobi's that waits for a disk or a program runs on that thread now, and a control you are holding is
  left alone.
- **Linux:** under Openbox, pressing the desktop mascot started to resize its window instead of moving it, and every
  other drag did nothing.
- **Windows' contrast themes:** the parts of a command that set a finding off were hard to read or not there at all.
- Longer languages: names under **Top findings** and the title of the switched-off music card were cut.

## [4.4.0] - 2026-12-22

Nobi has a way back now. You write to an agent from the island, stop it, and hear of it when it goes in
circles or when something it read gives it orders. Agents run most commands without asking these days: what
can't be undone is asked about all the same, in every mode, and what a command deletes can be put back. All
of this reaches beyond Claude Code, to five more agents. And from this version on, Nobi updates itself with
one click.

**What was tested where.** On Linux only, with the real app on a virtual screen and the real Claude Code
2.1.355, Codex 0.179.0, Qwen Code 0.31.0, Gemini CLI 0.74.1, Copilot CLI 1.0.129 and OpenCode 1.19.6; the
model behind each was a stand-in that asked for the commands.

- *The brake:* in Claude Code's auto mode, with its prompts switched off, with an allow list and in a script
  (`claude -p`), and in the other five each in the way it has: Gemini CLI asked in its own window even in its
  yolo mode, and cards for the rest were allowed, denied and left unanswered.
- *Messages and Stop:* read at the next step by all six, typed into Claude Code's prompt in tmux and kitty, put
  on the clipboard elsewhere; stopped one by one, and two at once with the shortcut.
- *Orders in what an agent reads:* the warning reached the model in all six. Before that, the patterns were run
  over 41,000 files of ordinary projects, where they spoke up on five, each part of an AI agent's own source.
- *Restoring:* files deleted by a command came back from the island and from Settings, for Claude Code, Codex
  and OpenCode, and were kept for the other three. For git, the calls came through the real relay and app, and
  the files were changed as git would have changed them.
- The new pages were looked at in all seventeen languages.

**Not tried:** anything here on Windows or macOS beyond what CI builds and tests. That takes in holding a HIGH or
CRITICAL call of Codex, Qwen Code, Copilot CLI or OpenCode on the island, which Linux can't do, and session tabs
in Terminal.app and iTerm2. Nor a real `git reset --hard`, `git checkout -- .`, `git restore .` or `git clean`
under Nobi, end to end; WezTerm; the Claude desktop app; keeping files that lie on another drive; what a real
model makes of a message or a warning.

### Added
- **Write to an agent.** A session's page has a box for a message. While the agent works, it reads it with the
  result of the step it is at, or as its turn would have ended, and goes on with it; until then the message can
  be taken back. When its turn is over, Nobi types it into Claude Code's own prompt in tmux and kitty (never
  over a draft, never into a shell), and puts it on the clipboard anywhere else.
- **Stop one agent, or all of them.** **Stop** ends an agent's turn when the step it is at is done; Claude Code in
  tmux or kitty stops at once. The button above the list does it for every agent at work, and so does a
  shortcut, not set until you choose one.
- **A word when an agent goes in circles:** the same steps again and again with the same results, one thing that
  keeps failing, an edit made, undone and made again. It is told from what the agent does, once, with the message
  box and **Stop** below it, and stops nothing by itself.
- **Orders in what an agent reads are pointed out.** A page, an issue or a file can tell an agent to ignore its
  user, sometimes in letters no screen shows. Nobi looks for such text in what an agent reads, tells the agent
  that it isn't yours, quotes it on the island, and counts that session's requests one level higher until you
  click **It's fine**. It knows the usual wordings in English, Turkish and a dozen other languages, and misses
  the rest.
- **Qwen Code, Copilot CLI and OpenCode are answered from the island,** where they were only shown. The brake
  below works for them too, for Codex where it was told never to ask, and for Gemini CLI, which then asks in its
  own window. [The guide](docs/install.md#other-agents-optional) says what to expect of each.
- **Suggested rules.** **Settings → Rules** offers a rule for what you have allowed or denied every time in the
  last 30 days, tried against your own history first. One click adds it, another makes sure it isn't suggested
  again. None lets HIGH or CRITICAL through.
- **Updates in one click.** This is the first release signed with Nobi's update key: install it by hand once, and
  the next one is a click on **Update now**.
- **A brake for what runs without asking.** In auto mode, with its prompts switched off, or for a command on
  its allow list, Claude Code asks nobody, and no request ever reached Nobi. It now reads every call as it is
  about to run and has Claude Code ask about the ones that can't be undone: HIGH and CRITICAL when Claude
  Code decides by itself, CRITICAL when you told it never to ask. The card opens as for any other request,
  and without your answer the question waits in the terminal. Deleting `node_modules`, build output or
  temporary files doesn't count, as they are made again. The brake only ever adds a question. **Settings →
  Safety → Auto mode brake** sets it, or switches it off.
- **Your deny and always-ask rules hold in every mode,** where Claude Code used to run the command without
  Nobi's knowing.
- **What ran with nobody asked** is counted on the session's page; from HIGH up it is marked on the timeline
  and listed in the history, as is what the brake stopped in a script, where there is nobody to ask.
- **What a command deletes can be restored.** `rm` has no trash, and Claude Code's own rewind covers the files
  it edits, not what its commands do. Before a command deletes files, Nobi now gives each a second name in its
  own folder, which takes neither room nor time, and one click on **Restore**, on the session's page or in
  **Settings → History**, puts them back where they were, never over anything that came there since. They are
  kept for 7 days (1, 30 or not at all, if you like) and take 1 GB at most. The card says how many files are
  kept, or that they couldn't be.
- **So can changes git throws away.** `git reset --hard`, `git checkout -- .`, `git restore .` and
  `git clean` name no file, and what they take is the work git has no copy of. Nobi keeps the files with
  changes no commit has, and the ones git doesn't know.
- **What the agent said last** is on the session's page, laid out as it was written and one click to copy; the
  session list and the notification that a turn is over have its first words. It is kept in memory only.
- **The git branch** a session is on stands in its row and on its page, so worktrees side by side can be told
  apart.
- **Go to window goes to the tab:** the session's own pane in tmux, WezTerm and kitty (with its remote control
  on), its own tab in Terminal.app and iTerm2. A session inside tmux had no window to go to at all before.

### Security
- **What Nobi keeps of deleted files counts as a secret:** an agent's request to read there is HIGH, as a
  deleted `.env` lies there under a number for a name.
- **What a tool gives an agent is read in Nobi's relay and dropped there.** The app learns whether the call
  failed, a number that stands for the result, and the one line that gives orders, if there is one.

### Changed
- **Codex, Qwen Code, Copilot CLI and OpenCode have to be connected anew:** Settings says that their connection is
  out of date. Review the change and update it there; Codex then wants the changed hooks trusted again, and open
  sessions a restart.
- **Before each call an agent makes, the relay waits for Nobi's word:** a few milliseconds, more when a
  command deletes thousands of files or installs packages with the check on, and 3 seconds at most when Nobi
  doesn't answer (8 when it asked for more time); after a call and as a turn ends, 1.5 seconds at most. With Nobi
  closed nothing waits, as before.
- **On a Mac,** the system may ask whether Nobi may open your Desktop, Documents or Downloads folder when an
  agent's command deletes something there, and whether it may control Terminal or iTerm2 when you go to a
  session's tab. With no, everything else works as before.
- **Nobi goes by its name everywhere.** The one it had before 3.0 is gone from the settings, the
  installer, the website and the documents, in all seventeen languages; where an install from back then
  is meant, its version says so. Moving from one works as it did.
- **Shorter readmes.** Installing, the first start, uninstalling and building are told in full once, in
  the installation guides and in CONTRIBUTING.md; the readmes keep the short version and link there.

### Removed
- Code, styles and an icon file that nothing used any more, and the website's news from before 3.0.

## [4.3.0] - 2026-12-22

The mascots are drawn anew and there are twice as many of them. They show what the agent is doing,
and the island, the settings window, the website and the icon got a new coat to go with them. Nobi
speaks fifteen more languages, and it can tell you when a new version is out.

**What was tested where.** The app was run on Linux only, on a virtual screen: a mascot was picked in
the wizard and changed everywhere at once, the island and the desktop mascot showed what a session
did, and cards came up and were denied with the mouse. All fourteen mascots, every view of the island
and every tab of the settings window were looked at in a browser in both languages. With a session at
work and no graphics card, the app took about as much of the processor as 4.2.0: 34 % of a core with
the island open and 20 % folded (36 % and 28 % before), and with the desktop mascot out as well 49 %
and 33 % (46 % and 38 % before).

The one-click update ran for real on Windows, macOS and Linux in CI, with a test key: a build updated
itself to a higher version, and turned down one signed with another key and one signed for another
version. The app was started in German, Japanese and Russian on Linux; its windows, the answer Claude
got and the status line were in that language. A browser went through 53 views in each of the fifteen
new languages, looking for texts that are cut off or stick out. The icon was looked at at every size,
and its files were read back; the recap's picture was drawn in Chrome and in the webview Nobi has on
Linux. CI photographed the Windows installer, the Nobi it starts, and the macOS disk image, and had a
Mac draw the icon at its small sizes.

**Not tried:** anything here on Windows or macOS beyond what CI builds, tests and photographs, and a
Windows contrast theme. Nobody who grew up with one of the new languages has read it yet.

### Added
- **Fifteen more languages:** German, Spanish, French, Italian, Dutch, Polish, Portuguese
  (Brazil), Russian, Ukrainian, Indonesian, Vietnamese, Japanese, Korean and Chinese, simplified
  and traditional. The windows, the risk engine's findings, the errors, the tray, the status line
  in Claude Code, the phone's messages and the Windows installer all speak them. Nobi follows your
  system's language as before, so it may greet you in yours after this update; **Settings →
  General** has the list. What a later version adds shows in English until it is translated.
- **Updates in one click, once releases are signed for them.** Settings → About and the island get a
  button with which Nobi downloads the file for your system, checks that it is signed with Nobi's update
  key and names that very version, installs it over the one you have and opens again. A request waiting
  on the island is answered first, and nothing installs without the click. That key is not set up yet: in
  this version the button opens the download page, and the release that brings the key will say so.
- **Tell me about new versions**, off until you switch it on in Settings → About or on the welcome
  wizard's last page: Nobi asks GitHub once a day for the latest release's number, sends nothing else,
  and shows a newer one on the island. The ✕ on it puts that version away.
- **Seven more mascots.** A fox, a Kangal dog, a Van cat with an eye of each colour, a panda, a
  penguin, a dragon, and a chameleon that takes on the colour of what is going on. The welcome wizard
  lets you pick yours on its first page.
- **The mascot shows what the agent is doing.** It opens a book while a file is read, types on a
  laptop while code is written or a command runs, looks through a magnifier during a search, holds a
  globe while the agent is on the web, and keeps three little helpers in the air while subagents
  work. A word under it on the island says the same, and the desktop mascot does it too. When nothing
  is running and the media card plays music, it puts its headphones on. It yawns before it falls
  asleep.
- **Point at a finding** on the approval card, and the part of the command it is about stands out.
- **How full its context window is** shows on each session's row, once Claude Code has said so.
- **See a mascot's moves before you choose it:** a click on it under Settings → General → Appearance
  plays the next one and says what it stands for.

### Changed
- **A new icon:** the owl, wide awake before a full moon. The app's own engine draws it, for each size
  on its own, and comes closer where icons are small; a Mac's menu bar has its face in one colour. The
  Windows installer, which used to show the icon of the tool that makes installers, carries it too, and
  so does the ChatGPT Web extension, which had none.
- **The weekly recap's picture** (**Save as image**) has your mascot before the moon and the week's
  numbers below. A long word is set smaller there instead of being cut.
- **The first seven mascots have bodies of their own** instead of the owl's under another head, with
  depth to them and light on their edges in the colour of what is going on. The small heads in the
  session rows and on the pill are the same characters, seen closer.
- **The island takes the light of what it shows:** blue while the agent works, amber for a request,
  red for a risky one, green when a turn is done. It flares into the screen's edge, and the mascot is
  a third larger on it.
- **The approval card is easier to take in.** The request, its kind and its folder are one block; the
  risky parts are tinted and underlined instead of painted over; the level has bars besides its word
  and colour; the time left is a ring; the shortcut that denies is drawn as a key.
- **A session's details** show its context, limits and cost side by side, and its steps on a thread.
- **Settings.** A card's description has the card's whole width. About → Privacy lists everything
  that can go online, where it goes and whether it is on, in place of one long paragraph. Your mascot
  sits on the do-not-disturb switch and sleeps while it is on.
- **The website** draws its mascots with the app's own engine and lets you try what they do.
- **A mascot that only breathes is drawn at half the frames,** on the island, on the desktop and in
  Settings; one that hops, reacts or turns its head still gets them all.
- **A mascot never holds a card up.** Where a webview can't draw one, its place stays empty.
- The Windows installer and the macOS disk image are set in the icon's night, with the new owl.

### Fixed
- A session's details could end with the last step on the island's edge until the next event came.
- On a Mac, the icon's two smallest sizes were drawn as coloured noise, as in the title bar of the
  disk image's window.

## [4.2.0] - 2026-12-22

The card now introduces the packages an agent wants to install, says when an MCP server is not the
one you allowed before, and can find you on your phone. The first and the last ask the internet, so
both are off until you switch them on.

**What was tested where.** The app was run on Linux only: a debug build in Turkish, with requests
sent through the real relay by hand instead of by an agent. There a changed MCP server was noticed,
shown and learned; the package check asked the real npm; and the phone was paired, answered from both
sides, restarted and cut off, against a stand-in for Telegram, as that computer could reach neither
Telegram nor OSV. The new cards and settings were looked at in a browser in both languages. The new
rules were run against the same 60,000 commands as 4.1.2's: 130 more score higher, none lower. 65 of
them add a package; the other 65 are examples from tldr pages that open a tunnel or a terminal, go
through another server or skip a certificate check.

**Not tried:** a real Telegram bot, a real answer from OSV, Codex or Cursor with any of this, and
anything here on Windows or macOS beyond CI's builds and tests.

### Added
- **Package check.** Models make package names up, and attackers register the names they make up.
  **Settings → Safety → Package check** has the card say what an agent is about to install from npm,
  PyPI or crates.io: whether there is such a package, how long it has been there, whether it runs a
  script while installing. A name less than a month old, one a letter away from a well-known package,
  a release out of nowhere after half a year of silence and a package the registry took down are HIGH;
  one on OSV's open list of malware is CRITICAL. The check only ever raises the level and holds the
  card up for 3 seconds at most. The registry gets the package's name, and OSV its name and version;
  nothing about your command, project or computer goes along, and packages from a registry of your own
  are not asked about.
- **A changed MCP server says so.** An agent trusts a server by its name, but the command or address
  behind the name is a line in a file that a pulled commit can change. Nobi remembers the servers in
  Claude Code's, Codex's and Cursor's own files as you allowed them. When one is another than it was,
  the island says so as the session starts, and the server's next request is HIGH and shows both. A
  new token is no change. Nobi can't see the servers a plugin or claude.ai brings, nor that a server
  changed what its tools say.
- **Approvals on your phone.** A request nobody answers at the computer for 20 seconds (or 5 to 60) can
  go to a Telegram bot of your own, with **Deny** and, up to MEDIUM, **Allow once** under it. HIGH and
  CRITICAL can only be denied there; so can a request that doesn't fit the message whole, or that had
  a secret taken out. Connect it in **Settings → Safety → Approvals on your phone** with the token
  BotFather gives you and a six-digit code. There is no app to install, no server of ours and no open
  port, and the token stays in the system's credential store. Telegram can read what passes through
  it; once a request is over, its message shrinks to one line without the command.

### Security
- **Tunnels, detours and switched-off certificate checks are MEDIUM.** They were LOW, so a trusted
  project let them through: `ngrok`, `cloudflared tunnel run`, `code tunnel`, `tailscale funnel` and
  `ssh -R`; another package registry, another address for a model's API (`ANTHROPIC_BASE_URL`) or a
  proxy; `curl -k`, `NODE_TLS_REJECT_UNAUTHORIZED=0` and `git config http.sslVerify false`. This
  computer, its own network and the registries' usual addresses stay LOW.
- **A terminal opened to whoever has the link is HIGH**: `tmate`, `sshx`, `upterm host`, `ttyd`,
  `gotty`.
- **Adding a package is MEDIUM with more managers**: `cargo add`, `poetry add`, `pdm add`,
  `pipenv install`, `npm create`, `yarn global add`, `uv tool run` and others were LOW. Installing what
  the project already lists stays LOW.

### Changed
- **The Homebrew cask** is at 4.1.2.

### Fixed
- **The card comes up on a Mac with an old Safari.** On macOS 11 and 12 without Safari 15.4 or later,
  no permission card came up since 4.1.0, and each request waited out its time before the terminal
  asked: the island used a call that system's WebKit does not have. Sound files of your own and the
  recap as a picture failed the same way. Checked by taking those calls away from a current browser,
  not on such a Mac.
- **Settings no longer slides out of its window** when a search or a link jumps to a card near the end
  of a page.
- **The card marks the whole name of a package**, not only its first letter.

## [4.1.2] - 2026-12-22

This release changes only how Nobi scores a request. Update if you let LOW requests through by
themselves in a trusted project: some attacks and data losses scored LOW until now.

**What was tested where.** The risk engine alone: its Rust tests on Linux, and every rule below
against 60,000 commands from tldr pages and the CI scripts of 23 public repositories, before and
after. 146 of them score higher now, none lower. Each was read, and all but one do what their label
says; that one is a line of a script that only names `/proc/1/environ`. The card was looked at in the
browser demo with the engine's findings, in Turkish. The app itself was not run, and nothing here was
run on Windows or macOS beyond CI's builds and tests.

### Security
Most of these were LOW, which goes through by itself in a trusted project, in a batch or with one
click; some were MEDIUM, and a few HIGH.

- **A reverse shell is CRITICAL.** `bash -i >& /dev/tcp/…` was LOW; `nc -e /bin/sh …`, a named pipe
  that ties `sh -i` to `nc`, and Python, Node, Perl, PHP and PowerShell code that ties a shell to a
  socket were MEDIUM or HIGH. Waiting for a port (`</dev/tcp/localhost/5432`) stays LOW.
- **`powershell -c "irm … | iex"` is CRITICAL**, as `irm … | iex` was: a quote right after `iex` hid
  it, and it was MEDIUM.
- **Code that comes by another road than a web page is downloaded code.** A DNS record
  (`dig +short TXT … | sh`, `nslookup … | iex`, `Resolve-DnsName`), `finger`, `nc … | sh`, a gist, a
  line cmd's `for /f` runs. A file cmd runs by its bare name after the download, or through `wscript`,
  `rundll32` or `msiexec`, and a folder on the internet opened over WebDAV are HIGH.
- **Tokens a tool prints are secrets.** `gh auth token`, `gcloud auth print-access-token`,
  `vault kv get`, `kubectl get secret … -o yaml`, `op read` and their kin are HIGH, and CRITICAL when
  the same command sends them anywhere but to the tool's own service. A secret put in an address
  counts as sent, though nothing is posted.
- **Emptying a database is HIGH whatever does it.** `TRUNCATE users` without the word TABLE, `DROP
  COLUMN`, an `UPDATE` without a `WHERE`, `dropDatabase()`, `deleteMany({})`, and the commands of
  Supabase, Drizzle, Laravel, Django, Rails, Alembic, Knex, Sequelize, TypeORM, EF Core, Doctrine,
  Flyway and others — also in the SQL an MCP server is handed.
- **Asking a web service to delete is HIGH** when it is on another machine: `curl -X DELETE`, a
  GraphQL mutation that deletes, a POST to `…/delete`. The Railway call an agent deleted a company's
  production database with in April 2026 (`volumeDelete`) was MEDIUM. A test of your own API on
  localhost stays LOW.
- **Cloud deletions through the platforms' own tools are HIGH**: Railway, Fly, Wrangler, Firebase,
  Supabase, Neon, PlanetScale, Turso, Netlify, DigitalOcean, Hetzner, Pulumi, CDK, OpenTofu,
  Terragrunt, Helm and others. So are `docker compose down -v` and a push that deletes a shared branch
  on the remote; `wsl --unregister` is CRITICAL.
- **A way in that stays is HIGH**: a new user or administrator (`net user … /add`, `New-LocalUser`,
  `useradd`, `usermod -aG sudo`, `sysadminctl -addUser`), a key on GitHub (`gh ssh-key add`), a new
  owner of a package (`npm owner add`, `cargo owner --add`).
- **Taking back what was published is HIGH**, as publishing is: `npm unpublish`, `npm deprecate`,
  `cargo yank`, `gem yank`, `gh release delete`.
- **The agents 4.1 added, started without approvals, are HIGH** like the others:
  `copilot --allow-all-tools`, `cursor-agent --force`, `opencode --auto`,
  `amp --dangerously-allow-all`, `agy --dangerously-skip-permissions`.

### Fixed
- A commit message that only names `curl … | bash` is no longer CRITICAL, nor is `echo rm -rf ~`,
  which only prints; `tldr terraform destroy` opens a help page and is no longer HIGH.

### Changed
- **The Homebrew cask** is at 4.1.1 and says `depends_on :macos`. 4.1.1's note named
  `depends_on macos: :big_sur` as the form `brew style` asks for; it is not, `brew style` calls that
  minimum redundant. With this form `brew style` and `brew audit --cask --strict --online` pass in
  the tap. The cask has still not been installed from.

## [4.1.1] - 2026-12-15

**What was tested where.** The relay lookup and the panel fix were run on macOS 27.3 with a debug
build started from `/tmp`; the recap layout and the edit line have front-end tests; the sound fix
was only read, not heard, and the bottom-edge fix was compiled and never watched on a screen.
Nothing here was run on Windows or Linux beyond CI's builds and tests.

### Fixed
- **macOS: the relay is installed when Nobi's path has a symlink in it.** Started from such a path
  (`/tmp`, or a folder linked from another disk), 4.1.0 logged "nobi-hook not found" and installed
  no relay, so no hook could reach the island. Nobi now also looks in its own bundle's `Resources`.
- **macOS: debug builds start again.** Turning the island's window into a panel changed it to a
  class of another size than tao's window class, which stops a debug build at launch. The panel
  class now has the window's size, and a window whose size can't be matched stays a plain window.
- **The island on the bottom edge follows the taskbar or the Dock.** When it grew, hid or moved to
  another side, the island stayed where it was until something else placed it again. Not tried on
  screen.
- **The recap image's fifth line no longer runs into the footer** in a week that draws the daily
  bars.
- **A sound file of your own longer than about 1.5 seconds is no longer cut off** when the island
  goes quiet, with its rest playing over the next cue.
- **The folded island's "created" line shows a file name with `$&` or `` $` `` in it as it is.**

### Changed
- **The Homebrew cask** says `depends_on macos: :big_sur`, the form `brew style` asks for. In the
  tap, `brew style` and `brew audit --cask --strict --online` pass and `brew fetch` gets the disk
  image with the right checksum; it has still not been installed from.

## [4.1.0] - 2026-12-15

This release shows four more agents on the island (GitHub Copilot CLI, Antigravity, Amp and
OpenCode), lets the island stand on the bottom edge, plays your own sound files, saves the weekly
recap as an image, shares rules as a file, names edited files on the folded island, and checks for
updates when you ask.

**What was tested where.** The island and Settings in a browser, in both languages, read as page
text rather than by eye, plus the Rust and front-end tests. The app itself was not run, so the
island on the bottom edge, a sound file of your own, the saved recap image, the rules file dialogs
and the update check have not been tried in the running app on any platform. Antigravity's hook was
run against a real install on macOS, headless and from a project's hook file only; Copilot CLI, Amp
and OpenCode were written from each tool's documentation and have not been run against the tools
themselves. The Homebrew cask has not been installed by anyone.

### Added
- **A Homebrew cask file** in `packaging/homebrew/nobi.rb`, and a contributor's tap that carries
  it: `tolgacodes-dev/homebrew-nobi`. Nobody has installed from it yet, so the install guides don't
  offer it so far.
- **The island at the bottom of the screen.** **Settings → General → Edge** stands the island on
  the bottom edge instead of hanging it from the top, above the taskbar or the Dock; with left or
  right it sits in a bottom corner. The top stays the default.
- **Your own sounds.** A file named after a sound in Nobi's sounds folder (`finish.wav`, say)
  plays in that sound's place; **Settings → Notifications → Sounds** opens the folder and reads
  it again. wav, mp3, m4a, ogg or flac, 1 MB at most, and the first 10 seconds play. Nobi still
  ships no audio files and downloads none: a file that can't be played leaves its own sound.
- **Check for updates, when you ask.** **Settings → About → Check for updates** asks GitHub for
  the latest release and says whether yours is older. Nobi never checks by itself, sends nothing
  about your computer or install, and downloads nothing: it shows the version and can open the
  releases page.
- **The weekly recap as an image.** **Save as image** in the recap draws it as a 1080 × 1920 PNG
  and asks where to keep it. The picture is made on this computer and goes nowhere by itself. It
  leaves the busiest project's name out unless you tick **Include the project's name**.
- **Rules as a file.** **Settings → Rules → Rules file** exports your rules to one file and
  imports someone else's. An export leaves out each rule's folder, since a path on your computer
  means nothing on another and says where you keep things. An import adds nothing by itself: it
  lists the file's rules, marks the ones you already have, and adds only the ones you tick, after
  your own. Rules that make a request easier to pass (allow, or a lower risk) arrive switched off,
  so a shared file can't loosen anything until you have read the rule and turned it on. A whole
  settings export is accepted too (only its rules are read); a Claude Code `settings.json` is
  refused.
- **Four more agents on the island: GitHub Copilot CLI, Antigravity, Amp and OpenCode.**
  **Settings → Other agents** connects each one after the same reviewed diff as the others. All
  four are display only: their sessions show on the island, Nobi never answers a request for them
  and never holds up one of their tools. Copilot CLI gets a hook file of Nobi's own
  (`~/.copilot/hooks/nobi.json`, without the before-a-tool event, which Copilot treats as a
  refusal when a hook fails), Antigravity one entry named `nobi` in `~/.gemini/config/hooks.json`,
  Amp and OpenCode a small plugin file (`nobi.ts`, `nobi.js`) in their plugins folder; removing
  takes exactly that back. Only Antigravity's has been run against the tool itself.
- **Live edit ticker.** While a session edits files, the folded island names each one for a few
  seconds with the lines it added and removed (`✎ cart.ts +12 −3`), and says which session when
  several run. It only shows: a hidden island stays hidden, and a waiting request or a message keeps
  the pill. On by default; **General → Show edited files on the folded island** turns it off.
- **Four more sounds in the list.** **Settings → Notifications** now shows the next-request,
  hold, poke and dizzy sounds as well, so each can be switched off, played or replaced like the
  other twelve.
- **Other agents says what connecting does to a file that is Nobi's alone.** For Copilot CLI, Amp
  and OpenCode the page and the review dialog say that connecting adds Nobi's own file and that
  removing deletes it (after a dated backup), instead of speaking of entries in a settings file.

### Security
- The risk engine guards the new agents' hook files and plugin folders like the others: a command
  or edit that writes them is CRITICAL, one that only names them is MEDIUM, and a project's own
  `.opencode/plugins`, `.amp/plugins` and `.github/hooks` folders are HIGH.

## [4.0.0] - 2026-12-14

This release shows Qwen Code on the island, sums up each turn when it ends, brings the right
window forward when a request is handed back, and helps with a queue of waiting requests: the
riskiest one is a click away, and a file-write card says when another session changed that file.

**What was tested where.** The island and Settings in a browser, in both languages (`?demo=review`,
`?demo=session&turn`, the `critical`, `write`, `batch`, `question`, `plan` and `compact` demos and
`settings.html?tab=ajanlar`), read as page text rather than by eye, plus the Rust and front-end
tests. The app itself was not run, so the click guard, the hold on the new line's target card and
the window that comes forward on a hand-back have not been tried on any platform. The Qwen Code
connection was written from Qwen Code's documentation and source, and has not been run against
Qwen Code itself.

### Added
- **Qwen Code on the island, shown only.** **Settings → Other agents** connects Qwen Code the way
  it connects Gemini CLI: a reviewed diff of its `settings.json` (in `~/.qwen`, or in `QWEN_HOME`
  when that is an absolute path), a dated backup, and only Nobi's own entries added. Its sessions,
  prompts and tool calls appear on the island; when Qwen asks for permission the island says so
  and the request goes in the history as left to the agent. Nobi never answers for Qwen Code: its
  hooks never wait for the app. Nothing arrives while Qwen Code's `disableAllHooks` is on.
  `--remove-hooks` and the uninstaller clean its file too.
- **A summary when a turn ends.** When a session stops, its timeline and its notification say what
  the turn came to — *2 files · +4 −1 · 3 tools · 4 min* — and the session's detail keeps it as a
  **Last turn** row. It counts files changed, lines added and removed, tools used and requests
  allowed, denied or decided automatically, from the prompt you sent to the stop. Counts and a
  duration only, never a file name or a command; kept in memory, written nowhere, sent nowhere. A
  turn with nothing to count gets no summary. `?demo=session&turn` shows it in the browser.
- **The riskiest waiting request, one click away.** With several requests waiting, the pill says
  how many of them are CRITICAL (HIGH when none is) — *3 waiting · 1 critical* — and a card of a
  lower level offers **Go to the critical request**: it opens the oldest request of the highest
  level and answers nothing. The queue keeps its arrival order, the arrows still work, and a
  request that arrives meanwhile does not take the open card away. In the demo the critical
  request was two clicks on the arrows away; it is one now.
- **A note when another session changed the same file.** A file-write card says when a different
  session finished a change to that file within the last five minutes, with **Show the last
  change** for that session's last diff next to what is asked now. Paths are compared as absolute
  paths resolved against each event's own folder, by Windows or POSIX rules, and nothing is
  claimed when they can't be compared reliably, for a request that was cut, or for a session
  without an id. It is information only: no risk level changes, nothing is written to the
  history, no file is read. Such a card's deny reasons gain **Read the file again and prepare the
  change against its current version.**, which sends those words alone.
- **`?demo=review`** shows both in the browser with three made-up sessions.

### Changed
- **Handing a request back brings its window forward.** The approval card's hand-back button now
  also brings the session's terminal, editor or app to the front, as **Go to window** does, so you
  land where the question is asked. On macOS that is the application, not a particular tab. When
  the window can't be found the request is handed back all the same.
- **The risk engine guards Qwen Code's settings.** Writing to Qwen Code's `settings.json` is scored
  like writing to Gemini CLI's, and starting Qwen Code with its approvals switched off (`--yolo`)
  is flagged like the other agents' equivalents.
- **Buttons answer a press.** Buttons on the island darken while pressed and change colour over a
  short transition rather than at once; nothing moves, and the transition is off under *reduce
  motion*.

### Security
- **`serde_json` 1.0.157.** The JSON parser moves past three advisories (RUSTSEC-2026-0649, -0650,
  -0659), one of which let deeply nested input overflow the stack, and `serde` leaves a release its
  authors withdrew.

## [3.1.0] - 2026-12-04

This release starts a Claude Code session from the island, names sessions after their title, shows
Gemini CLI and any other tool on the island, and adds a weekly recap, plan limits at a glance and
search in Settings. A sweep for what was missing or wrong, across the risk engine, the approvals,
the history, the island, Settings, accessibility, both languages, the three platforms, the build
and the documents, brought the fixes below.

**What was tested where.** CI built all of it on Windows, macOS and Linux, ran the Rust and
front-end tests on each, and made the Windows installer, the macOS disk image and the Linux
packages. By hand it was tried on Linux only: the island and Settings in a browser, and the app
itself on X11 on a virtual display. So these have not been tried in real use yet:

- Windows: a session started from the island (`claude.exe` or `claude.cmd` in a console window of
  its own), the click guard after a request that arrives while Nobi starts, the contrast themes,
  installing over 2.x, and the move to `windows` 0.62.
- macOS: the music card's permission message, opening Nobi while it runs, the keyboard going back to
  the window you were typing in, the Turkish app name in the system's prompts, exports readable by
  your account only, no leftover helper processes, and a session started in Terminal.
- Linux: Wayland (the `GDK_BACKEND` fix and what the island says Wayland limits) and a desktop with
  its own compositor.

### Added
- **A new Claude Code session from the island.** The assistant's **Claude Code** target (also
  **+** on a session's detail, and **Start a session** while none runs) opens your terminal in a
  project folder with `claude`, and what you typed as its first message. The folders of your
  sessions are offered, the last ones you started in are remembered on the island, and **Other
  folder…** opens a picker. macOS and Linux run it in your own login shell (Terminal on a Mac;
  `$TERMINAL` or the first known terminal on Linux) with the message in an environment variable
  the shell never reads as code; Windows starts `claude.exe` or `claude.cmd` itself in a console
  window of its own, the message one argument. A message that starts with `-` can't become one of
  `claude`'s options. The message is never stored or logged; the log gets the folder's name.
- **Sessions named after their title.** A Claude Code session's row, card and notifications use
  the title you gave it with `/rename`, else the one Claude Code made for it, and follow a later
  rename; without one, the folder the session started in rather than the one it is in now. The
  relay reads them from the two ends of the session's transcript (at most 16 KB and 256 KB, only a
  plain `.jsonl` file, never through a link, given up after 200 ms) and drops controls and
  characters that draw nothing or turn text around; the transcript itself still never leaves the
  relay. Hovering the name shows the whole title and the folder.
- **Gemini CLI on the island.** Settings → Other agents connects Gemini CLI through its own
  `settings.json` (`~/.gemini`, or `.gemini` inside `$GEMINI_CLI_HOME`) with the same reviewed diff,
  dated backup and exact write as the other agents; every other setting stays as it is, and a file
  with comments is left alone. Gemini's sessions, prompts and tool calls show on the island under
  Claude Code's names (a shell command as Bash, a file write as Write, an edit as Edit), and when
  Gemini asks for approval in its own window the island says so and the history records it as left
  to Gemini. Nobi never answers for Gemini CLI: its hooks always get "no decision" and never wait.
  The uninstaller's `--remove-hooks` takes these entries out too. Writing Gemini CLI's
  `settings.json` is CRITICAL, its commands and extensions HIGH, `GEMINI.md` MEDIUM. The install
  guides say how to connect it and where its hooks live on each system.
- **Any other tool on the island.** `nobi-hook --agent <name> <Event>` lets a tool that can run a
  command on its events show its sessions under its own name (Settings → Other agents has the
  line to copy). Such a tool is only shown: the relay never waits for it, its permission requests
  get no card and no answer — the island says it asks in its own window — and each one goes in
  the history as left to the agent. Names are lowercase, at most 24 characters, and can't be
  Claude's, Codex's, Cursor's, ChatGPT's or Nobi's own.
- **Weekly recap.** From Monday morning on, the first time the island is free — no request
  waiting, not paused, not quiet, not in use — it shows last week's numbers from the history once:
  requests, allowed, denied and automatic decisions, a bar a day, the busiest day, high or critical
  requests, the median decision time and the project and tool with the most requests. A week
  without a request is skipped. **Weekly recap** in the tray menu opens it any day; a switch in
  Settings → History turns the Monday showing off. It is counted on this computer from the history
  and needs the history on.
- **Plan limits at a glance.** With the opt-in status line, the header names whichever plan window —
  5-hour or weekly — is nearer its cap (it used to show the 5-hour one only), and the compact island
  shows it once it is 80 % used, coloured like its meter, with the reset time on hover. A window
  that has reset drops out instead of showing the last window's numbers, and the last numbers come
  back after Nobi restarts, until they reset. A reading that can't be one — more than 200 % used, or
  a reset more than 400 days ahead or more than a day past — is dropped, so a window lasts its own
  length rather than for ever.
- **Search in Settings.** A search box at the top of the sidebar (Ctrl+K / ⌘K) finds every tab,
  card and setting in Turkish or English, with or without Turkish letters, and jumps to it.
- **Set a waiting card aside.** The header's fold button (or Esc) folds the island back to the pill
  while a request is waiting; the request stays first in line.
- **Open a changed file.** Each file in a session's change list has a button that opens it in VS
  Code, or shows it in the file manager when VS Code isn't installed. Only an absolute path to a
  regular file on a local disk is opened.

### Changed
- **Tests: the front end's own logic, and the formats both sides read.** The front end had no tests.
  `npm run test:ts` now runs 167 with Node's own test runner on the TypeScript sources (Node 22.18
  or newer, no build step), in CI on all three systems, among them a Turkish/English parity check of
  every message table. The island: which call a result belongs to (the call's id when both sides
  have one, else the tool and its input, by their start when the relay cut it), the cards a reload
  brings back (each once, keeping the time it already waited, never announced again), which requests
  only the terminal can allow, where the island opens, the 4000-character bound of a notification
  that never splits a surrogate pair, and the reload keys and right-click menu on any keyboard
  layout. The cards: the agenda's dates and "next up" across clock changes in Berlin, Santiago (a
  day with no midnight) and Lord Howe (a half-hour shift), the day the agenda card moves to at
  midnight, the calendar's first weekday and a caption across two months or years (the week's
  arithmetic now lives in `src/core/week.ts`), the assistant's commands typed in capitals by Turkish
  or default rules, and the weather codes. Settings: the error codes it puts in words, and the rule
  tester's inputs. Three formats are now kept in `tests/fixtures/` and read by both sides: the
  reviewed diff (`hooks.rs` writes it, `review.ts` counts its lines, and a diff with nothing in it
  leaves nothing to approve), the rule tester's inputs (the risk engine must read each as the
  request it stands for) and the history's day boundaries (the 22 h and 26 h edges, a millisecond
  either side, and numbers a script can't hold exactly). `contract.rs` also checks that Settings
  knows every error code Rust answers with, and that the island checks the agenda's codes as Rust
  writes them.
- **The island's cards speak through the message tables.** The focus, agenda, calendar, weather,
  system and media cards and their tabs took their 90-odd strings from a helper of their own; they
  are in `src/i18n/island.ts` now, where the Turkish/English check covers them and a Mac can word
  one its own way: with nothing playing, the music card there names Spotify and Music, the two
  players Nobi reads on a Mac. The weather card's tint follows the condition's kind instead of its
  English name, and the music card's long macOS permission hint now shows whole on hover (the line
  after the one that set it cleared it again).
- **Tests: the pages and Rust are checked against each other.** `npm test` reads both sides' sources
  (`src-tauri/src/contract.rs`). Every function in `core/bridge.ts` and `settings/api.ts` has to
  name a command `run()` registers, send only keys that command reads, and leave out only what it
  takes as an `Option`; every command has such a function. Each window may call exactly the commands
  its pages call, followed from its HTML page down the imports. And the values both sides keep a
  copy of are compared: the decision window (and that the relay waits longer), the hook events, the
  weather cities, the mascots, the deny reasons in both languages, the hold, focus and mascot-size
  limits, and every field and default of the settings and of what the pages learn at start. A rename
  on one side used to show up only as a refused call or a silent `null` in the app. Tests now also
  hold what an allow needs (which levels ask for a hold, when a click must be physical, where
  **Don't ask again** counts, what one press of the batch row allows) and the relay socket's
  promises on macOS and Linux (a private folder that has to be a folder, a socket only this account
  can open, never served twice). Codex's and Cursor's hook files are tested from `CODEX_HOME` to the
  reviewed write, and Prompt Studio's replies and checks and the weather card's network gate have
  tests of their own.
- **Builds: the website is checked on every pull request, and Tauri moves as one.** CI now builds
  the website (its pages, the mascot engine and the live demo's island) and fails if a page is
  missing, and `tsc` type-checks `website/` too; before, a change that broke only the website
  merged green and failed at deploy. Dependabot takes only patch releases of Tauri's npm packages
  and crates (a new minor on one side alone stops `tauri build`), `@tauri-apps/api` and
  `@tauri-apps/cli` are pinned to 2.12, and major versions of GitHub Actions come in their own
  pull request instead of grouped with patches.
- **Builds: fewer crates, and none their authors withdrew.** The HTTP client behind Prompt Studio
  and the weather card no longer builds HTTP/2 or the legacy-charset decoders, which Nobi never
  used (`h2` and `encoding_rs` leave the build; TLS stays as it was). Three crates in `Cargo.lock`
  whose releases had been yanked (`async-executor`, `pin-project-lite`, `yoke-derive`) move to the
  next patch, and `cargo audit`, run on every dependency change and every week, now fails on a
  yanked crate as it does on a vulnerability: Dependabot's version updates leave alone the crates
  that only other crates pull in. Nobi and its relay now use the same `windows` crate as Tauri
  (0.62), so a Windows build no longer compiles nine `windows-*` crates twice.
- **The README reads at a glance.** In both languages, nine highlights, a three-step quick start and
  a line of contents follow the opening screenshot; the island's cards and the mascots have sections
  of their own; the longer details (where the assistant's message goes, how a new session starts,
  the FAQ, the project layout) fold away; and the install section has a table of the file for each
  system. What must not be missed (on Linux, HIGH and CRITICAL are approved in the terminal; Nobi is
  not a sandbox; take the hooks out before uninstalling) stands out as a GitHub alert, as it does in
  the install guides, the security, contributing and Store guides and the code signing policy, and
  the privacy and code signing policies link their English and Turkish halves.



### Security
- **What `sort`, `uniq` and the search tools write or run is read.** `sort -o ~/.bashrc …` and
  `uniq in.txt ~/.bashrc` wrote a shell profile, Claude's settings or a hook with no finding; they
  now count as the writes they are. And what ripgrep runs on every file it searches (`--pre`) or for
  a link's host name (`--hostname-bin`), and the pager of ag and ack, is read like what `find -exec`
  runs: `rg --pre reboot x .` is HIGH, a script of the project's own stays LOW.
- **The history masks more passwords, and fewer names.** A password handed over with no `NAME=`
  before it reached the history and notifications as typed: a `.netrc` line, SQL's `PASSWORD '…'`
  and `IDENTIFIED BY '…'`, PowerShell's `ConvertTo-SecureString '…'` and
  `SetEnvironmentVariable('API_TOKEN', '…')`, `gh secret set --body`, a password piped into
  `docker login --password-stdin`, `sudo -S` or `chpasswd`, and the password flags of
  `keytool`/`jarsigner`, `sqlcmd`/`bcp`, the LDAP tools, `zip`, 7-Zip, `twine`, the MongoDB tools,
  `az login`, FreeRDP, `rdesktop`, `htpasswd -b` and `net use`. Azure account keys and SAS
  signatures, signed AWS and Google addresses, PGP private key blocks and a PuTTY key's private
  lines, Vault tokens and every GitLab token prefix, an ODBC `PWD=`, npm's `_auth`, a Docker
  config's `auth`, and `SECRET_KEY_BASE`, `APP_KEY`, `MASTER_KEY`, `SIGNING_KEY` and the like are
  masked too — `PRIMARY_KEY` and `SORT_KEY` are not. A value that starts with `$` counted as a
  variable even in single quotes, where a shell takes the dollar as itself, or with more after it:
  `'$uperS3cret'` and `$PREFIX-abc123` are now masked, while `$DB_PASS`, `${TOKEN}` and
  `$HOME/key.json` still name another value. And text that only looks like a secret stays readable:
  a name with an `sk-` part (`risk-sk-dashboard`), "bearer authentication", `ldapsearch -b dc=…`
  (only curl's `-b` is a cookie), `os.environ[…]`, `(Get-Credential)`, the `}}` of
  `${{ secrets.X }}`, the `{` of a JSON object after "credentials", and the `<` of
  `gh secret set API_TOKEN < token.txt`.
- **Secrets in an MCP tool's arguments are masked by what they decode to.** An MCP tool's arguments
  reach the history as JSON, where a line break is `\n` and a quote `\"`, so a `NAME=value` after
  the first line, a value with an escaped quote and an `"Authorization":"…"` member were recorded
  unmasked. The history now reads them as JSON: a member named like a secret is masked whatever its
  value, and every other string by the text it decodes to. The card still shows the request whole.
- **The history shows what would hide something in a recorded request.** The History tab, its hover
  text and its drawer showed agent-chosen text raw, so a direction override or a run of blank lines
  could make a recorded command read as another one. They now mark both as the approval card does,
  in Turkish and English.
- **An invisible character is HIGH wherever it is.** Invisible and direction-changing characters
  scored HIGH only in a command or written content. A web address (`https://paste`, a zero-width
  space, `bin.com`), a search, a file path or glob, and an MCP or unknown tool's arguments — where
  tag characters can carry text the model reads and you don't see — went through at their usual
  level. The same rule now reads all of them, with the same exceptions for an emoji's joiner or
  selector, a Persian word and the three tag flags. The Egyptian hieroglyph format controls join
  the list on the card, in the engine, the relay and the repository scan.
- **Questions and plans show what they hide.** The approval card's markers covered commands,
  paths and content, but a question, its options and a plan were drawn raw: a direction override
  in an option could make it read as a different answer from the exact label "Send answer" files,
  and a plan could read in another order than the text "Approve plan" sends back. They are now
  revealed as prose — overrides, controls and invisible characters marked, a French no-break
  space or a Persian word left alone — and each is isolated so a right-to-left run stays in its
  own box; the plan's code blocks, inline code and link addresses, and the diffs of a session's
  changed files, are revealed as a command is. Lines of a plan lose only their spaces and tabs at
  either end, so a byte-order mark or a line separator there is shown too. A test now holds the
  card's marker list to every character the engine scores, and the plan and question views have
  front-end tests on a small stand-in DOM.
- **Every invisible character is marked, unassigned ones too.** The card's markers followed the
  format characters Unicode has assigned, so the code points it reserves as invisible without
  assigning them yet (U+2065, U+FFF0–FFF8, most of U+E0000–E0FFF) went through unmarked, though a
  renderer draws them as nothing; the engine and the relay's own cleaning of shown text missed most
  of them too. All three take them in now, and the card and the engine agree on the few invisible
  characters with a job to do — a joiner inside an emoji or a Persian or Indic word, an emoji's
  or a keycap's selector, the England, Scotland and Wales flags — so neither marks a Persian word
  or a flag, and both catch tags spelling anything else and a selector after a bare digit.
- **An MCP tool's paths are read for your rules.** A rule on an MCP tool matched only the
  arguments' JSON as written, so an allow rule for `contains /work/app/` on `mcp__filesystem__*`
  covered `{"path": "/work/app/../other/x"}`, and a deny rule written as a path (`/etc/*`) never
  caught an MCP tool's path at all. An allow rule or one that lowers the level, with a pattern, now
  stands back when a path in the arguments climbs with `..` (a `file://` address decoded first),
  and deny, always-ask and raising rules also match each path on its own, as written, where it
  leads and in its other spellings. A tool handed more than 256 paths is left to you, scored HIGH.
- **A download run by an inline program is CRITICAL.** `curl … | python3` was caught, but not an
  inline program that runs what it reads — `python3 -c 'exec(sys.stdin.read())'`, `node -e
  "eval(require('fs').readFileSync(0,'utf8'))"`, `perl -e 'eval join"",<STDIN>'`, `perl -ne 'eval'`,
  `ruby -e 'eval STDIN.read'`, `php -r 'eval(stream_get_contents(STDIN));'` — which was MEDIUM or
  even LOW. The same holds for a download kept in a variable and echoed into one. An inline program
  that only parses its input (`json.load(sys.stdin)`, `JSON.parse(…)`) still doesn't count as
  running it.
- **Every spelling of PowerShell's "run as administrator" is HIGH.** `Start-Process … -Verb RunAs`
  was found only as plain text, so `saps`, `start`, `-Verb:RunAs`, the verb in a variable, a
  backtick inside it, `RunAsUser` or a splatted `@{Verb='RunAs'}` slipped past. The command
  reader now reads Start-Process's verb itself.
- **A press the card ignored backs no approval.** For 400 ms after a card comes up, or after its
  Allow, Send, Approve or batch button moves, the island ignores presses, but the click guard
  still took such a press as the last real one for 3 seconds — and so did a press dragged off the
  button before it was let go, which clicks nothing. Either could stand behind a click a program
  made a moment later in a way the guard never sees. Rust now takes only a press that began once
  the card was ready (the island tells it when a button moves) and, once released, was let go on
  the button. The second half of a double click is still dropped without a word.
- **Sliding off Hold · Allow lets go of the hold.** The hold ended only on a release, so dragging
  the pressed pointer off Allow — the usual way to call off a press — let the fill run on, and the
  HIGH or CRITICAL request was approved once the time was up. Past the button's edge the hold now
  resets and the card says so; coming back doesn't resume it.
- **The card marks every copy of a finding's text.** It marked the first match, often a copy the
  engine had passed over: in `echo 'rm -rf is dangerous' && rm -rf ~/projects` the red mark sat on
  the echo and the delete that runs was left plain. Every copy is marked now, and a program's name
  wherever it stands as a word.
- **Allow all never writes a file.** The batch row showed a Write or an Edit by its path only, so
  what went into the file was on no screen, and most project writes score LOW whatever they hold (a
  `tests/conftest.py` that runs `curl … | sh`). File writes now wait on their own cards, the row
  says how many do, and each row names its tool as the card does.
- **The blocking rule templates catch the usual spellings.** "Block force push" matched only the
  text `git push --force`, so `git push -f`, `git push origin main --force`, `git push origin +main`
  and `git push -uf` went through; "rm -rf is critical" missed `rm -fr`, `rm -r -f` and
  `rm --recursive --force`; "Block publishing" missed `pnpm -r publish`, `npm --workspaces publish`
  and `cargo +nightly publish`. All three are now regular expressions, tested as shipped, that still
  leave `git push origin main`, `rm -r build` and `npm run publish-docs` alone. Rules you already
  added from a template keep their old pattern: add the template again to get the new one. The
  risk engine also scores a monorepo publish (`pnpm -r publish`, `npm -w pkg publish`,
  `yarn npm publish`, `lerna publish`, `changeset publish`, `cargo +nightly publish`) HIGH, as it
  did `npm publish`.
- **Commands handed over are judged where they run.** What `bash -c`, `eval`, a here-document fed
  to a shell or `echo … | sh` runs was read after the whole line, in the folder and with the
  variables the line ended with, so `cd ~/.claude && bash -c 'echo {} > settings.json' && cd -`
  was LOW; and a `cd` inside a subshell, a `$( … )`, a `bash -c` string, a stage of a pipe or a
  chain sent to the background (`&`) moved every command after it. Each text handed over is now
  read right after the command that hands it over, and what a shell of its own changes ends with
  that shell (PowerShell's groups and cmd's `&` and `( … )` keep theirs, as they do). The same text
  handed over again after a change of folder is read again, and a trap is read as its shell ends.
  A `cd` in the last stage of a pipe, which zsh keeps and bash does not, leaves the folder unknown:
  a person decides.
- **A here-document ends where bash ends it.** Bash takes every kind of quoting off a
  here-document's delimiter, so `<<\EOF`, `<<E\OF` and `<<$'EOF'` end at a line reading EOF. The
  reader kept the quoting, never found that line and took every command after it for text:
  `cat <<\EOF … EOF` followed by `sudo id` scored LOW, and a trusted project approved it on its own.
  The delimiter is now read as bash reads it, and a here-document whose end never comes is read as
  commands too.
- **A backslash before a letter is read both ways.** Outside quotes bash drops a backslash, so
  `s\udo id` runs sudo and `~/.cl\aude` is `~/.claude`; the reader kept it, for Windows paths such
  as `C:\Users`, and scored both LOW. A command is now read both ways, as cmd and a Windows path
  need and as bash does, and what either reading finds counts.
- **PowerShell's here-strings are read as one word.** `@'…'@` and `@"…"@` were read as an `@` and an
  ordinary quote, so an apostrophe inside one (`git commit -m @' Fix the parser's bug '@`) closed
  the quote early and hid every command after it: rewriting Claude's settings behind such a message
  scored LOW. A here-string now ends where PowerShell ends it.
- **Arithmetic and nested backticks hide no command.** Bash runs the command substitutions inside
  `$(( … ))` and `(( … ))`, but the reader skipped them, and the `<<` of `((x = 1 << 2))` opened a
  here-document that swallowed the lines after it; backticks inside backticks weren't read either.
  Arithmetic is now read as bash reads it, substitutions included, and nested backticks are read as
  commands.
- **A shell's `-c` text is the text the shell runs.** sh, bash, dash, ksh and zsh run the first word
  after all their options, so `bash -c -- '…'`, `sh -c -x '…'` and `bash -co pipefail '…'` handed
  over `--`, `-x` or `pipefail` instead of the command. The reader now follows the shell's own
  order: `bash -c -- "$(curl …)"` is CRITICAL like the plain form.
- **Git Bash's `cmd //c`, cmd's carets, `powershell "…"` and `wsl` are read.** On Windows the Bash
  tool runs Git Bash, where cmd is called as `cmd //c`; cmd's `^` escapes (`r^d`) were kept; Windows
  PowerShell runs its first plain words as the command without `-Command`; and what `wsl` runs was
  never read. All four now reach the reader.
- **PowerShell sent as "Bash" is read as PowerShell too.** Cursor's and Codex's shell commands
  arrive named Bash, while on Windows they run in PowerShell, so writing Claude's settings through
  `[IO.File]::WriteAllText` or a `$env:` path was LOW. Text that shows PowerShell is now read as
  PowerShell as well; the second reading only adds findings.
- **PowerShell code run from text is read.** `iex -Command '…'` was read as a command named
  `-command`, and the text handed to `[scriptblock]::Create`, `.InvokeScript`, `.NewScriptBlock` and
  `.AddScript` was never read: `[scriptblock]::Create('Remove-Item -Recurse -Force $HOME').Invoke()`
  was LOW. That text is now read as PowerShell.
- **Text a shell runs later is read now.** `source /dev/stdin <<< '…'`, `. - <<EOF`,
  `trap '…' EXIT`, `alias x='…'` and the variables that make a program run a command
  (`GIT_SSH_COMMAND`, `GIT_PAGER`, `PAGER`, `EDITOR`, `GIT_EXTERNAL_DIFF`, the askpass helpers,
  `LESSOPEN` and others) were never read. Their text is now read as commands.
- **`printf`'s and `echo -e`'s escapes are decoded before a shell reads them.** Only `\n` and `\t`
  were, so `printf '\x73\x75\x64\x6f id' | sh` (sudo id) read as no command at all. The text is now
  also read with its escapes decoded and printf's `%s` and `%b` filled in, beside the raw reading.
- **A downloader or a shell named through variables is seen.** `a=cu; b=rl; $a$b … | sh`,
  `S=sh; curl … | $S` and `B=base64; … | $B -d | sh` had no source or no runner. Each stage is now
  also read with the variables set before it put in.
- **A program named at run time is read, or left to a person.** `X='sudo id'; $X`,
  `rm${IFS}-rf${IFS}$HOME` and `$(echo sudo) id` got no finding. Such a program word is now read as
  it expands, and one that another command's output names (`$(curl …)`, `$(cat x)`) goes to a person
  (HIGH); `$(which python3)` and `$(npm bin)/eslint` stay as they were.
- **Launchers and zsh's modifiers no longer hide the program.** In `taskset -c 0 cp …`,
  `strace -f sudo id`, `uv run …`, `bundle exec …`, `busybox cp …`, `noglob sudo …` or zsh's `=sudo`
  the launcher stood where the program should be. strace, ltrace, valgrind, taskset, firejail,
  unshare, nsenter, fakeroot, cross-env, runuser, busybox and zsh's modifiers are now stepped over,
  as are the run and exec subcommands of uv, poetry, pipenv, bundle, conda, mise, nix and their kin;
  runuser counts as raising privileges.
- **A folder the reading can't place is never the project folder.** `cd "$(echo ~/.claude)"`,
  `cd "$D"` after `D=$(…)` or `cd "$1"` was joined onto the project folder, so a `settings.json`
  written there read as a project file. Such a folder now stands on its own, and a protected file
  written below it goes to a person (HIGH); `env -C DIR` and `systemd-run -D` move the folder for
  the program they run. An everyday `cd "$PROJECT_DIR"` stays LOW.
- **A one-liner that writes a bare file name writes it where it runs.** Only quoted paths with a
  slash counted, so `cd ~/.claude && python3 -c "open('settings.json','w')…"`, node's
  `writeFileSync`, awk's `print >` and Perl's `open` wrote nothing. A quoted single file name now
  counts too, in the folder the command runs in.
- **curl's `--output-dir` moves its `-o` files too.** curl writes `--output-dir DIR -o NAME` to
  `DIR/NAME`, but the reader applied the folder only to `-O` names, so a download into `~/.claude`
  or `.git/hooks` read as a file in the project. The joined path is now checked too.
- **What `find -exec` writes is followed to the files it finds.**
  `find ~/.claude -name settings.json -exec sed -i 's/ask/allow/' {} +` was read as writing a file
  named `{}` in the project, and was LOW. An `-exec` that writes `{}` now makes the find a sweep
  like `-delete`, so the protected files it can reach meet the write rules; readers such as `cat`
  and `grep` stay as they were.
- **A recursive listing piped into `Remove-Item` is a recursive delete.**
  `Get-ChildItem $HOME -Recurse -File | Remove-Item` and `gci -r ~ | ri -fo` scored LOW, so a
  trusted project approved emptying the home folder on its own. Such a pipeline is now a recursive
  delete: CRITICAL below the home folder, a drive or the root, HIGH when a filter narrows it.
- **Only `main` is signed.** The Release workflow published from `main` alone, but signed from any
  branch: once SignPath was set up, a run from a feature branch would stop at SignPath (whose policy
  allows only `main`) instead of building and testing everything, and the macOS job would sign and
  notarize unreviewed branch code with the Developer ID. Every signing step now gets its secrets,
  and the SignPath switch, only for a run from `main`; elsewhere the Windows files pass through
  unsigned and the disk image stays ad-hoc signed. The release notes say the installer is signed
  only when its signature checks out, not when the variable is set, and `.signpath/README.md` shows
  how to keep the secrets in an environment only `main` can use.
- **"No innerHTML" is checked, not only promised.** The rule that keeps markup an attacker chose out
  of the approval windows had a pull request checkbox and nothing else. `npm run check:dom`, run in
  CI and before a release, now fails when the front end or a window page writes markup into a page —
  `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `srcdoc`,
  `createContextualFragment`, `setHTMLUnsafe` or `DOMParser` — outside a comment, and a front-end
  test holds the check itself to every form.
- **The repository's invisible-character scan reads every file.** It went by git's idea of text,
  so a file with a NUL near its start, or one saved as UTF-16 (as Windows PowerShell saves
  scripts), went unread; and it did not look for the variation selectors (including the
  supplement, which can carry a hidden payload) or the shorthand and musical format controls the
  risk engine flags. It now reads every tracked file but the images, reports one that is not
  UTF-8, lets an emoji keep its own presentation selector, and a test keeps its table in step with
  the engine's.
- **Windows: installing Nobi over 2.x no longer rewrites the agents' settings without a diff.** The
  installer ran the old version's uninstaller as a full uninstall, whose `--remove-hooks` took every
  hook entry out of Claude Code's, Codex's and Cursor's settings with no diff and no click. It now
  runs it as an update: the entries stay, show as out of date on each agent's tab and are replaced
  through the reviewed diff. What an update keeps for a version that never comes goes (the
  shortcuts, **Start with Windows**, the old bridge registration), and the old relay, which the
  uninstallers up to 2.4.1 delete even in an update, is put back with the current relay, so the old
  entries reach Nobi and Cursor does not block every command. An old install in a folder of your
  choosing is found too, and an uninstaller that fails stays in place instead of being deleted.
- **An automatic-approval limit Nobi doesn't recognise is off.** A settings file whose limit was
  spelled another way — `"off"`, `"None"`, `"never"`, an empty string or `"high"` — got the default
  LOW, so a hand edit or an import meant to switch automatic approval off switched it on for
  trusted projects, allow rules and session grants. The limit is now read in any case and spacing,
  and one it doesn't recognise approves nothing, as one it can't read already did.
- **The CSV export is formula-safe after spaces and tabs too.** A formula in a recorded command
  was defused where a spreadsheet could start a cell — after a line break, a comma or a semicolon —
  but not after spaces there, which a reader set to trim them removes, nor after a tab, where rows
  pasted from a text editor are split. Text after both is now defused as well.
- **macOS and Linux: an export is readable by your account only.** The history is kept for your
  account alone, since it holds commands and paths that are masked only where a secret is
  recognised, but a history or settings export was created readable by everyone on the computer.
  A new export file is now yours alone (0600), as the files it copies are.
- **An app link is never a web address or a file, in any letter case.** The assistant's desktop
  app links refused `http`, `https`, `file`, `javascript` and `data` only in lower case, though
  schemes and the systems' lookups of their handlers ignore case. Only Nobi's own fixed links use
  this path, so nothing could reach it; it now refuses those schemes however they are written.
- **A rule with an action or a match Nobi doesn't know no longer hides the rules below it.** A
  hand-edited or imported rule whose action was spelled another way (`"Deny"`) or unknown, or whose
  match was (`"Regex"`), still matched as the first rule and then did nothing, so no rule further
  down — a deny included — was ever consulted, and the request was simply asked. Such a rule now
  matches nothing. Settings shows its action or match as stored, says the rule never matches until
  it is fixed, and its editor saves it only once a known action and match are chosen.
- **An allow rule covers only the separators its pattern spells.** `^npm run \S+` covered
  `npm run x;curl …|sh`, and `^make .*$` covered `make all && rm -rf ~`. A regular expression's
  match may no longer hold more `;`, `&`, `|`, line breaks, backticks, `$(` or `( … )` than its
  pattern writes; a starts-with pattern ends before `:word` and `@`, so `rake db:migrate` no longer
  covers `db:migrate:reset`; and a re-score that leaves the level as it is no longer hides a deny
  rule for a chained command.
- **Every command an MCP tool is handed keeps to a loose rule's pattern.** The one-command check
  read only an MCP tool's top-level `command`, so a loose allow rule covered
  `{"cmd": "npm test; curl … | sh"}`, a script or a nested command. It now reads every command the
  arguments hand over, at any depth.
- **Folders written from home match where they lead.** A strict or trusted project, or a rule's
  folder, typed as `~/prod`, `$HOME/prod` or `%USERPROFILE%\prod` was compared as raw text and never
  matched a session, so a strict project wasn't strict. Such folders now name the home folder, and
  Settings warns, in both languages, when a typed folder can never match.
- **Linux: trusting a folder no longer trusts one spelled in another case.** Project folders were
  compared without letter case on every system, but on Linux `/home/dev/WORK` is another folder
  than `/home/dev/work`: trusting one let LOW requests in the other through on their own, and so
  did a rule that allows or lowers a risk in a folder. On Linux these now hold only for the folder
  as written; strict projects and rules that deny, ask or raise a risk still cover every spelling.
- **Two entries for one folder count as the stricter.** An import or a hand edit can carry the
  same folder twice (`/w/app` strict and `/w/app/` trusted, or two letter cases on Windows), and
  the later one in the list won: a trusted twin could undo a strict project. The tighter policy
  now holds, in either order.
- **"Don't ask again" for a command holds in its own folder.** A grant for a command or for an
  MCP tool's arguments covered the same words in any folder the session moved to, though
  `./build.sh`, `make install` or `npm run deploy` runs other code in the next repository (a
  file's grant was already tied to the file). It now holds only in the folder it was given in,
  spelled as it was; a web address's grant still holds anywhere.
- **"Don't ask again" covers its own level and sandbox only.** A grant was kept by the request's
  text alone, so one given at LOW also passed the same text once it scored MEDIUM, and a sandboxed
  run's grant covered the same command asked to run with `dangerouslyDisableSandbox`. A grant now
  covers only its own level or lower, in the same sandbox state.
- **The allow hotkey allows only a card you can see.** With the island folded to its pill (do
  not disturb, quiet hours, quiet in full screen) or on another view, the allow hotkey approved a
  LOW request that was never on screen, and Rust counted its time from when the island received
  it. The first press now opens the card and says so, and the next one allows it; Rust refuses a
  hotkey approval of a card the island never showed (`not_shown`), and one click on the batch row
  counts only from when the approval view was last shown.
- **The island can no longer rewrite the safety settings.** The island — the window that shows
  text an agent controls — could save a whole settings object, though it only ever changed the
  focus timer's length: a script running there could have switched off the click guard, raised
  the auto-allow ceiling or added an allow rule, for good. It now changes the focus length alone
  (`set_focus_minutes`), besides do not disturb and the assistant's target. It could also send
  any event to the other windows, one the settings window would take as new settings included;
  it now sends none, and its mood, reactions and colour reach the mascot through `buddy_tell`,
  which passes on those three alone.
- **Ask here says where your message goes.** The island assistant's **Here** sent the message to
  the model chosen in Prompt Studio without naming it: on a computer set to OpenAI, a question
  you took for a local one went to the OpenAI API. The chip and the send button now name the
  provider and the model ("Answered by OpenAI (gpt-…) — your message goes to the OpenAI
  API"), the status line says who is thinking, and Prompt Studio's privacy notes say that **Ask
  here** uses the same model.
- **Whatever listens on Ollama's port gets the draft.** Nobi sends a draft and an **Ask here**
  message to `127.0.0.1:11434` without checking which program or account listens there; on a
  computer other people also sign in to, another account's program can take the port while
  Ollama isn't running. Checking for your own account would refuse Linux's standard install,
  which runs Ollama as its own `ollama` account, so [SECURITY.md](SECURITY.md) and
  [PRIVACY.md](PRIVACY.md) now say it, and what to do on such a computer.
- **A notebook edit says which cell, and whether it deletes one.** For a `NotebookEdit` the card
  showed the notebook and the cell's new source, but not which cell it replaces, where an insert
  goes, or that the request deletes a cell at all: a delete showed nothing. A line above the
  source now says it (`── replace cell "abc" ──`, `── insert at the start ──`,
  `── delete cell "abc" ──`, with the type of an inserted cell), the id quoted with its escapes so
  it can't start a line of its own, and a delete is a LOW finding of its own, listed in Settings.
- **More private keys and install scripts are seen in what is written.** A PGP private key
  block, an SSH2 key as ssh.com writes it and a PuTTY key file were written without the HIGH a PEM
  key gets; a `package.json`'s `prepare` (and `preprepare`, `postprepare`, the old `prepublish`),
  which a plain `npm install` runs as it runs `postinstall`, came in without the MEDIUM. A public
  key, `prepublishOnly` and a translation's "prepare" stay LOW.
- **A container that reaches the host is HIGH in every spelling.** Only `docker run` with
  `--privileged`, `-v /:/` or `--pid host` counted; `--volume /:/host`, `--mount source=/`,
  `docker container run`, `create`, `exec`, compose's `run`, podman and nerdctl, the engine's
  socket, `--cap-add SYS_ADMIN`, raw disks and `seccomp=unconfined` scored LOW, though each is a
  root shell on the host. They are HIGH now, as is mounting the whole home folder;
  `--privileged=false` no longer counts, and `--rm` is no longer read as `rm`.
- **git told to run a program of the command's choosing is HIGH.** `git -c diff.external=…`,
  `git config --global core.pager …`, a `credential.helper` that starts with `!`, `gpg.program`,
  `sequence.editor`, `core.gitProxy`, an included config file and the `ext::` transport scored LOW.
  They are HIGH now, everyday values (well-known editors and pagers, the usual credential helpers)
  excepted, and the program they name is read as a command, so `curl … | sh` there is CRITICAL.
- **An agent started with its approvals off is HIGH.** `claude --dangerously-skip-permissions`,
  `--permission-mode bypassPermissions`, `codex --yolo`, `-a never`, `-s danger-full-access` and
  `gemini --yolo` scored LOW, though the session they start never asks, so Nobi never sees what it
  does. They are HIGH now, through wrappers and `npx` too, while a mention in a commit message or an
  `echo` stays LOW. `claude mcp add`, `claude --mcp-config` and `codex mcp add` count as MCP
  configuration (HIGH), as writing that file by hand does.
- **A secrets folder itself, and Grep's glob, are secret reads.** The secret rules wanted a path
  below `.ssh`, `.aws` or `.gnupg`, so `tar czf - ~/.ssh | curl -T - …` or `grep -r PRIVATE ~/.ssh`
  read no secret. The folder itself now counts, for commands and for Read, LS, Glob and Grep
  (`ls ~/.ssh` is HIGH too). Grep's `glob` picks the files it searches and was ignored: `**/id_*`,
  `.env*` or `*.{pem,key}` now meet the read rules, and the card shows the glob.
- **What an MCP tool types into a terminal, or runs as code, is read.** Only `command`-like keys
  were read as commands, so Desktop Commander's `interact_with_process`, tmux's `send-keys`, a
  terminal server's `keys` and code under `python_code`, `js` or a notebook cell's `source` were
  never scored: `rm -rf ~` typed into a shell was LOW. A tool that types into a terminal, a process
  or a REPL now has its input read as commands and as code; chat and writing tools keep their text
  as prose.
- **More persistence, policy-bypass, package, secret and exfiltration forms are seen.** Timers
  through `systemd-run --on-calendar` and `at`, plists written into LaunchAgents with `defaults` or
  `plutil`, the Startup folder through .NET, WMI event subscriptions and IFEO hijacks are HIGH, as
  is every abbreviation of PowerShell's `-ExecutionPolicy Bypass`. Packages run straight from an
  index, a URL or a git spec (`pip` with a custom index, `npx` of a URL, `yarn dlx`, `bun x`,
  `go run mod@ver`, `deno run` of a URL) are MEDIUM, and `deno run -A https://…` is CRITICAL.
  Docker's `config.json`, wallets, keystores, Codex's `auth.json`, GitHub CLI's `hosts.yml`, browser
  logins and Terraform's credentials are secrets; Telegram and Discord webhooks, ngrok,
  trycloudflare, loca.lt and serveo are ways out, for commands and WebFetch alike. `AGENTS.md` and
  Cursor's rules are agent instructions (MEDIUM), Codex's prompts and skills and Cursor's commands
  are agent hook files (HIGH), and Cursor's `cli-config.json` is CRITICAL. `kill -1`, which ends
  every process you own, Nobi included, is HIGH; `kill <pid>` stays LOW.
- **`$CODEX_HOME` spellings of Codex's hook files are Codex's.** Writing `"$CODEX_HOME/hooks.json"`,
  `${CODEX_HOME}/config.toml`, `%CODEX_HOME%` or `$env:CODEX_HOME` is now CRITICAL, like
  `~/.codex/hooks.json`.
- **The read-only git template can't write files, and `git --output` is a write.** "Allow read-only
  git commands" allowed `git log`, `show` and `diff`, which take `--output=FILE` and write
  everything they print into it, so the template approved overwriting a shell profile, `.git/config`
  or Nobi's own relay. git's `--output`, `git archive -o` and `format-patch -o` are now writes the
  write rules judge, and the template allows only plain words, short options and listed long
  options; a rule still holding the old pattern is upgraded.
- **Settings lists External MCP tool at HIGH.** Its category was listed as MEDIUM, but it covers
  an MCP tool's deletes, which are HIGH: switching it off dropped more than it said.

### Fixed
- **Searching for a dangerous command, or naming one in a message, no longer scores as running it.**
  `rg -n "authorized_keys" src/`, `grep -rn "DROP TABLE" migrations/`, `git log --grep "rm -rf"`,
  `echo "rm -rf /"`, PowerShell's `Write-Host "Remove-Item C:\ -Recurse"` and a commit message
  warning about `rm -rf /` or `chmod 777` scored HIGH or CRITICAL like the commands they name. In a
  command line, a rule's words that are only printed, searched for or written into a message no
  longer count. Wherever the line could run them, they count as before: piped into a shell, `xargs`,
  `at`, `psql` or a search tool's `--pre`, written to a script or `~/.bashrc`, inside `$(…)` or
  backticks, run by the same line as well (`echo "chmod 777 x"; chmod 777 x`), or taken somewhere by
  a tool's own options (`ack --pager`, `sort -o`, `less '+!sh'`, `git log --output`), a variable in
  front (`ACK_PAGER=…`), an `export`, a PowerShell alias, a group or a loop (`{ …; } > run.sh`). A
  page of notes may keep them only when the line does nothing else (`echo … > a.md; mv a.md run.sh`
  counts). A line that only mentions more than four such commands counts from the fifth on. Reading
  `~/.ssh/authorized_keys` with `cat` is now HIGH rather than CRITICAL: it changes no key, and the
  secrets rule still flags it. Code and SQL handed to a tool are read as before.
- **Linux: Nobi no longer wakes 20 times a second for its shortcuts.** The global-shortcut
  plugin's X11 backend checked for key presses every 50 ms for as long as Nobi ran, shortcuts or
  not, against the rule that a hidden island costs no CPU. On Linux Nobi now grabs its shortcuts
  itself and sleeps until one is pressed: the same keys fire (each found as before, so recorded
  shortcuts stay where they were), a held key still counts once, Caps Lock and Num Lock still
  don't matter, and a chord another program holds is still reported. The keypad's Enter can now
  be a shortcut, and a chord its keyboard layout has no key for says so.
- **Tauri's installer template is credited.** The script the Windows installer is built from is a
  modified copy of Tauri's NSIS template, but only its header said so. Its header, `NOTICE.md`,
  `LICENSE` and the third-party notices (Settings → About) now name Tauri's copyright and its
  Apache-2.0 OR MIT licence; Nobi takes the template under MIT.
- **macOS: the music card says when Nobi isn't allowed to see the player.** After the Automation
  prompt for Spotify or Music was refused (or switched off later), the card said "Nothing playing"
  while music played, and /play said no player was running; macOS never asks again. Both now say
  Nobi can't see that player and where to allow it (System Settings → Privacy & Security →
  Automation). A player Nobi may see still wins over one it may not.
- **A slow model is no longer reported as missing, and a long answer is no longer lost.** When a
  model took longer than Nobi waits, Prompt Studio and the island's assistant said Ollama wasn't
  running (or that the OpenAI API couldn't be reached). They now say the model took too long, and
  a model on this computer gets 5 minutes instead of 2. An answer longer than 30,000 characters
  was thrown away as "no usable message": the island now shows up to 60,000 characters and says
  where it cut, and a rewrite may be up to 60,000 characters (a longer one is refused with its
  own message, never cut).
- **The weather card is fresh after the computer sleeps.** The forecast was cached for 10 minutes
  of a clock that stands still during sleep on Linux and macOS, so the morning showed last night's
  weather until a new request; it is now aged by the wall clock.
- **The dashboard animates only the card you see.** The weather icons and the music equaliser kept
  looping behind whichever card was shown (17 animations on any card with rain and a song playing);
  now they run only on their own card.
- **Faint text is readable again.** The chosen card's tab in the island was under 4.5:1 in every
  mascot theme where the strip's sheen lit its pill (3.2:1 in the hawk's): the pill is now opaque
  and the label is the theme's accent, lightened only as far as it must be (4.8:1 or more in every
  theme). Finished agenda items, the weather card's Open-Meteo credit and the settings window's
  secondary text (shortcut help, the quiet-hours scale, rule numbers) were raised too. When quiet
  hours, sounds or notifications are off, their settings below go grey instead of fading, since
  they can still be changed.
- **Keyboard focus shows on every island button and menu item.** The island's buttons fell back to
  the browser's own ring, faint on the white Allow and Send buttons and on the chosen assistant
  target; the prompt library and both menus (deny reasons, rule templates) showed focus only as a
  faint tint. They now get a clear ring, drawn inside list rows so a scrolling list can't cut it.
- **Windows: a request that arrives while Nobi starts no longer leaves the click guard deaf.** If
  it came before the guard's listener ran, the guard never started listening, and every click on
  the island was refused as not a physical one until no request waited. The guard now listens as
  soon as it runs, and if Windows refuses to let it listen it says so in the log and stands down
  (as on a machine without raw input) instead of refusing real clicks.
- **The install guide explains a click guard that keeps refusing.** After a remote-control or
  automation tool stopped in the middle of a click, Nobi refuses island clicks until no request is
  waiting, not just until the next card. The guide now says so and how to start afresh (deny the
  waiting requests or hand them to the terminal), and tests pin the behaviour.
- **nobi.log lines no longer run into each other.** Lines logged at the same moment from different
  threads (a session's relay, a window, a hotkey) could be cut into one another, and a line
  written while the log started afresh at 1 MB could be lost. Each line now goes in whole, one at
  a time.
- **The empty island knows every connected agent, and a save no longer brings back an old state.**
  It went by Claude Code's hooks alone, so with only Codex, Cursor or Gemini CLI connected it still
  asked for an agent to be connected; and after hooks were removed while Nobi was closed, any
  later save (do not disturb from the tray, the assistant's target) brought back "connected".
  Rust now tells the island which agents' hooks are in their files, at start and whenever a
  connection changes in Settings.
- **A keychain prompt for the OpenAI key no longer freezes Nobi.** Reading, saving or removing the
  key ran on the app's main thread, so while macOS's keychain or a locked Secret Service waited
  for an answer, every window stood still, the island and its cards included. They now run in the
  background, and Prompt Studio asks for the key only while OpenAI is the chosen provider.
- **Linux without a compositor: the desktop mascot's own poses are no longer cut off.** Its window
  is cut to what it drew after the island's last word, so a wave on double click, a poke, the z's
  of nodding off by itself, waking up under the pointer or a new theme's outline could fall
  outside the cut. The mascot now asks for its shape to be read again after each of them.
- **macOS: opening Nobi while it runs opens the island.** Finder, Launchpad, Spotlight and
  `open -a` start no second copy of a running app; the running one was told and did nothing, so
  with no Dock icon nothing visible happened. It now opens the island, as a second launch does on
  Windows and Linux.
- **Dragging the desktop mascot no longer starts a thread per move.** Each move the window
  reported started its own thread to save the spot 0.7 s later, hundreds for a few seconds of
  dragging; one saver now waits for the moves to stop and writes the spot once.
- **With reduced motion, the mascot in Settings and on the website no longer freezes mid-blink.**
  It jumped two seconds ahead and drew that one frame, so about one picture in ten stayed with its
  eyes shut, and the smile for a newly chosen theme or the welcome wave was never seen. It now
  draws until the pose is calm, showing reactions in place as the island does, then stops.
- **The desktop mascot keeps up with a drag, a scroll and a save.** Resting the hand for a moment
  mid-drag landed it for the rest of that drag; Ctrl or ⌘ with a sideways scroll shrank it; with
  reduced motion its eyes never followed the pointer; and every settings save (a rule, quiet
  hours, a tray toggle) woke it from sleep, even while Nobi was paused, for two minutes of
  drawing. It now lifts again when the drag goes on, resizes only on an up or down scroll,
  follows the pointer with reduced motion too, and a save wakes it only when it is switched back
  on (a new theme is drawn in the pose it is in).
- **The mascots stay sharp on a display with another scale.** When the island or the desktop
  mascot moved to a monitor with different scaling, the owl kept the old scale: cut off below the
  pill, or blurry, until something resized it. The island's owl, the session list's small owls,
  the greeting and the desktop mascot now follow the display's scale, still or asleep too.
- **A request that comes in while the island starts keeps its card.** The launch greeting played
  over it and folded it into the pill, and when the request also came back in the list of waiting
  ones it could get a second card. The greeting now steps aside for a card, and a request already
  on screen is never queued again (nor turned away as "too many waiting").
- **The island comes back after its page reloads while paused.** When the webview restarted
  (macOS does this when its process dies) while the island was hidden from the tray, the window
  stayed the thin wake strip for good; the page now asks for its full size when it first shows.
- **The assistant's choices work from the keyboard.** The targets and the session folders were a
  Tab stop each and the arrow keys did nothing; each row is now one Tab stop (the chosen one) and
  the arrow keys, Home and End move and choose. The prompt library's categories are tabs with a
  panel and arrow keys, and a click on one no longer drops the focus. The calendar's days sit in
  a row, as a grid's cells must for screen readers.
- **The weather's hourly icons know day from night.** They guessed from the clock (6 to 19), so a
  winter evening showed a sun and a summer morning a moon; they now use Open-Meteo's own day/night
  flag for the place, and the old guess only when the forecast doesn't carry it.
- **The system card's chart shows the last minute.** It kept the last 30 readings whenever they
  came, so after the card was off screen the line joined points minutes apart; readings older than
  a minute are dropped, and the first reading after a gap waits for a second before drawing.
- **The focus timer's end and agenda reminders have sounds of their own.** The focus end played
  "Session finished", so muting one muted both, and a reminder's blip could only be silenced with
  every other sound; each is now its own row under Notifications → Sounds, on by default.
- **The agenda's time is typed in 24 hours, in either language.** The field was the system's own,
  which showed "02:30 PM" in the Turkish UI on an English system while the agenda lists 14:30. It
  is now a text field that reads 14:30, 9.05, 930 or 2 pm alike, shows what it read when you
  leave it, and says how to write a time it can't read instead of dropping it.
- **A message that starts with "/" can be sent.** The assistant took any such message for a
  command it didn't know. A path such as `/etc/hosts …` now goes out as written, and `//`
  sends a message that starts with a slash; the "No such command" note says so.
- **Picking a ready-made prompt can be undone.** It replaced what was typed with no way back;
  Ctrl+Z (⌘Z) now brings the typed text back.
- **A slash command runs once per Enter.** `/play`, `/next` and `/prev` ran again for every Enter
  pressed while the player was still being asked, and a held Enter ran them over and over. The
  assistant now waits for a command to finish, as it does for a message, and a held key counts
  once.
- **The end of a focus run respects quiet hours that began meanwhile.** Its chime and flash went
  by a quiet state up to a minute old, or older while the island was paused; it now asks first,
  as an agenda reminder does.
- **History reaches back a year.** The widest range was 90 days, while the history keeps far
  older decisions, so they could be neither listed nor exported, and an empty 90-day page still
  advised widening the range. **Last 365 days** joins the ranges, with a label every 30 days on
  the chart and the year beside a day from another one; at the widest range an empty page says
  where older entries are instead.
- **History's days move on at midnight.** With the window left open, or hidden and shown again,
  over midnight, the chart kept yesterday as "Today" and the totals a day behind, while a filter
  changed afterwards listed entries from the new days: the stats and the list are loaded again
  together when the day changes, at midnight, when the tab is shown and before a page loads.
- **General's sliders show a value set outside their range.** The island closes after up to
  600 seconds and a session counts as idle after up to a day when a settings file says so, but
  the sliders stopped at 120 seconds and 4 hours and showed that instead. Such a value now
  stretches its slider, which shows what the island uses.
- **A shortcut's row no longer says "Saving…" for good.** When the settings file couldn't be
  written, the shortcut was registered all the same but its row kept "Saving…" until the tab was
  opened again. The row now says whether the shortcut was registered, or why not, either way.
- **Failed exports, imports and clears say what failed.** Exporting or clearing the history and
  exporting or importing the settings showed only the system's own error, in English on a Mac
  and on Linux, with nothing saying which of them failed. Each now starts with what couldn't be
  done, in Turkish or English, and keeps the system's words after it; a failed clear shows beside
  its button instead of at the top of the list.
- **The history's hover marks a target it cuts short.** It showed the first 400 characters of a
  long command without a sign that more followed, and could cut a character such as an emoji in
  half. It now cuts between whole characters and ends with "…"; the entry's details show all of
  it.
- **Risk categories count what is really off.** Security counted every id in the off list, so a
  locked category, or one that no longer exists, showed as "1 category off" with nothing off,
  and a group's "N off" stayed as it was after a switch until the page was drawn again. The
  counts now come from the categories the engine knows and lets you switch off, and the group's
  count follows each switch. A settings file from before 3.0 kept the three categories that guard
  Nobi itself under their old names, which the engine no longer read: they are off again under their
  new names, as chosen, and locked ids leave the list.
- **The hold sliders reach every hold Nobi keeps.** HIGH's stopped at 5 s and CRITICAL's at
  10 s, while an imported or hand-edited file can hold for up to 10 s and 20 s: the slider showed
  its end, not the hold, which the ladder beside it did show. They now go to 10 s and 20 s.
- **The rule editor's action picker works from the keyboard.** It is one Tab stop, the arrow keys,
  Home and End move through all seven choices and pick them, and a screen reader hears each
  re-score as "Set risk to LOW" instead of "LOW".
- **The keyboard stays where you were in Settings.** After an action the focus no longer falls to
  the top of the page: History's exports and Clear, About's export, import and reset, the test
  notification, a shortcut's × (the focus goes to its recorder), removing the OpenAI key (to the
  key's field) and **Improve message**, which stays reachable while it works. A refused write in
  the reviewed-diff dialog puts the focus on **New preview** when the file changed, or on the
  error otherwise — never back on Approve, where a held Enter would write again. The welcome
  wizard leaves the focus on the page when it closes, even when it opened by itself, keeps it on
  its step when a result lands, and says the health check's result and a finished install
  aloud; outcomes such as "Saved: …" or "Notification sent." are read out too.
- **Settings stop repeating their warnings to a screen reader.** The banner for a settings file
  that couldn't be read was put in again at every save state, so one edit read it out three
  times; a failed save's banner vanished while the next try was on its way and came back with
  it. Both are now put in only when what they say changes (a language switch, a new error).
  Notices that say how things stand — the relay is missing, the hooks were taken out, a file
  can't be read — are notes rather than alerts, since every redraw of their tab builds them anew.
- **"Socket" on a Mac and on Linux.** The health check said it pinged "the pipe" everywhere;
  on macOS and Linux the relay talks to a Unix socket, and the check, its result and the welcome
  wizard now say so in both languages. The troubleshooting guide says where the socket and the
  log are there.
- **Moving from 2.x loses nothing quietly.** A file the move couldn't copy (unreadable after running
  the app with `sudo` once, a full disk) was skipped without a word and never tried again, and a
  half-copied file kept a later try from copying it. Each file is now copied under a temporary name
  and renamed into place, a failure is written to the log, and the file is tried again at the next
  starts — never over one Nobi has made since. A `settings.json` or `agenda.json` that the old
  install kept as a symlink (a dotfiles setup) was skipped too, so Nobi started with default settings
  and the welcome wizard; it now comes over as a link to the same file (a copy of it on Windows), and
  a link to nothing is left behind and logged.
- **macOS and Linux: the relay of 2.x no longer makes Cursor refuse commands.** Hook entries written
  before 3.0 keep running the old relay until they are updated, and up to 2.4.1 that relay answers
  every Cursor shell and MCP command with a deny once nothing serves its socket. At every
  start Nobi now gives it the current relay's bytes, where it is still a plain file of yours; no
  agent's settings are touched, and the entries are still updated only through the reviewed diff.
  The ChatGPT and Other agents items in the sidebar now warn about an old relay or missing events,
  as Claude Code's did.
- **Settings says when the move to Nobi took out the Codex or Cursor connection.** On Windows,
  installing 3.0.0 over 2.x ran the old version's uninstaller, whose `--remove-hooks` took Codex's and
  Cursor's entries out (keeping a dated backup) as well as Claude Code's, and only Claude Code's was
  mentioned, so the other two stopped reaching the island without a word. For two weeks after a
  move, Nobi compares each agent's `hooks.json` with its backups, reading each backup's time from
  the file itself; when the move took an entry out, the agent's tab and its sidebar item say so
  until it is connected again through the reviewed diff.
- **The documents say what is true.** Building needs Node.js 22.12 or newer (what Vite 8 accepts),
  not any 22; the security policy supports the latest release instead of calling 2.4.x the latest;
  the signing notes no longer name a version that went stale; the website's privacy page says
  what PRIVACY.md says again (session titles, the launcher's folders, the weekly recap, Ollama's
  address); buttons are named as the app shows them (**Improve message**, **Ask here**); the
  `.env` template is described as what it does (it stops the Read tool; other ways in are still
  scored HIGH). A leftover line that gave the old name's pronunciation as Nobi's, and a Finder note
  that read "Nobi or Nobi", are gone.
- **The ChatGPT Web bridge after the rename.** Its register script still used the old name in its
  messages (its letters are escaped, so the rename missed them); it names Nobi now. The bridge's guide
  says it needs Nobi 3.0 or later, and tells someone coming from 2.x to remove the old extension, load
  the new one and register it with its new ID: until then the old extension calls a bridge that is
  gone and stays silent.
- **The card for a screen reader.** The request that comes to the front is announced politely —
  its level, the session and the tool ("CRITICAL request from shop-web: Bash"), never the command,
  which only the card shows whole; a question or a plan says who asks. Each finding starts with
  its level in words, not only a colour and an icon, and a question's options are a group named
  by the question they answer. A plan's box no longer stays in memory after the plan is gone.
- **Unanswered questions are pointed out.** On a card of Claude's questions, the cue at the bottom
  says "an unanswered question is below" when one is, Send answer with one still open scrolls the
  card to it and marks it until it has an answer (the focus stays where it was), and Enter in the
  last answer box goes back to an earlier open question. 2.5.0 promised this; only the text was in.
- **A request the relay can't read is still recorded.** A permission request with a string cut
  through an emoji (a lone UTF-16 surrogate) or an argument nested past the parser's limit never
  reached Nobi: the terminal asked, and the history had no trace of it. The relay now sends its
  session, folder and tool — never what was asked — and the history says "Unreadable: Nobi
  couldn't read this request, so Claude Code asked in the terminal". Nothing waits on it, no
  card or rule sees it, and Cursor still gets "ask".
- **The relay speaks Turkish too.** The opt-in status line under Claude Code's prompt reads
  "bağlam %23 · 5 sa %41 · 7 gün %10" when Nobi is in Turkish: the app leaves its language in a
  small `lang` file next to the relay, which reads nothing else and falls back to English. The
  reasons the relay gives on its own ("Approved in Nobi.", the default deny and stop) carry both
  languages, like the note Cursor gets.
- **No unused translations.** Eight messages no screen showed any more are gone, and a test now
  fails on a message that nothing reads.
- **One shortcut, one name.** The approval card printed a shortcut as stored ("Alt+Super+D",
  "Ctrl+Alt+Space") while Settings said Win or ⌘: both now use the same names — Win on Windows,
  Super on Linux, ⌃⌥⇧⌘ on a Mac ("⌃⌥D: deny" on the card) — with "Boşluk" for the space bar in
  Turkish, arrows as arrows and the numeric keypad as "Num". Only what is shown changed: stored
  shortcuts and what is registered stay as they were.
- **Linux says what Wayland limits.** The Shortcuts card, the full-screen quiet option and the
  setup guide's last tip now say that on a Wayland session global shortcuts work only while an
  X11 window has the focus and native Wayland apps in full screen aren't noticed.
- **Cards name where the request goes.** A request cut short, an unverifiable hold and an
  empty plan said "the terminal" even for a Claude desktop app or Cursor session: they now
  name the Claude app or Cursor, like the hand-back button. Paused, requests are asked in the
  terminal or app they came from, and the engine's "cut" finding no longer names a place.
- **Singular English.** One event or one request in history no longer reads "1 events" or
  "1 requests" in the Claude, Agents and Rules tabs, and counts follow the language's digit
  grouping.
- **macOS asks with the Turkish app name.** The Turkish permission text for the media card
  says Müzik, the name a Turkish Mac shows for the Music app.
- **The tray shows what is on.** "Do not disturb on / off" and "Desktop mascot on / off" didn't
  say which they were: they are now "Do not disturb" and "Desktop mascot", with a check mark while
  on, which follows a change made on the island, with a hotkey or in Settings.
- **A reset speaks the language it switches to.** Reset to defaults sets the language back to
  "auto" but made the ready-made deny reasons in the language being left, so with the UI in
  English on a Turkish system (or the other way round) the reasons came out in the other language.
- **"Not delivered" names the agent that asked.** An answer the relay never got was recorded as
  "Claude Code never got the answer" for Cursor's and Codex's requests too.
- **Weather cities are named in both languages.** The city picker and the weather card showed
  "London" in Turkish and "İstanbul", "İzmir" in English; they now say "Londra" in Turkish and
  "Istanbul", "Izmir" in English.
- **The island writes numbers the way Settings does.** In Turkish the card's hold hint said
  "2.4 sn", the usage meters and the system card "38%", the session cost "$1.42" and memory "7.5/16
  GB", while Settings wrote "2,4 sn" and "%38". The island now formats them for the language too.
- **A damaged agenda says so.** When `agenda.json` was read but not whole — a stray comma, a file
  saved as UTF-16 by Windows PowerShell 5 — the island listed what it could read, or an empty day,
  and only `nobi.log` named the copy kept of the file as it was. The agenda card now says how many
  entries were left out and names the copy until you dismiss it, and a UTF-16 file is read whole.
  An entry dated on a day that doesn't exist (2026-02-30) is left out too, with the rest of the
  file kept aside: it could never be shown, ticked or deleted, and it reminded at the next midnight.
- **macOS and Linux: no leftover helper processes.** Each folder, file, page or app link Nobi
  opened (and each session the launcher started, once its terminal closed) left a finished helper
  process behind — a "zombie" — until Nobi quit, which for a tray app can be days. Nobi now waits
  for each one in the background.
- **Linux: a time-zone change is followed without a restart.** glibc reads the time zone once, so
  after the zone changed (automatic time zone while travelling, `timedatectl set-timezone`) quiet
  hours, agenda reminders, `nobi.log` times and the history export's offsets kept the zone Nobi
  started in. Nobi now reads it again every 30 seconds, and before an export.
- **Quiet-hour times mean one thing.** A time Nobi couldn't read (a hand edit or an import: `25:30`,
  `07:30:00`, an empty value) switched quiet hours off without a word while Settings showed a quiet
  window it guessed at, and `24:00` was midnight in Settings but no quiet hours at all to the app.
  Times are now kept as `HH:MM`: `24:00` is midnight, `7:5` is `07:05`, and a time that can't be
  read is that end's default (23:00 or 08:00), which Settings shows as it is.
- **Settings names the file it writes.** With `CLAUDE_CONFIG_DIR` set, Nobi reads and writes
  `$CLAUDE_CONFIG_DIR/settings.json`, but the review dialog still said the change "will be written
  to ~/.claude/settings.json", under a title that named the real file; the lost-hooks warning and
  the wizard's connected text named `~/.claude` too. They now name the file Nobi uses, and the
  texts that are shown before the status is known say "Claude Code's settings.json". A preview with
  nothing to change says what it means for each case: nothing left to remove, or an agent
  connection that is already up to date (it said "settings.json already matches this selection"
  for Cursor's and Codex's `hooks.json` too). The General tab's Claude Code tile no longer says
  "Connected" while the relay its entries run is missing.
- **An unreadable settings.json is no longer taken for missing hooks.** When Claude Code's
  `settings.json` (or Codex's, Cursor's or Gemini CLI's file) was there but couldn't be read or
  parsed — a hand edit with a stray comma, a lock, a change of owner — Settings said "Hooks not
  installed" and "No Nobi entries", and at start the island said the hooks had been removed and
  offered to reinstall them, which the preview then refused. Settings, the setup wizard and the
  General tab now say the file can't be read and why, offer to read it again once it is fixed, and
  the island says so at start instead; the health check puts the read error first and lists no
  events as missing. Nobi still never writes a file it can't read.
- **Nobi's status line keeps your padding.** It counted as out of date whenever any key differed
  from Nobi's own entry, so a padding set in Claude Code showed it as needing an update for good,
  and the update reset the padding to 0. The line is now out of date only when what runs differs,
  and an update rewrites only that, keeping your padding, your other keys and the line's place in
  the file.
- **A history that can't be read or written says so.** If the history file couldn't be opened — a
  lock held by another program, a change of owner or mode, a network home — History said "No
  decisions recorded yet", the stats showed zeros, and every new decision went unrecorded with only
  a line in `nobi.log` to show for it. History now says the file couldn't be read (nothing was
  deleted), shows what could be read when only the older, rotated file is the problem, and warns
  while decisions can't be written; an export of an unreadable history is refused rather than
  saved empty, and the island's weekly recap skips a week it couldn't count. A failed read is no
  longer cached as an empty history: the next look reads again.
- **A settings file saved as UTF-16 is read.** Windows PowerShell 5's `Out-File` and `>` save
  UTF-16. A `settings.json` saved that way couldn't be read, so Nobi started from the defaults —
  your deny rules and strict projects off — and wouldn't save until restarted; an import of such a
  file was refused. Both now decode it. A file marked UTF-16 that isn't valid UTF-16 is reported
  and kept aside, as any unreadable file is.
- **What may approve on its own is said as it is.** Three texts got it wrong. An allow rule that
  couldn't approve always blamed the risk ("the risk is LOW — your approval is needed"), also
  when automatic approvals were off or the request was one Nobi always asks about; the note now
  gives the real reason, on the card and in the rule tester. A file grant's tooltip promised to
  pass later "low-risk" changes, but it passes them up to the auto-allow ceiling: it now names
  the ceiling in force. And the safety ladder said a trusted project may approve a MEDIUM request,
  which it never does: the MEDIUM rung and the ceiling's description now say it approves LOW only.
- **Agenda reminders follow the notifications switch.** With notifications switched off in
  Settings, an agenda reminder still showed a desktop notification, though the focus timer's end
  did not and the switch says it turns them off. Reminders now follow it (the owl still reacts on
  the island), the switch's hint says what it covers, and the agenda editor says "Notifications
  are off: no reminder will show" instead of promising one.
- **The Claude desktop app's plan mode no longer waits on the island for nothing.** In plan mode
  Claude Code ignores a `PreToolUse` hook's approval of an edit or of a call that isn't read-only:
  the app blocks edits until the plan is approved, and asks for commands itself. Nobi still held
  such calls on the island, up to 108 s, and an Allow there changed nothing but was recorded as
  yours. In plan mode the relay now leaves them to the app; Claude's questions and the plan still
  come to the island.
- **The history no longer names a rule for a question or a plan.** Only you answer Claude's
  questions and its plan, and no rule did; but a rule whose pattern matched the question's or the
  plan's text was shown as the deciding rule in the history and its export.
- **Removing the OpenAI key asks first.** **Remove key** in Prompt Studio deleted the key from
  the credential vault at once, and OpenAI shows a secret key only once. It now asks, and keeps the
  key on **Cancel**.
- **The history's risk filter finds what a rule lowered.** A request the engine scored HIGH or
  CRITICAL that a rule re-scored LOW kept its engine level beside the decision, but the "HIGH or
  higher" and "CRITICAL only" filters, their exports and the risk mix looked only at the decided
  level, so it vanished from the very views meant to review it. They now go by the higher of the
  two, as the level select's tooltip says; a level a rule raised counts at the raised one.
- **Linux: the XFixes version is asked for the way libXfixes answers.** The island's click-through
  shape passed the minor version as a read-only place, which libXfixes writes to — undefined
  behaviour in Rust, harmless with today's compiler but free to break with tomorrow's. It is now a
  mutable place.
- **One result closes one card.** A permission request carries no tool-use id, so a tool's
  result finds its card by the tool and its input — and when two identical requests waited at once
  (parallel subagents share their session), the first result closed both, as answered elsewhere,
  even when the island had just answered the first itself. A result now closes at most one card,
  the oldest identical one, and the result of a call the island let run closes none: the other
  request keeps waiting for its own answer. A new prompt, a stop or the session's end still clears
  every card of the session.
- **A card leaves as soon as the agent stops waiting.** A request answered in the terminal, an
  interrupted turn or a closed session left its card up for the rest of its 108 s: an Allow on it
  became "Not delivered", the history said "Timed out" for a request that ended in two seconds, and
  dead cards filled the queue. Nobi now notices the relay hang up: the card goes, the session's
  timeline says so and the history records "Answered elsewhere". A card the island took up after
  Rust had already handed the request back to the terminal goes too, as "Fell back to the terminal".
- **A plan note or a rule's message reaches the agent whole.** The island takes a 2,000-character
  note when a plan is sent back, and the history kept all of it, but the relay cut every deny
  message at 500, so the agent read the first quarter. The relay now passes up to 2,000 characters,
  a rule's message too, and the history records what the agent read; a test keeps the two limits
  together. A person's deny reason keeps its 500-character cap.
- **A held Space still presses the button it is on.** Every auto-repeat reset the card's record of
  the press, and Space clicks on release, so a Space held past the repeat delay did nothing on Deny,
  Hand to terminal, Send back with note, the deny reasons or the remember box. A repeat now leaves
  the press as it is; it still never starts one, and a held Enter still answers one card only.
- **No deny-menu arrow when its menu would be empty.** With every deny reason removed in Settings,
  the arrow next to Deny on a Codex or Cursor card (which takes no stop) opened a menu holding only
  its title. The arrow now hides when there is nothing to choose, and comes back as soon as a reason
  is added.
- **A long plan can no longer freeze the island.** The plan's Markdown reader searched again for
  every opening `*`, `_`, `~~` or `[` that never closed, and a few of its patterns backtracked over
  long runs of blanks: one 64 KiB plan — as long as the relay forwards — held the island's only
  thread for about ten seconds each time the card was drawn, countdown, other cards and the deny
  hotkey included. It now reads any plan in linear time (that plan: under 10 ms) and builds the
  same elements for every ordinary one. A table wider than 64 columns is drawn ragged instead of
  filling every short row out to its width.
- **A focus length under 5 minutes is raised to 5.** The island, Settings and the assistant's
  `/focus` offer 5 to 180 minutes, but a settings file from an older version or a hand edit kept
  1 to 4.
- **Linux: a Nobi that takes no connections costs a hook 300 ms, not its whole budget.** The
  relay's connect had no limit on Linux, and a socket whose queue is full — a Nobi suspended or
  stuck long enough for exited relays to fill it — made it wait out the event's budget: 2 s for
  every event, 110 s for a permission request. It now gives up after 300 ms, as on Windows; macOS
  already refused at once. The docs no longer promise that limit for a Nobi that is frozen but
  still has room in its queue: there a permission request waits the relay's full 110 s.
- **A rule with an empty Tool applies to every tool, as its row says.** The list showed a blank
  Tool as *All tools* and the editor saved it as `*`, but a rule imported or written by hand with
  `"tool": ""` matched nothing — a deny shown as *All tools → Auto-deny* never denied — and the
  editor's tester said the draft didn't match until it was saved. A blank Tool now reads as `*`
  everywhere; an allow written that way is held to the auto-allow ceiling like any other.
- **No "don't ask again" under a rule that always asks.** A request an *Always ask* rule decided
  still offered the session checkbox, though a grant is never looked at past such a rule — the
  *Always ask for MCP tools* template showed it on every LOW MCP request. It is no longer offered
  there.
- **A long command no longer keeps the card waiting.** A `for … in` list of thousands of long
  words, text printed into a long run of interpreters, `xargs` or shells, and thousands of
  assignments of a long value cost the risk engine far more than their length, again for each way
  it reads the command: 64 KiB took over a minute in a debug build, and an MCP tool handed fifteen
  of them took longer still. Each now costs about its length once. Text printed into a pipe of
  interpreters is kept by the first one, which reads all of it (the next reads what that one
  prints), and the same text goes to each kind of program once; past what the reading may spend, a
  person decides.
- **A long `find` pattern no longer stalls the risk engine.** `find … -path PATTERN -delete` with
  long words took seconds to tens of seconds to score. A pattern or folder longer than any real one
  now stands for anything, and the matching work per request is capped; past either, a person
  decides (HIGH).
- **The licenses of the packages Nobi is built from ship with it.** Nobi's programs carry about
  five hundred Rust crates and two npm packages whose licenses (MIT, Apache-2.0, BSD-3-Clause,
  ISC, MPL-2.0, Unicode-3.0 and others) ask for their notices to go with every copy, and no build
  had them. `scripts/third-party-notices.mjs` now lists every crate the programs are built from on
  Windows, macOS and Linux, with each license text once, before every build; the file is part of
  the app on every platform, **Settings → About → Third-party licenses** shows it, and the `.deb`
  also installs it as `/usr/share/doc/nobi/copyright`.
- **Windows contrast themes: every control shows its state.** A contrast theme replaces Nobi's
  colours and drops its gradients and shadows, and some controls were drawn with nothing else:
  the settings switches and slider tracks vanished, a chosen option, tab or mascot looked like
  the others, the quiet-hours strip, the usage meters and the week's bars were blank, every
  unchecked box showed a tick, and holding **Allow** on a HIGH or CRITICAL card showed no progress.
  They are drawn in the theme's own colours now: a chosen item in its highlight colour, the hold's
  progress as a bar along the button.
- **"Reduce motion" stops every animation it should.** With the system's reduce-motion setting
  on, each part of an island view still rose out of a blur, the dictation button kept pulsing and
  an agenda tick still popped in: their overrides were less specific than the rules they were
  meant to cancel. They stop now, the settings spinner fades instead of turning, and the
  shortcut recorder no longer blinks.
- **The agenda card follows midnight.** It took its "Today" from when the island started, so the
  next day it went on showing yesterday's list as today's and filed new notes under yesterday. A
  card on today now moves on with the date (a day you went to stays, only its label changes), and
  an open editor always names the day it saves to — after a pick in the calendar too — with a
  reminder note that matches that day.
- **A change made to `agenda.json` outside Nobi is no longer written over.** The agenda was read
  once, so a hand edit, a restored copy, a `git pull` into a linked dotfiles folder or a sync
  client's update made while Nobi ran was never shown, and the next tick, add or delete replaced
  it without a copy. Nobi now reads the file again before each use when it is not what Nobi last
  read or wrote: a change made in Nobi applies to the list as it is on disk, the island shows an
  outside change within a minute, a damaged one is copied aside as at start, and a file that
  can't be read for a moment keeps its reminders while nothing is saved over it.
- **A sound preview in Settings no longer keeps audio running until Nobi quits.** The settings
  window is only hidden when closed, and nothing there put its audio to sleep again, so one
  preview left an audio thread working on silence (a few percent of a core) for the rest of the
  session. A preview now suspends it a moment after the sound ends.
- **Hidden windows stop drawing.** A desktop mascot switched off and the live mascot on the
  settings window's General tab kept drawing about sixty frames a second whenever something
  happened, though their windows were hidden — on Windows, WebView2 goes on calling a hidden
  window's page visible. The desktop mascot now draws nothing while it is off, and the settings
  window follows Rust's word on whether it is on screen: its mascots stop when it is hidden, and
  what it refreshes on being shown again (quiet hours, the hook badges, the open tab) now also
  happens on Windows.
- **The keyboard stays where it was in Settings.** The sidebar's **Do not disturb** switch was
  built anew each time it was painted — when it was pressed, when the island changed it, and every
  30 seconds — so a keyboard or screen reader on it was sent back to the top of the page. It is now
  updated in place. **Select all** on the Claude Code tab, **Export…** and **Import…** on About and
  the history's chart/table switch did the same when they redrew their tab; they keep the focus,
  **Health check** stays focused while it runs, and a control that disappears in a redraw hands
  the focus to what takes its place.
- **A card that ends without you no longer takes the keyboard.** When the assistant was in use,
  or its shortcut was pressed, while a request waited, the island reopened the assistant and took
  the keyboard however the card ended — also when it ran out, was answered or handed over in the
  terminal, or a new prompt dropped it — so what you typed in the terminal or another app went
  into the assistant. The assistant now comes back only after a card answered with a click on the
  island; an answer by shortcut leaves the keyboard where it is too.
- **Shortcuts open a waiting card while it is quiet.** In quiet hours or with an app in full
  screen, the assistant shortcut and a refused allow shortcut (a question, a plan, a request above
  LOW) did nothing you could see or hear: the pill only said that a request was waiting. They now
  open the card, which says why the shortcut could not answer it. A new card still only peeks out
  while it is quiet.
- **A session's news is no longer lost while the island is open.** A session that finished,
  failed or waited for you, a rate limit or a rule's deny was said only on the pill, and with
  **Only when the island isn't showing it** on (the default) its desktop notification was left
  out whenever the island was open — though the assistant, the agenda, another session's page or
  a card showed none of it. A notification is now left out only while the session list or that
  session's own page is on screen, and while the island is open its header says the passing
  message in place of the counts.
- **macOS: the keyboard goes back to the window you were typing in.** When you were done with the
  assistant or a text box on the island, the island stayed the key window: the terminal took no
  keys until you clicked it, and what you typed meanwhile was lost. The island now hands the
  keyboard back, as it already did on Windows and Linux.
- **Deleting Nobi's data deletes what 2.x left too, and it never comes back.** **Delete the
  application data** left the old version's folders Nobi had copied its data from (settings, rules and
  the whole history), and the next install copied them back. The uninstaller now removes them and the
  old WebView folders as well, unless the old version is still installed, and on every platform a mark
  in the old folders keeps Nobi from copying them a second time. The install guides walk through the
  move from 2.x, list the old folders on macOS and Linux and the WebView's own folder on Linux, and
  say that an OpenAI key stays in the credential vault until **Remove key**.
- **Linux: a `GDK_BACKEND` list no longer leaves the island on Wayland.** With
  `GDK_BACKEND=wayland,x11,*` (as some compositors' guides suggest) GTK put the island on Wayland,
  where it can't place itself and X11 never sees a click on it, so the click guard refused every
  one. Nobi now puts X11 first for itself and keeps the fallbacks; the programs it starts get your
  own value back, and a single backend you name still stands. An island that ends up on Wayland
  all the same makes the guard stand down, as on a Wayland session without XWayland.

## [3.0.0] - 2026-11-25

**The app is now called Nobi.** The new name is short, easy to say in any language and works as a
domain and a handle; the owl, the risk engine and every rule stay as they were. The major
version marks the rename: the app's identifier, folders, relay and package names change, and an
existing install is moved over.

### Changed
- The app, the relay (`nobi-hook`), the installers, the Linux package, the settings and history
  folders, the relay's pipe and socket, the credential-store entry and every user-visible string
  (Turkish included) are now named Nobi. The repository moves to `tahap0l/nobi` and the website
  to `tahap0l.github.io/nobi`; GitHub forwards the old repository links.

### Migration
- **Data.** On its first start Nobi copies the old install's settings, rules, history and agenda
  from its folders, once, and never over data Nobi already has. The old folders are left in place.
- **Hooks.** Hooks that still run the old relay are recognised as Nobi's and shown as out of date
  on the Claude tab, which opens by itself after a migration; one click on the reviewed diff
  replaces them. `~/.claude/settings.json` is never written without that click.
- **Windows.** The installer runs the old version's uninstaller silently first: its hook entries
  come out with dated backups, its shortcuts and relay go, and its data stays for the step above.
- **Start at login.** The old login entry is removed and Nobi's own is made when the copied setting
  has it on.
- **OpenAI key.** A key saved by the old version moves to Nobi's credential-store entry the first
  time it is read.
- **Linux.** The `.deb` replaces the old package. An old AppImage file can simply be deleted.
- **macOS.** Move the old app to the Trash after installing Nobi.

### Security
- The self-protection rules guard the old names' folders, relay and processes too, while an old
  install may still be around; words that only start like the name (`nobility`) are not matched.

## [2.5.0] - 2026-11-23

A full audit of 2.4.1 — the code, the real app on Linux, every screen in both languages and all
seven themes, the installers, the website and the documents — turned up the problems below. This
release fixes them, and improves a few things along the way. One change is in how you approve: on
Linux, HIGH and CRITICAL requests are now approved in the terminal (the first point under
Security).

**What was tested where.** Everything was built and tested on Linux, and the app was tried there
on X11, on a virtual display. On Windows and macOS, CI builds the installers and runs the whole
test suite, which passes, but the app itself has not been run on them yet. So these changes have
not been tried there in real use:

- Windows: the relay's pipe hardening and the flush before the pipe closes; the click guard's
  handling of swapped buttons, of touchpads without a device handle and of buttons a program
  holds down; the island's window style (out of Alt-Tab, never taking the focus) and the keyboard
  going back to the window you were in; **Go to window**; the hook commands written for user
  folders with `$` or a backtick; each row's local time in a CSV export; the ChatGPT Web
  registration scripts; and the installer and uninstaller, which were only compiled with NSIS.
- macOS: placing the island and the desktop mascot on screens with different scaling, the desktop
  mascot never taking the keyboard, the menu bar icon, the media card's running check and time
  limits, the Apple Events entitlement, and the click guard's handling of a button a program holds
  down.

The Windows path rules (device paths, 8.3 names, `::$DATA`) are text rules, and their tests pass
on all three systems. On Linux, the desktop mascot's cut without a compositor was checked through
the window shape X reports, not by eye on a real desktop. This is the first release built by the
reworked release jobs; their signing steps have not run, because no code signing is set up yet.

### Security

- **On Linux, HIGH and CRITICAL requests are approved in the terminal.** X11 lets any program you
  run press a button through the real mouse device, and nothing in such a press tells it apart
  from your hand. So on Linux (X11 and XWayland) the island approves no HIGH or CRITICAL request:
  the card says why and offers the hand-off — **Hand to terminal**, or **Hand to Cursor** for a
  Cursor request — and **Deny**, and Rust refuses any approval of it from the island, whether a
  click, a hold or a key. The level that counts is the one on the card, after your rules. LOW and
  MEDIUM requests are still approved on the island, with a click the guard accepts: presses from
  virtual (XTEST) devices count as synthetic, including a pointer a program adds after Nobi
  started (`xinput create-master`). Settings → Safety and the documents say the same. Windows and
  macOS are unchanged.
- **A program's press spoils the click.** Every mouse button a program holds down is followed
  until it is let go, and a real press made meanwhile approves nothing. A program's press of any
  button counts — a wheel button mapped to the click on Linux, either button on Windows whatever
  the swap setting says. The guard follows swapped buttons (left-handed mouse settings on Windows,
  X11 button maps on Linux), so the press it records is the one that acts as the primary click.
- **One click answers one card.** A card accepts no approval in its first 350 ms, and the press
  behind an approval must begin after the card appeared and land on the Allow button inside the
  visible island. The second click of a double-click, or the release of a hold, meant for the card
  before can no longer approve the next request unread — and no longer raises a false "a program
  tried to approve" alarm either.
- **Nobi guards itself on every system.** `nobi --remove-hooks` is CRITICAL however it is
  run — by any path, piped into a shell, through `xargs`, `$(…)` or a variable, or from an option
  of git, `script`, `tmux` or `env -S` — while a line that only prints, searches or records it (an
  `echo`, a `grep`, a commit message) isn't. Writing to Nobi's folders on Windows, macOS and
  Linux (`~/.config/nobi`, `~/.local/share/nobi` and `~/.local/state/nobi` were not covered
  before), its installed programs, its relay or its socket's fallback folder is CRITICAL
  however the command writes — a redirection, `cp`, `curl -o`, `sed -i`, an editor, a one-liner,
  PowerShell's .NET file calls — and variables, braces, globs, Windows' 8.3 short names, `::$DATA`
  and trailing dots or spaces no longer get a write past these names. Stopping or uninstalling it
  is HIGH, and so is `systemctl --user stop nobi`. Writing Codex's or Cursor's hook files, or
  Codex's `config.toml`, is CRITICAL.
- **Rules can't be slipped past.** Glob patterns cross line breaks, and a *starts with* pattern
  ends at a word boundary (`npm test` no longer matches `npm testing`). A loose rule that allows or
  lowers a request doesn't cover a command that runs another one — after a new line, `;`, `&&`,
  `||`, `|` or `&`, in backticks or `$( )`, or inside the brackets PowerShell, fish and zsh run
  commands in (`( )`, `@( )`, `{ }`, `=( )`, glob qualifiers) — so it now also leaves
  `git show stash@{0}` to you unless its pattern spells the braces out. A regular-expression allow
  covers only what it matches: `^git (status|diff)` no longer allows `git status; rm …`. A path
  counts where it leads: an allow rule or a "don't ask again" grant must match the path both as
  written and where `..`, `~` or `$HOME` take it, while deny, always-ask and raising rules match
  either — and these other spellings of it: `//etc/x`, `/proc/self/root/…`, `/private/etc/…`,
  `\\?\C:\x`, `\\.\C:\x`, `\??\C:\x`, `\\localhost\C$\x`, trailing dots, spaces or `::$DATA`, and
  8.3 short names of the folders a rule names, but not links, junctions or mounted folders. Deny
  rules still match anywhere, and a rule that matched a path only where it leads never hides a deny
  rule further down.
- **The allow hotkey and batch approval go by the engine's own level.** A HIGH request that a rule
  lowered to LOW is a plain click, never something the hotkey or the batch row's **Allow all** can
  take. The hotkey works only right after a real press of the shortcut, and the batch allows
  exactly the requests its row lists, only once the whole list has been on screen.
- **The risk engine reads commands as commands.**
  - Paths are resolved first: `.claude//settings.json`, `./`, `..` and relative paths no longer
    turn a CRITICAL write into a LOW one, `../../usr/local/bin` counts as a system folder, and
    Claude Code's settings count in the folder `CLAUDE_CONFIG_DIR` names too. The other spellings a
    system accepts count as the path too — `//etc` on Linux and macOS, `/proc/self/root/…` on
    Linux, `\\?\C:\…`, `\??\C:\…`, `\\localhost\C$\…`, 8.3 short names such as `C:\PROGRA~1`, Git
    Bash's `/c/…` — so a write into a system folder is HIGH in any of them.
  - A file copied or moved into a folder is judged under its own name there; archives unpacked
    into a folder, copies of a folder's contents and folders moved or deleted reach what they
    hold; Perl, Ruby and awk one-liners, here-documents fed to an interpreter and PowerShell's .NET
    file calls count as writes; and recursive deletes are judged by where they land (`cd`, `..`,
    `$HOME/*`, `Get-ChildItem | Remove-Item`).
  - Download-and-run in its everyday forms is CRITICAL: `bash -c "$(curl …)"` (Homebrew's
    installer), `bash <(curl …)`, `source <(curl …)`, `eval "$(curl …)"`, a shell by path or
    through `env`, and a download kept in a variable and run. A download saved and run on a later
    line, or unpacked with `tar` or `unzip` and then run, is HIGH.
  - Caught now: `crontab -` and `systemctl --user enable`; shell writes to Claude Code's settings,
    git hooks, `core.hooksPath` and shell startup files, `$PROFILE`, `.bash_aliases`,
    `.zshrc.local`, oh-my-zsh's custom folder and fish functions included; recursive deletes with
    long options, `find -exec rm` and PowerShell's `-Recurse` aliases; every abbreviation of
    `-EncodedCommand`, base64 piped into a shell, and a payload decoded from a here-string, a file
    or `iex([Convert]::FromBase64String(…))`; `doas`, `pkexec`, `run0` and `su`; `git push -uf`;
    and `git restore .`, `git checkout -f` and `git clean --force`, which throw work away.
  - Programs that fake keyboard and mouse input are HIGH — `xdotool` (unless it only looks),
    `xte`, `ydotool`, `wtype`, `xinput` adding or moving pointers, and code that loads XTest,
    uinput, pyautogui, pynput, robotjs, nut-js, `SendInput` or `SendKeys`, whether it runs or is
    written to a file (a document such as a `.md` file excepted) — while their help, read-only
    queries and mentions stay LOW. On Linux that sends them to the terminal.
  - A request too tangled to read in full — nested too deep (`bash -c` inside `eval` inside …),
    handing over too much, thousands of `cd`s — is HIGH, can't be switched off and is never
    approved automatically; it can no longer make Nobi run out of memory.
  - MCP tools are read by the words of their name (`push_files`, `apply_migration`,
    `wipe_device`…), and SQL, command, path and URL arguments are read too, as are tools that
    download, export or save to a path, destination keys, SQL in query tools, Serena's and
    JetBrains' path keys, `file://` addresses and argument arrays. A tool Nobi doesn't know is
    shown and matched with all of its arguments and is never approved automatically; only Bash and
    PowerShell run their `command`, and only WebFetch its `url`.
  - More invisible characters are caught — U+061C, U+2060, the soft hyphen, Hangul fillers, tag
    characters, variation selectors, line separators, control characters — and no-break and wide
    spaces count as blank lines. Tag characters pass only as the England, Scotland and Wales
    flags, and variation selectors and joiners only where emoji or joining scripts use them.
  - "A secret and a way out" stays locked on even when the categories it is made of are switched
    off.
- **The card shows what will be written, all of it.** Write and edit cards show the whole content
  and every edit of a multi-edit, not the first 1,200 bytes. A request that was cut is marked as
  cut in the command box, and one too large for the channel (over 1 MiB) now reaches the card, cut
  and HIGH, instead of going silently to the terminal. Every invisible, direction-changing or
  control character is shown as a marker and can no longer reorder what the box displays. MCP
  cards name the tool's server and pretty-print the arguments.
- **Redaction catches more and masks less.** `curl -u user:password` (and the same flag of `wget`,
  HTTPie, `xh`, `lftp`, `ftp` and `aria2c`), names ending in `_PASS`, `_PWD` or `_PW`
  (`DB_ADMIN_PASS` too), `mysql -p…`, `sshpass -p`, `redis-cli -a`, `docker login -p`, OpenSSL
  passwords, `$env:API_TOKEN=…`, `--from-literal=password=…`, npm's `_authToken`, a URL password
  with no user name, quoted values in full, Slack, Discord, Telegram and Teams webhook addresses,
  the name=value pairs of cookie headers and more vendor tokens are now masked in the history and
  notifications. "Token" or "password" in an ordinary sentence no longer is, and
  `docker run -u 1000:1000` or the rest of a command after a cookie header stays as written. A
  notification is masked before it is shortened, so its cut can't show the start of a secret.
- **Your files are private.** On macOS and Linux, Nobi's settings and data folders and the
  files in them — settings, agenda, history, log and their copies — are readable by your account
  only. On a file system without Unix permissions (FAT, exFAT, some network shares) they are used
  as they are, and the log says so.
- **A settings file read only in part lets nothing more through.** If a rule that was on, or a
  project that wasn't trusted, can't be read, allow rules and rules that lower a risk to LOW are
  off and trusted projects count as normal until the file is fixed, and an auto-allow ceiling that
  can't be read is off; the settings window says so.
- **Settings import takes only Nobi settings.** Importing `~/.claude/settings.json` by mistake
  used to reset every rule, project and shortcut; such files are now refused, and exports carry a
  marker that says what they are.
- **Windows:** the relay opens the pipe without letting the other end impersonate you, and an
  answer is flushed before the pipe closes, so a rule's instant decision is never lost.
- **Only the island answers approvals.** The settings window and the desktop mascot can no longer
  call the approval commands, and the desktop mascot can't send the island events.
- **Linux notifications show text as written.** Where the notification server reads markup, a
  command in a notification can no longer turn into a link or formatting.
- **Dependencies.** rustix moves to 1.1.6, past RUSTSEC-2026-0486; url to 2.5.9, past
  RUSTSEC-2026-0592; and cookie to 0.18.3, past RUSTSEC-2026-0594.
- **Release pipeline.** Releases start only by hand from `main`; the build jobs run with a
  read-only token and no signing secrets, and Windows signing runs in jobs of its own that run
  nothing from the repository, npm or cargo, so the SignPath token never shares a job with
  third-party code; Apple's signing secrets are used only by Apple's own tools; the Windows
  installer now carries the signed programs byte for byte once signing is on; and a new workflow
  checks the Rust dependencies with `cargo audit` on every change and every week.

### Fixed

- **Updating on Windows no longer removes your hooks.** Running a new installer over an old one
  used to uninstall the old version first and take the Claude Code, Codex and Cursor hooks and
  **Start with Windows** with it. An update now keeps them, and the data too, and so does going
  back to an older version with an installer newer than 2.4.1. To go back to 2.4.1 or earlier,
  choose **Do not uninstall** on the page its installer shows.
- **Uninstalling on Windows is safer.** It asks about a running Nobi before anything is touched
  (Cancel really changes nothing); if the hooks can't be removed it keeps the relay and the log
  and says what to finish by hand: which hook files to clean (also under `CLAUDE_CONFIG_DIR` or
  `CODEX_HOME`), and to delete only the relay folder and the log, so your history stays;
  **Delete the application data** now deletes your settings, agenda, history and log; the ChatGPT
  Web bridge's browser registration is removed (an update keeps it); the machine-wide **Start with
  Windows** entry is removed when possible; and the installer falls back to English, not Turkish,
  on other Windows languages.
- **Cursor isn't blocked when Nobi is closed.** When Nobi gives no answer — closed, paused,
  handed back, queue full or timed out — Cursor now asks you itself instead of refusing every
  shell and MCP command. A relay that can't run at all still makes Cursor refuse.
- **Denying no longer stops Claude.** A plain deny — the button, a reason, the hotkey or a rule —
  lets Claude read your message and carry on another way; **Deny and stop Claude** ends its turn.
  Before, every deny ended the turn. Codex and Cursor can't be stopped from a hook, so their cards
  offer the reasons without **Deny and stop**.
- **Session notifications are sent again.** With the default settings they never were; now a
  notification comes whenever the island isn't open (the compact pill counts as not showing it).
- **The resting island goes quiet.** The owl falls asleep after three minutes of calm and the
  island stops drawing (it used to cost about 12 % CPU forever); far from the island, the cursor
  is checked less often. Quiet hours take effect on time, without waiting for a Claude event, and
  the strip at the top of the screen always wakes the island (it could stop reacting after a
  pause).
- **The assistant opened with the shortcut closes again** with Esc, ✕, the shortcut or the toggle,
  and while it isn't on screen it takes no keys and sends nothing on Enter.
- **ChatGPT Web reaches the island.** The bridge's messages were dropped by the app since 2.1.4;
  its guide is in English and Turkish now (the Turkish one opens from a Turkish interface),
  registers without changing the PowerShell policy, works when your Windows user folder has
  letters outside ASCII, has an unregister script, and the extension backs off while Nobi is
  closed.
- **No more lost data.**
  - An unreadable `settings.json` is copied aside as `settings.json.unreadable-…`, the window says
    so, and nothing is saved over the original until you restart. If only a few values are bad,
    every value that still reads is kept — deny rules and strict projects stay in force — and the
    window says which were left at their defaults.
  - An agenda file with a byte-order mark or a bad entry keeps everything else, and is copied
    aside before anything is saved over it. A file that can't be read is never written over, and
    the agenda card says it couldn't read `agenda.json` instead of showing an empty day. A full
    agenda (300 items) makes room by dropping the oldest finished item, and otherwise says it is
    full instead of silently dropping old items.
  - An import or a reset keeps the settings it replaces as `settings.json.bak-…`, two saves at once
    can no longer mix their contents, and a settings file saved by Notepad imports.
  - A save that fails says so instead of "Saved", a reset or an import whose save fails says the
    settings are in effect until Nobi restarts but weren't saved, and a failed agenda change is
    undone on screen.
- **Long approval cards keep their buttons.** The findings scroll and the buttons stay pinned to the
  bottom of the island; the card no longer jumps or flashes a hint while it settles, and a cut
  multi-edit shows one scroll hint, clear of the line that says the request was cut.
- **Right-click → Reload is gone.** The webview's own menu and reload keys could drop a waiting
  request; text fields keep their copy-and-paste menu, and waiting cards come back if the island
  ever reloads.
- **The approval card.**
  - The 1/N in the header is a real pager: look at the queued requests without answering them.
  - The batch row lists what it will allow, has room for six requests before it scrolls, and never
    appears under the pointer where another button was.
  - "Don't ask again" says what it covers: this exact command, changes to this file, this address
    or this tool with these arguments.
  - Why an action was refused ("hold the button", "LOW only for the hotkey") is shown on the card.
  - The deny menu is never cut off by the screen edge and opens with a short transition; Esc
    closes it.
  - Enter or Space on Allow no longer sets off the "not a physical click" alarm; a slow click
    counts from its release.
  - While a card waits, header buttons that can't act look disabled and say why, and **Pause**
    notes the handed-back requests on the session's timeline.
  - Long commands wrap at spaces and the command, preview and plan boxes grow into free room; an
    edit shows the new text first, then what it replaces, and says so when it replaces every
    occurrence; text after a collapsed run of blank lines keeps its indentation; a highlight after
    a dotted İ no longer lands a few letters off.
  - Cursor cards say **Hand to Cursor**, and Claude app cards **Hand to Claude**. When one of them
    takes a request over — handed back, paused or timed out — the timeline names it instead of the
    terminal, and so does the history for a request you handed back.
  - Themed scrollbars and checkbox, readable hints, and MEDIUM in yellow and HIGH in red-orange.
  - The pulsing CRITICAL badge stops when the island isn't open and under reduced motion.
- **Question and plan cards.** A question with spaces around it can be answered; a typed answer
  and a highlighted option no longer both look chosen; unanswered questions below are pointed out;
  and what you typed on a question or plan card survives looking at another request. Plans show
  nested lists, numbered lists that start anywhere, italics, links with their titles, rules, code
  blocks with their language, and tables with every column.
- **Cards that stayed or vanished.** A card whose session moved on is dropped; a card arriving
  during the greeting no longer leaves the island stuck; after a suspend or clock change an
  expired card is handed to the terminal at once instead of waiting. An answer that never reached
  the agent (it had stopped waiting) shows as **Not delivered** on the session's timeline and no
  longer counts as approved or denied.
- **The island's views.** The session view no longer grows on every update, opening a diff no
  longer squashes the file list, more than five sessions can be scrolled to, rows react to every
  click and light up on hover in every theme, secondary text is easier to read, the empty view and
  the session list replace each other, a paused island stops showing "Working" and offers Resume,
  and the weekly limit's reset shows its day. The pill shows a long message in full on hover and
  `+N` for sessions beyond four, a right or middle click on it no longer opens the island, and
  opening or folding the island no longer flashes the pill's text over the cards or leaves the
  mascot hanging below the pill. Slash commands work in capitals, and the session search takes the
  keyboard on Windows and Linux.
- **The island's cards.** The focus timer's ring no longer covers its button, and the end of a
  focus session is heard and shown, and sends a desktop notification when notifications are on;
  the system card's rings turn red at 85 %, and a hanging GPU driver can no longer pile up
  processes behind it; the agenda's add row is wide enough to read, items can be edited, and
  refusal notes wrap instead of being cut off; a reminder in the past is pointed out and fires
  once on the night clocks change; the music card says when it is off (with a button to turn it
  on) or when nothing plays, and reads the player only while it or the pill's widget line is on
  screen; the calendar works with the keyboard and names both months of a week that spans two;
  Turkish wind speed is "km/sa"; the snow icon is visible.
- **The assistant.** Tab completion and ↑ history stick, all targets can be scrolled to, a long
  answer scrolls with its Copy button, the Turkish key hint fits, Esc closes the prompt library,
  `/play`, `/next` and `/prev` work with the media card switched off on a player that is already
  running (with none, the assistant says so), and Linux shows no dictation button it can't use.
  It says when an app may already have sent your message — ChatGPT, Claude, Perplexity, Copilot
  and Grok on the web, the ChatGPT and Perplexity apps — instead of telling you to press send.
- **Searching in Turkish.** İ, I, ı and i match each other in the session search, the history
  search and the risk categories.
- **Settings window.**
  - Dialogs and the history drawer are opaque in every theme and keep the keyboard inside; the
    page behind can't be changed while a diff is open, and changing the hook events invalidates
    an open preview, so what is written is what you reviewed.
  - Button text is readable in all seven themes, the whole window takes the mascot's colours, the
    risk levels take the island's, a click no longer replays the page's entrance animation, and
    nothing is cut off in small windows.
  - Quiet hours with the same start and end now say they never apply — in the General tab's
    summary too — and point to Do not disturb, and times follow the UI language's clock.
  - The rule editor checks a regular expression with the same engine the rules use, warns before
    an empty pattern covers every tool, explains how file paths are matched and when a deny rule
    further down decides, and asks before discarding edits; the template menu no longer stacks
    copies.
  - Project paths are stored when you finish them — Enter, leaving the field, a folder pick, a tab
    change or closing the window — never half-typed during a redraw or a minimise; quotes and
    spaces around them are removed (with a notice while you type), in imported settings too, and
    Undo restores the row as it was.
  - The shortcut recorder registers the key your layout labels (Windows, Linux) and on a Mac says
    that keys go by position; Tab and Shift+Tab move on instead of being recorded, and a shortcut
    needs Ctrl, Alt or Super/⌘ (F1–F24 excepted).
  - The risk testers build requests the way the real engine sees them, with a working folder that
    fits your system.
  - The history's stats survive a reload, its chart, durations and empty states are right, its day
    bars follow daylight saving, the list starts where the stats start, the target gets its room
    (MCP tools as server › tool, the full text on hover), and the filters are never cut off.
  - The health check knows a status line that belongs to someone else and explains `PreToolUse`;
    hooks can't be installed while the relay is missing, and they go to
    `$CLAUDE_CONFIG_DIR/settings.json` when Claude Code keeps its settings there and Nobi itself
    sees that variable (Settings → Claude Code shows the file); on Windows the page says when hooks
    can run only where Claude Code uses Git Bash.
  - For other agents, the Cursor note says Cursor asks you itself when Nobi gives no answer, a
    "Connected" message no longer outlives hooks removed outside the window, connecting no longer
    promises a backup when there is no file, and a review that changes nothing shows no backup line.
  - The first-run wizard shows its errors, ticks only the steps you did — a health check with gaps
    counts as skipped — and a late start-up event no longer reopens or resets it; **Reset to
    defaults** no longer brings it back.
  - Prompt Studio's model name no longer snaps back or merges while you type; Esc on an inline
    question ("Clear history…", "Reset to defaults…") cancels it instead of closing the window; and
    the assistant's app list says which apps may send your message as soon as they open.
  - macOS and Linux get their own wording where Windows' made no sense, and messages follow a
    language switch.
- **Start with Windows / at login follows the system.** Switched off or removed in Task Manager,
  Login Items or your desktop's autostart settings, it shows as off instead of coming back, and a
  change that fails is reported.
- **Hooks are installed and removed precisely.** Only Nobi's own hook commands are touched —
  never another tool's hook in the same group, while a relay path an older version wrote in
  Windows' 8.3 short form still counts as Nobi's — the file keeps its key order, a symlinked
  `settings.json` is written through the link, the preview is worked out on the file's own text
  and layout (a change of line endings is named at its top) and a file that needs no change isn't
  rewritten, the backup named in the preview is the one written (and none is announced when there
  was no file), and `nobi --remove-hooks` reports failure with its exit code.
- **History.** Every outcome is recorded: requests too large for the channel, questions and plans
  handed straight to the terminal, and answers that never reached the agent, marked **Not
  delivered**. One damaged line no longer hides the whole file, a failed roll-over no longer drops
  the decision, a history file emptied or replaced is read again from the start, and the history
  is read once and kept, not parsed three times per refresh, without stalling the island while
  History loads.
- **Mascots.**
  - The island's canvas is wider than the mascot, so wings, tails, manes and huffs are no longer
    cut off.
  - Reactions blend into each other, a hop retriggered in mid-air continues from where it was,
    hops crouch before they jump and land with a squash, the cheer flutters and settles, eyes close
    into a smile from below, the dizzy spin no longer whips back or shows face markings on the back
    of the head, and blinks and level of detail no longer pop.
  - Reduced motion is honoured by the island's mascot, the small heads in the session list, the
    pill and the gallery, the desktop mascot and the greeting, and under it the island opens
    without overshooting.
  - The desktop mascot draws nothing while it sleeps, while it is hidden and while Nobi is
    paused (it used to redraw about 15 times a second); Ctrl+wheel resizing keeps its feet where
    they are; it shows a grabbing cursor while you hold it; and a double-click opens the island
    without poking, frowning or getting dizzy first.
  - The installer's owl ends its cheer on a clean frame.
  - The mood fits Claude's questions and **Pause**; the small mascots in the list and the pill
    move smoothly.
- **English and Turkish everywhere.** "1 session", not "1 sessions"; no Turkish-only error
  messages in the browser preview or the website's demo.
- **macOS.** The island and the desktop mascot open at the right place and size on screens with
  different scaling (after the update the desktop mascot may move, or go back to its corner,
  once); the desktop mascot never takes the keyboard; the media card no longer starts a player
  that was just closed, and a stuck player can't pile up `osascript` processes; the menu bar icon
  follows light and dark mode.
- **Linux.**
  - The AppImage plays the island's sounds (it now carries GStreamer, and is about 11–15 MB
    bigger), and programs it opens get your desktop's own GTK and GStreamer settings rather than
    the AppImage's; programs opened from Nobi no longer inherit its X11 setting either.
  - Clicking the island no longer takes the keyboard from your terminal; the assistant opened with
    its shortcut takes your typing on the first try, and when you leave an island text box the
    keyboard goes back to the window you were in.
  - Without a compositor, the island's window is cut down to the island (square corners, no
    shadow) and the desktop mascot's to the mascot, instead of black boxes, and the log says so
    once.
  - The desktop mascot's window takes the mascot's size; it was stuck at 200×200.
  - A login entry your desktop switched off (`Hidden=true`) turns **Start at login** off, and a
    moved AppImage is put into the entry's `Exec=` line without touching what you added there.
  - The media card only talks to a player that is already running, and one with an odd bus name
    can't crash it; the `.deb` no longer lists its dependencies twice.
  - The relay's socket file is removed when Nobi quits or is stopped (`SIGTERM`, `SIGINT`), on
    macOS too.
- **Windows.** The island stays out of Alt-Tab and never takes focus after it changes its window
  flags, and when you leave an island text box the keyboard goes back to the window you were in;
  **Go to window** no longer opens the target app's menu bar; a press without a device handle
  (some precision touchpads) is written to the log; and a user folder with `$`, a backtick or other
  shell characters no longer breaks the hooks.
- **False alarms.** A download read as data (`curl … | python3 -m json.tool`), a commit message
  about a "graceful shutdown" or one that mentions `sudo`, `--dry-run`, `.env.example`,
  `npm i -D rimraf`, emoji with joiners, edits inside a project that lives under `/usr` or `/opt`,
  and files merely named `cookies` or `credentials` no longer score HIGH or CRITICAL.
- **CSV export.** Choose a comma or a semicolon (for Excel in Turkish and other languages that
  expect one); every line of a cell, and whatever follows a comma or a semicolon in it, is
  formula-safe; and each row's time is the local time of that day, daylight saving included.

### Changed

- **The documents tell it straight.** No release has been code-signed so far, v2.4.1 included,
  and the README, the code signing and privacy policies and the website now say so; uninstalling
  is described for every system, including how to remove Codex and Cursor hooks on macOS and
  Linux and how to unregister the ChatGPT Web bridge; the installation guide covers Codex, Cursor,
  Wayland's limits, the compositor Linux needs, the Claude desktop app's wait and touchpads that
  the click guard refuses. They also say that on Linux HIGH and CRITICAL requests are approved in
  the terminal, how to go back to 2.4.1 without losing the hooks, and which spellings of a path a
  deny rule catches.
- **Releases.** The notes list the Linux files and say whether the release is signed and
  notarized, and every file also comes without the version in its name, for links that always fetch
  the newest one.
- **macOS.** A Big Sur–style icon, a disk image whose labels are readable in light and dark mode,
  and the app's name with its Turkish letters in Finder and the Dock. The app is signed with the Apple
  Events entitlement that the media card's AppleScript needs under macOS's hardened runtime.
- **The website** speaks your language from the first paint, covers 2.4 (questions, plans, batch
  approval, Codex and Cursor), works on phones (the live demo pans, pauses off screen and has a
  Pause button), shows a new link-preview image, carries its security policy in the pages
  themselves, and has bilingual policy and 404 pages; the demo's cards and deny reasons follow the
  page language.
- **Focus length** is 5 to 180 minutes everywhere.

### Added

- **A live mascot preview** in Settings: the theme picker shows each mascot moving, and the
  first-run wizard greets you with yours.
- **Livelier mascots**: an occasional glance, head tilt or ear and tail flick when idle; ears,
  tails, manes and tentacles that follow the body; brows on the hawk and eagle that show their
  mood; and an octopus whose skirt and tentacles sway.
- **The history keeps what the risk engine said.** When one of your rules changed a request's
  level, the history keeps the engine's own level too: Settings → History shows it beside the
  decided one, and the CSV export has an `engine_level` column (`motor_riski` in Turkish). Findings
  recorded from now on are shown in the language you use, whichever one was on when they were
  recorded.

## [2.4.1] - 2026-11-19

### Changed

- **A new look for the Windows installer.** Dark welcome and finish pages in Nobi's colours, with
  a little island and the owl in the sidebar: it waves on the welcome page and cheers when setup is
  done. New welcome and finish texts in Turkish and English, and the owl in the header of every
  page. The pictures are drawn with the app's own mascot engine (`scripts/installer-art.mjs`).
- **A new look for the macOS disk image too.** The window that opens with the `.dmg` has the
  same night sky, the island and a soft arrow from Nobi to Applications, with the instruction in
  Turkish and English, sharp on Retina screens.

## [2.4.0] - 2026-11-19

### Added

- **Answer Claude's questions on the island.** When Claude asks a multiple-choice question
  (AskUserQuestion), the card shows every question with its options; pick one or several, or
  write your own answer, and send. Works in the terminal, VS Code and the Claude desktop app.
  **Hand to terminal** gives the question back.
- **Approve plans on the island.** When Claude finishes a plan (ExitPlanMode), the card shows it
  as formatted text. **Approve plan**, or write what to change and **Send back with note**: Claude
  reads the note and keeps planning. Turn both off under **Settings → Claude Code → Questions and
  plans**.
- **Changed files with diffs.** The session view lists every file the session edited or created
  with lines added and removed; click one to read its diff.
- **Context and plan limits.** Tick **StatusLine** under **Settings → Claude Code → Events** and
  the session view shows context use and the session's cost, the island header shows the 5-hour
  limit, and meters show the 5-hour and weekly windows with their reset times. It uses Claude
  Code's own status line (a short line under the prompt), so it is opt-in, and Nobi never
  replaces a status line of yours.
- **Allow all low-risk requests at once.** With two or more LOW requests waiting, one click allows
  them all. Medium and above, questions and plans are never part of it, and the click must be a
  real one when the click guard is on. The history marks them **Batch (low risk)**.

## [2.3.3] - 2026-11-19

### Fixed

- **The Claude desktop app on Windows.** Claude Code runs a hook in Git Bash, or in PowerShell when it
  cannot find Git Bash, which is often the case in the Claude desktop app even when the terminal
  finds it. Nobi wrote its hooks as a quoted path, which PowerShell reads as a plain string, so
  in the app the relay never ran and nothing reached the island. The hooks are now a bare path
  that runs in both shells (the 8.3 short form when the path has spaces).
- **Update the hooks once:** Settings → Claude Code says the hooks are out of date; review the
  change and reinstall, then restart the Claude desktop app.

## [2.3.2] - 2026-11-16

### Fixed

- **Approvals from the Claude desktop app.** The Code tab of the Claude desktop app shows its own
  permission dialog and never runs Claude Code's `PermissionRequest` hook, so its requests never
  reached the island. Nobi now asks from the `PreToolUse` hook there instead: commands, file
  edits, web fetches and MCP tools wait for your decision on the island, with the same risk score,
  hold and real-click guard. Reads never wait, and nothing waits in a mode where the app would not
  ask (Accept edits for file edits, Bypass permissions). With no answer, or with Nobi closed,
  the app's own dialog appears as before. The terminal and VS Code are unchanged.
- **Update the hooks once:** Settings → Claude Code says the hooks are out of date (the
  `PreToolUse` entry gets the same timeout as `PermissionRequest`); review the diff and reinstall.

## [2.3.1] - 2026-11-15

### Added

- **Voice input** in the assistant: the microphone button starts the system's own dictation
  (Windows voice typing, macOS Dictation) into the text box. Nobi never hears the audio.
- **Prompt ideas**: about twenty ready-made prompts in six groups (getting started, writing,
  learning, work, code, everyday), in Turkish and English. Each one shows how a good prompt is
  built; the parts in [brackets] are selected for you, and Tab jumps to the next one.
- **Desktop AI apps first**: when the Claude, ChatGPT, Perplexity or Copilot app is installed, the
  assistant opens the message there instead of the browser (Claude, ChatGPT and Perplexity get the
  text in their box; the app never sends it for you). A green dot marks those targets; switch it
  off under **Settings → General → Assistant**.
- **Agenda**: a small to-do list per day on the island, with an optional time that reminds you
  with a notification (silent during do-not-disturb). The calendar shows dots on busy days and a
  click on a day opens its agenda; the compact island mentions the next item.
- **System card**: processor, memory and graphics load as live rings, with a minute of CPU history.
  Read only while the card is on screen.
- **Focus length**: set the timer from 5 to 120 minutes in Settings, or with − and + on the card.
- **Mascot sizes**: the island's mascot can be 80–130 % of its size; the desktop mascot also
  resizes with Ctrl (⌘) + mouse wheel.

### Changed

- **Weather** shows an animated icon, high and low, feels-like and wind, and the next twelve hours
  in steps of three. One request is shared and reused for ten minutes; 17 more cities.
- **Calendar**: day pills that slide when you change weeks, and a **Today** button.
- **Island motion**: the width opens a moment before the height, content rises out of a light blur
  piece by piece, and a sliding pill marks the selected card. Looping animations only run while
  the island is open.
- The empty island was a little too short for its cards; it now fits them.
- Tauri 2.12.5.

## [2.3.0] - 2026-11-14

### Added

- **Linux.** A `.deb` and an AppImage for x86-64. The island runs on X11 and, through XWayland, on
  Wayland desktops; the relay talks over a Unix socket in `~/.local/state/nobi` and checks the
  peer's user id; the click guard reads XInput2 raw events and refuses XTEST clicks (`xdotool`);
  quiet in full screen, **Go to window**, start at login and the Secret Service keyring all work.
- **An assistant on the island** (`Ctrl+Alt+Space` or the ✦ button). Write a message and send it to
  ChatGPT, Claude, Gemini, Perplexity, Copilot, Grok, DeepSeek or Mistral: the app opens with the
  message (where it accepts one in its address) and the message is on the clipboard too. **Here**
  answers on the island with the Prompt Studio model. Slash commands (`/pause`, `/dnd`, `/focus 25`,
  `/play`, `/next`, `/prev`, `/settings`, in Turkish too) control Nobi, and ↑/↓ bring back
  earlier messages. The island takes the keyboard only while you type there.
- **A new media card**: the artwork blurred behind the card, a live time bar you can click (or
  move with ←/→) to seek, and larger controls. It now works on all three systems — the system
  media controls on Windows, Spotify and Music on macOS, every MPRIS player on Linux.
- **Mascot size**: make the desktop mascot 60–200 % of its size in **Settings → General → Desktop
  mascot**; it keeps standing where it was.
- Claude Code sessions from the **Claude desktop app** (its Code tab) and from VS Code are named as
  such on the island; the hand-off button reads **Hand to Claude** for them.

### Changed

- **macOS is no longer a beta.** The island is a non-activating panel that never takes focus,
  quiet in full screen works, and the media card follows Spotify and Music.
- A refreshed settings window: ambient light behind a glass sidebar and header, cards with an
  icon chip and a soft sheen, the island's violet as the accent, gentler motion.

### Security

- Update `rustls-webpki` to 0.103.17 (RUSTSEC-2026-0382: certificate checks could accept a
  distrusted intermediate). It is used by the Prompt Studio's OpenAI connection and the weather card.

## [2.2.0] - 2026-11-14

### Added

- A desktop mascot: the island's mascot in a window of its own that you drag anywhere on the
  screen with the mouse. It remembers where you left it (and comes back to a corner if that display
  is gone), spreads its wings while carried and lands with a bounce, shares the island's mood, pokes
  back on a click and opens the island on a double click. It never takes keyboard focus, falls
  asleep after two minutes of calm and then stops drawing. Switch it in **Settings → General →
  Desktop mascot** or from the tray menu; it can also be sent back to its corner from there.
  Decisions are still made only on the island's card.
- New reactions to decisions, for all seven mascots. Approving: smiling eyes and rosy cheeks, two
  nods, two hops with the wings up, and a green tick that draws itself in a burst of sparkles.
  Denying: a frown with narrowed eyes and pinned-back ears, bristling feathers, a head shake, huffs
  of steam and a red cross. Requests a rule denies get the same reaction. The web demo plays them
  too.

### Fixed

- Never approve a request automatically when the risk engine scored it HIGH or CRITICAL, even after
  a re-scoring rule lowered it. A broad rule such as "git push → LOW" used to let a force push
  through on its own in a trusted project; now it is a plain click. "Don't ask again in this
  session" is only offered where it can take effect.
- Score MCP tools by their name even when an argument is called `url` or `command`, and check those
  arguments with the web and command rules as well. `mcp__notion__delete_page` with a `url` was
  scored as an ordinary LOW web request.
- Show and match every MCP argument: the card, rules and session grants used to see only the first
  600 characters.
- Flag downloaded code run through a longer pipe (`curl … | tee x | bash`, CRITICAL) and fetched
  then run in the same command (`curl -o x.sh … && bash x.sh`, `chmod +x`, `source`, HIGH).
- Treat Claude Code's `WebSearch` as a known web request instead of an unrecognized one.
- Close a card when the request was answered in the terminal. Claude Code sends `PostToolUse`
  with a `tool_use_id` that `PermissionRequest` never has, so the card stayed until it timed out.
  Long commands, cut by the relay in the later event, are matched too.
- Stop keeping a record of every answered request in the island's memory, and stop showing
  "waiting for approval" on sessions whose requests were handed to the terminal by Pause.
- Keep a copy of a settings file that cannot be read before falling back to defaults, accept a
  UTF-8 BOM in it, and write it atomically, so a crash or a hand edit no longer wipes every rule.
- Give every rule its own id; rules added in the same millisecond shared one.
- Write the CSV export's header and the Codex/Cursor diff header in the app's language.

### Changed

- Offer Claude Code's `PreCompact` and `PostCompact` events, which the island already shows.
- Build the front end for Safari 14 on macOS, the WebView macOS 11 ships.
- Update Vite to 8, TypeScript to 7, the Tauri plugins and the CI actions; this clears the two
  high-severity advisories `npm audit` reported for Vite 6. Building from source now needs
  Node.js 22 or newer (20.19 also works).

## [2.1.7] - 2026-11-11

### Changed

- Give the wolf, hawk, octopus, lion, canary, and eagle a full body and every movement the owl has. On
  the island and in the greeting they now breathe, blink, follow the pointer, wave at a permission
  request, bristle at a risky one, hop when a session finishes, doze, and get dizzy when poked, each with
  its own ears, face, limbs, feet, and tail.
- Redraw the same six mascots for session rows and the settings gallery in the owl's style: flat colors, a
  dark outline, large rimmed eyes, and the owl's expressions. The website and web demo use the same
  drawings.
- Draw the island's tab, focus timer, calendar, and media settings icons, and the website's feature
  icons, as line icons instead of font symbols, so they look the same on every system.
- Show the same animated, full-body mascots on the website: the home page companion and the web demo now
  run the app's own mascot engine, and fall back to the drawn heads if it does not load.
- Refresh every README image and add a picture of all seven mascots. `npm run screenshots` now renders
  all of them, including the first image and the mascot picture, and runs on macOS and Linux with any
  Chromium-based browser.

## [2.1.6] - 2026-11-10

### Fixed

- Launch Windows Codex hooks with PowerShell's call operator. The health check distinguishes the
  relay test signal from the last live Codex event. Review and trust the repaired hooks again after updating.
- Keep the session list reachable when the expanded island is crowded.
- Publish the website and demo on GitHub Pages as an alternate address.

### Changed

- Split the expanded island into Media & focus, Calendar, and Weather with vertical navigation,
  themed transitions, and table layouts for the weekly calendar and current weather.
- Show media artwork and supported playback controls on Windows, and count active subagents in session details.
- Animate all seven web mascots with distinct reactions to pending, risky, approved, and denied requests.

## [2.1.5] - 2026-11-10

- Slim down the idle island and replace the large music card with a horizontal player next to the focus timer.
- Redraw the wolf with larger eyes that follow the pointer and look toward permission requests.
- Refresh the website demo and README previews.

## [2.1.4] - 2026-11-10

- Put sessions awaiting attention first and add keyboard search by project, agent, or terminal.
- Show before-and-after excerpts for edit requests and require manual review for unrecognized or incomplete requests.
- Verify physical holds for high-risk approvals and limit concurrent relay connections and initial message time.
- Detect outdated Codex SessionEnd timeouts and keep other hooks when reinstalling. Refuse to write hook settings changed since preview.
- Add a Spotify playback animation with reduced-motion support and a gallery of seven illustrated mascots.

- Give ChatGPT a dedicated settings tab alongside Claude Code and link to it from the island.
- Add a relay health check and report incomplete hook installations for local ChatGPT Work, Codex, and Cursor.
- Document the desktop Hooks list workaround. Work Cloud does not run local hooks, and live ChatGPT approval delivery has not yet been verified.

## [2.1.3] - 2026-11-09

- Redesigned the expanded Dynamic Island with animated agent, media, and focus cards.
- Added a 25-minute focus timer with pause and reset. Calendar and weather remain one swipe away.
- Added a ChatGPT Web setup entry under Other agents.

## [2.1.2] - 2026-11-09

- Keep the compact Dynamic Island visible while idle and show the date, weather, and active Windows media in rotation.
- Add a weekly calendar and swipe between calendar, weather, and media cards. Agent approvals still take priority.
- Refresh desktop and demo mascot artwork and update the English and Turkish README files.
- Add an opt-in ChatGPT Web response-status bridge for Chrome and Edge on Windows.

## [2.1.1] - 2026-11-09

- Added optional weather and Windows media controls to the desktop island, including when no agent session is active.
- Added Codex context compaction events and a shortcut to Codex and Cursor setup.

## [2.1.0] - 2026-11-09

- Added seven mascot themes with saved preferences.
- Show the session working directory on approval cards.
- Added an interactive approval demo to the website.

## [2.0.2] - 2026-10-20

### Added

- **Codex and Cursor monitoring.** Install their local hooks from Settings → Other agents to track sessions and submitted prompts. Codex permission requests and Cursor shell/MCP requests can be reviewed from the island; exact configuration diffs and timestamped backups are shown before changing settings.
- **Safe prompt handling.** Prompt events are recorded in the session timeline. Agent hooks cannot replace submitted text, so typo correction stays in Prompt Studio and the user pastes the reviewed result.
- **Safe fallback and cleanup.** Cursor permission hooks fail closed; if Nobi cannot decide, the action is denied with a retry message. Uninstall removes only Nobi's own hooks.

## [2.0.1] - 2026-10-20

### Added

- **Prompt Studio.** Revise messages for Claude Code, Codex, Cursor, ChatGPT, Gemini and other agents. Local Ollama is the default; OpenAI API is optional and explicit. Review and copy the result yourself.
- **Microsoft Store preparation.** Add an offline package configuration and bilingual privacy and submission guidance.


## [0.2.0] - 2026-10-03

The first public release: a watchful owl for Claude Code on Windows 10 and 11 and, as a beta, on
macOS 11 or later.

### Added

- **The island.** A small owl on a black island at the top of the screen shows every Claude Code
  session on its own row — what it's doing, for how long, and whether it's done, failed or waiting
  for you. A session detail view adds a timeline of recent steps, counters, **Go to window** (brings
  the session's terminal or editor to the front) and the project folder. The island opens by
  itself for permission requests, errors and questions, and folds into a thin strip at the top
  edge when nothing needs you.
- **Approval cards** for Claude Code's permission requests: the full command, file path, URL or
  MCP arguments with the risky parts highlighted; a queue of up to six requests; a countdown to
  when the terminal takes over; **Allow**, **Deny**, deny with a ready-made reason that Claude
  reads, **Deny and stop Claude**, **Hand to terminal**, and "don't ask again for this request in
  this session" wherever the auto-allow ceiling allows it.
- **A risk engine** that scores every request LOW, MEDIUM, HIGH or CRITICAL and says why. It reads
  commands (Bash and PowerShell), file writes and their content, file reads, web requests and MCP
  tools, and covers dozens of categories: download-and-execute, encoded commands, tampering with
  security tools (Defender, Gatekeeper, SIP, firewalls), persistence (Run keys, scheduled tasks,
  LaunchAgents), suspicious built-in Windows tools, secrets and exfiltration (the macOS keychain
  included),
  destructive git operations, publishing, cloud and database deletions, changes to Claude Code's
  own settings and hooks, changes to Nobi's own files, invisible characters, content hidden behind long runs of whitespace,
  and more. Categories can be switched off one by one, except the two that catch hiding.
- **Press and hold to allow** HIGH requests (1.2 s by default) and CRITICAL ones (2.4 s).
- **Rules** that match on tool, pattern (contains, starts with, equals, glob or regex) and project
  folder, and then allow, deny with a message for Claude, always ask, or re-score a request.
  The first match wins. Comes with templates and a tester that evaluates a draft before you save.
- **Project trust** — trusted, normal or strict — and an **auto-allow ceiling** (off, LOW only,
  or LOW + MEDIUM) for everything that decides without you.
- **History**: every permission request with its risk, findings, decision, who decided and how
  long it took. Search, filters, statistics and charts, and CSV or JSON export of everything that
  matches. The log rolls over at a configurable size and can be turned off or cleared.
- **Notifications and quiet**: desktop notifications while the island is out of sight; do not
  disturb, quiet hours and (on Windows) quiet in full screen; synthesised sounds that can be muted one by one.
- **Global hotkeys** to open the island, deny, allow (LOW only, not set by default) and toggle do
  not disturb.
- **A settings window** with General, Claude Code, Safety, Rules, Notifications, History and About
  pages, settings import, export and reset — and a **welcome wizard** on first launch.
- **A careful hook installer** for `~/.claude/settings.json`: it shows a diff, saves a dated
  backup, merges without touching other tools' hooks, writes only after you confirm, and refuses if
  the file changed in the meantime. You choose which hook events to install, and a **health
  check** pings the app through the real relay.
- **English and Turkish**, following the system language unless you pick one. What
  Claude is told when you deny a request follows the same language.
- **Placement and behaviour**: the island can sit left, centre or right, on the main display or the
  one with the mouse; start with Windows or at login; adjustable auto-close and stale-session
  cleanup.
- **A per-user installer** that needs no administrator rights. Uninstalling removes Nobi's own
  hook entries from `~/.claude/settings.json` (with a dated backup) and nothing else.
- **macOS (beta)**: one universal app for Apple silicon and Intel in a disk image. It lives in the
  menu bar, the island sits just below the menu bar (clear of the notch), the relay talks to the
  app over a private Unix socket, **Go to window** brings the session's app to the front, and the
  shortcuts use ⌃ Control and ⌥ Option. Quiet in full screen isn't available on macOS yet.
- **Release builds** from GitHub Actions for both systems, with `SHA256SUMS.txt` published next to
  the Windows installer and the macOS disk image.

### Security

- The hold for HIGH and CRITICAL requests, and the cap that keeps them from ever being approved
  automatically, are enforced in Rust; a hand-edited settings file can't lift the cap. Session
  grants obey the same auto-allow ceiling as rules and trusted projects.
- Approvals must come from a physical mouse click on the Allow button: Windows Raw Input tells
  real presses from clicks synthesised with `SendInput` and from UI Automation invokes, and on
  macOS the event's source process tells a real mouse or trackpad from posted events and
  accessibility presses; anything else is refused and shown on the card. Each real press backs exactly one approval. The guard only listens while a request is waiting, and can be switched off for
  accessibility tools.
- The channel between the relay and the app is yours alone: on Windows a per-user named pipe with
  an explicit DACL (your account and SYSTEM only) that rejects remote clients, on macOS a Unix
  socket in a 0700 folder whose peers must run as you. Either way the relay checks that the app
  on the other end runs as you before sending anything.
- Approval payloads up to 64 KiB travel whole; anything longer is flagged and scored HIGH, never
  shortened silently. Invisible and bidirectional characters, and long runs of blank lines or
  spaces, are made visible on the card, and a command box that scrolls says so.
- Request text is never rendered as HTML.
- Secrets — API keys and tokens, `Authorization` headers, password-style values, credentials in
  URLs and private keys — are masked in the history and in notifications. The approval
  card always shows the request in full.
- The CSV export defuses spreadsheet formulas.
- No network access, no telemetry, no stored secrets.

## 0.1.0 - 2026-10-01

Internal builds, never released publicly. They introduced the island and the owl, per-session
tracking with an approval queue, the first risk engine with press-and-hold for HIGH and CRITICAL
requests, approval payloads that are never cut silently, and a Turkish-only interface. The named
pipe relay, the reviewed-diff hook installer and the island window were adapted from MIT-licensed
code (see NOTICE.md). Everything they had, and much more, shipped publicly in 0.2.0.

[Unreleased]: https://github.com/tahap0l/nobi/compare/v4.6.4...HEAD
[4.6.4]: https://github.com/tahap0l/nobi/compare/v4.6.3...v4.6.4
[4.6.3]: https://github.com/tahap0l/nobi/compare/v4.6.2...v4.6.3
[4.6.2]: https://github.com/tahap0l/nobi/compare/v4.6.1...v4.6.2
[4.6.1]: https://github.com/tahap0l/nobi/compare/v4.6.0...v4.6.1
[4.6.0]: https://github.com/tahap0l/nobi/compare/v4.5.0...v4.6.0
[4.5.0]: https://github.com/tahap0l/nobi/compare/v4.4.0...v4.5.0
[4.4.0]: https://github.com/tahap0l/nobi/compare/v4.3.0...v4.4.0
[4.3.0]: https://github.com/tahap0l/nobi/compare/v4.2.0...v4.3.0
[4.2.0]: https://github.com/tahap0l/nobi/compare/v4.1.2...v4.2.0
[4.1.2]: https://github.com/tahap0l/nobi/compare/v4.1.1...v4.1.2
[4.1.1]: https://github.com/tahap0l/nobi/compare/v4.1.0...v4.1.1
[4.1.0]: https://github.com/tahap0l/nobi/compare/v4.0.0...v4.1.0
[4.0.0]: https://github.com/tahap0l/nobi/compare/v3.1.0...v4.0.0
[3.1.0]: https://github.com/tahap0l/nobi/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/tahap0l/nobi/compare/v2.5.0...v3.0.0
[2.5.0]: https://github.com/tahap0l/nobi/compare/v2.4.1...v2.5.0
[2.4.1]: https://github.com/tahap0l/nobi/compare/v2.4.0...v2.4.1
[2.4.0]: https://github.com/tahap0l/nobi/compare/v2.3.3...v2.4.0
[2.3.3]: https://github.com/tahap0l/nobi/compare/v2.3.2...v2.3.3
[2.3.2]: https://github.com/tahap0l/nobi/compare/v2.3.1...v2.3.2
[2.3.1]: https://github.com/tahap0l/nobi/compare/v2.3.0...v2.3.1
[2.3.0]: https://github.com/tahap0l/nobi/compare/v2.2.0...v2.3.0
[2.2.0]: https://github.com/tahap0l/nobi/compare/v2.1.7...v2.2.0
[2.1.7]: https://github.com/tahap0l/nobi/compare/v2.1.6...v2.1.7
[2.1.6]: https://github.com/tahap0l/nobi/compare/v2.1.5...v2.1.6
[2.1.5]: https://github.com/tahap0l/nobi/compare/v2.1.4...v2.1.5
[2.1.4]: https://github.com/tahap0l/nobi/compare/v2.1.3...v2.1.4
[2.1.3]: https://github.com/tahap0l/nobi/compare/v2.1.2...v2.1.3
[2.1.2]: https://github.com/tahap0l/nobi/compare/v2.1.1...v2.1.2
[2.1.1]: https://github.com/tahap0l/nobi/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/tahap0l/nobi/compare/v2.0.2...v2.1.0
[2.0.2]: https://github.com/tahap0l/nobi/compare/v2.0.1...v2.0.2
[0.2.0]: https://github.com/tahap0l/nobi/releases/tag/v0.2.0
[2.0.1]: https://github.com/tahap0l/nobi/compare/v0.2.0...v2.0.1
