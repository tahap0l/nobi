// Starting an agent, without a computer to start one on: stand-ins for what Rust says of it (launch.rs, worktrees.rs), and
// three agents at work on one project, each in a worktree of its own.

import { Bridge, IslandBridge } from "./core/bridge";
import type { GivenBack, LaunchAgent, LaunchFile, LaunchPlace, Worktree } from "./core/launcher";
import { State } from "./core/state";
import { ofRust as L } from "./i18n/of-rust";
import { injectHook } from "./island/hooks";
import type { Island } from "./island/island";

const AGENTS: LaunchAgent[] = [
  { id: "claude", name: "Claude Code" }, { id: "codex", name: "Codex" }, { id: "gemini", name: "Gemini" }, { id: "opencode", name: "OpenCode" },
];
const HOUR = 3_600_000;

/** `web`: the project's folder, on a computer with Windows. */
export function pretendLaunch(params: URLSearchParams, web: string): void {
  const tree = (name: string, agent: string, hours: number): Worktree => ({
    path: `${web}\\.nobi\\worktrees\\${name}`, name, branch: `nobi/${name}`, agent, at: Date.now() - hours * HOUR, leaves: params.has("leaves"),
  });
  let left = [tree(L("sepet-testleri", "cart-tests"), "codex", 3), tree(L("odeme-formu", "checkout-form"), "gemini", 26), tree("readme", "opencode", 50)];
  // `&agents=1`: only Claude Code is installed; `&agents=0`: nobody, and Claude Code once it is looked for again. `&plain`: the
  // folder is no repository.
  IslandBridge.launchAgents = async () => AGENTS.slice(0, Number(params.get("agents") ?? AGENTS.length));
  IslandBridge.launchLook = async () => {
    await new Promise((done) => window.setTimeout(done, 600));
    return AGENTS.slice(0, 1);
  };
  IslandBridge.launchPlace = async (folder): Promise<LaunchPlace | null> =>
    params.has("plain") ? null : { home: folder, from: "main", changes: folder === web ? 3 : 0, settings: [".env"], left: folder === web ? left : [] };
  // `&files`: a picture and a file go along.
  const files: LaunchFile[] = params.has("files")
    ? [{ id: "1", name: L("Ekran Görüntüsü 12.png", "Screenshot 12.png"), what: "picture" }, { id: "2", name: "checkout-spec.md", what: "file" }]
    : [];
  IslandBridge.launchFiles = async () => files;
  // `&apart`: they aren't connected, so what starts wouldn't show.
  if (params.has("apart")) State.hooks = { claude: false, codex: false, gemini: false, opencode: false } as typeof State.hooks;
  IslandBridge.launchPickFolder = async () => null;
  IslandBridge.worktreeOf = async (folder) => left.find((it) => folder.startsWith(it.path)) ?? tree(folder.split("\\").pop() ?? "", "codex", 1);
  IslandBridge.worktreeLook = async () => ({ files: 2, commits: 1 });
  // `&asks`: what is in no commit. `&lost`: and can't be brought back. `&waits`: somebody works in it. `&refuses`: git doesn't.
  const asks = params.has("asks") || params.has("lost");
  IslandBridge.worktreeGiveBack = async (path, sure): Promise<GivenBack> => {
    if (params.has("refuses")) throw new Error(L("git worktree'yi kaldırmadı: on a stick", "git didn't remove the worktree: on a stick"));
    if (asks && !sure) return { is: "asks", files: ["src/cart.ts", "tests/cart.test.ts", "notes/"], more: params.has("lost") ? 14 : 0, print: "1", keptDays: params.has("lost") ? 0 : 7 };
    if (params.has("waits")) return { is: "waits", who: "Codex" };
    left = left.filter((it) => it.path !== path);
    return { is: "gone", branch: asks ? "" : "nobi/cart-tests", commits: asks ? 0 : 2, kept: asks ? "1" : null };
  };
  Bridge.undoRestore = async () => ({ files: 3, left: 0, beside: [] });
  IslandBridge.launchSession = async () => {
    await new Promise((done) => window.setTimeout(done, 300));
    return { tree: L("giris-hatasi", "fix-login") };
  };
}

/** Three agents on one project: two in worktrees of their own, one in the project's folder. */
export function sideBySide(island: Island, web: string): void {
  const ev = (session_id: string, agent: string, name: string, rest: Record<string, unknown>) => injectHook(island, {
    session_id, cwd: name ? `${web}\\.${agent ? "nobi" : "claude"}\\worktrees\\${name}` : web, agent_name: agent || undefined,
    nobi_branch: name ? `${agent ? "nobi/" : "worktree-"}${name}` : "main", nobi_parents: [{ pid: 40, name: "agent.exe" }], ...rest,
  });
  const [login, dark, tests] = [L("giris-hatasi", "fix-login"), L("koyu-tema", "add-dark-mode"), L("sepet-testleri", "cart-tests")];
  ev("w1", "", login, { hook_event_name: "UserPromptSubmit", prompt: L("giriş hatasını düzelt", "fix the login bug") });
  ev("w1", "", login, { hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: "src/login.ts" } });
  ev("w2", "Codex", dark, { hook_event_name: "UserPromptSubmit", prompt: L("koyu tema ekle", "add a dark mode") });
  ev("w3", "Gemini", tests, { hook_event_name: "UserPromptSubmit", prompt: L("sepete test yaz", "write tests for the cart") });
  ev("w3", "Gemini", tests, { hook_event_name: "Stop", nobi_answer: { text: L("Sepete 14 test yazdım, hepsi geçiyor.", "Wrote 14 tests for the cart; all of them pass."), cut: false } });
  ev("w4", "", "", { hook_event_name: "UserPromptSubmit", prompt: L("README'yi güncelle", "update the README") });
  const done = State.session("w3");
  if (done) Object.assign(done, { stateSince: Date.now() - 240_000, lastEventAt: Date.now() - 240_000 });
  State.flash = null;
}
