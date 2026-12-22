// nobi-plugin opencode
// Written by Nobi (Settings > Agents). It shows OpenCode's sessions on the island,
// gives Nobi a word before each tool call, passes on what OpenCode itself asks, so
// that whichever place answers first counts, and hands the agent what you write to
// it there. With Nobi closed, OpenCode goes on as if this file weren't here. Nobi
// rewrites it when it updates the connection; remove it from Nobi's settings.
import { spawn } from "node:child_process"

const RELAY = __RELAY__
const seen = new Map() // what was reported last, by session and call
const calls = new Map() // what each call was started with: a request names only the call
const asked = new Map() // OpenCode's own requests, by the relay that asks the island too
const chosen = new Map() // the agent and the model each session was last prompted with

function keep(map, key, value) {
  if (map.size > 500) map.delete(map.keys().next().value)
  map.set(key, value)
}

// True the first time `key` holds `value`; repeated updates are dropped.
function changed(key, value) {
  if (seen.get(key) === value) return false
  keep(seen, key, value)
  return true
}

// Tells Nobi, and resolves to its word: {} when it has none, or isn't there.
function tell(type, properties, directory, started) {
  return new Promise((resolve) => {
    try {
      const child = spawn(RELAY, ["opencode", type], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true })
      let said = ""
      started?.(child)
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
      child.stdin.end(JSON.stringify({ type, properties, directory, hears: true }))
    } catch {
      resolve({})
    }
  })
}

export const Nobi = async ({ client, directory }) => {
  const names = new Map()

  // An MCP server's tool, which OpenCode calls "server_tool", with the two told apart.
  async function named(tool) {
    if (!tool.includes("_")) return tool
    if (!names.has(tool)) {
      const { data } = await client.mcp.status().catch(() => ({}))
      const server = Object.keys(data ?? {}).find((name) => tool.startsWith(name.replace(/[^a-zA-Z0-9_-]/g, "_") + "_"))
      keep(names, tool, server ? `mcp__${server}__${tool.slice(server.length + 1)}` : tool)
    }
    return names.get(tool)
  }

  const stop = (sessionID) => client.session.abort({ path: { id: sessionID } }).catch(() => {})

  // A call is over. The island shows what it was. What came of it is read by Nobi's
  // relay on this computer, which keeps only whether it failed, whether it was the same
  // as the last time, and whether it gives the agent orders.
  async function ended(sessionID, callID, own, state) {
    return tell("message.part.updated", { part: { type: "tool", sessionID, callID, tool: await named(own), state } }, directory)
  }

  // What you wrote on the island is the session's next prompt, with the agent and
  // the model of the one before it.
  async function prompt(sessionID, text) {
    let as = chosen.get(sessionID)
    if (!as) {
      const { data } = await client.session.messages({ path: { id: sessionID } })
      const last = data?.findLast?.((message) => message.info?.role === "user")?.info
      as = last ? { agent: last.agent, model: last.model } : {}
    }
    await client.session.promptAsync({ path: { id: sessionID }, body: { ...as, parts: [{ type: "text", text }] } })
  }

  async function act(word, sessionID) {
    if (word.stop) await stop(sessionID)
    if (word.context) await prompt(sessionID, word.context)
  }

  async function reply(requestID, sessionID, answer, message) {
    const sent = await client._client
      ?.post({
        url: "/permission/{requestID}/reply",
        path: { requestID },
        body: message ? { reply: answer, message } : { reply: answer },
        headers: { "Content-Type": "application/json" },
      })
      .catch(() => null)
    if (sent && !sent.error) return
    // The client's own way takes no message.
    const path = { id: sessionID, permissionID: requestID }
    await client.postSessionIdPermissionsPermissionId({ path, body: { response: answer } })
  }

  async function ask({ id, sessionID, permission, patterns, metadata, tool }) {
    const about = { sessionID, permission, patterns, metadata, callID: tool?.callID, ...calls.get(tool?.callID) }
    const word = await tell("permission.asked", about, directory, (child) => keep(asked, id, child))
    asked.delete(id)
    if (word.behavior === "allow") await reply(id, sessionID, "once")
    if (word.behavior !== "deny") return
    await reply(id, sessionID, "reject", word.message)
    if (word.stop) await stop(sessionID)
  }

  async function relay(event) {
    const type = event?.type
    const p = event?.properties ?? {}
    if (type === "session.created" || type === "session.deleted") {
      await tell(type, { info: { id: p.info?.id, directory: p.info?.directory } }, directory)
    } else if (type === "session.compacted") {
      await tell(type, { sessionID: p.sessionID }, directory)
    } else if (type === "session.idle" || type === "session.status") {
      const status = type === "session.idle" ? "idle" : p.status?.type
      if ((status !== "busy" && status !== "idle") || !changed("s:" + p.sessionID, status)) return
      await act(await tell("session.status", { sessionID: p.sessionID, status: { type: status } }, directory), p.sessionID)
    } else if (type === "message.part.updated") {
      const part = p.part
      const status = part?.state?.status
      if (part?.type !== "tool" || !["completed", "error"].includes(status)) return
      if (!changed("t:" + part.callID, status)) return
      const { input, output, error } = part.state
      await act(await ended(part.sessionID, part.callID, part.tool, { status, input, output: output ?? error }), part.sessionID)
    } else if (type === "permission.asked") {
      await ask(p)
    } else if (type === "permission.replied") {
      // Answered in OpenCode: the island has nothing left to ask.
      asked.get(p.requestID)?.kill()
    }
  }

  return {
    event: async ({ event }) => {
      relay(event).catch(() => {})
    },
    "chat.message": async ({ sessionID, agent, model }) => {
      if (agent && model) keep(chosen, sessionID, { agent, model })
    },
    "tool.execute.before": async ({ tool: own, sessionID, callID }, output) => {
      const tool = await named(own)
      keep(calls, callID, { tool, args: output?.args })
      const word = await tell("tool.execute.before", { sessionID, callID, tool, args: output?.args }, directory)
      if (word.behavior !== "deny") return
      if (word.stop) await stop(sessionID)
      throw new Error(word.message)
    },
    // Before the agent reads the result: a warning of Nobi's stands right below it.
    "tool.execute.after": async ({ tool, sessionID, callID, args }, result) => {
      if (!result || !changed("t:" + callID, "completed")) return
      const { output, content, metadata } = result
      const state = { status: "completed", input: args, output: output ?? content, exit: metadata?.exit }
      const word = await ended(sessionID, callID, tool, state)
      if (word.note && typeof output === "string") result.output = `${output}\n\n${word.note}`
      else if (word.note && Array.isArray(content)) content.push({ type: "text", text: word.note })
      await act(word, sessionID)
    },
  }
}
