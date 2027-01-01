// nobi-plugin omp
// Written by Nobi (Settings > Agents). It shows Oh My Pi's sessions on the island, gives Nobi
// a word before each tool call, passes on what Oh My Pi itself asks, so that whichever place
// answers first counts, and hands the agent what you write to it there. With Nobi closed,
// Oh My Pi goes on as if this file weren't here. Nobi rewrites it when it updates the
// connection; remove it from Nobi's settings.
//
// What Nobi is told is told in the words of OpenCode's plugin.
import { spawn } from "node:child_process"

const RELAY = __RELAY__

// The session that sent off a helper last. A helper runs in this process as well, with an
// extension and a session of its own, which doesn't say whose it is.
let sender = ""

// Tells Nobi, and resolves to its word: {} when it has none, or isn't there. `signal` ends the wait.
function tell(type, properties, ctx, { signal, ...more } = {}) {
  return new Promise((resolve) => {
    try {
      const child = spawn(RELAY, ["omp", type], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true, signal })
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
      child.stdin.end(JSON.stringify({ type, properties, directory: ctx.cwd, hears: true, ...more }))
    } catch {
      resolve({})
    }
  })
}

const textOf = (content) =>
  typeof content === "string" ? content : (content ?? []).map((part) => part.text ?? "").join("\n")

// What an edit changed: Oh My Pi has it at hand, file by file, with the number of each line before a bar.
function changesOf(details) {
  const files = details?.perFileResults ?? (details?.path && details.diff ? [details] : [])
  const plain = (diff) => diff.split("\n").map((line) => line.replace(/^([ +-])\s*\d+\|/, "$1")).join("\n")
  const changed = files.filter((file) => file.path && file.diff)
  return changed.map(({ path, op, diff }) => ({ file: path, created: op === "create", gone: op === "delete", diff: plain(diff) }))
}

export default function (pi) {
  let home = "" // the session a helper works for
  let shown = "" // the session Nobi was told of
  let working = false
  const asked = new Map() // what Oh My Pi itself asks, with what takes the question back
  const allowed = new Set() // calls somebody has just said yes to

  const isHelper = (ctx) => ctx.agent?.kind === "sub"
  // Whose work it is. A helper's belongs to the session that sent it.
  function about(ctx) {
    const own = ctx.sessionManager.getSessionId()
    return isHelper(ctx) ? { sessionID: home || own, agentID: ctx.agent.id, agentType: ctx.agent.name } : { sessionID: own }
  }
  const callOf = ({ toolName, toolCallId, input }, ctx) => {
    const args = input && typeof input === "object" ? input : { input }
    return { ...about(ctx), callID: toolCallId, tool: toolName, args }
  }

  function begins(_event, ctx) {
    if (isHelper(ctx)) {
      home = sender
      return void tell("subagent.started", about(ctx), ctx)
    }
    const { sessionID } = about(ctx)
    if (shown && shown !== sessionID) void tell("session.deleted", { info: { id: shown, directory: ctx.cwd } }, ctx)
    sender = shown = sessionID
    void tell("session.created", { info: { id: sessionID, directory: ctx.cwd } }, ctx)
  }
  pi.on("session_start", begins)
  // Another one in the same window: /new, or one taken up again.
  pi.on("session_switch", begins)
  pi.on("session_shutdown", (_event, ctx) =>
    isHelper(ctx)
      ? tell("subagent.ended", about(ctx), ctx)
      : tell("session.deleted", { info: { id: about(ctx).sessionID, directory: ctx.cwd } }, ctx),
  )
  pi.on("before_subagent_spawn", (_event, ctx) => void (sender = about(ctx).sessionID))

  pi.on("before_agent_start", (event, ctx) => {
    if (isHelper(ctx)) return
    working = true
    allowed.clear()
    void tell("session.status", { ...about(ctx), status: { type: "busy" } }, ctx, { prompt: event.prompt })
  })

  // The turn is over. What you wrote meanwhile is your next message.
  async function rests(last, ctx) {
    if (isHelper(ctx) || !working) return
    working = false
    const idle = { ...about(ctx), status: { type: "idle" } }
    const word = await tell("session.status", idle, ctx, { last_assistant_message: textOf(last?.content) })
    if (word.context) void pi.sendUserMessage(word.context, { deliverAs: "followUp" })
  }
  pi.on("session_stop", (event, ctx) => rests(event.last_assistant_message, ctx))
  // Cut short, it says no more than this. With helpers still at work it isn't over.
  pi.on("agent_end", ({ messages, willContinue, awaitingAsyncWork }, ctx) => {
    if (!willContinue && !awaitingAsyncWork) return rests(messages?.findLast?.((one) => one.role === "assistant"), ctx)
  })

  // Nobi's brake: Oh My Pi would just make this call. It asks now, and the island beside it.
  async function ask(call, why, ctx) {
    const over = new AbortController()
    const { signal } = over
    const title = `Allow tool: ${call.tool}\nReason: ${why}`
    const what = String(call.args.command ?? call.args.path ?? "")
    const prompt = { full: `${title}\n${what}`, compact: `${title}\n${what.split("\n")[0]}` }
    const word = await new Promise((resolve) => {
      tell("permission.asked", call, ctx, { signal }).then((word) => word.behavior && resolve(word))
      const there = ctx.ui.approve ? ctx.ui.approve(prompt, { signal }) : ctx.ui.confirm(title, what, { signal })
      const says = (answer) => resolve({ behavior: answer && answer !== "deny" ? "allow" : "deny" })
      there.then(says, () => says(false))
    })
    // Answered: nobody is left to be asked in the other place.
    over.abort()
    return word
  }

  // Nobi's word on a call that is about to run, after whatever Oh My Pi asks by itself.
  pi.on(pi.supportsFinalToolCall ? "tool_call_final" : "tool_call", async (event, ctx) => {
    const call = callOf(event, ctx)
    if (allowed.delete(event.toolCallId)) return void tell("tool.execute.before", call, ctx, { hears: false })
    let word = await tell("tool.execute.before", call, ctx, { asks: ctx.hasUI })
    if (word.behavior === "ask" && ctx.hasUI) word = await ask(call, word.message, ctx)
    if (word.behavior !== "deny") return
    if (word.stop) ctx.abort()
    return { block: true, reason: word.message ?? "The user said no." }
  })

  // What Oh My Pi asks by itself. Not waited for: it shows its own question once this returns.
  pi.on("tool_approval_requested", (event, ctx) => {
    if (!event.answerable) return
    const over = new AbortController()
    asked.set(event.approvalId, over)
    event.signal?.addEventListener("abort", () => over.abort(), { once: true })
    void tell("permission.asked", callOf(event, ctx), ctx, { signal: over.signal }).then((word) => {
      if (word.behavior === "allow") ctx.resolveToolApproval(event.approvalId, "once")
      if (word.behavior !== "deny") return
      ctx.resolveToolApproval(event.approvalId, "deny", { reason: word.message })
      if (word.stop) ctx.abort()
    })
  })
  // Answered in Oh My Pi: the island has nothing left to ask. What only the program around Oh My Pi could answer, an
  // editor for one, may have had its yes from nobody: Nobi's word on that call is still to come.
  pi.on("tool_approval_resolved", ({ approvalId, toolCallId, approved }) => {
    const here = asked.get(approvalId)
    here?.abort()
    asked.delete(approvalId)
    if (approved && here) allowed.add(toolCallId)
  })

  // A call is over. What came of it is read by Nobi's relay on this computer, which keeps only whether it
  // failed, whether it was the same as the last time, and whether it gives the agent orders: a warning of
  // Nobi's then stands right below it.
  pi.on("tool_result", async ({ toolName, toolCallId, input, content, isError, details }, ctx) => {
    const { sessionID, ...helper } = about(ctx)
    const changes = toolName === "edit" ? changesOf(details) : undefined
    const state = { status: isError ? "error" : "completed", input, output: textOf(content), changes }
    const part = { type: "tool", sessionID, callID: toolCallId, tool: toolName, state }
    const word = await tell("message.part.updated", { ...helper, part }, ctx)
    if (word.stop) ctx.abort()
    if (word.context) void pi.sendUserMessage(word.context, ctx.isIdle() ? undefined : { deliverAs: "steer" })
    if (word.note) return { content: [...content, { type: "text", text: word.note }] }
  })
}
