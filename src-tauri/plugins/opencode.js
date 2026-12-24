// nobi-plugin opencode
// Written by Nobi (Settings > Agents). It shows OpenCode's sessions on the island,
// gives Nobi a word before each tool call, passes on what OpenCode itself asks, so
// that whichever place answers first counts, and hands the agent what you write to
// it there. With Nobi closed, OpenCode goes on as if this file weren't here. Nobi
// rewrites it when it updates the connection; remove it from Nobi's settings.
//
// OpenCode 1 calls `first` and is given its hooks; OpenCode 2 calls `setup` with what
// a plugin may use. What Nobi is told is the same, in the words of version 1.
import { spawn } from "node:child_process"

const RELAY = __RELAY__
const seen = new Map() // what was reported last, by session and call
const calls = new Map() // what each call was started with: a request names only the call
const asked = new Map() // OpenCode's own requests, by the relay that asks the island too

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

// Tells Nobi, and resolves to its word: {} when it has none, or isn't there. `asks`:
// OpenCode can be made to ask the user itself about the call this is about.
function tell(type, properties, directory, { started, asks } = {}) {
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
      child.stdin.end(JSON.stringify({ type, properties, directory, hears: true, asks }))
    } catch {
      resolve({})
    }
  })
}

// What Nobi does in a project, whichever OpenCode it is. `host` is asked for the MCP
// servers' names, to stop a session, to prompt it, to answer a request and, where it
// can, to ask the user about a call.
function watch(directory, host) {
  const names = new Map()

  // An MCP server's tool, which OpenCode calls "server_tool", with the two told apart.
  async function named(tool) {
    if (!tool.includes("_")) return tool
    if (!names.has(tool)) {
      const servers = await host.servers().catch(() => [])
      const server = servers.find((name) => tool.startsWith(name.replace(/[^a-zA-Z0-9_-]/g, "_") + "_"))
      keep(names, tool, server ? `mcp__${server}__${tool.slice(server.length + 1)}` : tool)
    }
    return names.get(tool)
  }

  const stop = (sessionID) => host.stop(sessionID).catch(() => {})

  async function act(word, sessionID) {
    if (word.stop) await stop(sessionID)
    // What you wrote on the island is the session's next prompt.
    if (word.context) await host.prompt(sessionID, word.context)
  }

  return {
    act,

    // Nobi's word on a call that is about to run; a refusal is thrown.
    async before(own, sessionID, callID, args) {
      const tool = await named(own)
      keep(calls, callID, { tool, args })
      const word = await tell("tool.execute.before", { sessionID, callID, tool, args }, directory, { asks: !!host.ask })
      if (word.behavior === "ask") host.ask?.(callID, word.message)
      if (word.behavior !== "deny") return
      if (word.stop) await stop(sessionID)
      throw new Error(word.message)
    },

    // A call is over. The island shows what it was. What came of it is read by Nobi's
    // relay on this computer, which keeps only whether it failed, whether it was the same
    // as the last time, and whether it gives the agent orders.
    async ended(sessionID, callID, own, state) {
      if (!changed("t:" + callID, state.status)) return {}
      return tell("message.part.updated", { part: { type: "tool", sessionID, callID, tool: await named(own), state } }, directory)
    },

    async status(sessionID, type) {
      if (!changed("s:" + sessionID, type)) return
      await act(await tell("session.status", { sessionID, status: { type } }, directory), sessionID)
    },

    async ask({ id, sessionID, permission, patterns, metadata, callID }) {
      const about = { sessionID, permission, patterns, metadata, callID, ...calls.get(callID) }
      const word = await tell("permission.asked", about, directory, { started: (child) => keep(asked, id, child) })
      asked.delete(id)
      if (word.behavior === "allow") await host.reply(id, sessionID, "once")
      if (word.behavior !== "deny") return
      await host.reply(id, sessionID, "reject", word.message)
      if (word.stop) await stop(sessionID)
    },

    // Answered in OpenCode: the island has nothing left to ask.
    answered: (id) => asked.get(id)?.kill(),
  }
}

async function first({ client, directory }) {
  const chosen = new Map() // the agent and the model each session was last prompted with

  const nobi = watch(directory, {
    servers: async () => Object.keys((await client.mcp.status()).data ?? {}),
    stop: (sessionID) => client.session.abort({ path: { id: sessionID } }),

    // With the agent and the model of the prompt before it.
    async prompt(sessionID, text) {
      let as = chosen.get(sessionID)
      if (!as) {
        const { data } = await client.session.messages({ path: { id: sessionID } })
        const last = data?.findLast?.((message) => message.info?.role === "user")?.info
        as = last ? { agent: last.agent, model: last.model } : {}
      }
      await client.session.promptAsync({ path: { id: sessionID }, body: { ...as, parts: [{ type: "text", text }] } })
    },

    async reply(requestID, sessionID, answer, message) {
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
    },
  })

  async function relay(event) {
    const type = event?.type
    const p = event?.properties ?? {}
    if (type === "session.created" || type === "session.deleted") {
      await tell(type, { info: { id: p.info?.id, directory: p.info?.directory } }, directory)
    } else if (type === "session.compacted") {
      await tell(type, { sessionID: p.sessionID }, directory)
    } else if (type === "session.idle" || type === "session.status") {
      const status = type === "session.idle" ? "idle" : p.status?.type
      if (status === "busy" || status === "idle") await nobi.status(p.sessionID, status)
    } else if (type === "message.part.updated") {
      const part = p.part
      const status = part?.state?.status
      if (part?.type !== "tool" || !["completed", "error"].includes(status)) return
      const { input, output, error } = part.state
      await nobi.act(await nobi.ended(part.sessionID, part.callID, part.tool, { status, input, output: output ?? error }), part.sessionID)
    } else if (type === "permission.asked") {
      await nobi.ask({ ...p, callID: p.tool?.callID })
    } else if (type === "permission.replied") {
      nobi.answered(p.requestID)
    }
  }

  return {
    event: async ({ event }) => {
      relay(event).catch(() => {})
    },
    "chat.message": async ({ sessionID, agent, model }) => {
      if (agent && model) keep(chosen, sessionID, { agent, model })
    },
    "tool.execute.before": ({ tool, sessionID, callID }, output) => nobi.before(tool, sessionID, callID, output?.args),
    // Before the agent reads the result: a warning of Nobi's stands right below it.
    "tool.execute.after": async ({ tool, sessionID, callID, args }, result) => {
      if (!result) return
      const { output, content, metadata } = result
      const state = { status: "completed", input: args, output: output ?? content, exit: metadata?.exit }
      const word = await nobi.ended(sessionID, callID, tool, state)
      if (word.note && typeof output === "string") result.output = `${output}\n\n${word.note}`
      else if (word.note && Array.isArray(content)) content.push({ type: "text", text: word.note })
      await nobi.act(word, sessionID)
    },
  }
}

const OLD_NAMES = { shell: "bash", subagent: "task" }

async function setup(ctx) {
  const directory = ctx.location.directory
  const over = new AbortController()
  const homes = new Map() // the folder of each session: one server has many, and this runs once in each
  const doubts = new Map() // calls that OpenCode is to ask about, and why

  const nobi = watch(directory, {
    servers: async () => (await ctx.mcp.list()).map((server) => server.name ?? server.id),
    stop: (sessionID) => ctx.session.interrupt({ sessionID }),
    prompt: (sessionID, text) => ctx.session.prompt({ sessionID, text }),
    reply: (requestID, sessionID, answer, message) =>
      // A message that isn't there may not even be named.
      ctx.permission.reply({ sessionID, requestID, reply: answer, decision: answer, ...(message ? { message } : {}) }),
    ask: (callID, why) => keep(doubts, callID, why),
  })

  async function isHere(sessionID) {
    if (!homes.has(sessionID)) keep(homes, sessionID, (await ctx.session.get({ sessionID }).catch(() => null))?.location?.directory)
    return (homes.get(sessionID) ?? directory) === directory
  }

  async function relay({ type, location, data }) {
    const { sessionID } = data ?? {}
    if (type === "session.created") keep(homes, sessionID, location?.directory ?? data.location?.directory)
    if (type === "permission.replied") return nobi.answered(data.requestID)
    const state = /^session\.execution\.(started|succeeded|failed|interrupted)$/.exec(type)?.[1]
    if (!state && !["session.created", "session.deleted", "session.compaction.ended", "permission.asked"].includes(type)) return
    if (!(await isHere(sessionID))) return
    if (state) await nobi.status(sessionID, state === "started" ? "busy" : "idle")
    else if (type === "permission.asked") {
      const { id, action, resources, source } = data
      // What a command's request covers is the command.
      const metadata = action === "shell" && resources?.length === 1 ? { command: resources[0], ...data.metadata } : data.metadata
      await nobi.ask({ id, sessionID, permission: OLD_NAMES[action] ?? action, patterns: resources, metadata, callID: source?.id })
    } else if (type === "session.compaction.ended") await tell("session.compacted", { sessionID }, directory)
    else await tell(type, { info: { id: sessionID, directory } }, directory)
  }

  await ctx.tool.hook("execute.before", ({ tool, sessionID, id, input }) => nobi.before(OLD_NAMES[tool] ?? tool, sessionID, id, input))
  // Nobi's brake: what OpenCode would let through, it asks about.
  await ctx.permission.hook("evaluate", (request) => {
    const why = doubts.get(request.source?.id)
    if (why === undefined || request.effect !== "allow") return
    request.effect = "ask"
    request.message = why
  })
  await ctx.tool.hook("execute.after", async ({ tool, sessionID, id, input, status, result, error }) => {
    const text = (result?.content ?? []).map((part) => part.text ?? "").join("\n")
    const state = { status, input, output: result ? text : error?.message, exit: result?.metadata?.exit }
    const word = await nobi.ended(sessionID, id, OLD_NAMES[tool] ?? tool, state)
    if (word.note && Array.isArray(result?.content)) result.content = [...result.content, { type: "text", text: word.note }]
    await nobi.act(word, sessionID)
  })

  ;(async () => {
    for await (const event of ctx.event.subscribe({ signal: over.signal })) relay(event).catch(() => {})
  })().catch(() => {})
  return () => over.abort()
}

// OpenCode 1 calls whatever a file exports, and before 1.3 it wouldn't even start with
// something that is no function; OpenCode 2 takes nothing but an object. Version 1 says
// who it is in its own environment, which a program started from its shell inherits.
const { OPENCODE, OPENCODE_PID } = process.env
const isFirst = OPENCODE === "1" && (!OPENCODE_PID || OPENCODE_PID === String(process.pid)) && !/opencode2/.test(process.argv[1] ?? "")

export default isFirst ? first : { id: "nobi", setup }
