// Written by Nobi (Settings > Agents). What you write to this session on Nobi's
// island arrives here as your own message while the session waits for you, in any
// terminal, in VS Code's panel and in the desktop app. When you press for it on the
// session's page there, it compacts the conversation as /compact does, or ends a
// command that was left running as /tasks does. And it tells Nobi what Claude Code
// tells a status line: how full the context is, how much of the plan is used, what
// the session has cost. It reads no file, no setting and nothing of the conversation,
// and opens no connection: it runs Nobi's relay, which prints a line when there is
// something to do, and tells the relay what became of it. After Escape Claude Code
// begins nothing by itself: then a message stands in the box where you type, if that
// is empty, for you to send. With Nobi closed or gone, Claude Code goes on as if this
// file weren't here. Nobi rewrites it when it updates the connection; remove it from
// Nobi's settings.
//
// Claude Code checks this file before it runs it, and an event it doesn't know keeps
// the whole of it out: name only what 2.1.287, the first version with mods, knows
// (`session.state`, `session.stop` and `session.load` came later).
const RELAY = "NOBI_RELAY"

// What this file can be asked for, as the relay is told: 1 is words alone, which says
// nothing of itself, 2 compacts, ends a command and says the figures as well.
const KNOWS = "2"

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
    const mine = $.process.spawn({ argv: [RELAY, "words", id], env: { NOBI_MOD: KNOWS } })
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

// One line of the relay's: {"say": "…", "id": 7, "until": <ms since 1970>}, or
// {"do": "compact"}, {"do": "stop", "task": "…"} or {"do": "usage"} with the same two.
async function take($, id, line) {
  try {
    const { say, do: errand, task, id: number, until } = JSON.parse(line)
    const key = `${number} ${until}`
    if (typeof (say ?? errand) !== "string" || !Number.isInteger(number) || seen.has(key)) return
    seen.add(key)
    if (seen.size > 100) seen.delete(seen.values().next().value)
    if (errand === "usage") return void figures($, id)
    const told = (word) => $.process.run([RELAY, "words", id, String(number), word], { timeoutMs: 5000 })
    // One by one, in the order they were written.
    const word = last.then(() => {
      if (errand === "compact") return compact($, until)
      if (errand === "stop") return stop($, task)
      return submit($, say, until, () => told("dropped"))
    })
    last = word
    await told(await word)
  } catch {
    // An empty line, or a relay that is gone.
  }
}

// Compacts the conversation. That takes as long as its model does; where it can't be,
// under a turn, Claude Code says so at once.
async function compact($, until) {
  const left = Math.min(1000, until - Date.now())
  if (!(left > 0)) return "dropped"
  const done = $.session.compact().then((got) => (got?.skip ? "dropped" : "took"), () => "dropped")
  return Promise.race([done, $.clock.sleep(left).then(() => "took")])
}

// Ends a command its agent left running. A signal from outside would end it as well,
// and wake the agent, which would find that it failed and start it again.
async function stop($, task) {
  try {
    const got = await $.tool.call({ tool: "TaskStop", task_id: task })
    return got?.result?.task_id === task ? "took" : "dropped"
  } catch {
    return "dropped"
  }
}

// Says the figures of the status line, in its words. How full the context is counts
// against the size at which this conversation is compacted. Only Claude Code knows
// that: it goes by the model, the user's settings and what each request carries along.
async function figures($, id) {
  try {
    const { context, rateLimits, cost } = await $.session.usage({ breakdown: "summary" })
    const room = context.breakdown?.rawMaxTokens
    const used = context.tokens > 0 && room > 0 ? Math.min(100, Math.round((context.tokens / room) * 100)) : null
    const plan = (kind) => {
      const limit = rateLimits.find((one) => one.kind === kind)
      return limit && { used_percentage: limit.percentUsed, resets_at: limit.resetsAt ? Date.parse(limit.resetsAt) / 1000 : null }
    }
    const says = {
      session_id: id,
      model: { display_name: context.breakdown?.modelLabel ?? "" },
      context_window: { used_percentage: used },
      cost: { total_cost_usd: cost?.usd ?? null },
      rate_limits: { five_hour: plan("five_hour"), seven_day: plan("seven_day") },
    }
    await $.process.run([RELAY, "words", id, "usage"], { stdin: JSON.stringify(says), timeoutMs: 5000 })
  } catch {
    // Then Nobi shows none.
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
  // After each turn, and as a limit of the plan moves.
  on("session.measure", async ($, e, next) => {
    const measured = await next(e)
    if (session) void figures($, session)
    return measured
  })
  on("session.end", async ($, e, next) => {
    const over = await next(e)
    if (session && (e.reason === "clear" || e.reason === "resume")) void moved($)
    return over
  })
}
