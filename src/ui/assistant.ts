// The island's assistant view: write a prompt once and send it where you want.
//
//   * An AI app (ChatGPT, Claude, Gemini…): Rust opens it in the browser with the
//     prompt in its address where the app reads one; the prompt also goes on the
//     clipboard, so an app that ignores the address only needs a paste.
//   * "Ask here": whoever answers everywhere (mind.rs) does it right in the island.
//   * "Claude Code": a new session in a project folder (launch.rs), the prompt
//     its first message when there is one.
//   * A slash command runs something on the spot: /pause, /dnd, /focus 25,
//     /play, /next, /settings…
//
// The answer is model output, so like everything else in the island it is only
// ever put on the page as text. Prompts and answers live in this module's memory
// and nowhere else.

import type { OwlEmote, OwlMood } from "../baykus/owl";
import { Bridge, IslandBridge, sorryOf, type Answerer } from "../core/bridge";
import { Focus } from "../core/focus";
import { folderLabels, offeredFolders, plausibleFolder, readFolders, rememberFolder } from "../core/launch-folders";
import { State } from "../core/state";
import { getLang, getPlatform } from "../i18n/core";
import { t } from "../i18n/island";
import { HEADER_H, VIEW_GAP } from "../island/layout";
import { ASSISTANT_TARGETS, targetsInSight } from "./assistant-targets";
import { h, icon, refocus, rovingKeys } from "./dom";
import type { ViewHost } from "./views";
import { firstPlaceholder, pick, PROMPT_LIBRARY } from "./prompt-library";

export interface AssistantActions {
  back(): void;
  togglePause(): void;
  toggleDnd(): void;
  openSettings(tab?: string): void;
  /** Hold a mood on the mascot while something is under way; null lets go. */
  mood(m: OwlMood | null): void;
  react(e: OwlEmote): void;
}

/** What a command says: a plain string when it did what was asked. */
type Said = string | { text: string; failed: true };

export interface Command {
  /** The Turkish name first, then the English one, then other spellings. */
  names: string[];
  hint: () => string;
  run(arg: string, a: AssistantActions): Promise<Said> | Said;
}

/**
 * /play, /next, /prev. Typed by the user, so they work with the music card off
 * too (`explicit`): Rust still only talks to a player that is already
 * running and never starts one, so with none open the answer says so.
 */
async function media(action: "toggle" | "next" | "previous"): Promise<Said> {
  const now = await Bridge.islandMedia(false, true);
  if (!now) return { text: t("as.noPlayer"), failed: true };
  if (now.denied) return { text: t("as.mediaDenied", { app: now.source }), failed: true };
  const came = await Bridge.islandMediaControl(now.source, action !== "toggle" ? action : now.playing ? "pause" : "play", undefined, true);
  return came?.ok ? t("as.mediaDone", { title: came.now?.title || now.title }) : { text: t("as.mediaFailed"), failed: true };
}

/** An error as a sentence: never "Error: …". */
function errorText(err: unknown): string {
  const text = (err instanceof Error ? err.message : String(err ?? "")).replace(/^Error:\s*/, "").trim();
  return text || t("as.failed");
}

const COMMANDS: Command[] = [
  {
    names: ["duraklat", "pause", "devam", "resume"],
    hint: () => t("as.cmd.pause"),
    run: (_arg, a) => {
      a.togglePause();
      return State.paused ? t("as.paused") : t("as.resumed");
    },
  },
  {
    names: ["sessiz", "dnd", "rahatsizetme", "rahatsız-etme"],
    hint: () => t("as.cmd.dnd"),
    run: (_arg, a) => {
      a.toggleDnd();
      return t("as.dndToggled");
    },
  },
  {
    names: ["odak", "focus"],
    hint: () => t("as.cmd.focus"),
    run: (arg) => {
      const minutes = Number.parseInt(arg, 10);
      // Held to the same 5–180 minutes as the card and Settings.
      // "/focus 25 Review PR": what is left says what it is for.
      const n = Focus.start(Number.isFinite(minutes) && minutes > 0 ? minutes : Focus.minutes(), arg.replace(/^\s*\d+\s*/, ""));
      return t("as.focusStarted", { n });
    },
  },
  { names: ["müzik", "play", "muzik", "oynat"], hint: () => t("as.cmd.play"), run: () => media("toggle") },
  { names: ["sonraki", "next"], hint: () => t("as.cmd.next"), run: () => media("next") },
  { names: ["önceki", "prev", "onceki", "previous"], hint: () => t("as.cmd.prev"), run: () => media("previous") },
  {
    names: ["ayarlar", "settings"],
    hint: () => t("as.cmd.settings"),
    run: (_arg, a) => {
      a.openSettings();
      return t("as.settingsOpened");
    },
  },
];

/** The command's name in the island's language. */
function shown(c: Command): string {
  return c.names[getLang() === "tr" ? 0 : 1];
}

/**
 * A typed command name lower-cased both ways: by Turkish rules ("AYARLAR",
 * "İLERİ") and by the default ones ("SETTINGS", "PREVIOUS" — Turkish rules
 * would make their I a dotless ı). Either may match.
 */
function nameForms(typed: string): string[] {
  return [typed.toLocaleLowerCase("tr"), typed.toLowerCase().replace(/\u0307/g, "")];
}

export function findCommand(text: string): { cmd: Command; arg: string } | null {
  const m = /^\/(\S+)\s*(.*)$/s.exec(text.trim());
  if (!m) return null;
  const forms = nameForms(m[1]);
  const cmd = COMMANDS.find((c) => c.names.some((n) => forms.includes(n)));
  return cmd ? { cmd, arg: m[2] } : null;
}

/**
 * A message that starts with "/" and names no command: a path ("/etc/hosts",
 * "/usr/bin/env …") goes out as written, and "//…" goes out with one slash;
 * null for anything else, a command typed wrong.
 */
export function slashMessage(text: string): string | null {
  if (text.startsWith("//")) return text.slice(1);
  const first = /^\/(\S*)/.exec(text)?.[1] ?? "";
  return /[/.\\]/.test(first) ? text : null;
}

/** Commands whose name starts with what is typed after the slash. */
export function suggestions(text: string): Command[] {
  const m = /^\/(\S*)$/.exec(text.trim());
  if (!m) return [];
  const forms = nameForms(m[1]);
  return COMMANDS.filter((c) => c.names.some((n) => forms.some((typed) => n.startsWith(typed))));
}

/** Who answers "Ask here": whoever answers everywhere (mind.rs). Null: nobody yet. */
let here: Answerer | null = null;
const hereBy = () => (here ? t("as.hereBy", { who: here.name }) : t("as.hereNobody"));

function targetLabel(id: string): string {
  if (id === "here") return t("as.here");
  if (id === "code") return t("as.code");
  return ASSISTANT_TARGETS.find((x) => x.id === id)?.label ?? id;
}

/** Remembered for this run only, so a closed island keeps the draft. */
let draft = "";
const history: string[] = [];

/** The folder the next Claude Code session starts in (this run only). */
let launchFolder: string | null = null;
/** Folders sessions were started in from here, kept in the island's own storage. */
const FOLDERS_KEY = "nobi.launchFolders";

let remembered: string[] | null = null;

function storedFolders(): string[] {
  if (remembered) return remembered;
  try {
    remembered = readFolders(localStorage.getItem(FOLDERS_KEY));
  } catch {
    remembered = [];
  }
  return remembered;
}

function storeFolder(folder: string) {
  remembered = rememberFolder(storedFolders(), folder);
  try {
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(remembered));
  } catch {
    // Only a convenience: the sessions' own folders are offered anyway.
  }
}

/** Where prompts went last, the newest first: a few of the ids, in the island's own storage. */
const LATELY_KEY = "nobi.askedLately";

function readLately(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(LATELY_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((id): id is string => typeof id === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}

function keepLately(id: string, before: readonly string[]): string[] {
  const now = [id, ...before.filter((x) => x !== id)].slice(0, 8);
  try {
    localStorage.setItem(LATELY_KEY, JSON.stringify(now));
  } catch {
    // Only a convenience: the chosen one is in the settings.
  }
  return now;
}

function folderLabel(folder: string): string {
  return folderLabels([folder]).get(folder) ?? folder;
}

/** Numbers each assistant built, for ids that tie its library tabs to their panel. */
let built = 0;

export function buildAssistant(actions: AssistantActions): ViewHost & {
  focus(): void;
  setTarget(id: string): void;
  /** Set to start a Claude Code session, in `folder` when one is given. */
  startSession(folder?: string): void;
} {
  const input = h("textarea", {
    class: "asst-input",
    rows: 2,
    maxlength: 30_000,
    spellcheck: "true",
    "aria-label": t("as.placeholder"),
    placeholder: t("as.placeholder"),
  });
  const chips = h("div", { class: "asst-targets", role: "radiogroup", "aria-label": t("as.targets") });
  // The targets that haven't been used of late: how many there are, and all of them at a press.
  const moreCount = h("span");
  const more = h("button", { type: "button", class: "asst-chip asst-more", "aria-expanded": "false", title: t("as.targets"), "aria-label": t("as.targets") }, moreCount, icon(DOWN_ICON, 12));
  let showsAll = false;
  let lately = readLately();
  more.addEventListener("click", () => {
    showsAll = !showsAll;
    paintChips();
  });
  // Where a new Claude Code session starts: shown with that target only.
  const folders = h("div", { class: "asst-folders", role: "radiogroup", "aria-label": t("as.folder"), hidden: true });
  const sendLabel = h("span");
  const send = h("button", { class: "btn btn-primary asst-send", type: "button" }, icon(SEND_ICON, 14), sendLabel);
  const status = h("div", { class: "asst-status", "aria-live": "polite" });
  const hints = h("div", { class: "asst-hints" });
  const answerText = h("div", { class: "asst-answer-text", tabindex: "0" });
  const copy = h("button", { class: "btn btn-small btn-ghost", type: "button" }, icon(COPY_ICON, 13), ` ${t("as.copy")}`);
  const answer = h("div", { class: "asst-answer", hidden: true }, answerText, h("div", { class: "asst-answer-actions" }, copy));
  // Ready-made prompts, for people who don't know what to ask yet.
  const libraryCats = h("div", { class: "asst-lib-cats", role: "tablist", "aria-label": t("as.library") });
  const uid = `asst${++built}`;
  const libraryList = h("div", { class: "asst-lib-list", role: "tabpanel", id: `${uid}-prompts` });
  const library = h("div", { class: "asst-lib", hidden: true }, libraryCats, libraryList);
  const libraryToggle = h("button", {
    type: "button", class: "asst-lib-toggle", "aria-expanded": "false", title: t("as.libraryTitle"),
  }, icon(BOOK_ICON, 13), h("span", { text: t("as.library") }));
  const mic = h("button", {
    type: "button", class: "icon-btn asst-mic", title: t("as.dictate"), "aria-label": t("as.dictate"),
  }, icon(MIC_ICON, 15));
  // Linux has no system dictation to start: no button.
  const placeMic = () => {
    mic.hidden = getPlatform() === "linux";
  };
  placeMic();
  // One box to write in, its tools under the text; a press beside them is a press on the text.
  const tools = h("div", { class: "asst-tools" }, libraryToggle, mic, send);
  tools.addEventListener("pointerdown", (e) => {
    if (e.target !== tools) return;
    e.preventDefault();
    input.focus({ preventScroll: true });
  });
  const el = h(
    "div",
    { class: "view view-assistant" },
    h(
      "div",
      { class: "asst-head" },
      h("button", { class: "icon-btn", title: t("as.back"), onclick: () => actions.back() }, icon(BACK_ICON)),
      h("span", { class: "asst-title" }, icon(SPARK_ICON, 14), ` ${t("as.title")}`),
    ),
    h("div", { class: "asst-box" }, input, tools),
    hints,
    library,
    h("div", { class: "asst-where" }, chips, more),
    folders,
    status,
    answer,
  );

  let target: string = State.settings.assistantTarget || "chatgpt";
  let busy = false;
  let historyAt = -1;
  /** Targets with a desktop app on this computer, and the app's name. */
  let apps = new Map<string, string>();
  let category = PROMPT_LIBRARY[0].id;

  const refreshApps = () => {
    void Bridge.assistantApps().then((list) => {
      const next = new Map((list ?? []).map((a) => [a.target, a.name]));
      const same = next.size === apps.size && [...next].every(([k, v]) => apps.get(k) === v);
      apps = next;
      if (!same) paintChips();
    });
  };
  const viaApp = (id: string) => State.settings.assistantUseApps !== false && apps.has(id);
  const isCode = () => target === "code";

  /** The box says what it is for: the first message of a session, or a prompt. */
  const paintPlaceholder = () => {
    const text = isCode() ? t("as.codePlaceholder") : t("as.placeholder");
    input.placeholder = text;
    input.setAttribute("aria-label", text);
  };

  let foldersKey = "";
  /**
   * The folder chips: remembered folders, then the sessions' own; the chosen
   * one is lit. Rebuilt only when what they show changed, so a chip under the
   * mouse stays the same element.
   */
  const paintFolders = () => {
    folders.hidden = !isCode();
    if (folders.hidden) return;
    const list = offeredFolders(storedFolders(), State.sessions, launchFolder);
    if (!launchFolder || !list.includes(launchFolder)) launchFolder = list[0] ?? null;
    const key = `${getLang()}|${launchFolder}|${list.join("\n")}`;
    if (key === foldersKey) return;
    foldersKey = key;
    const labels = folderLabels(list);
    // Folders are absolute paths, so no folder's key is "other".
    refocus(folders, [
      h("span", { class: "asst-folders-label", text: t("as.folder") }),
      ...list.map((folder) => {
        const on = folder === launchFolder;
        return h(
          "button",
          {
            type: "button",
            class: `asst-chip asst-folder${on ? " on" : ""}`,
            role: "radio",
            "aria-checked": on ? "true" : "false",
            tabindex: on ? 0 : -1,
            "data-key": folder,
            title: folder,
            onclick: () => {
              launchFolder = folder;
              paintFolders();
              paintSend();
              input.focus();
            },
          },
          icon(FOLDER_ICON, 12),
          h("span", { text: labels.get(folder) ?? folder }),
        );
      }),
      h("button", {
        type: "button", class: "asst-chip asst-folder-other", title: t("as.otherFolderTitle"), "data-key": "other",
        onclick: () => void pickFolder(),
      }, t("as.otherFolder")),
    ]);
    if (!list.length) say(t("as.pickFolder"));
  };

  /** "Other folder…": the system's picker; a folder chosen there is the one. */
  const pickFolder = async () => {
    const picked = await IslandBridge.launchPickFolder(launchFolder);
    if (picked && plausibleFolder(picked)) {
      launchFolder = picked;
      if (status.dataset.kind !== "error") say("");
      paintFolders();
      paintSend();
      State.notify();
    }
    input.focus();
  };

  /** Picks a target, kept at once so a redraw before Rust saves it can't undo it. */
  const chooseTarget = (id: string) => {
    target = id;
    State.settings.assistantTarget = id;
    lately = keepLately(id, lately);
    void Bridge.setAssistantTarget(id);
    paintChips();
    paintPlaceholder();
    paintFolders();
    paintSend();
    paintHints();
  };
  // An arrow key chooses where the focus lands and keeps it there (a click goes
  // on to the message box).
  rovingKeys(chips, '[role="radio"]', (chip) => {
    if (chip.dataset.key) chooseTarget(chip.dataset.key);
  });
  rovingKeys(folders, '[role="radio"]', (chip) => {
    if (!chip.dataset.key) return;
    launchFolder = chip.dataset.key;
    paintFolders();
    paintSend();
  });

  /** Grows the box with its text, up to six lines. */
  const fitInput = () => {
    input.style.height = "auto";
    input.style.height = `${Math.min(6 * 22 + 12, input.scrollHeight)}px`;
  };

  /**
   * Puts `text` in the box the way typing would: the draft follows, so the next
   * sync does not put the old text back (a completed command, a hint picked, a
   * prompt recalled with the arrows).
   */
  const setInput = (text: string) => {
    input.value = draft = text;
    fitInput();
    paintHints();
    paintSend();
    input.setSelectionRange(text.length, text.length);
  };

  /**
   * Puts `text` in the box and selects its first [placeholder]. It replaces
   * what was typed as an edit of the box, so Ctrl+Z (⌘Z) brings that back.
   */
  const insertTemplate = (text: string) => {
    showLibrary(false);
    input.focus();
    input.select();
    // Typed in, the replacement joins the box's undo history (and fires its
    // own input event); a value set from script would wipe the history.
    if (!document.execCommand("insertText", false, text) || input.value !== text) {
      input.value = text;
      input.dispatchEvent(new Event("input"));
    }
    draft = input.value;
    const at = firstPlaceholder(text);
    if (at) input.setSelectionRange(at[0], at[1]);
    say(at ? t("as.fillIn") : "");
  };

  // One Tab stop for the categories (the shown one); Left, Right, Home and End
  // move between them and show theirs.
  const paintLibrary = () => {
    const cat = PROMPT_LIBRARY.find((c) => c.id === category) ?? PROMPT_LIBRARY[0];
    refocus(libraryCats, PROMPT_LIBRARY.map((c) => {
      const on = c.id === cat.id;
      return h("button", {
        type: "button", role: "tab", id: `${uid}-cat-${c.id}`, class: `asst-lib-cat${on ? " on" : ""}`,
        "aria-selected": String(on), "aria-controls": libraryList.id, tabindex: on ? 0 : -1, "data-key": c.id,
        onclick: () => { category = c.id; paintLibrary(); },
      }, icon(c.icon, 12), h("span", { text: pick(c.name) }));
    }));
    libraryList.setAttribute("aria-labelledby", `${uid}-cat-${cat.id}`);
    libraryList.replaceChildren(...cat.prompts.map((p, i) => h("button", {
      type: "button", class: "asst-lib-item", style: `--i:${i}`, title: pick(p.text),
      onclick: () => insertTemplate(pick(p.text)),
    }, h("strong", { text: pick(p.title) }), h("span", { text: pick(p.text).replace(/\s+/g, " ") }))));
    State.notify();
  };

  function showLibrary(on: boolean) {
    library.hidden = !on;
    libraryToggle.setAttribute("aria-expanded", String(on));
    libraryToggle.classList.toggle("on", on);
    if (on) paintLibrary();
    State.notify();
  }
  libraryToggle.addEventListener("click", () => showLibrary(libraryToggle.getAttribute("aria-expanded") !== "true"));
  rovingKeys(libraryCats, '[role="tab"]', (tab) => {
    category = tab.dataset.key ?? category;
    paintLibrary();
  }, false);

  let listening: number | undefined;
  mic.addEventListener("click", async () => {
    input.focus();
    try {
      await Bridge.assistantDictate();
      mic.classList.add("listening");
      say(t("as.listening"));
      window.clearTimeout(listening);
      listening = window.setTimeout(() => mic.classList.remove("listening"), 15_000);
    } catch (err) {
      say(errorText(err), "error");
    }
  });

  /** Who the Here chip said answers, when it was last painted, and the settings that was asked for. */
  let paintedHere = "";
  let askedFor = "";
  const refreshHere = () => {
    const { mind, mindTold, mindAddress } = State.settings;
    askedFor = [mind, mindTold, mindAddress].join();
    void Bridge.mindWho().then((who) => {
      here = who?.agreed ? who : null;
      if (hereBy() === paintedHere) return;
      paintChips();
      paintSend();
    });
  };
  // The radio group's one Tab stop is the chosen target (the first while none
  // is); the arrow keys, Home and End move and choose.
  const paintChips = () => {
    paintedHere = hereBy();
    const near = targetsInSight(target, lately);
    const shown = ASSISTANT_TARGETS.filter((x) => showsAll || near.includes(x.id));
    moreCount.textContent = showsAll ? "" : `+${ASSISTANT_TARGETS.length - near.length}`;
    more.setAttribute("aria-expanded", String(showsAll));
    const stop = ASSISTANT_TARGETS.some((x) => x.id === target) ? target : ASSISTANT_TARGETS[0].id;
    refocus(
      chips,
      shown.map((x) => {
        const on = x.id === target;
        return h(
          "button",
          {
            type: "button",
            class: `asst-chip${on ? " on" : ""}${x.id === "here" ? " here" : ""}${viaApp(x.id) ? " app" : ""}`,
            role: "radio",
            "aria-checked": on ? "true" : "false",
            tabindex: x.id === stop ? 0 : -1,
            "data-key": x.id,
            title: viaApp(x.id)
              ? t("as.inApp", { app: apps.get(x.id) ?? "" })
              : x.id === "here"
                ? hereBy()
                : undefined,
            onclick: () => {
              showsAll = false;
              chooseTarget(x.id);
              input.focus();
            },
          },
          targetLabel(x.id),
        );
      }),
    );
  };

  const paintSend = () => {
    if (isCode()) {
      // Enabled without a message too: claude then starts on its own.
      const full = launchFolder ? t("as.startIn", { folder: folderLabel(launchFolder) }) : t("as.pickFolder");
      sendLabel.textContent = ` ${t("as.start")}`;
      send.title = full;
      send.setAttribute("aria-label", full);
      send.disabled = busy || !launchFolder;
      return;
    }
    const cmd = findCommand(input.value);
    // Short on the button (the arrow says "send"), so all the targets fit in two
    // rows beside it; the whole sentence for the tooltip and screen readers.
    const full = cmd
      ? t("as.run")
      : target === "here"
        ? `${t("as.ask")} — ${hereBy()}`
        : t("as.sendTo", { app: targetLabel(target) });
    sendLabel.textContent = ` ${cmd ? t("as.run") : target === "here" ? t("as.ask") : targetLabel(target)}`;
    send.title = full;
    send.setAttribute("aria-label", full);
    send.disabled = busy || !input.value.trim();
  };

  const paintHints = () => {
    // A slash for Claude Code is one of its own commands (/init…), not ours.
    const list = isCode() ? [] : suggestions(input.value);
    hints.replaceChildren(
      ...list.map((c) =>
        h(
          "button",
          {
            type: "button",
            class: "asst-hint",
            onclick: () => {
              setInput(`/${shown(c)} `);
              input.focus();
            },
          },
          h("code", { text: `/${shown(c)}` }),
          ` ${c.hint()}`,
        ),
      ),
    );
    hints.hidden = list.length === 0;
    State.notify();
  };

  // Every change in size goes through State.notify, which lets the island
  // measure the view again and grow or shrink around it.
  const say = (text: string, kind: "ok" | "error" | "" = "") => {
    status.textContent = text;
    status.dataset.kind = kind;
    State.notify();
  };

  /** The assistant is what the open island shows: only then does it take keys and send. */
  const onScreen = () => State.mode === "expanded" && State.view === "assistant" && el.isConnected;

  /** A new Claude Code session in the chosen folder, `text` its first message. */
  const launch = async (text: string) => {
    const folder = launchFolder;
    if (!folder) {
      say(t("as.pickFolder"), "error");
      return;
    }
    busy = true;
    paintSend();
    say(t("as.starting"));
    try {
      await IslandBridge.launchSession(folder, text);
      storeFolder(folder);
      say(t("as.started", { folder: folderLabel(folder) }), "ok");
      actions.react("approve");
      input.value = draft = "";
      fitInput();
    } catch (err) {
      say(errorText(err), "error");
      actions.react("surprised");
    }
    busy = false;
    paintSend();
    paintFolders();
  };

  /**
   * Sends what is in the box. `pressed`: the button was clicked, which starts
   * a Claude Code session without a message too; Enter in an empty box never
   * does.
   */
  const submit = async (pressed = false) => {
    const text = input.value.trim();
    // A draft nobody sees is never sent: a folded island may still hold
    // the window's focus for a moment, and Enter meant for the terminal lands here.
    if (busy || !onScreen() || !(text || (pressed && isCode()))) return;
    if (text && history[history.length - 1] !== text) history.push(text);
    if (history.length > 20) history.shift();
    historyAt = -1;

    if (isCode()) {
      await launch(text);
      return;
    }

    const command = findCommand(text);
    if (command) {
      // Busy while it runs (a media command asks the player, then tells it):
      // another Enter meanwhile would run it twice.
      busy = true;
      paintSend();
      try {
        const said = await command.cmd.run(command.arg, actions);
        if (typeof said === "string") {
          say(said, "ok");
          actions.react("happy");
        } else {
          // It ran but could not do it (no player to control): said as a failure.
          say(said.text, "error");
        }
      } catch {
        say(t("as.failed"), "error");
      } finally {
        busy = false;
        input.value = draft = "";
        paintSend();
        paintHints();
      }
      return;
    }
    const message = text.startsWith("/") ? slashMessage(text) : text;
    if (message === null) {
      say(t("as.unknownCommand"), "error");
      return;
    }

    busy = true;
    paintSend();
    if (target === "here") {
      answer.hidden = true;
      say(here ? t("as.thinkingWith", { who: here.name }) : "");
      actions.mood("thinking");
      try {
        const reply = await Bridge.assistantAsk(message);
        answerText.textContent = reply;
        answer.hidden = false;
        State.notify();
        answerText.scrollTop = 0;
        say("");
        actions.react("happy");
        input.value = draft = "";
        fitInput();
      } catch (err) {
        const { text, help } = sorryOf(err);
        say(text || t("as.failed"), "error");
        if (help) status.append(" ", h("button", { type: "button", class: "btn btn-small btn-ghost", text: t("hdr.settings"), onclick: () => actions.openSettings("yapayzeka") }));
        actions.react("surprised");
      } finally {
        actions.mood(null);
      }
    } else {
      // On the clipboard first: an app that ignores the address only needs a paste.
      let copied = false;
      try {
        await navigator.clipboard.writeText(message);
        copied = true;
      } catch {
        copied = false;
      }
      try {
        const opened = await Bridge.assistantOpen(target, message);
        const app = opened?.app ?? targetLabel(target);
        const paste = getPlatform() === "macos" ? "⌘V" : "Ctrl+V";
        // A prompt in the address may be sent as soon as the page opens (B-11):
        // "just press send" only where the link is known to wait for the user.
        // A build that does not say counts every prefilled prompt as on its way.
        const mayAnswer = opened?.maySendOnOpen ?? true;
        say(
          opened?.prefilled
            ? t(mayAnswer ? "as.sentMayAnswer" : "as.sent", { app })
            : copied
              ? t("as.pasteIt", { app, keys: paste })
              : t("as.openedOnly", { app }),
          "ok",
        );
        actions.react("approve");
        input.value = draft = "";
        fitInput();
      } catch (err) {
        say(errorText(err), "error");
      }
    }
    busy = false;
    paintSend();
    paintHints();
  };

  input.addEventListener("input", () => {
    draft = input.value;
    // Typing over a recalled prompt makes it a new one.
    historyAt = -1;
    mic.classList.remove("listening");
    // What the last send said belongs to the last prompt, not this one; the
    // "fill in the [brackets]" hint stays while there are brackets to fill.
    if (status.dataset.kind === "error" || status.dataset.kind === "ok") say("");
    paintSend();
    paintHints();
    fitInput();
    State.notify();
  });
  input.addEventListener("keydown", (e) => {
    if (!onScreen()) {
      // Folded or hidden: the box takes nothing, and lets go of the focus.
      e.preventDefault();
      input.blur();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      // A held Enter repeats: one send, and no new lines typed meanwhile.
      e.preventDefault();
      if (!e.repeat) void submit();
    } else if (e.key === "Tab" && suggestions(input.value).length === 1) {
      e.preventDefault();
      setInput(`/${shown(suggestions(input.value)[0])} `);
    } else if (e.key === "Tab" && !e.shiftKey && firstPlaceholder(input.value.slice(input.selectionEnd))) {
      // Tab jumps to the template's next [placeholder].
      e.preventDefault();
      const from = input.selectionEnd;
      const [a, b] = firstPlaceholder(input.value.slice(from))!;
      input.setSelectionRange(from + a, from + b);
    } else if (
      (e.key === "ArrowUp" || e.key === "ArrowDown") && !input.value.includes("\n") && history.length &&
      // Only from an empty box or while walking the history: a prompt being
      // written is never replaced by an arrow key.
      (historyAt >= 0 || (e.key === "ArrowUp" && !input.value.trim()))
    ) {
      // Earlier prompts, like a shell.
      e.preventDefault();
      if (e.key === "ArrowUp") historyAt = historyAt < 0 ? history.length - 1 : Math.max(0, historyAt - 1);
      else historyAt = historyAt < 0 ? -1 : historyAt + 1;
      if (historyAt >= history.length) historyAt = -1;
      setInput(historyAt >= 0 ? history[historyAt] : "");
    }
  });
  // Esc anywhere in the assistant: first it closes the prompt library, then the
  // assistant itself.
  const escape = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.isComposing || e.defaultPrevented) return;
    e.preventDefault();
    if (!library.hidden) {
      showLibrary(false);
      input.focus();
    } else {
      actions.back();
    }
  };
  el.addEventListener("keydown", escape);
  // Esc while the assistant is up but nothing in it has the focus yet — just
  // opened by its hotkey, the caret not in the box.
  // A copy of the view built for another language has its own; this one goes
  // quiet with its element.
  document.addEventListener("keydown", (e) => {
    if (!onScreen() || el.contains(e.target as Node)) return;
    if ((e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
    escape(e);
  });
  send.addEventListener("click", () => void submit(true));
  copy.addEventListener("click", () => {
    void navigator.clipboard.writeText(answerText.textContent ?? "").then(
      () => say(t("as.copied"), "ok"),
      () => say(t("as.failed"), "error"),
    );
  });

  // The draft outlives the view (a closed island, a language change).
  input.value = draft;
  paintChips();
  paintPlaceholder();
  paintFolders();
  paintSend();
  paintHints();
  refreshApps();
  refreshHere();

  return {
    el,
    // Measured: the view is as tall as what it shows, up to the panel's cap
    // (style.css), past which it scrolls — the Copy button and the end of an
    // answer are never cut off.
    height: () => HEADER_H + (el.offsetHeight || 220) + VIEW_GAP,
    sync() {
      // The platform is known only after boot, so this is checked here too.
      placeMic();
      if (input.value !== draft) {
        input.value = draft;
        fitInput();
      }
      if ((State.settings.assistantTarget || "chatgpt") !== target && !busy) {
        target = State.settings.assistantTarget || "chatgpt";
        paintChips();
        paintPlaceholder();
        paintHints();
      }
      const { mind, mindTold, mindAddress } = State.settings;
      if ([mind, mindTold, mindAddress].join() !== askedFor) refreshHere();
      // The sessions' folders come and go with the sessions.
      paintFolders();
      paintSend();
    },
    focus() {
      refreshApps();
      refreshHere();
      requestAnimationFrame(() => {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      });
    },
    setTarget(id: string) {
      target = id;
      paintChips();
      paintPlaceholder();
      paintFolders();
      paintSend();
      paintHints();
    },
    startSession(folder?: string) {
      if (folder && plausibleFolder(folder)) launchFolder = folder;
      chooseTarget("code");
    },
  };
}

const FOLDER_ICON = "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z";
const BOOK_ICON = "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7M8 11h5";
export const MIC_ICON = "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3";
const DOWN_ICON = "M6 9l6 6 6-6";
const SEND_ICON = "M5 12h13M13 6l6 6-6 6";
const COPY_ICON = "M9 9h10v10H9zM5 15V5h10";
const BACK_ICON = "M15 18l-6-6 6-6";
export const SPARK_ICON = "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 3v4M17 5h4";
