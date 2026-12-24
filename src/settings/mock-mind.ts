// Who answers, for the settings window in a plain browser (mock.ts). `?ai=openai`, `own`, `ollama` …: that one is
// chosen, with what it needs; `&aiOff`: it doesn't answer. `?here=claude,codex,ollama`: these programs are on the
// computer (as it stands: Claude Code).

import type { Answerer, Mind, ModelChoice, Sorry } from "../core/bridge";
import type { Settings } from "../core/settings-model";

type Say = (pair: [string, string]) => string;

const NAMES: Record<Mind, string> = {
  chatgpt: "ChatGPT", claude: "Claude Code", codex: "Codex", openai: "OpenAI", anthropic: "Anthropic",
  gemini: "Google Gemini", openrouter: "OpenRouter", own: "", ollama: "Ollama",
};
const WITH_A_KEY: Mind[] = ["openai", "anthropic", "gemini", "openrouter", "own"];
const MODELS: Partial<Record<Mind, [string, string, boolean?][]>> = {
  chatgpt: [["gpt-6.2-sol", "GPT-6.2 Sol"], ["gpt-6-luna", "GPT-6 Luna"]],
  openai: [["gpt-6.2-sol", "GPT-6.2 Sol"], ["gpt-6.3-astra", "GPT-6.3 Astra"], ["gpt-6-luna", "GPT-6 Luna"]],
  anthropic: [["claude-sonnet-5-6", "Claude Sonnet 5.6"], ["claude-opus-5-6", "Claude Opus 5.6"], ["claude-haiku-4-5", "Claude Haiku 4.5", false]],
  gemini: [["gemini-3.8-flash", "Gemini 3.8 Flash"], ["gemini-4-argon", "Gemini 4 Argon"]],
  openrouter: [["openrouter/auto", "Auto"], ["anthropic/claude-sonnet-5.6", "Anthropic: Claude Sonnet 5.6"]],
  own: [["qwen/qwen3.8-27b", "qwen/qwen3.8-27b"], ["openai/gpt-oss-20b", "openai/gpt-oss-20b"]],
  ollama: [["gemma4:latest", "gemma4:latest"], ["llama3.2:3b", "llama3.2:3b", false]],
};
const wait = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

export function mockMind(q: URLSearchParams, settings: () => Settings, change: (what: Partial<Settings>) => void, isSignedIn: () => boolean, say: Say) {
  const keys = new Set<Mind>();
  const at = q.get("ai") as Mind | null;
  const here = new Set((q.get("here") ?? "claude").split(",") as Mind[]);
  let off = q.has("aiOff");
  const choose = (who: Mind) => change({ mind: who, mindTold: [...new Set([...settings().mindTold, who])] });
  if (at && at in NAMES) {
    if (at === "own") change({ mindAddress: "http://localhost:1234/v1" });
    if (WITH_A_KEY.includes(at)) keys.add(at);
    else if (at !== "chatgpt") here.add(at);
    choose(at);
  }
  const called = (who: Mind) => ({ who, name: nameOf(who), stays: who === "ollama" || who === "own" ? "here" : "" });
  const nameOf = (who: Mind) => (who === "own" ? settings().mindAddress.replace(/^https?:\/\/|\/.*$/g, "") || say(["sunucun", "your server"]) : NAMES[who]);
  const sorry = (tr: string, en: string): Sorry => ({ text: say([tr, en]), help: "key" });
  const modelsOf = (who: Mind): ModelChoice => {
    if (off && who === "claude") throw sorry("Claude Code bu bilgisayarda oturum açmamış. Bir terminalde aç ve oturum aç.", "Claude Code isn't signed in on this computer. Open it once in a terminal and sign in.");
    if (off && who === "anthropic") throw sorry("Anthropic anahtarı kabul etmiyor.", "Anthropic doesn't accept the key.");
    if (off) throw sorry(`${nameOf(who)} yanıt vermiyor. Çalışıyor mu?`, `${nameOf(who)} doesn't answer. Is it running?`);
    const all = (MODELS[who] ?? []).map(([id, name, thinks]) => ({ id, name, thinks }));
    return { models: all, first: all[0]?.id ?? "" };
  };
  const who = (): Answerer => {
    const { mind, mindTold } = settings();
    const one = mind === "auto" || mind === "off" ? ((isSignedIn() ? "chatgpt" : mindTold[0]) as Mind | undefined) ?? "chatgpt" : mind;
    return { ...called(one), agreed: one === "chatgpt" ? isSignedIn() : mindTold.includes(one) };
  };
  const isReady = (one: Mind) => (one === "chatgpt" ? isSignedIn() : WITH_A_KEY.includes(one) ? settings().mindTold.includes(one) : here.has(one));
  return {
    who,
    api: {
      mindWho: async () => (settings().mind === "off" ? null : who()),
      mindReady: async () => (Object.keys(NAMES) as Mind[]).filter(isReady).map(called),
      mindChoose: async (one: Mind) => choose(one),
      mindModels: async (one: Mind) => {
        await wait(80);
        const { chatgpt, ...others } = settings().mindModels;
        // As mind.rs `let_go` does it.
        if (one === "chatgpt" && chatgpt && !MODELS.chatgpt!.some(([id]) => id === chatgpt)) change({ mindModels: others });
        return modelsOf(one);
      },
      ollamaStart: async () => {
        await wait(900);
        off = false;
        return true;
      },
      keyThere: async (one: Mind) => keys.has(one),
      keySave: async (one: Mind, key: string, address: string) => {
        await wait(400);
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
