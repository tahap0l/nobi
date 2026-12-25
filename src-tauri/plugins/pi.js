// nobi-plugin pi
// Written by Nobi (Settings > Agents). It shows Pi's sessions on the island, gives Nobi
// a word before each tool call, as Pi itself asks about none, and hands the agent what
// you write to it there. With Nobi closed, Pi goes on as if this file weren't here.
// Nobi rewrites it when it updates the connection; remove it from Nobi's settings.
//
// What Nobi is told is told in the words of OpenCode's plugin.
import { spawn } from "node:child_process"

const RELAY = __RELAY__

// Tells Nobi, and resolves to its word: {} when it has none, or isn't there. Escape in Pi
// (`signal`) ends the wait: nobody asks about a call any more whose turn is over.
function tell(type, properties, ctx, { signal, ...more } = {}) {
  return new Promise((resolve) => {
    try {
      const child = spawn(RELAY, ["pi", type], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true, signal })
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

export default function (pi) {
  let last = "" // what the agent said last in this turn
  const id = (ctx) => ctx.sessionManager.getSessionId()

  // What you wrote on the island goes to the agent as your next message, and a stop ends its turn.
  function act(word, ctx) {
    if (word.stop) ctx.abort()
    if (word.context) pi.sendUserMessage(word.context, ctx.isIdle() ? undefined : { deliverAs: "steer" })
  }

  pi.on("session_start", (_event, ctx) => void tell("session.created", { info: { id: id(ctx), directory: ctx.cwd } }, ctx))
  pi.on("session_shutdown", (_event, ctx) => tell("session.deleted", { info: { id: id(ctx), directory: ctx.cwd } }, ctx))

  pi.on("before_agent_start", (event, ctx) => {
    last = ""
    void tell("session.status", { sessionID: id(ctx), status: { type: "busy" } }, ctx, { prompt: event.prompt })
  })
  pi.on("message_end", ({ message }) => {
    if (message.role === "assistant") last = textOf(message.content)
  })
  pi.on("agent_settled", async (_event, ctx) => {
    const word = await tell("session.status", { sessionID: id(ctx), status: { type: "idle" } }, ctx, { last_assistant_message: last })
    if (word.context) pi.sendUserMessage(word.context)
  })

  // Nobi's word on a call that is about to run.
  pi.on("tool_call", async ({ toolName, toolCallId, input }, ctx) => {
    const call = { sessionID: id(ctx), callID: toolCallId, tool: toolName, args: input }
    const word = await tell("tool.execute.before", call, ctx, { signal: ctx.signal })
    if (word.behavior === "deny") return { block: true, reason: word.message, terminate: word.stop === true }
  })

  // A call is over. What came of it is read by Nobi's relay on this computer, which keeps only whether it
  // failed, whether it was the same as the last time, and whether it gives the agent orders: a warning of
  // Nobi's then stands right below it.
  pi.on("tool_result", async ({ toolName, toolCallId, input, content, isError }, ctx) => {
    const state = { status: isError ? "error" : "completed", input, output: textOf(content) }
    const word = await tell("message.part.updated", { part: { type: "tool", sessionID: id(ctx), callID: toolCallId, tool: toolName, state } }, ctx)
    act(word, ctx)
    if (word.note) return { content: [...content, { type: "text", text: word.note }] }
  })
}
