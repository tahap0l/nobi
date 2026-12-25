// What the assistant does with a message: an agent starts with it, or one of these answers it. No imports, so that the
// tests can have it, too. Rust has the matching table of addresses (assistant.rs).

/** An agent starts with what was written (launcher.ts); this is what the settings hold then. */
export const START = "code";

/** Everybody who can be asked. */
export const ANSWERERS = [
  { id: "here", label: "" },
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
 * The ones in sight: the chosen one and those asked last (`lately`, the newest first), filled up from the top of the list.
 * They stand in the list's own order, so that none changes its place because another was pressed.
 */
export function targetsInSight(chosen: string, lately: readonly string[]): string[] {
  const all = ANSWERERS.map((x) => x.id as string);
  const first = [...new Set([chosen, ...lately, ...all])].filter((id) => all.includes(id)).slice(0, TARGETS_SHOWN);
  return all.filter((id) => first.includes(id));
}
