// What is planned, without a computer to start it on: a stand-in for the list Rust keeps (src-tauri/src/planned.rs).
// `&planned`: a few stand there; `&planned=asks`: some of them have something to ask; `&planned=one`: one alone.
// `&limit`: a plan whose limit is over in a while.

import { dayKey } from "./core/agenda";
import { Bridge } from "./core/bridge";
import { Plans, type Asked, type Planned } from "./core/planned";
import { projectOf } from "./core/planned-said";
import { at, firstOf } from "./core/starts";
import { State } from "./core/state";
import { ofRust as L } from "./i18n/of-rust";

const HOUR = 3_600_000;
const AGENTS: Record<string, string> = { claude: "Claude Code", codex: "Codex", gemini: "Gemini", opencode: "OpenCode" };

/** `folders`: of the made-up projects. */
export function pretendPlanned(params: URLSearchParams, folders: { web: string; ml: string; app: string }): void {
  const now = new Date();
  const wish = (agent: string, folder: string, prompt: string, tree = true) => ({ agent, folder, prompt, tree, along: { settings: false, changes: false } });
  const make = (id: number, asked: Asked, more: Partial<Planned> = {}): Planned => ({
    id, name: asked.name, wish: asked.wish, agent: AGENTS[asked.wish.agent] ?? "?", files: [], when: asked.when, next: firstOf(asked.when, new Date()), awake: asked.awake,
    paused: false, asks: null, begins: false, run: null, last: null, says: "", ...more,
  });
  const tomorrow = dayKey(new Date(now.getTime() + 24 * HOUR));
  const yesterday = at(dayKey(new Date(now.getTime() - 24 * HOUR)), "09:00");
  const login = make(1, { name: "", wish: wish("codex", folders.web, L("giriş testini düzelt, sonra bütün testleri çalıştır", "fix the login test, then run all the tests")), when: { on: "time", at: at(tomorrow, "03:00") }, awake: true }, { files: [L("hata.png", "error.png")] });
  const docs = make(2, { name: "", wish: wish("claude", folders.app, L("README'yi yeni ayarlara göre güncelle", "update the README for the new settings"), false), when: { on: "after", session: "b", name: "shop-web" }, awake: false });
  const ci = make(3, {
    name: L("Gecenin CI'si", "Last night's CI"), awake: false, when: { on: "again", time: "09:00", rule: { every: "week", on: [1, 2, 3, 4, 5], since: "2026-01-05" } },
    wish: wish("claude", folders.web, L("Bu projede dünden beri çalışan CI'ye bak. Kırılan bir şey varsa nedenini yaz.", "Look at the CI runs of this project since yesterday. If something broke, say why.")),
  }, { last: { at: yesterday, seal: "verified" }, says: L("Dün gece iki çalışma kırılmış, ikisinin de nedeni süresi dolan bir test verisi.", "Two runs broke last night, both because of test data that had run out.") });
  const log = make(4, {
    name: L("Haftanın özeti", "The week's log"), awake: false, when: { on: "again", time: "17:00", rule: { every: "week", on: [5], since: "2026-01-09" } },
    wish: wish("gemini", folders.ml, L("Bu haftanın commit'lerinden kısa bir özet yaz.", "Write a short log of this week's commits.")),
  });
  const how = params.get("planned");
  let list: Planned[] = how === null ? [] : how === "one" ? [login] : how === "asks" ? [
    { ...login, next: null, asks: { is: "missed", at: at(dayKey(now), "03:00") } },
    { ...docs, next: null, asks: { is: "stuck", says: L("Claude Code bu bilgisayarda bulunamadı.", "Claude Code wasn't found on this computer.") } },
    { ...ci, next: null, paused: true, asks: { is: "failed" }, last: { at: yesterday, seal: "failed" }, says: L("gh: bağlantı kurulamadı", "gh: could not connect") }, log,
  ] : [login, docs, ci, log];
  const is = (next: Planned[]) => {
    list = next;
    Plans.heard(list);
    State.notify();
    return list;
  };
  Bridge.plannedPut = async (asked) => {
    if (!asked.wish.prompt.trim()) throw new Error("planned_empty");
    const id = asked.id ?? Math.max(0, ...list.map((one) => one.id)) + 1;
    return { id, all: is([...list.filter((one) => one.id !== id), make(id, asked)]), masked: false };
  };
  Bridge.plannedDrop = async (id) => is(list.filter((one) => one.id !== id));
  Bridge.plannedPause = async (id, on) => is(list.map((one) => (one.id === id ? { ...one, paused: on, asks: null, next: on ? null : firstOf(one.when, new Date()) } : one)));
  Bridge.plannedStart = async (id) => {
    const one = list.find((it) => it.id === id);
    if (one?.asks?.is === "stuck") throw new Error(one.asks.says);
    is(list.map((it) => (it.id === id ? { ...it, begins: true, asks: null, next: null } : it)));
    window.setTimeout(() => is(list.flatMap((it) => (it.id !== id ? [it] : it.when.on === "again" ? [{ ...it, begins: false, run: { at: Date.now(), session: "a", folder: projectOf(it), tree: null } }] : []))), 900);
  };
  is(list);
  if (params.has("limit")) {
    const window = { used: 96, resetsAt: now.getTime() + 2.4 * HOUR, at: now.getTime() };
    State.plans = { claude: { fiveHour: window, sevenDay: null, at: window.at }, codex: { fiveHour: { ...window, used: 40 }, sevenDay: null, at: window.at } };
  }
}
