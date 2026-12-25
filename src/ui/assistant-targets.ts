// Where the assistant can send a prompt: the island offers them, and Settings
// says which one stands first. No imports, so both pages can have it cheaply.

/** Every place a prompt can go. Rust has the matching table of addresses. */
export const ASSISTANT_TARGETS = [
  { id: "here", label: "" },
  { id: "code", label: "Claude Code" },
  { id: "chatgpt", label: "ChatGPT" },
  { id: "claude", label: "Claude" },
  { id: "gemini", label: "Gemini" },
  { id: "perplexity", label: "Perplexity" },
  { id: "copilot", label: "Copilot" },
  { id: "grok", label: "Grok" },
  { id: "deepseek", label: "DeepSeek" },
  { id: "mistral", label: "Le Chat" },
] as const;

/** So many of them are in sight; the rest are a press away. */
export const TARGETS_SHOWN = 3;

/**
 * The ones in sight: the chosen one and those used last (`lately`, the newest first), filled up from the top of the list.
 * They stand in the list's own order, so that none changes its place because another was pressed.
 */
export function targetsInSight(chosen: string, lately: readonly string[]): string[] {
  const all = ASSISTANT_TARGETS.map((x) => x.id as string);
  const first = [...new Set([chosen, ...lately, ...all])].filter((id) => all.includes(id)).slice(0, TARGETS_SHOWN);
  return all.filter((id) => first.includes(id));
}
