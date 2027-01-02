// Putting an agent to work from the island: who does it, in which project, and whether in a worktree of its own. What it
// is to do stands in the assistant's box above (assistant.ts), where the cursor is; all else was chosen last time, and is
// one press or one key away. Rust starts it in the user's terminal (src-tauri/src/launch.rs).

import { NEVER_HELD } from "../core/agents-can";
import { Bridge, IslandBridge, onEvent } from "../core/bridge";
import { First } from "../core/first";
import { folderLabels, offeredFolders, plausibleFolder, readFolders, rememberFolder } from "../core/launch-folders";
import {
  atHome, comesAlong, idleTrees, readHabits, showsHere, withHabit, type LaunchAgent, type LaunchFile, type LaunchPlace, type LaunchWish, type Where, type Worktree,
} from "../core/launcher";
import { comesAgain, Plans, type Planned } from "../core/planned";
import { notPlanned, startsSaid } from "../core/planned-said";
import { resetsNext } from "../core/plan-stop";
import type { Laters } from "../core/send-later";
import type { Sends } from "../core/send-off";
import { lastPathComponent, State } from "../core/state";
import { began as raceBegan } from "../island/races";
import { getLang, getPlatform } from "../i18n/core";
import { t } from "../i18n/island";
import { p } from "../i18n/planned";
import { h, icon, refocus, rovingKeys } from "./dom";
import { buildPlannedFold } from "./planned-fold";
import { buildProjectNotes } from "./project-notes";
import { buildTaskBounds } from "./task-bounds";
import { buildWhenRow, type Later } from "./when-row";
import { buildWorktree } from "./worktree";

export interface LaunchHost {
  /** The cursor goes back to the message. */
  focus(): void;
  /** The same after a window of the system's, behind which the island may have folded. */
  back(): void;
  say(text: string, kind?: "ok" | "error" | "", ...more: Node[]): void;
  /** The button says something else, or all of it is taller or smaller. */
  changed(): void;
  openSettings(tab: string): void;
  /** This is the message now, as if it had been typed. */
  fill(text: string): void;
  /** As if the button had been pressed. */
  send(): void;
  showSession(id: string): void;
}

export interface Launcher {
  /** Above the tools of the box: the files that go along. */
  files: HTMLElement;
  /** Among the tools: adds one. */
  clip: HTMLElement;
  /** Beside the button: later, and not now. */
  clock: HTMLElement;
  /** Below the box. */
  rows: HTMLElement;
  /** It is on the screen, or no longer. */
  open(on: boolean): void;
  /** Draws what has changed; the first time all of it. */
  sync(): void;
  /** Set to this project, and to this agent; `at`: to anybody but this agent, in exactly that folder, a worktree or the project's own. */
  aim(folder?: string, agent?: string, at?: string): void;
  /** Set to one that is planned, to be changed; null: to plan one. */
  change(one: Planned | null): void;
  button(): { text: string; title: string; ready: boolean };
  hasFiles(): boolean;
  /**
   * Starts it: false when nothing came of that, and why has been said; null when the folder had to be chosen first.
   * `stays`: there is something left to do here.
   */
  start(text: string): Promise<{ ok: boolean | null; stays: boolean }>;
  /** A key pressed anywhere in the view; true when it was one of its own. */
  key(e: KeyboardEvent): boolean;
  paste(e: ClipboardEvent): boolean;
  /** Takes back a question that stands there; false when there is none. */
  calm(): boolean;
}

// ── What was chosen last ─────────────────────────────────────────────────────

/** In the island's own storage: only a convenience, so a full or missing one is no trouble. */
const KEYS = { agent: "nobi.launchAgent", agents: "nobi.launchAgents", folders: "nobi.launchFolders", habits: "nobi.launchHabits" };

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* off or full */
  }
}

function readAgents(): LaunchAgent[] {
  try {
    const all: unknown = JSON.parse(stored(KEYS.agents) ?? "[]");
    return Array.isArray(all) ? all.filter((a): a is LaunchAgent => typeof a?.id === "string" && typeof a?.name === "string") : [];
  } catch {
    return [];
  }
}

const CLAUDE: LaunchAgent = { id: "claude", name: "Claude Code" };
/** The agents on this computer, as of last time until Rust has looked again. */
let agents: LaunchAgent[] = readAgents();
let agentId = stored(KEYS.agent) ?? CLAUDE.id;
let folders = readFolders(stored(KEYS.folders));
let habits = readHabits(stored(KEYS.habits));
/** The project it starts in; null until there is one to offer. */
let folder: string | null = null;
/** Chosen for this once; null: as always in this project. */
let where: Where | null = null;
/** The changes in no commit come along this once. */
let changesToo = false;
/** So do the files with settings, that git doesn't have. */
let settingsToo = false;
/** Several get the same task, each a worktree of its own: these; null while one is chosen. */
let several: Set<string> | null = null;
/** What a worktree would begin with, by folder; null where there can be none. */
const places = new Map<string, LaunchPlace | null>();
let files: LaunchFile[] = [];

/** They were looked for since the start, and none was found: nobody is offered who may not be there. */
let nobody = false;
/** Whom most people begin with, where there is nobody yet. */
const FIRST: readonly LaunchAgent[] = [CLAUDE, { id: "codex", name: "Codex" }, { id: "gemini", name: "Gemini CLI" }];

const agent = () => agents.find((a) => a.id === agentId) ?? agents[0] ?? CLAUDE;
const place = () => (folder ? places.get(folder) ?? null : null);

/** Asks which agents are here. `closely`: the user's own shell as well, which may know another place. */
export async function refreshAgents(closely = false): Promise<void> {
  const here = await (closely ? IslandBridge.launchLook() : IslandBridge.launchAgents());
  if (!here) return;
  agents = here;
  nobody = !here.length;
  store(KEYS.agents, JSON.stringify(here));
}
void refreshAgents();

/** The agent a session of this name would be started as from here ("" is Claude Code); undefined when it can't be. */
export const startable = (name: string): LaunchAgent | undefined =>
  (agents.length || nobody ? agents : [CLAUDE]).find((a) => (name ? a.name === name : a.id === CLAUDE.id));

/** So many projects can be named in a line to the mascot. */
const MOST_NAMED = 8;

/** Whom the mascot can be sent off for, and where (core/send-off.ts): those on this computer that are known to be connected. */
export function sendsNow(): Sends {
  const list = offeredFolders(folders, State.sessions, null, MOST_NAMED);
  const names = folderLabels(list);
  return {
    agents: State.hooks && !nobody ? agents.filter(({ id }) => showsHere(id, State.hooks)) : [],
    last: agentId,
    places: list.map((at) => ({ folder: at, name: names.get(at) ?? at })),
    habits: [...habits].filter(([home]) => list.some((at) => at.startsWith(home))).slice(0, MOST_NAMED),
  };
}

/** What a line to the mascot may have an agent wait for (core/send-later.ts): a session at work, by all that it is called, and a limit whose end is known. */
export function latersNow(now = Date.now()): Laters {
  const works = State.sessions.filter((s) => !s.far && !s.over && s.state !== "idle").sort((a, b) => b.lastEventAt - a.lastEventAt).slice(0, MOST_NAMED);
  const plans = { claude: State.plans.claude, codex: State.plans.codex };
  const resets = Object.entries(plans).flatMap(([id, plan]): [string, number][] => { const at = resetsNext(plan ?? null, now); return at ? [[id, at]] : []; });
  return {
    works: works.map((s) => ({ id: s.id, name: s.name, calls: [...new Set([s.title, lastPathComponent(atHome(s.root || s.cwd)), s.tree?.name ?? "", s.agent || "Claude"].filter(Boolean))] })),
    resets: Object.fromEntries(resets),
  };
}

/** It was sent off for this one: what was chosen for it is what was chosen last, here as well. */
export function wasSent(id: string, to: string, tree: boolean): void {
  agentId = id;
  folders = rememberFolder(folders, to);
  store(KEYS.agent, id);
  store(KEYS.folders, JSON.stringify(folders));
  void Bridge.launchPlace(to).then((at) => {
    if (!at) return;
    habits = withHabit(habits, at.home, { here: !tree });
    store(KEYS.habits, JSON.stringify([...habits]));
  });
}

let listens = false;
/** Whoever shows them now. */
let filesChanged = () => {};

const FOLDER_ICON = "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z";
const TREE_ICON = "M6 4v11M18 8a2 2 0 100-4 2 2 0 000 4zM6 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM18 8c0 5-5 4.5-10.5 7.5";
const CLIP_ICON = "M20 11.5l-8.4 8.4a5 5 0 0 1-7.1-7.1l8.8-8.8a3.3 3.3 0 0 1 4.7 4.7l-8.8 8.8a1.7 1.7 0 0 1-2.4-2.4l8-8";
const FILE_ICONS: Record<LaunchFile["what"], string> = {
  picture: "M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 3-3 5 5M15.5 9.5h.01",
  folder: FOLDER_ICON,
  file: "M7 3h7l4 4v14H7zM14 3v4h4",
};
const AGENT_ICON = "M5 7l5 5-5 5M13 17h6";
const DOWN_ICON = "M6 9l6 6 6-6";
const CHECK_ICON = "M5 12.5l4.5 4.5L19 7";
const PLUS_ICON = "M12 5v14M5 12h14";
/** The digits show up once a key is held for so long: whoever knows them, or pastes, sees nothing flicker. */
const HELD_MS = 260;

const same = (a: Where, b: Where) => (typeof a === "object" && typeof b === "object" ? a.path === b.path : a === b);

export function buildLauncher(host: LaunchHost): Launcher {
  const choices = (label: string) => h("div", { class: "asst-choices", role: "radiogroup", "aria-label": label });
  const [who, project, place_] = [choices(t("as.agent")), choices(t("as.folder")), choices(t("as.where"))];
  const alongRow = h("div", { class: "asst-along", role: "group", "aria-label": t("as.along") });
  const agentRow = h("div", { class: "asst-row", "data-row": "agents" }, icon(AGENT_ICON, 14), who);
  /** Where there is nobody to start: how to come by one. */
  const get = h("div", { class: "asst-choices" });
  const nobodyRow = h("div", { class: "asst-row", hidden: true }, icon(AGENT_ICON, 14), get);
  const folderRow = h("div", { class: "asst-row", "data-row": "folders" }, icon(FOLDER_ICON, 14), project);
  const placeRow = h("div", { class: "asst-row", "data-row": "folders", hidden: true }, icon(TREE_ICON, 14), place_, alongRow);
  /** One was given back here: what became of it stands until something else is chosen. */
  let given = false;
  const treeLine = buildWorktree(() => {
    host.changed();
    // Last of all, so it may lie below the fold.
    const view = rows.closest<HTMLElement>(".view");
    if (view && treeLine.shown) view.scrollTop = view.scrollHeight;
  }, () => {
    // It is chosen no longer: the next message isn't for it.
    [given, where] = [true, null];
    if (folder) void askPlace(folder);
    paint();
  });
  const notes = buildProjectNotes(() => host.changed(), () => host.focus(), (text, kind) => host.say(text, kind));
  const bounds = buildTaskBounds(() => host.changed(), () => host.focus());
  const when = buildWhenRow({
    changed() {
      paint();
      host.changed();
    },
    back: () => host.focus(),
    enter: () => host.send(),
    // What was being changed stays as it was, and what stands here is a message like any other.
    now: () => (changing = null),
  });
  const planned = buildPlannedFold({
    changed: () => host.changed(), back: () => host.focus(), showSession: (id) => host.showSession(id), change,
    begin(text, at, name) {
      changing = null;
      host.fill(text);
      when.set(at, { name });
    },
  });
  const rows: HTMLElement = h("div", { class: "asst-rows" }, nobodyRow, when.el, agentRow, folderRow, placeRow, h("div", { class: "asst-pair" }, notes.el, bounds.el, planned.el), treeLine.el);
  const settled = () => {
    if (given) treeLine.show(null);
    given = false;
  };
  const filesEl = h("div", { class: "asst-files", role: "list", "aria-label": t("as.files"), hidden: true });
  const clip = h("button", { type: "button", class: "icon-btn asst-clip", title: t("as.files"), "aria-label": t("as.files") }, icon(CLIP_ICON, 15));
  clip.addEventListener("click", () => void IslandBridge.launchFilesPick().finally(host.back));
  let on = false;
  let busy = false;
  let unfolded = false;
  /** One that is planned, and is being changed here. */
  let changing: Planned | null = null;
  /** What the rows show, so that a chip under the mouse stays the same element. */
  let shown = "";
  /** The look at the chosen folder that is under way. */
  let looking: Promise<void> = Promise.resolve();

  const now = (at: LaunchPlace | null): Where => {
    if (!at) return "here";
    if (typeof where === "object" && where && !at.left.some((tree) => tree.path === (where as { path: string }).path)) where = null;
    return where ?? (habits.get(at.home)?.here ? "here" : "new");
  };

  const askPlace = (of: string): Promise<void> => {
    looking = Bridge.launchPlace(of).then((its) => {
      places.set(of, its);
      if (of === folder) paint();
    });
    return looking;
  };

  function chooseAgent(id: string) {
    if (several) {
      if (!several.delete(id)) several.add(id);
    } else agentId = id;
    paint();
  }

  /** The same task to more than one: only where each can have a worktree. */
  function chooseSeveral() {
    several = several ? null : new Set([agent().id, ...agents.filter((a) => a.id !== agent().id).slice(0, 1).map((a) => a.id)]);
    if (several) [where, given] = [null, false];
    paint();
  }

  function chooseFolder(to: string) {
    settled();
    if (to !== folder) [folder, where, changesToo, settingsToo, unfolded] = [to, null, false, false, false];
    void askPlace(to);
    paint();
  }

  function choose(to: Where) {
    settled();
    where = to;
    const at = place();
    if (at && typeof to === "string") {
      habits = withHabit(habits, at.home, { here: to === "here" });
      store(KEYS.habits, JSON.stringify([...habits]));
    }
    paint();
  }

  /** "Other folder…": the system's picker; a folder chosen there is the one. */
  async function pickFolder() {
    const picked = await IslandBridge.launchPickFolder(folder);
    if (picked && plausibleFolder(picked)) {
      host.say("");
      chooseFolder(picked);
    }
    host.back();
  }

  interface Chip {
    key: string;
    text: string;
    title?: string;
    on: boolean;
    /** The digit that chooses it, with the row's key held. */
    digit?: string;
    press(): void;
  }

  const chip = (c: Chip) =>
    h("button", {
      type: "button", class: `asst-chip${c.on ? " on" : ""}`, role: "radio", "aria-checked": String(c.on), tabindex: c.on ? 0 : -1,
      "data-key": c.key, "data-digit": c.digit, title: c.title,
      onclick: () => {
        c.press();
        host.focus();
      },
    }, h("span", { text: c.text }));

  /** With an arrow key the choice goes where the focus goes; a press gives the cursor back to the message. */
  const roving = (row: HTMLElement, press: (key: string) => void) => rovingKeys(row, '[role="radio"]', (it) => it.dataset.key && press(it.dataset.key));
  roving(who, chooseAgent);
  roving(project, chooseFolder);
  roving(place_, (key) => choose(key === "new" || key === "here" ? key : { path: key }));

  function paintAgents() {
    const chosen = agent().id;
    // One needs no choosing: the button says who it is.
    agentRow.hidden = agents.length < 2;
    if (several) agents.length < 2 || !place() ? several = null : several.forEach((id) => agents.some((a) => a.id === id) || several!.delete(id));
    who.setAttribute("role", several ? "group" : "radiogroup");
    const all = agents.map((a, i) => {
      const is = several ? several.has(a.id) : a.id === chosen;
      const el = chip({ key: a.id, text: a.name, on: is, digit: i < 9 ? String(i + 1) : undefined, press: () => chooseAgent(a.id) });
      if (several) {
        el.setAttribute("role", "checkbox");
        el.setAttribute("tabindex", "0");
      }
      return el;
    });
    const more = place() && !when.later() ? h("button", {
      type: "button", class: `asst-chip asst-with${several ? " on" : ""}`, "aria-pressed": String(!!several), "data-key": "several", title: t("race.severalTitle"),
      onclick: () => { chooseSeveral(); host.focus(); },
    }, icon(several ? CHECK_ICON : PLUS_ICON, 11), h("span", { text: t("race.several") })) : null;
    refocus(who, [...all, ...(more ? [more] : [])]);
  }

  function paintNobody() {
    nobodyRow.hidden = !nobody;
    folderRow.hidden = nobody;
    if (!nobody) return void get.replaceChildren();
    refocus(get, [
      h("span", { class: "asst-none", text: t("as.nobody") }),
      ...FIRST.map(({ id, name }) =>
        h("button", { type: "button", class: "asst-chip", "data-key": id, onclick: () => void IslandBridge.launchGet(id) }, h("span", { text: t("as.get", { agent: name }) }))),
    ]);
  }

  /** "Look again": somebody has installed one meanwhile, or it is where only their own shell looks. */
  async function look(): Promise<void> {
    busy = true;
    host.changed();
    host.say(t("as.looking"));
    await refreshAgents(true).finally(() => (busy = false));
    host.say("");
    paint();
    host.changed();
  }

  function paintFolders(list: string[]) {
    const labels = folderLabels(list);
    // Folders are absolute paths, so no folder's key is "other".
    refocus(project, [
      ...list.map((path, i) =>
        chip({ key: path, text: labels.get(path) ?? path, title: path, on: path === folder, digit: String(i + 1), press: () => chooseFolder(path) })),
      h("button", { type: "button", class: "asst-chip", title: t("as.otherFolderTitle"), "data-key": "other", onclick: () => void pickFolder() }, t(list.length ? "as.otherFolder" : "as.anyFolder")),
    ]);
  }

  function paintPlace() {
    const at = place();
    placeRow.hidden = !at;
    if (at && several) {
      refocus(place_, [chip({ key: "new", text: t("race.trees", { n: several.size }), title: t("as.newTreeTitle", { from: at.from }), on: true, press: () => {} })]);
      paintAlong(at);
      return treeLine.show(null);
    }
    if (!at) return void (given || treeLine.show(null));
    const chosen = now(at);
    const trees = idleTrees(at.left, State.sessions);
    // One alone needs no unfolding.
    const seen = trees.filter((tree) => unfolded || trees.length < 2 || same(chosen, { path: tree.path }));
    const other = chosen === "new" ? "here" : "new";
    const more = h("button", {
      type: "button", class: "asst-chip asst-more", title: trees.map((tree) => tree.name).join("\n"), "aria-label": t("as.trees", { n: trees.length }),
      "aria-expanded": String(unfolded), "data-key": "more", onclick: () => { unfolded = !unfolded; paint(); },
    }, String(trees.length), icon(DOWN_ICON, 11));
    refocus(place_, [
      chip({ key: "new", text: t("as.newTree"), title: t("as.newTreeTitle", { from: at.from }), on: chosen === "new", digit: other === "new" ? "0" : undefined, press: () => choose("new") }),
      chip({ key: "here", text: at.from, title: t("as.hereTitle"), on: chosen === "here", digit: other === "here" ? "0" : undefined, press: () => choose("here") }),
      ...(trees.length > 1 ? [more] : []),
      ...seen.map((tree) => chip({ key: tree.path, text: tree.name, title: tree.path, on: same(chosen, { path: tree.path }), press: () => choose({ path: tree.path }) })),
    ]);
    paintAlong(chosen === "new" ? at : null);
    const tree = typeof chosen === "object" ? trees.find((it) => it.path === chosen.path) : undefined;
    if (!given) treeLine.show(tree ?? null, tree ? lead(tree) : "");
  }

  /** Whose it was, and since when it is there. */
  function lead(tree: Worktree): string {
    const minutes = Math.max(0, Math.round((Date.now() - tree.at) / 60_000));
    const age = minutes < 60 ? t("time.min", { n: minutes }) : minutes < 48 * 60 ? t("time.h", { n: Math.round(minutes / 60) }) : t("time.d", { n: Math.round(minutes / 1440) });
    return [agents.find((a) => a.id === tree.agent)?.name, age].filter(Boolean).join(" · ");
  }

  /** What git doesn't have, and a new worktree wouldn't either. */
  function paintAlong(at: LaunchPlace | null) {
    const toggle = (key: string, text: string, title: string, is: boolean, press: () => void) =>
      h("button", { type: "button", class: `asst-chip asst-with${is ? " on" : ""}`, "aria-pressed": String(is), "data-key": key, title, onclick: () => { press(); host.focus(); } },
        icon(is ? CHECK_ICON : PLUS_ICON, 11), h("span", { text }));
    const chips: HTMLElement[] = [];
    if (at?.settings.length) {
      const its = habits.get(at.home);
      const always = comesAlong(at.settings, its);
      const is = settingsToo || always;
      const [first] = at.settings;
      const names = at.settings.length > 1 ? `${first} +${at.settings.length - 1}` : first;
      const text = is ? `${names} · ${t(always ? "as.always" : "as.once")}` : names;
      // The first press is for this once, the second for the project, the third for neither.
      chips.push(toggle("settings", text, t("as.alongSettings", { files: at.settings.join("\n") }), is, () => {
        if (!is) settingsToo = true;
        else {
          settingsToo = false;
          habits = withHabit(habits, at.home, { along: always ? [] : at.settings });
          store(KEYS.habits, JSON.stringify([...habits]));
        }
        paint();
      }));
    }
    if (at?.changes) {
      chips.push(toggle("changes", t("as.changes", { n: at.changes }), t("as.changesTitle"), changesToo, () => {
        changesToo = !changesToo;
        paint();
      }));
    }
    alongRow.hidden = !chips.length;
    refocus(alongRow, chips);
  }

  function paint() {
    const list = offeredFolders(folders, State.sessions, folder);
    if (!folder || !list.includes(folder)) {
      folder = list[0] ?? null;
      if (folder && on) void askPlace(folder);
    }
    when.show(!nobody && !!folder && !several, agent().id);
    planned.sync(!nobody);
    const at = place();
    const trees = at ? idleTrees(at.left, State.sessions) : [];
    const key = JSON.stringify([getLang(), nobody, agents, agent().id, list, folder, at, now(at), changesToo, settingsToo, several && [...several], !!when.later(), unfolded, given, trees.map((tree) => tree.path), [...habits.entries()].slice(0, 2)]);
    if (key === shown) return;
    shown = key;
    paintNobody();
    paintAgents();
    paintFolders(list);
    paintPlace();
    if (nobody) placeRow.hidden = true;
    notes.show(nobody ? null : folder);
    bounds.show(!nobody && !!folder, ![...(several ?? [agent().id])].some((id) => NEVER_HELD.has(id)));
    host.changed();
  }

  function paintFiles() {
    filesEl.hidden = !files.length;
    filesEl.replaceChildren(...files.map((file) => {
      const off = t("as.fileOff", { name: file.name });
      return h("span", { class: "asst-file", role: "listitem", title: file.name }, icon(FILE_ICONS[file.what], 12), h("span", { text: file.name }),
        h("button", { type: "button", title: off, "aria-label": off, onclick: () => { void IslandBridge.launchFilesDrop(file.id); host.focus(); } }, icon("M6 6l12 12M18 6L6 18", 10)));
    }));
    host.changed();
  }
  filesChanged = paintFiles;
  if (!listens) {
    listens = true;
    void onEvent<LaunchFile[]>("launch-files", (all) => {
      files = all;
      filesChanged();
    });
  }

  // ── The digits ─────────────────────────────────────────────────────────────

  /** Ctrl (⌘) with a digit is an agent, Alt (⌥) one of the folders, and with 0 the worktree or the checkout. */
  const holds = (e: KeyboardEvent) => ({ agents: getPlatform() === "macos" ? e.metaKey : e.ctrlKey, folders: e.altKey });
  let held: number | undefined;
  const digits = (row: "agents" | "folders" | null) => {
    window.clearTimeout(held);
    if (row) held = window.setTimeout(() => (rows.dataset.digits = row), HELD_MS);
    else delete rows.dataset.digits;
  };
  window.addEventListener("keyup", (e) => { if (!/^Digit/.test(e.code)) digits(null); });
  window.addEventListener("blur", () => digits(null));

  function key(e: KeyboardEvent): boolean {
    const { agents: forAgents, folders: forFolders } = holds(e);
    if (forAgents === forFolders || e.shiftKey) return digits(null), false;
    if (["Control", "Meta", "Alt"].includes(e.key)) return digits(forAgents ? "agents" : "folders"), false;
    // By its place on the keyboard: what Alt types there is another sign on every one.
    const n = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1];
    if (n === undefined) return digits(null), false;
    const row = forAgents ? who : n === "0" ? place_ : project;
    const it = row.querySelector<HTMLElement>(`[data-digit="${n}"]`);
    if (!it || it.closest("[hidden]")) return false;
    e.preventDefault();
    if (!e.repeat) it.click();
    return true;
  }

  // ── Files ──────────────────────────────────────────────────────────────────

  const inBase64 = (file: File) => new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).replace(/^[^,]*,/, ""));
    reader.onerror = () => failed(reader.error);
    reader.readAsDataURL(file);
  });

  /** Words go into the box as ever. A picture or a file goes along, and Rust looks where the page isn't told what it is. */
  function paste(e: ClipboardEvent): boolean {
    if (e.clipboardData?.getData("text/plain")) return false;
    const pasted = [...(e.clipboardData?.files ?? [])];
    if (!pasted.length && getPlatform() !== "linux") return false;
    if (!pasted.length) {
      void IslandBridge.launchFilesPaste().then((words) => { if (words) document.execCommand("insertText", false, words); });
    }
    for (const file of pasted) void inBase64(file).then((base64) => IslandBridge.launchFilesPaste(file.name, base64)).catch(() => host.say(t("as.failed"), "error"));
    return true;
  }

  // ── It starts ──────────────────────────────────────────────────────────────

  /** The same task to each of them, in a worktree of its own from the same commit. One that doesn't start doesn't keep the others. */
  async function startSeveral(text: string, its: LaunchAgent[], in_: string): Promise<{ ok: boolean | null; stays: boolean }> {
    busy = true;
    host.changed();
    host.say(t("as.starting"));
    const runs: { agent: string; name: string; tree: string }[] = [];
    let why = "";
    const at = places.get(in_)!;
    const along = { settings: settingsToo || comesAlong(at.settings, habits.get(at.home)), changes: changesToo };
    // One after the other: each opens a terminal, and git makes one worktree at a time.
    for (const one of its) {
      try {
        const began = await IslandBridge.launchSession({ folder: in_, prompt: text, agent: one.id, tree: true, along, bounds: bounds.now() });
        if (began?.tree) runs.push({ agent: one.id, name: one.name, tree: began.tree });
      } catch (err) {
        why = `${one.name}: ${(err instanceof Error ? err.message : String(err ?? "")).replace(/^Error:\s*/, "").trim() || t("as.failed")}`;
      }
    }
    if (runs.length > 1) raceBegan({ at: Date.now(), home: at.home, runs });
    busy = false;
    if (runs.length) {
      folders = rememberFolder(folders, in_);
      store(KEYS.folders, JSON.stringify(folders));
      [where, changesToo, settingsToo, several] = [null, false, false, null];
      First.note("next");
      notes.sent();
      bounds.sent();
      void askPlace(in_);
      paint();
    }
    const name = folderLabels([in_]).get(in_) ?? in_;
    if (why) host.say(why, "error");
    else host.say(t("as.started", { agent: runs.map((run) => run.name).join(", "), place: name }), "ok");
    host.changed();
    return { ok: runs.length > 0 && !why, stays: !!why };
  }

  /** The message, with the task's bounds, and what is to be remembered of the project where the user wants it to go along. */
  const withNotes = (text: string) => {
    const page = notes.along();
    // One that is changed has them in its words already.
    return [text, ...[bounds.words(), page && `${t("pn.head")}\n${page}`].filter((more) => more && !text.includes(more))].filter(Boolean).join("\n\n");
  };

  /** All that is chosen, for one agent in that folder. */
  function wishFor(its: LaunchAgent, in_: string, text: string): { wish: LaunchWish; to: Where } {
    const at = places.get(in_) ?? null;
    const to = now(at);
    const tree = to === "new";
    const along = { settings: tree && (settingsToo || comesAlong(at?.settings ?? [], at ? habits.get(at.home) : undefined)), changes: tree && changesToo };
    return { wish: { folder: typeof to === "object" ? to.path : in_, prompt: withNotes(text), agent: its.id, tree, along, bounds: bounds.now() }, to };
  }

  /** It is on its way, or will be: the next one begins as usual there. */
  function isSent(its: LaunchAgent, in_: string) {
    folders = rememberFolder(folders, in_);
    store(KEYS.folders, JSON.stringify(folders));
    store(KEYS.agent, its.id);
    settled();
    notes.sent();
    bounds.sent();
    // Whoever has just come knows how it goes on now.
    First.note("next");
    [where, changesToo, settingsToo] = [null, false, false];
  }

  /** Later: it is written down, and starts by itself (src-tauri/src/planned.rs). */
  async function plan(text: string, { when: at, name, awake }: Later, its: LaunchAgent, in_: string): Promise<{ ok: boolean | null; stays: boolean }> {
    if (!at) {
      when.ask();
      return { ok: null, stays: true };
    }
    busy = true;
    host.changed();
    try {
      await looking;
      const { wish } = wishFor(its, in_, text);
      const put = await Bridge.plannedPut({ id: changing?.id, name, wish, when: at, awake }, true);
      Plans.heard(put.all);
      isSent(its, in_);
      changing = null;
      when.clear();
      host.say(put.masked ? t("pn.masked") : p("done", { agent: its.name, place: folderLabels([in_]).get(in_) ?? in_, when: startsSaid(at) }), put.masked ? "error" : "ok");
      void askPlace(in_);
      return { ok: true, stays: true };
    } catch (err) {
      // It has begun meanwhile, or somebody took it off the list: what stands here is a new one.
      if (changing && !Plans.all().some((one) => one.id === changing!.id)) changing = null;
      host.say(notPlanned(err), "error");
      return { ok: false, stays: true };
    } finally {
      busy = false;
      host.changed();
    }
  }

  /** One that is planned stands here as it will go out, and is kept as it is until the button is pressed. */
  function change(one: Planned) {
    const { wish } = one;
    const home = atHome(wish.folder);
    several = null;
    if (agents.some((a) => a.id === wish.agent)) agentId = wish.agent;
    chooseFolder(home);
    where = wish.tree ? "new" : wish.folder === home ? "here" : { path: wish.folder };
    [changesToo, settingsToo] = [wish.along.changes, wish.along.settings];
    bounds.set(wish.bounds);
    void IslandBridge.plannedFiles(one.id);
    host.fill(wish.prompt);
    when.set(one.when, { name: one.name, awake: one.awake });
    changing = one;
    paint();
    host.changed();
  }

  async function start(text: string): Promise<{ ok: boolean | null; stays: boolean }> {
    const nothing = { ok: false, stays: true };
    if (nobody) {
      await look();
      return { ok: null, stays: true };
    }
    if (several?.size === 1) [agentId, several] = [[...several][0], null];
    if (!folder) {
      await pickFolder();
      return { ok: null, stays: true };
    }
    const [its, in_] = [agent(), folder];
    const later = when.later();
    if (later) return plan(text, later, its, in_);
    if (several && several.size > 1 && place()) return startSeveral(withNotes(text), agents.filter((a) => several!.has(a.id)), in_);
    busy = true;
    host.changed();
    // A terminal is quick, and the files of a large project aren't.
    const slow = window.setTimeout(() => host.say(t("as.starting")), 500);
    try {
      await looking;
      const { wish, to } = wishFor(its, in_, text);
      const began = await IslandBridge.launchSession(wish);
      // It was for once, and that is now.
      if (changing && !comesAgain(changing)) void Bridge.plannedDrop(changing.id).then(Plans.heard);
      changing = null;
      when.clear();
      isSent(its, in_);
      const name = folderLabels([in_]).get(in_) ?? in_;
      const own = began?.tree ?? (typeof to === "object" ? places.get(in_)?.left.find((it) => it.path === to.path)?.name : undefined);
      const said = t("as.started", { agent: its.name, place: own ? `${name} · ${own}` : name });
      const connected = showsHere(its.id, State.hooks);
      const connect = h("button", { type: "button", class: "btn btn-small", text: t("empty.install"), onclick: () => host.openSettings("ajanlar") });
      host.say(said, "ok", ...(connected ? [] : [h("div", { class: "asst-next" }, t("as.notConnected"), " ", connect)]));
      void askPlace(in_);
      return { ok: true, stays: !connected };
    } catch (err) {
      const why = (err instanceof Error ? err.message : String(err ?? "")).replace(/^Error:\s*/, "").trim();
      host.say(why || t("as.failed"), "error");
      return nothing;
    } finally {
      window.clearTimeout(slow);
      busy = false;
      host.changed();
    }
  }

  return {
    files: filesEl,
    clip,
    clock: h("span", { class: "asst-when" }, when.clock),
    rows,
    open(is) {
      if (is === on) return;
      on = is;
      void IslandBridge.launchFiles(is).then((all) => {
        if (!all) return;
        files = all;
        paintFiles();
      });
      if (!is) {
        settled();
        return digits(null);
      }
      void refreshAgents().then(paint);
      paint();
      if (folder) void askPlace(folder);
    },
    sync: paint,
    aim(to, id, at) {
      if (at) agentId = agents.find((a) => a.id !== id)?.id ?? agentId;
      else if (id && agents.some((a) => a.id === id)) agentId = id;
      if (to && plausibleFolder(to)) chooseFolder(to);
      // For this once: where agents work in the project otherwise stays as it was chosen.
      if (at) where = at === folder ? "here" : { path: at };
      paint();
    },
    change: (one) => (one ? change(one) : when.unfold()),
    button() {
      if (nobody) return { text: t("as.look"), title: t("as.look"), ready: !busy };
      const { name } = agent();
      const later = when.later();
      if (later) {
        const title = later.when && folder ? p("planTitle", { agent: name, folder: folderLabels([folder]).get(folder) ?? folder, when: startsSaid(later.when) }) : p("when");
        return { text: p(changing ? "save" : "plan"), title, ready: !busy && !!later.when };
      }
      const title = folder ? t("as.startIn", { agent: name, folder: folderLabels([folder]).get(folder) ?? folder }) : t("as.otherFolderTitle");
      if (several) return { text: t("as.start"), title: agents.filter((a) => several!.has(a.id)).map((a) => a.name).join(", "), ready: !busy && several.size > 0 };
      return { text: agents.length > 1 ? t("as.start") : t("as.startWho", { agent: name }), title, ready: !busy };
    },
    hasFiles: () => files.length > 0,
    start,
    key,
    paste,
    calm: () => treeLine.calm(),
  };
}
