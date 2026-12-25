// A worktree that Nobi made for an agent (src-tauri/src/worktrees.rs): what is in it that nothing else has, and the way
// to give it back. It stands on its session's page once the agent rests, and on the launcher for the one chosen there.
//
// It asks only where a change would go that is in no commit, and names it. A branch with commits of its own stays.

import { Bridge, IslandBridge } from "../core/bridge";
import type { GivenBack, Worktree } from "../core/launcher";
import { t } from "../i18n/island";
import { h } from "./dom";
import { reveal } from "./island-reveal";

/** Names in the question; the rest is a number. */
const MOST_NAMED = 4;

export interface WorktreeLine {
  el: HTMLElement;
  /** Shows this one, with a word before what is in it; null puts the line away. */
  show(tree: Worktree | null, lead?: string): void;
  /** Whether it says anything. */
  readonly shown: boolean;
  /** Takes back a question that stands there; false when there is none. */
  calm(): boolean;
}

/** `changed`: it says something else, and may be taller. `gone`: that one isn't there any more, or goes later. */
export function buildWorktree(changed: () => void, gone: (tree: Worktree) => void): WorktreeLine {
  const text = h("span", { class: "tree-text", role: "status" });
  const other = h("button", { class: "btn btn-small btn-ghost", type: "button" });
  const act = h("button", { class: "btn btn-small", type: "button" });
  const el = h("div", { class: "tree-line", hidden: true }, text, other, act);
  let tree: Worktree | null = null;
  let lead = "";
  let press: (() => void) | null = null;
  let pressOther: (() => void) | null = null;
  let asking = false;
  act.addEventListener("click", () => press?.());
  other.addEventListener("click", () => pressOther?.());

  type Button = readonly [string, () => void] | null;
  const say = (words: (Node | string)[], button: Button, second: Button = null, bad = false) => {
    text.replaceChildren(...words);
    [press, pressOther] = [button?.[1] ?? null, second?.[1] ?? null];
    for (const [it, what] of [[act, button], [other, second]] as const) {
      it.hidden = !what;
      it.textContent = what?.[0] ?? "";
      it.disabled = false;
    }
    act.classList.toggle("btn-stop", bad);
    changed();
  };

  const remove = (of: Worktree): Button => [t("wt.remove"), () => void giveBack(of)];
  const stays = (of: Worktree) => {
    void IslandBridge.worktreeKeep(of.path);
    of.leaves = false;
    look(of);
  };

  /** What is in it, as soon as git has said so. */
  function look(of: Worktree) {
    asking = false;
    if (of.leaves) return say([t("wt.leaves")], null, [t("wt.keep"), () => stays(of)]);
    const facts = (more: string[]) => [[lead, ...more].filter(Boolean).join(" · ")];
    say(facts([]), remove(of));
    void IslandBridge.worktreeLook(of.path).then((seen) => {
      if (tree !== of || asking || !seen || !press) return;
      const { files, commits } = seen;
      const more = [files ? t("wt.files", { n: files }) : "", commits ? t("wt.commits", { n: commits }) : ""].filter(Boolean);
      text.replaceChildren(...facts(more.length ? more : [t("wt.nothing")]));
      changed();
    });
  }

  async function giveBack(of: Worktree, sure?: string) {
    act.disabled = true;
    let back: GivenBack;
    try {
      back = await IslandBridge.worktreeGiveBack(of.path, sure);
    } catch (err) {
      if (tree === of) say([h("span", { class: "tree-bad", text: err instanceof Error ? err.message : String(err) })], remove(of));
      return;
    }
    if (tree !== of) return void (back.is !== "asks" && gone(of));
    asking = back.is === "asks";
    if (back.is === "asks") {
      const names = back.files.slice(0, MOST_NAMED).map((name) => {
        const shown = h("span", { class: "tree-file", title: name });
        reveal(shown, name);
        return shown;
      });
      const more = back.files.length - names.length + back.more;
      const words = [t("wt.asks"), ...names, ...(more ? [t("wt.more", { n: more })] : [])];
      const { print, keptDays } = back;
      say(words, [t(keptDays ? "wt.yes" : "wt.forGood"), () => void giveBack(of, print)], [t("wt.keep"), () => look(of)], !keptDays);
      act.focus({ preventScroll: true });
    } else if (back.is === "waits") {
      of.leaves = true;
      say([t("wt.waits", { agent: back.who })], null, [t("wt.keep"), () => stays(of)]);
      gone(of);
    } else {
      const { branch, commits, kept } = back;
      say([branch ? t("wt.branchStays", { branch, n: commits }) : t("wt.gone")], kept ? [t("undo.take"), () => void bringBack(of, kept)] : null);
      gone(of);
    }
  }

  async function bringBack(of: Worktree, id: string) {
    act.disabled = true;
    try {
      const { files } = await Bridge.undoRestore(id);
      if (tree === of) say([t("undo.back", { n: files })], null);
    } catch {
      if (tree === of) say([t("undo.failed")], null);
    }
    gone(of);
  }

  return {
    el,
    show(next, before = "") {
      if (next?.path === tree?.path && next?.at === tree?.at && before === lead) return;
      [tree, lead] = [next, before];
      el.hidden = !next;
      if (next) look(next);
    },
    get shown() {
      return !!tree;
    },
    calm() {
      if (!asking || !tree) return false;
      look(tree);
      return true;
    },
  };
}
