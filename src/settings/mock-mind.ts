// Who answers, for the settings window in a plain browser (mock.ts). `?ai=openai`, `own`, `ollama` …: that one is
// chosen, with its key; `&aiOff`: it doesn't answer.

import type { Answerer, Mind, ModelChoice, Sorry } from "../core/bridge";
import type { Settings } from "../core/settings-model";

type Say = (pair: [string, string]) => string;

const NAMES: Record<Mind, string> = {
  chatgpt: "ChatGPT", claude: "Claude Code", codex: "Codex", openai: "OpenAI", anthropic: "Anthropic",
  gemini: "Google Gemini", openrouter: "OpenRouter", own: "", ollama: "Ollama",
};
const MODELS: Partial<Record<Mind, [string, string][]>> = {
  chatgpt: [["gpt-6.2-sol", "GPT-6.2 Sol"], ["gpt-6-luna", "GPT-6 Luna"]],
  openai: [["gpt-6.2-sol", "GPT-6.2 Sol"], ["gpt-6.3-astra", "GPT-6.3 Astra"], ["gpt-6-luna", "GPT-6 Luna"]],
  anthropic: [["claude-sonnet-5-6", "Claude Sonnet 5.6"], ["claude-opus-5-6", "Claude Opus 5.6"], ["claude-haiku-4-5", "Claude Haiku 4.5"]],
  gemini: [["gemini-3.8-flash", "Gemini 3.8 Flash"], ["gemini-4-argon", "Gemini 4 Argon"]],
  openrouter: [["openrouter/auto", "Auto"], ["anthropic/claude-sonnet-5.6", "Anthropic: Claude Sonnet 5.6"]],
  own: [["qwen/qwen3.8-27b", "qwen/qwen3.8-27b"], ["openai/gpt-oss-20b", "openai/gpt-oss-20b"]],
  ollama: [["gemma4:latest", "gemma4:latest"], ["llama3.2:3b", "llama3.2:3b"]],
};

export function mockMind(q: URLSearchParams, settings: () => Settings, change: (what: Partial<Settings>) => void, isSignedIn: () => boolean, say: Say) {
  const keys = new Set<Mind>();
  const at = q.get("ai") as Mind | null;
  const choose = (who: Mind) => change({ mind: who, mindTold: [...new Set([...settings().mindTold, who])] });
  if (at && at in NAMES) {
    if (at === "own") change({ mindAddress: "http://localhost:1234/v1" });
    else if (["openai", "anthropic", "gemini", "openrouter"].includes(at)) keys.add(at);
    choose(at);
  }
  const nameOf = (who: Mind) => (who === "own" ? settings().mindAddress.replace(/^https?:\/\/|\/.*$/g, "") || say(["sunucun", "your server"]) : NAMES[who]);
  const sorry = (tr: string, en: string): Sorry => ({ text: say([tr, en]), help: "key" });
  const modelsOf = (who: Mind): ModelChoice => {
    if (q.has("aiOff")) throw sorry(`${nameOf(who)} yanıt vermiyor. Çalışıyor mu?`, `${nameOf(who)} doesn't answer. Is it running?`);
    const all = (MODELS[who] ?? []).map(([id, name]) => ({ id, name }));
    return { models: all, first: all[0]?.id ?? "" };
  };
  const who = (): Answerer => {
    const { mind, mindTold } = settings();
    const one = mind === "auto" || mind === "off" ? ((isSignedIn() ? "chatgpt" : mindTold[0]) as Mind | undefined) ?? "chatgpt" : mind;
    return { who: one, name: nameOf(one), agreed: one === "chatgpt" ? isSignedIn() : mindTold.includes(one), choice: [] };
  };
  return {
    who,
    api: {
      mindWho: async () => (settings().mind === "off" ? null : who()),
      mindChoose: async (one: Mind) => choose(one),
      mindModels: async (one: Mind) => modelsOf(one),
      keyThere: async (one: Mind) => keys.has(one),
      keySave: async (one: Mind, key: string, address: string) => {
        await new Promise((done) => window.setTimeout(done, 400));
        if (one !== "own" && key.trim().length < 8) throw sorry("Bu bir anahtar değil.", "That isn't a key.");
        if (key.includes("wrong")) throw sorry(`${nameOf(one)} anahtarı kabul etmiyor.`, `${nameOf(one)} doesn't accept the key.`);
        if (key.trim()) keys.add(one);
        if (one === "own") change({ mindAddress: /^https?:\/\//.test(address) ? address : `http://${address}` });
        choose(one);
        return modelsOf(one);
      },
      keyForget: async (one: Mind) => {
        keys.delete(one);
        const { mind, mindTold, mindAddress } = settings();
        change({ mind: mind === one ? "auto" : mind, mindTold: mindTold.filter((told) => told !== one), mindAddress: one === "own" ? "" : mindAddress });
      },
    },
  };
}
