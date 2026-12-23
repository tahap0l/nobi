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
