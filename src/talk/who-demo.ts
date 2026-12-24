// Who can answer, for the bubble in a plain browser. ChatGPT, signed in, and Claude Code beside it; `&first=1`: nobody was
// asked before, and nobody else is here; `&first=some`: Claude Code is; `&first=all`: Codex and Ollama, too. `&who=ollama`:
// that one answers.

import type { Bridge, Mind } from "../core/bridge";
import { nameOf } from "../ui/who";

export function pretendMinds(bridge: typeof Bridge, asks: URLSearchParams): void {
  const first = asks.get("first");
  const here: Mind[] = first === "1" ? [] : first === "all" ? ["claude", "codex", "ollama"] : ["claude"];
  let who = (asks.get("who") as Mind | null) ?? "chatgpt";
  let agreed = first === null;
  let signedIn = agreed;
  const choose = (one: Mind) => { who = one; agreed = true; };
  const called = (who: Mind) => ({ who, name: nameOf(who, { own: "localhost:1234", off: "" }), stays: who === "ollama" ? "here" : "" });
  bridge.mindWho = async () => ({ ...called(who), agreed });
  bridge.mindReady = async () => [...(signedIn ? ["chatgpt" as const] : []), ...here].map(called);
  bridge.mindChoose = async (one) => choose(one);
  bridge.chatgptSignIn = async () => {
    await new Promise((done) => window.setTimeout(done, 1_500));
    signedIn = true;
    choose("chatgpt");
    return { on: true, email: "deniz@example.com", signing: false };
  };
}
