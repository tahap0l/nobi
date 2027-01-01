// nobi-plugin dsh
// Written by Nobi (Settings > Agents). It shows DeepSeek Harness' sessions on the island, gives
// Nobi a word before each tool call, passes on what the harness itself asks, so that whichever
// place answers first counts, and hands the agent what you write to it there. With Nobi closed,
// the harness goes on as if this file weren't here. Nobi rewrites it when it updates itself;
// remove it from Nobi's settings.
//
// What Nobi is told is told in the words of OpenCode's plugin.
import { spawn } from "node:child_process"
import { randomUUID } from "node:crypto"

const RELAY = __RELAY__

// Tells Nobi, and resolves to its word: {} when it has none, or isn't there. `signal` ends the wait.
function tell(type, properties, agent, { signal, ...more } = {}) {
  return new Promise((resolve) => {
    try {
      const child = spawn(RELAY, ["dsh", type], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true, signal })
      let said = ""
      child.on("error", () => resolve({}))
      child.on("close", () => {
        try {
          resolve(JSON.parse(said) ?? {})
        } catch {
          resolve({})
        }
      })
      child.stdout.on("data", (data) => (said += data))
      child.stdin.on("error", () => {})
      child.stdin.end(JSON.stringify({ type, properties, directory: folderOf(agent), hears: true, ...more }))
    } catch {
      resolve({})
    }
  })
}

const folderOf = (agent) => agent?.session?.header?.cwd
const textOf = (content) =>
  typeof content === "string" ? content : (content ?? []).map((part) => part.text ?? "").join("\n")
const message = (text, kind) => ({ id: randomUUID(), role: "user", content: [{ type: "text", text }], source: { kind } })

export const name = "nobi"

export function apply(ctx) {
  // One of the harness' own services. By its name alone: read as a part of `ctx` it would have to be waited for, and a
  // profile that has none would go without this file.
  const service = (name) => ctx.get(name)
  const agents = new Map() // each agent at work: what it said last, and whether its turn runs
  const calls = new Map() // what each call was started with: a question names only the call

  function of(agent) {
    if (!agents.has(agent.id)) agents.set(agent.id, { last: "", working: false })
    return agents.get(agent.id)
  }
  // Whose work it is. A helper's belongs to the session you talk to, however many stand between.
  function about(agent) {
    let top = agent
    for (let step = 0; step < 8; step++) {
      const { origin, parentSession } = top.session?.header ?? {}
      if (origin !== "subagent" || !parentSession) break
      top = service("agents")?.get(parentSession) ?? { id: parentSession }
    }
    return top.id === agent.id ? { sessionID: agent.id } : { sessionID: top.id, agentID: agent.id }
  }
  const isHelper = (agent) => about(agent).agentID !== undefined
  // Whether the harness would ask anybody: told never to, it refuses by itself.
  function canAsk(agent) {
    try {
      return service("approval").effectivePolicy(agent.session) === "ask"
    } catch {
      return false
    }
  }

  ctx.on("agent/created", ({ agent }) => {
    const { sessionID, agentID } = about(agent)
    if (agentID) return void tell("subagent.started", { sessionID, agentID }, agent)
    void tell("session.created", { info: { id: sessionID, directory: folderOf(agent) } }, agent)
  })
  ctx.on("agent/disposed", ({ agent }) => {
    const { sessionID, agentID } = about(agent)
    agents.delete(agent.id)
    if (agentID) return void tell("subagent.ended", { sessionID, agentID }, agent)
    void tell("session.deleted", { info: { id: sessionID, directory: folderOf(agent) } }, agent)
  })

  ctx.on("session/event", (session, { type, data }) => {
    const agent = service("agents")?.get(session.id)
    if (!agent || isHelper(agent)) return
    const now = of(agent)
    if (type === "assistant/message") now.last = textOf(data.message?.content) || now.last
    // What you typed. What the harness adds to it has another source.
    if (type !== "user/message" || data.source?.kind !== "user") return
    Object.assign(now, { last: "", working: true })
    const busy = { sessionID: session.id, status: { type: "busy" } }
    void tell("session.status", busy, agent, { prompt: textOf(data.content) })
  })

  // The turn is about to close. What you wrote meanwhile has the agent go on.
  async function rests(agent, more) {
    const now = of(agent)
    if (isHelper(agent) || !now.working) return
    now.working = false
    const idle = { sessionID: agent.id, status: { type: "idle" } }
    const word = await tell("session.status", idle, agent, { last_assistant_message: now.last, ...more })
    if (word.context) agent.steer(message(word.context, "user"))
  }
  ctx.on("agent/turn-stopping", ({ agent }) => rests(agent))
  // Cut short, it says no more than this.
  ctx.on("agent/status", ({ agent, status }) => {
    if (status === "idle") void rests(agent, { hears: false })
  })

  // Nobi's word on a call that the harness is about to let through. What it refuses or asks about
  // by itself stays as it is: one question for one call.
  ctx.on("tools/pre-execute", async (exec, next) => {
    const theirs = await next()
    const { agent, callId, name: tool, arguments: args, signal } = exec
    if (!agent || theirs.kind === "deny" || theirs.kind === "cancel") return theirs
    const call = { ...about(agent), callID: callId, tool, args }
    if (calls.size > 200) calls.delete(calls.keys().next().value)
    calls.set(callId, { agent, call })
    if (theirs.kind === "ask") {
      void tell("tool.execute.before", call, agent, { hears: false })
      return theirs
    }
    const word = await tell("tool.execute.before", call, agent, { asks: canAsk(agent), signal })
    if (word.behavior === "ask" && canAsk(agent)) return { kind: "ask", reason: word.message }
    if (word.behavior !== "deny") return theirs
    if (word.stop) agent.cancel({ kind: "user" })
    return { kind: "deny", reason: word.message }
  })

  // The harness asks: in its own window, and on the island beside it.
  ctx.on("approval/request", async (request, next) => {
    const { agent, call } = calls.get(request.callId) ?? {}
    if (!agent) return next()
    const over = new AbortController()
    const taken = new AbortController()
    request.signal?.addEventListener("abort", () => over.abort(), { once: true })
    // Answered here, the question in the harness' own window goes with this signal.
    try {
      request.signal = request.signal ? AbortSignal.any([request.signal, taken.signal]) : taken.signal
    } catch {
      // Then it stays there until the next one: nothing else hangs on it.
    }
    const there = Promise.resolve(next()).catch(() => "unavailable")
    const here = tell("permission.asked", call, agent, { signal: over.signal })
    const outcome = await new Promise((resolve) => {
      // With no window to ask in, the island alone can answer.
      there.then((answer) => answer !== "unavailable" && resolve(answer))
      here.then((word) => {
        if (word.behavior === "allow") return resolve("allowed-once")
        if (word.behavior !== "deny") return void there.then(resolve)
        if (word.stop) agent.cancel({ kind: "user" })
        resolve("rejected")
      })
    })
    over.abort()
    taken.abort()
    return outcome
  })

  // A call is over. What came of it is read by Nobi's relay on this computer, which keeps only whether it
  // failed, whether it was the same as the last time, and whether it gives the agent orders: a warning of
  // Nobi's then goes along with it.
  ctx.on("tools/post-execute", async (exec, result, next) => {
    const given = await next()
    const { agent, callId, name: tool, arguments: args } = exec
    if (!agent) return given
    calls.delete(callId)
    const { sessionID, ...helper } = about(agent)
    const exit = result.value?.exitCode ?? undefined
    const state = { status: result.isError ? "error" : "completed", input: args, output: textOf(result.content), exit }
    const part = { type: "tool", sessionID, callID: callId, tool, state }
    const word = await tell("message.part.updated", { ...helper, part }, agent)
    if (word.stop) agent.cancel({ kind: "user" })
    if (word.context) agent.steer(message(word.context, "user"))
    if (!word.note) return given
    return { ...given, additionalContexts: [...(given.additionalContexts ?? []), message(word.note, "nobi")] }
  })
}
