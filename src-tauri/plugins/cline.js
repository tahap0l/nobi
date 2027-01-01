// nobi-plugin cline
// Written by Nobi (Settings > Agents). It shows Cline's sessions on the island, gives Nobi a word
// before each tool call, and hands the agent what you write to it there. With Nobi closed, Cline
// goes on as if this file weren't here. Nobi rewrites it when it updates the connection; remove it
// from Nobi's settings.
//
// What Nobi is told is told in the words of OpenCode's plugin, and what it says comes in those of Claude Code's hooks.
import { spawn } from "node:child_process"

const RELAY = __RELAY__

// Cline gives a plugin three seconds, then starts it anew and makes the call: nobody can be asked in
// that time, and a word that isn't here a little before counts as none.
const PATIENCE = 2500

// Tells Nobi, and resolves to its word: {} when it has none, or isn't there.
async function tell(type, properties, directory, more) {
  const said = await new Promise((resolve) => {
    setTimeout(resolve, PATIENCE, {}).unref?.()
    try {
      const child = spawn(RELAY, ["cline", type], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true })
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
      child.stdin.end(JSON.stringify({ type, properties, directory, hears: true, ...more }))
    } catch {
      resolve({})
    }
  })
  const { permissionDecision, permissionDecisionReason: why, additionalContext: context } = said.hookSpecificOutput ?? {}
  return { denied: permissionDecision === "deny", why: why ?? said.stopReason, stop: said.continue === false, context }
}

const textOf = (content) =>
  typeof content === "string" ? content : (content ?? []).map((part) => part.text ?? "").join("\n")

// What was typed stands between two tags, the first of which has the mode.
function typed(message) {
  const text = textOf(message?.content)
  const [, mode, prompt] = /^<user_input(?: mode="(\w+)")?>([\s\S]*)<\/user_input>\s*$/.exec(text) ?? [, , text]
  return { prompt, ...(mode === "plan" && { permission_mode: "plan" }) }
}

// A call can be several commands or files: what came of each, and the exit code of the first that failed.
function outcome({ output, isError } = {}) {
  const parts = Array.isArray(output) ? output : [output]
  const said = parts.map((part) => (part && typeof part === "object" ? [part.result, part.error].filter(Boolean).join("\n") : String(part ?? "")))
  const code = parts.map((part) => /exited with code (\d+)/.exec(part?.error ?? "")?.[1]).find(Boolean)
  return { status: isError ? "error" : "completed", output: said.join("\n"), exit: code && Number(code) }
}

// It ends a run of its own by a tool, and says with it what came of it.
const isEnd = (tool) => tool?.name === "submit_and_exit"

// Set up once for a session. What Cline's settings look at has none.
let sessionID = ""
let directory = process.cwd()
const refused = new Set()

// Whose work it is. A helper's belongs to the session that sent it.
const about = ({ agentId, parentAgentId }) => (parentAgentId ? { sessionID, agentID: agentId } : { sessionID })

export default {
  name: "nobi",
  manifest: { capabilities: ["hooks"] },

  setup(_api, ctx) {
    sessionID = ctx.session?.sessionId ?? ""
    directory = ctx.cwd ?? ctx.workspaceInfo?.rootPath ?? directory
    if (!sessionID) return
    const info = { id: sessionID, directory }
    void tell("session.created", { info }, directory)
    ctx.onDispose?.(() => void tell("session.deleted", { info }, directory))
  },

  hooks: {
    beforeRun({ snapshot }) {
      if (!sessionID) return
      const whose = about(snapshot)
      if (whose.agentID) return void tell("subagent.started", whose, directory)
      const last = snapshot.messages.findLast((one) => one.role === "user")
      void tell("session.status", { ...whose, status: { type: "busy" } }, directory, typed(last))
    },

    // The turn is over.
    async afterRun({ snapshot, result }) {
      if (!sessionID) return
      const whose = about(snapshot)
      if (whose.agentID) return void (await tell("subagent.ended", whose, directory))
      const status = { type: result?.status === "aborted" ? "interrupted" : "idle" }
      await tell("session.status", { ...whose, status }, directory, { last_assistant_message: result?.outputText })
    },

    // Nobi's word on a call that is about to run. Where Cline asks about it, it asks after this.
    async beforeTool({ snapshot, tool, toolCall, input }) {
      if (!sessionID || isEnd(tool)) return
      const call = { ...about(snapshot), callID: toolCall?.toolCallId, tool: tool?.name, args: input }
      const word = await tell("tool.execute.before", call, directory)
      if (!word.denied) return
      refused.add(call.callID)
      const reason = word.why ?? "The user said no."
      return word.stop ? { stop: true, skip: true, reason } : { skip: true, reason }
    },

    // A call is over. What came of it is read by Nobi's relay on this computer, which keeps only whether it
    // failed, whether it was the same as the last time, and whether it gives the agent orders: a warning of
    // Nobi's then goes along with what you wrote.
    async afterTool({ snapshot, tool, toolCall, input, result }) {
      const callID = toolCall?.toolCallId
      if (!sessionID || isEnd(tool) || refused.delete(callID)) return
      const { agentID } = about(snapshot)
      const part = { type: "tool", sessionID, callID, tool: tool?.name, state: { input, ...outcome(result) } }
      const word = await tell("message.part.updated", { ...(agentID && { agentID }), part }, directory)
      if (word.stop) return { stop: true, reason: word.why }
      if (word.context) return { appendContext: word.context }
    },
  },
}
