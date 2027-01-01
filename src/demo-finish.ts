// From a finished turn to a tidy desk, without a repository, a server or gh: stand-ins for what Rust says of them
// (finish.rs). Each step goes on to the next one, as it would.

import { Bridge, IslandBridge } from "./core/bridge";
import type { Aim, Pull, Sorry, Stand, Work, WorkFile } from "./core/finish";
import { State } from "./core/state";
import { ofRust as L } from "./i18n/of-rust";

const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));
const sorry = (why: string, over: Partial<Sorry> = {}): Sorry => ({ why, said: "", names: [], changed: [], ...over });

/**
 * `&finish=<commit|held|pull|new|checks|failed|merged|tree>`: where it stands. `&step=<commit|pull|checks|tidy>`: that part is
 * open. `&gh=<out|none>`: nobody is signed in to gh, or it isn't there. `&no=<word>`: what is pressed is refused with that word.
 * `&slow`: a step takes its time.
 */
export function pretendFinish(at: string, params: URLSearchParams, root: string): void {
  const file = (name: string, added: number, removed: number, over: Partial<WorkFile> = {}): WorkFile => ({
    file: name, created: false, gone: false, added, removed, binary: false, cut: false, back: true, mine: true, before: false, secret: false, repo: false,
    diff: "@@ -12,3 +12,3 @@\n export const SHIPPING_FEE = 49;\n-export const FREE_FROM = 500;\n+export const FREE_FROM = 750;\n export const MAX_ITEMS = 40;", ...over,
  });
  const files = [
    file(".env.local", 2, 0, { secret: true, created: true, mine: at !== "pull" }), file("docs/settings.md", 12, 2, { before: true }), file("old/panel.ts", 0, 44, { gone: true }),
    file("src/settings/tabs.test.ts", 50, 0, { created: true }), file("src/settings/tabs.ts", 120, 31), file("src/ui/list.ts", 8, 6),
    file("notes.txt", 3, 1, { mine: false }), file("src/ui/colors.ts", 4, 4, { mine: false }),
  ];
  const went = { title: L("Ayarları sekmelere böl", "Split the settings into tabs"), text: L("Sekmeler ayrı dosyalarda, her birinin testi var.", "The tabs are in files of their own, each with a test.") };
  const check = (name: string, is: Pull["checks"][number]["is"]) => ({ name, is, url: "page" });
  const pull = (over: Partial<Pull> = {}): Pull => ({ number: 128, title: went.title, state: "open", draft: true, base: "main", checks: [check("CI / lint", "passed"), check("CI / test (ubuntu)", "running"), check("CI / test (windows)", "running")], ...over });
  const branch = L("nobi/ayarlar-sekmeler", "nobi/split-settings");
  let stand: Stand = {
    root, branch: "main", main: "main", propose: branch, head: "a1b2c3d", changes: 8, mine: 6, secrets: 1, ahead: 0, commits: [], remote: "github.com/ada/nobi", pushed: false,
    underway: false, merged: false, tree: "", running: false, pull: null,
  };
  const goes = (over: Partial<Stand>) => void (stand = { ...stand, ...over });
  const committed = { branch, propose: "", mine: 0, secrets: 0, changes: 2, ahead: 1, commits: [went], head: "b2c3d4e" };
  const failed = [check("CI / test (windows)", "failed"), check("CI / lint", "passed"), check("CI / test (ubuntu)", "passed"), check("docs", "skipped")];
  if (at !== "commit" && at !== "held") goes(committed);
  if (at === "checks" || at === "failed" || at === "new") goes({ pushed: at !== "new", ahead: at === "new" ? 1 : 0, pull: pull(at === "checks" ? {} : { checks: failed }) });
  if (at === "merged" || at === "tree") goes({ pushed: true, ahead: 0, merged: true, changes: 0, tree: at === "tree" ? "nobi" : "", pull: pull({ state: "merged", draft: false, checks: [check("CI / test", "passed")] }) });

  const does = async () => {
    await wait(params.has("slow") ? 60_000 : 700);
    const no = params.get("no");
    if (no) throw sorry(no, { said: ["hook", "sign", "git", "refused", "login"].includes(no) ? "src/settings/tabs.ts\n  12:1  error  'remember' is not defined  no-undef\n\n1 problem (1 error, 0 warnings)" : "", names: no === "orders" ? ["pre-push"] : [] });
  };
  IslandBridge.finishLook = async () => stand;
  IslandBridge.finishFiles = async (): Promise<Work> => {
    await wait(250);
    const way: Work["way"] = at === "held" ? { go: "no", what: ["pre-commit"], changed: [".husky/pre-commit"] } : { go: "typed", what: ["pre-commit", "commit-msg"], changed: [] };
    return { id: "1", files: params.has("many") ? [...files, ...Array.from({ length: 60 }, (_, n) => file(`src/gen/part-${n}.ts`, n + 1, 0, { created: true }))] : files, moreMine: params.has("many") ? 214 : 0, moreOthers: 0, looked: true, missed: 0, way };
  };
  IslandBridge.finishCommit = async (_session, ticked, name) => {
    await does();
    goes({ ...committed, branch: name ?? stand.branch });
    return { commit: "b2c3d4e", files: ticked.files.length };
  };
  IslandBridge.finishWords = async () => {
    await wait(1_200);
    return L("Ayarları sekmelere böl\n\nHer sekme kendi dosyasında; son açık olan hatırlanıyor.", "Split the settings into tabs\n\nEach tab is a file of its own, and the one that was open last is remembered.");
  };
  IslandBridge.finishLine = async () => "git commit";
  IslandBridge.finishTarget = async (): Promise<Aim> => {
    await wait(600);
    return { gh: (params.get("gh") as Aim["gh"]) ?? "ready", repo: stand.remote, base: "main", page: true, pull: null };
  };
  IslandBridge.finishPush = async (_session, _cwd, _head, name) => {
    await does();
    goes({ pushed: true, ahead: 0, branch: name ?? stand.branch, propose: "" });
  };
  IslandBridge.finishOpen = async (_cwd, _head, draft) => {
    await does();
    goes({ pull: pull({ title: draft.title, draft: draft.draft }) });
    // Its checks take a while.
    window.setTimeout(() => goes({ pull: pull({ title: draft.title, draft: draft.draft, checks: failed }) }), 9_000);
    return stand.pull!;
  };
  IslandBridge.finishPull = async () => stand.pull;
  IslandBridge.finishPage = async () => true;
  IslandBridge.finishAddress = async () => "https://github.com/ada/nobi/actions/runs/1";
  IslandBridge.finishForget = async () => goes({ pull: null });
  IslandBridge.finishTidy = async () => {
    await does();
    goes({ branch: "main", propose: "", merged: false, commits: [], pull: null, head: "c3d4e5f" });
    return "main";
  };
  Bridge.mindWho = async () => ({ who: "claude", name: "Claude Code", agreed: true, stays: "" });

  const s = State.session("a");
  if (!s) return;
  s.over = true;
  s.prompt ||= L("ayarları sekmelere böl", "split the settings into tabs");
  const step = params.get("step");
  const opens = () => {
    const station = document.querySelector<HTMLButtonElement>(`.fin-step[data-key="${step}"]:not(:disabled)`);
    if (station) station.click();
    else window.setTimeout(opens, 200);
  };
  if (step) opens();
}
