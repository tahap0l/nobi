// What a tool call looks like from the outside: the mascot reads, types,
// searches, looks out into the world or sends its helpers off (props.ts).

import { ACTIVITIES, type Activity } from "../baykus/props";

const TOOLS: Record<string, Activity> = {
  Read: "read", NotebookRead: "read", read_file: "read", ReadMcpResource: "read", ReadMcpResourceTool: "read",
  Edit: "write", Write: "write", MultiEdit: "write", NotebookEdit: "write", apply_patch: "write", edit_file: "write", write_file: "write",
  Bash: "run", PowerShell: "run", Shell: "run", shell: "run", exec: "run", run_command: "run", run_shell_command: "run",
  Grep: "search", Glob: "search", LS: "search", grep_search: "search", file_search: "search", search_file_content: "search", ToolSearch: "search",
  WebFetch: "web", WebSearch: "web", web_search: "web", web_fetch: "web",
  Task: "agents", Agent: "agents",
};

/** Commands that are a search or a request in themselves, by their first word. */
const SEARCHES = /^(?:rg|grep|egrep|fgrep|zgrep|ag|ack|find|fd|fdfind|locate|ls|tree|git\s+(?:grep|log|blame)|select-string|get-childitem|dir)\b/i;
const REQUESTS = /^(?:curl|wget|http|https|xh|gh\s+(?:api|pr|issue|search|run)|invoke-webrequest|invoke-restmethod|iwr|irm)\b/i;

/** The servers that work the user's own computer (src-tauri/src/risk/screen.rs). */
const OWN_SCREEN = /^mcp__(?:computer[-_]use|cua_repl)__/i;

/** The activity a tool call shows as; null for one that looks like nothing in particular. */
export function activityOf(tool: string, input: Record<string, unknown>): Activity | null {
  // Every MCP tool is another program's, most of them a service somewhere else.
  if (tool.startsWith("mcp__")) return OWN_SCREEN.test(tool) ? null : "web";
  const kind = Object.prototype.hasOwnProperty.call(TOOLS, tool) ? TOOLS[tool] : null;
  if (kind !== "run" || typeof input.command !== "string") return kind;
  const command = input.command.slice(0, 200).trimStart();
  return SEARCHES.test(command) ? "search" : REQUESTS.test(command) ? "web" : "run";
}

/** As one window tells it to another (`buddy-activity`): "agents" with how many of them there are. */
export const asDoing = (activity: Activity | null, helpers: number): string | null => (activity === "agents" ? `agents ${helpers}` : activity);

/** What that says; nothing for a word that is none. */
export function ofDoing(word: string | null): [activity: Activity | null, helpers: number] {
  const [what, n] = (word ?? "").split(" ");
  const activity = ACTIVITIES.find((one) => one === what) ?? null;
  return [activity, activity === "agents" ? Math.max(1, Math.floor(Number(n)) || 1) : 0];
}

/** How long the mascot goes on with it once the tool is done: the next one is usually right behind. */
export const ACTIVITY_LINGERS_MS = 2_500;
