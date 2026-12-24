// Written by Nobi (Settings > Agents). What you write to this session on Nobi's
// island arrives here as your own message while the session waits for you, in any
// terminal, in VS Code's panel and in the desktop app. It reads no file, no setting
// and nothing of the conversation, and opens no connection: it runs Nobi's relay,
// which prints a line when there is a message, and tells the relay what became of
// it. After Escape Claude Code begins nothing by itself: then the message stands in
// the box where you type, if that is empty, for you to send. With Nobi closed or
// gone, Claude Code goes on as if this file weren't here. Nobi rewrites it when it
// updates the connection; remove it from Nobi's settings.
//
// Claude Code checks this file before it runs it, and an event it doesn't know keeps
// the whole of it out: name only what 2.1.287, the first version with mods, knows
// (`session.state`, `session.stop` and `session.load` came later).
const RELAY = "NOBI_RELAY"

// How long to wait, in seconds, before a relay that isn't there or was ended by
// somebody else is started again. After the last one it is left alone.
const PAUSES = [5, 30, 120, 600]

let session // the id the relay listens for
let relay // what that relay prints
let last = Promise.resolve() // done when the message before this one is
const seen = new Set() // the messages that were here already

// Listens where somebody sits: in a terminal, in VS Code's panel, in the desktop app.
// Under `claude -p` and in a program of somebody's own nobody waits for a message.
async function begin($, terminal) {
  try {
    const app = terminal ? "" : await $.env.get("CLAUDE_CODE_ENTRYPOINT")
    if (terminal || app === "claude-vscode" || app === "claude-desktop") await listen($)
  } catch {
    // Then nobody listens, and the message goes by the clipboard.
  }
}

// Runs the relay for the id this session has now, for as long as it has it.
async function listen($) {
  try {
    const id = await $.session.id()
    if (!id || id === session) return
    session = id
    relay?.return?.().catch?.(() => {}) // ends the one for the id before
    for (let tries = 0; ; tries++) {
      const began = Date.now()
      if (await hear($, id)) return
      if (Date.now() - began > 60_000) tries = 0
      if (tries >= PAUSES.length) return
      await $.clock.sleep(PAUSES[tries] * 1000)
      if (session !== id) return
    }
  } catch {
    // Nothing here is worth a word in somebody's session.
  }
}

// Hears one relay out. True when that was all: it said so itself (exit code 0), or
// the session goes by another id.
async function hear($, id) {
  try {
    const mine = $.process.spawn({ argv: [RELAY, "words", id] })
    relay = mine
    let rest = ""
    while (session === id) {
      const { done, value } = await mine.next()
      if (done) return value?.code === 0 || session !== id
      if (value.stream !== "stdout") continue
      const lines = (rest + value.text).split("\n")
      rest = lines.pop()
      for (const line of lines) void take($, id, line)
    }
    await mine.return()
    return true
  } catch {
    return session !== id
  }
}

// One line of the relay's: {"say": "…", "id": 7, "until": <ms since 1970>}.
async function take($, id, line) {
  try {
    const { say, id: number, until } = JSON.parse(line)
    const key = `${number} ${until}`
    if (typeof say !== "string" || !Number.isInteger(number) || seen.has(key)) return
    seen.add(key)
    if (seen.size > 100) seen.delete(seen.values().next().value)
    const told = (word) => $.process.run([RELAY, "words", id, String(number), word], { timeoutMs: 5000 })
    // One by one, in the order they were written.
    const word = last.then(() => submit($, say, until, () => told("dropped")))
    last = word
    await told(await word)
  } catch {
    // An empty line, or a relay that is gone.
  }
}

// Gives the text to Claude Code as the user's words, and says what became of it.
// `lost` is called when it still comes to nothing after that.
async function submit($, text, until, lost) {
  try {
    // Would run as a command. Claude Code refuses it too.
    if (/^\s*\//.test(text)) return "dropped"
    const left = until - Date.now()
    if (!(left > 0)) return "dropped"
    // Nobi writes to a session that waits, as far as it knows. Its turn may still be
    // ending, for as long as a Stop hook of the user's own runs, or a new one begin in
    // this very moment: `wait: false` interrupts neither, and brings the message in at
    // the next chance there is.
    const sent = $.prompt.submit({ text, asUser: true, wait: false }).then((got) => got?.drop ?? "", () => "refused")
    const drop = await Promise.race([sent, $.clock.sleep(left)])
    if (drop === "") return "took"
    // After Esc nothing begins before the user does something: one Enter, then.
    if (drop) return drop.includes("session was stopped") && (await filled($, text)) ? "filled" : "dropped"
    // Claude Code has it in its queue and can't be asked for it again, so it counts as
    // taken, unless it is thrown out of there (Esc, or a hook of the user's).
    void sent.then((drop) => drop && lost()).catch(() => {})
    return "took"
  } catch {
    return "dropped"
  }
}

// Puts the text into the box where the user types, for them to send; never beside
// something they have begun to write there.
async function filled($, text) {
  const box = await $.prompt.read()
  if (box.text) return false
  return (await $.prompt.fill({ text, mode: "append" })).isFilled
}

// /clear, /resume and /branch go on in the same process under another id, which is
// there a moment after this one has ended.
async function moved($) {
  try {
    for (let i = 0; i < 40; i++) {
      await $.clock.sleep(100)
      if ((await $.session.id()) !== session) return void listen($)
    }
  } catch {
    // Claude Code is closing.
  }
}

export function register(on) {
  on("session.start", async ($, e, next) => {
    const started = await next(e)
    void begin($, e.isInteractive)
    return started
  })
  on("session.end", async ($, e, next) => {
    const over = await next(e)
    if (session && (e.reason === "clear" || e.reason === "resume")) void moved($)
    return over
  })
}
