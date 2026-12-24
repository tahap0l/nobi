// Who takes a call, for the settings window in a plain browser (mock.ts). `?live=out` (nobody, and no Codex: the
// default), `in` (signed in here), `theirs` (their own Codex is), `key`, `offline`, `left` (signed in here, and the
// program has gone), `stays` (signed in here, and nothing can be deleted), or how signing in goes: `fetches`,
// `browser`, `room`.

import type { LiveSigning, LiveStanding } from "../core/live";

export function mockLive(q: URLSearchParams, emit: (event: string, what: unknown) => void) {
  const at = q.get("live") ?? "out";
  const standing: LiveStanding = { way: "", plan: "", ours: false, takes: 0, why: at === "offline" ? "offline" : "nobody" };
  const none: LiveSigning = { state: "", percent: 0, why: "", size: 173 };
  let signing = none;
  let clock: number | undefined;
  const comes = () => Object.assign(standing, { way: "codex", plan: "plus", ours: true, takes: 413, why: "" });
  const tell = (now: Partial<LiveSigning>) => emit("live-signing", (signing = { ...none, size: standing.takes ? 0 : none.size, ...now }));
  if (at === "in" || at === "stays") comes();
  if (at === "left") Object.assign(standing, { ours: true });
  if (at === "theirs") Object.assign(standing, { way: "codex", plan: "pro", why: "" });
  if (at === "key") Object.assign(standing, { way: "key", why: "" });
  if (at === "fetches") signing = { ...none, state: "fetches", percent: 42 };
  if (at === "browser") signing = { ...none, state: "browser" };
  if (at === "room") signing = { ...none, why: "fetch:room:1586" };
  if (!["out", "key", "room", "left"].includes(at) && !signing.state) signing = { ...none, size: 0 };
  const wait = (ms: number) => new Promise((done) => window.setTimeout(done, ms));
  return {
    liveStanding: async () => (await wait(150), { ...standing }),
    liveSigning: async () => ({ ...signing }),
    liveSignIn: async () => {
      let percent = 0;
      clock = window.setInterval(() => {
        percent += 2;
        if (percent <= 100) return tell({ state: "fetches", percent });
        if (percent === 102) return tell({ state: "browser" });
        if (percent < 140) return;
        window.clearInterval(clock);
        comes();
        tell({ state: "in" });
      }, 60);
    },
    liveSignInStop: async () => {
      window.clearInterval(clock);
      tell({ why: "stopped" });
    },
    liveForget: async (program: boolean) => {
      if (at === "stays") return false;
      Object.assign(standing, { way: "", plan: "", ours: false, takes: program ? 0 : standing.takes, why: "nobody" });
      tell({});
      return true;
    },
    liveBegin: async () => {},
  };
}
