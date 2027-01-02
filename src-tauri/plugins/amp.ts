// nobi-plugin amp
// Written by Nobi (Settings > Agents). It shows Amp's sessions on the island, gives Nobi a
// word before each tool call, as Amp itself asks about none, and hands the agent what you
// write to it there. With Nobi closed, Amp goes on as if this file weren't here. Nobi
// rewrites it when it updates the connection; remove it from Nobi's settings.
//
// What Nobi is told is told in the words of OpenCode's plugin.
import { spawn } from 'node:child_process'

const RELAY = __RELAY__
// Amp goes on after a turn for a plugin five times in a row and no more, unless it is told a number.
// What is passed on here was written by the user each time.
const AS_OFTEN_AS_ASKED = 1000

export default function (amp: any) {
  // In the cloud there is no Nobi to tell.
  if (amp?.system?.executor?.kind === 'remote') return
  let directory = process.cwd()
  try {
    const root = amp.system?.workspaceRoot
    if (root) directory = amp.helpers.filePathFromURI(root)
  } catch {}

  // Tells Nobi, and resolves to its word: {} when it has none, or isn't there.
  function tell(type: string, properties: Record<string, unknown>, more: Record<string, unknown> = {}): Promise<any> {
    return new Promise((resolve) => {
      try {
        const child = spawn(RELAY, ['amp', type], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true })
        let said = ''
        child.on('error', () => resolve({}))
        child.on('close', () => {
          try {
            resolve(JSON.parse(said) ?? {})
          } catch {
            resolve({})
          }
        })
        child.stdout.on('data', (data: unknown) => (said += data))
        child.stdin.on('error', () => {})
        child.stdin.end(JSON.stringify({ type, properties, directory, hears: true, ...more }))
      } catch {
        resolve({})
      }
    })
  }

  // Which of its tools runs a command, and what, is best known to Amp.
  function callOf(event: any): { callID: string; tool: string; args: Record<string, unknown> } {
    const call = { callID: String(event.toolUseID ?? ''), tool: String(event.tool ?? ''), args: event.input ?? {} }
    try {
      const command = amp.helpers.shellCommandFromToolCall(event)?.command
      if (typeof command === 'string') return { ...call, tool: 'bash', args: { ...call.args, command } }
    } catch {}
    return call
  }

  // What you wrote on the island goes into the thread, before whatever else waits there.
  async function write(text: string, event: any, ctx: any) {
    try {
      const thread = ctx?.thread ?? amp.threads.get(event.thread.id)
      await thread.appendUserMessage({ type: 'user-message', content: text }, { steer: true })
    } catch {}
  }

  const on = (name: string, act: (event: any, ctx: any, sessionID: string) => unknown) =>
    amp.on(name, (event: any, ctx: any) => act(event, ctx, String(event?.thread?.id ?? '')))

  on('session.start', (_event, _ctx, id) => void tell('session.created', { info: { id, directory } }))
  on('agent.start', (event, _ctx, sessionID) => {
    void tell('session.status', { sessionID, status: { type: 'busy' } }, { prompt: event.message })
  })
  on('agent.end', async (event, _ctx, sessionID) => {
    const type = event.status === 'cancelled' ? 'interrupted' : 'idle'
    const last = (event.messages ?? []).filter((message: any) => message?.role === 'assistant').pop()
    const word = await tell('session.status', { sessionID, status: { type } }, { last_assistant_message: textOf(last) })
    if (word.context) return { action: 'continue', userMessage: word.context, maxContinuations: AS_OFTEN_AS_ASKED }
  })

  // Nobi's word on a call that is about to run.
  on('tool.call', async (event, ctx, sessionID) => {
    const word = await tell('tool.execute.before', { sessionID, ...callOf(event) })
    if (word.behavior !== 'deny') return { action: 'allow' }
    if (word.stop) await ctx?.thread?.cancel?.().catch?.(() => {})
    return { action: 'reject-and-continue', message: String(word.message ?? '') }
  })

  // A call is over. What came of it is read by Nobi's relay on this computer, which keeps only whether it
  // failed, whether it was the same as the last time, and whether it gives the agent orders: a warning of
  // Nobi's then stands right below it.
  on('tool.result', async (event, ctx, sessionID) => {
    const { callID, tool, args } = callOf(event)
    const state = { status: event.status === 'done' ? 'completed' : 'error', input: args, output: event.output ?? event.error }
    const word = await tell('message.part.updated', { part: { type: 'tool', sessionID, callID, tool, state } })
    if (word.stop) await ctx?.thread?.cancel?.().catch?.(() => {})
    if (word.context) await write(word.context, event, ctx)
    if (word.note && typeof event.output === 'string') {
      return { status: event.status, output: `${event.output}\n\n${word.note}` }
    }
  })
}

function textOf(message: any): string {
  const { content } = message ?? {}
  if (typeof content === 'string') return content
  return Array.isArray(content) ? content.map((part) => part?.text ?? '').join('\n').trim() : ''
}
