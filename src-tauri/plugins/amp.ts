// nobi-plugin amp
// Written by Nobi (Settings > Agents). It shows Amp's sessions on the island and
// nothing else: it never answers, changes or delays a tool call. Nobi rewrites
// this file when it updates the connection; remove it from Nobi's settings.
import { spawn } from 'node:child_process'

const RELAY = __RELAY__

function send(event: string, payload: Record<string, unknown>) {
  try {
    const child = spawn(RELAY, ['amp', event], { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true })
    child.on('error', () => {})
    child.stdin.on('error', () => {})
    child.stdin.end(JSON.stringify({ hook_event_name: event, ...payload }))
  } catch {}
}

export default function (amp: any) {
  if (amp?.system?.executor?.kind === 'remote') return
  let cwd = process.cwd()
  try {
    const root = amp.system?.workspaceRoot
    if (root) cwd = amp.helpers.filePathFromURI(root)
  } catch {}
  const base = (event: any) => ({ session_id: String(event?.thread?.id ?? ''), cwd })
  const report = (name: string, relay: string, more: (event: any) => Record<string, unknown>) => {
    amp.on(name, (event: any) => {
      try {
        const payload = { ...base(event), ...more(event) }
        if (payload.session_id) send(relay, payload)
      } catch {}
    })
  }
  report('session.start', 'SessionStart', () => ({}))
  report('agent.start', 'UserPromptSubmit', (event) =>
    typeof event?.message === 'string' ? { prompt: event.message } : {},
  )
  report('tool.result', 'PostToolUse', (event) => ({ tool_name: String(event?.tool ?? ''), tool_input: event?.input ?? {} }))
  report('agent.end', 'Stop', () => ({}))
}
