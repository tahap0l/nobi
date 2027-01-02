// Who takes a call, for the settings window in a plain browser (mock.ts). `?live=out` (nobody, and no Codex: the
// default), `in` (signed in here), `theirs` (their own Codex is), `key`, `offline`, `left` (signed in here, and the
// program has gone), `stays` (signed in here, and nothing can be deleted), or how signing in goes: `fetches`,
// `browser`, `room`. `&talk=on` (`opens`, `muted`, `works`): a talk runs meanwhile, which the page's head shows;
// "Talk" there begins one, and its button ends it. `&devices=two` (`gone`): the microphones and speakers are named
// without a microphone being opened; `gone` has the chosen one unplugged. `&voices=none`: the computer has no voice
// for the language; else it has two, where the browser itself has none. `&talkKey=Ctrl+Alt+K`: the talk has a shortcut.

import { Bridge } from "../core/bridge";
import type { LiveNews, LiveSigning, LiveStanding } from "../core/live";
import { pretendDevices } from "./devices";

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

  // A talk that runs: what Rust would tell of it, and how loud the two are by turns.
  let talk: LiveNews | null = null;
  let loud: number | undefined;
  const says = (state: LiveNews["state"], works = false) => {
    talk = state === "over" ? null : { id: 7, state, works, why: "" };
    emit("live", { id: 7, state, works, why: "" });
    window.clearInterval(loud);
    if (state !== "on") return;
    loud = window.setInterval(() => {
      const at = performance.now();
      const level = 0.2 + 0.75 * Math.abs(Math.sin(at / 170) * Math.sin(at / 610));
      // Three seconds each, with a breath between them.
      const turn = Math.floor(at / 3_000) % 2;
      const still = at % 3_000 > 2_500;
      emit("live-loud", still ? [0, 0] : turn ? [0, level] : [level, 0]);
    }, 62);
  };
  const begun = q.get("talk");
  if (begun) window.setTimeout(() => says(begun === "works" ? "on" : (begun as LiveNews["state"]), begun === "works"), 600);

  // The computer's own voices, as Speech Dispatcher or the system would name them.
  Bridge.speechVoices = async (lang) => (q.get("voices") === "none" ? [] : (lang.startsWith("tr") ? ["Yelda", "Tolga"] : ["Samantha", "Daniel"]).map((name) => ({ name, lang })));
  Bridge.speechSay = async () => {};

  const MICS = [{ id: "m1", name: "MacBook Pro Microphone" }, { id: "m2", name: "Jabra Evolve2 65" }];
  const SPEAKERS = [{ id: "s1", name: "MacBook Pro Speakers" }, { id: "s2", name: "Jabra Evolve2 65" }];
  const devices = q.get("devices");
  if (devices) pretendDevices({ talkMic: devices === "gone" ? MICS.slice(0, 1) : MICS, talkSpeaker: devices === "gone" ? SPEAKERS.slice(0, 1) : SPEAKERS });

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
    liveBegin: async () => {
      if (talk) return;
      says("opens");
      window.setTimeout(() => talk && says("on"), 1_200);
    },
    liveEnd: async () => says("over"),
    liveTry: async () => {},
    liveWatch: async () => {},
  };
}
