// Written by Nobi (Settings > Agents). What you write to this session on Nobi's
// island arrives here as your own message while the session waits for you, in any
// terminal. It reads no file, no setting and nothing of the conversation, shows
// nothing and opens no connection: it runs Nobi's relay, which prints a line when
// there is a message, and tells the relay what became of it. With Nobi closed or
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
let turn // the turn of the conversation that is running
let ended = () => {} // called when it is over
let sending = false // a message is on its way in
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
    turn = undefined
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
    await told(await submit($, say, until, () => told("dropped")))
  } catch {
    // An empty line, or a relay that is gone.
  }
}

// Gives the text to Claude Code as the user's words, and says what became of it.
// `lost` is called when it still comes to nothing after that.
async function submit($, text, until, lost) {
  if (sending) return "busy"
  // Would run as a command. Claude Code refuses it too.
  if (/^\s*\//.test(text)) return "dropped"
  sending = true
  try {
    // Nobi hears that a turn is over a moment before Claude Code is done with it.
    if (turn) await Promise.race([new Promise((resolve) => (ended = resolve)), $.clock.sleep(1000)])
    if (turn) return "busy"
    const left = until - Date.now()
    if (!(left > 0)) return "dropped"
    // Should a turn begin in this very moment, `wait: false` brings the message into
    // it, not after it.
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
  } finally {
    sending = false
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
  // A subagent's turn names the agent; the session waits or works by its own turn.
  on("turn.start", ($, e, next) => {
    if (e.agentId === undefined) turn = e.turnId
    return next(e)
  })
  on("turn.complete", ($, e, next) => {
    if (e.agentId === undefined) {
      turn = undefined
      ended()
    }
    return next(e)
  })
}
