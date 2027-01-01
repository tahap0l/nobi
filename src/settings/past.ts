// Geçmiş › Geçmiş oturumlar: the sessions the user has had with their agents, looked through for a few words
// (src-tauri/src/past.rs). Off until it is switched on; whose there are is shown by their marks, and nothing is set
// for one of them.

import { pastIn, wordsIn } from "../core/past";
import type { Settings } from "../core/settings-model";
import { getLang } from "../i18n/core";
import { h } from "../ui/dom";
import { foundNews, foundView, pastMark, type FoundHands, type PastNews } from "../ui/found";
import { api } from "./api";
import { t } from "./i18n";
import { icon } from "./icons";
import { rerender } from "./nav";
import { settings, update } from "./store";
import { button, card, debounce, textInput, toggle } from "./ui";

/** What is typed is looked for as soon as the hand rests, from so many letters on. */
const RESTS = 450;
const FEWEST = 3;

/** Whose sessions there are; null until Rust has looked. */
let agents: string[] | null = null;
let typed = "";
/** What was looked for last, and what came of it: it stays while the page is drawn anew. */
let asked = "";
let view: HTMLElement | null = null;

const hands: FoundHands = {
  search: (words, run) => api.pastSearch(words, run),
  more: (id) => api.pastMore(id),
  open: (id) => api.pastOpen(id),
  copy: (text) => navigator.clipboard.writeText(text).then(() => true, () => false),
  button: (text, act, main) => button(text, { kind: main ? "primary" : "subtle", small: true, onClick: () => void act() }),
};

void api.onEvent<PastNews>("past-found", foundNews);

function looks(): void {
  const line = typed.trim();
  if (line === asked) return;
  asked = line;
  const lang = getLang();
  // A question as one asks the mascot, or only the words.
  const plain = line.replace(/^[¿¡\s]+|[?？!！.\s]+$/g, "");
  const words = (pastIn(plain, lang) ?? pastIn(plain, "en"))?.words ?? wordsIn(plain, lang);
  const few = Array.from(plain).length < FEWEST && !/[^\x00-\x7f]/.test(plain);
  view = words.length && !few ? foundView(words, hands).el : null;
  if (!view) void api.pastStop();
  rerender("gecmis");
}
const soon = debounce(looks, RESTS);

/** The page is left, or its window closed: nothing of it is kept. True: there was something. */
export function leavePast(): boolean {
  if (!asked && !typed) return false;
  [typed, asked, view] = ["", "", null];
  void api.pastStop();
  return true;
}

/** Whose there are is looked up each time the page comes: a new agent may have some by now. */
export function loadPast(s: Settings): void {
  if (!s.pastSessions) return;
  void api.pastAgents().then((now) => {
    if (String(now ?? []) === String(agents)) return;
    agents = now ?? [];
    rerender("gecmis");
  });
}

export function pastCard(s: Settings): HTMLElement {
  const flip = toggle(
    s.pastSessions,
    (on) => {
      update((x) => (x.pastSessions = on));
      leavePast();
      loadPast(settings());
      rerender("gecmis");
    },
    { label: t("past.title"), fk: "pastSessions" },
  );
  const head = { title: t("past.title"), icon: "search" as const, cls: "switched" };
  if (!s.pastSessions) return card({ ...head, actions: [flip] });
  const box = textInput({
    value: typed, placeholder: t("past.search"), label: t("past.search"), fk: "pastSearch",
    onInput: (line) => { typed = line; soon(); },
    onEnter: (line) => { typed = line; looks(); },
  });
  return card(
    { ...head, actions: [h("span", { class: "past-marks" }, ...(agents ?? []).map(pastMark)), flip] },
    h("div", { class: "search grow" }, icon("search", 15), box),
    view,
  );
}
