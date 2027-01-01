// What the user says to an agent from its session's page: a message, or to stop.
//
// While the agent works, a message waits for its next step, or with the clock beside the arrow for the end of its
// turn, and can be taken back until then; it stands under the box as long as it does. Written to a session that
// waits for its user, it is submitted there where that can be done, and goes on the
// clipboard where it can't (island.ts `tell`). What would open the way stands under
// the box before anything is written. Pictures and files go along (enclosed.ts).

import { State, type Session } from "../core/state";
import { t } from "../i18n/island";
import { dictateButton } from "./dictate";
import { h, icon, refocus, submits } from "./dom";
import { buildEnclosed, type EnclosedActions } from "./enclosed";

export interface TellActions extends EnclosedActions {
  /** Hands a message over, with what of its box goes along; `after`: for when the turn that runs is over. False leaves it in the box: it went nowhere. */
  tell(sessionId: string, text: string, files?: string[], after?: boolean): Promise<boolean>;
  /** Takes back a message the agent hasn't read yet. */
  untell(sessionId: string, id: number): void;
  /** Looks what would keep a message from going straight in: `Session.shut`. */
  looksForTheWay(sessionId: string): void;
  /** Opens the settings at a page. */
  openSettings(tab: string): void;
}

/** The longest message Rust passes on (tell.rs `MAX_TEXT`). */
export const MAX_TOLD = 4_000;
/** The box grows with its text up to here; then it scrolls. */
const MAX_HEIGHT = 96;

const SEND = "M5 12h13M12 5l7 7-7 7";
const CLOSE = "M18 6 6 18M6 6l12 12";
const CLOCK = "M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z";
const CLIP = "M20 11.5l-8.4 8.4a5 5 0 0 1-7.1-7.1l8.8-8.8a3.3 3.3 0 0 1 4.7 4.7l-8.8 8.8a1.7 1.7 0 0 1-2.4-2.4l8-8";

/** Their hooks take a word only after a step or only as a turn ends, not at both (hook/src/table.rs): nothing to choose there. */
export const ONE_MOMENT: ReadonlySet<string> = new Set(["Auggie", "Cline", "Crush", "Cursor", "Goose", "Kiro"]);

/** An agent's name as it is written to: Claude Code sends none. */
export function agentName(s: Session): string {
  return s.agent || "Claude Code";
}

/**
 * Whether the session's page has a box at all: its agent's hooks take a word, or
 * there is a window to paste the message into.
 */
export function canTell(s: Session): boolean {
  // One on another machine hears it with its next step, and has no window here.
  if (s.far) return s.hears && !s.over;
  return s.hears || s.parents.length > 0;
}

/** A message as it is told of: a picture needs no word, and goes by its name then. */
export const toldText = ({ text, files }: Session["told"][number]): string => text || (files ?? []).join(", ");

/** Whether a turn runs that can be stopped from here. */
export function canStopNow(s: Session): boolean {
  return s.hears && (s.state === "working" || s.state === "thinking" || s.state === "approval");
}

/** What has to happen for a message to go in by itself, and the way there. */
function opensTheWay(what: NonNullable<Session["shut"]>, renew: () => void): HTMLElement {
  const button = what === "renew" && h("button", { class: "btn btn-small", type: "button", text: t("tell.renewBtn"), onclick: renew });
  return h("div", { class: "tell-shut" }, h("span", { text: t(`tell.${what}`) }), button || null);
}

/**
 * Has a form send what stands in its box: one message after the other, as they were written. `s.draft` is the same text in
 * the session's row and on its page; `along` is what lies in the box on that, which needs no word. Returns what sends it
 * for the end of the turn.
 */
function sends(
  form: HTMLElement, box: HTMLTextAreaElement | HTMLInputElement, actions: Pick<TellActions, "tell">, who: () => Session | null, fit: () => void,
  along: (s: Session) => string[] = () => [],
): () => void {
  /** Done when the message before this one is: they go one by one. */
  let last: Promise<unknown> = Promise.resolve();
  box.addEventListener("input", () => {
    const s = who();
    if (s) s.draft = box.value;
    fit();
  });
  const send = (after: boolean) => {
    const s = who();
    const text = box.value.trim();
    const files = s ? along(s) : [];
    if (!s || (!text && !files.length)) return;
    // The box is free for the next one at once: Claude Code may take seconds to say that it has this one.
    s.draft = box.value = "";
    if (files.length) {
      s.going.push(...files);
      State.notify();
    }
    fit();
    last = last.then(() => actions.tell(s.id, text, files, after)).catch(() => false).then((went) => {
      if (files.length) {
        s.going = s.going.filter((id) => !files.includes(id));
        if (went) s.files = s.files.filter(({ id }) => !files.includes(id));
        State.notify();
      }
      if (went) return;
      // It went nowhere, and stands there again, before what was written since.
      s.draft = [text, s.draft].filter(Boolean).join("\n");
      if (who() !== s) return;
      box.value = s.draft;
      fit();
    });
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    send(false);
  });
  return () => send(true);
}

const sendButton = () => h("button", { class: "tell-send", type: "submit", title: t("tell.send"), "aria-label": t("tell.send") }, icon(SEND, 14));

/** The same box on one line, under what `s` asks in the list. */
export function buildAnswer(actions: Pick<TellActions, "tell">, s: Session): { el: HTMLElement; sync(): void } {
  const box = h("input", {
    class: "tell-box", type: "text", maxlength: MAX_TOLD, autocomplete: "off", spellcheck: "false", enterkeyhint: "send",
    placeholder: t("ov.answer"), "aria-label": `${t("ov.answer")}: ${s.name}`, "data-typing": "",
  }) as HTMLInputElement;
  const send = sendButton();
  const el = h("form", { class: "row-answer tell-form", "data-typing": "", hidden: true }, box, send);
  const fit = () => { send.disabled = !box.value.trim(); };
  sends(el, box, actions, () => s, fit);
  fit();
  return {
    el,
    sync() {
      // A line of its own holds no second one: what has several is shown whole on the page.
      const draft = s.draft.replace(/\s*\n\s*/g, " ");
      if (box.value === draft) return;
      box.value = draft;
      fit();
    },
  };
}

export function buildTell(actions: TellActions): { el: HTMLElement; sync(s: Session): void } {
  const box = h("textarea", {
    class: "tell-box", rows: 1, maxlength: MAX_TOLD, spellcheck: "false", enterkeyhint: "send",
    // A text field: the island takes the keyboard for it on a click, never on its own.
    "data-typing": "",
  }) as HTMLTextAreaElement;
  const send = sendButton();
  // Said instead of typed: it lands in the box, and goes when the user sends it.
  const speaks = dictateButton(box, "tell");
  const later = h(
    "button",
    { class: "icon-btn tell-later", type: "button", hidden: true, title: t("tell.after"), "aria-label": t("tell.after"), onclick: () => atTheEnd() },
    icon(CLOCK, 15),
  );
  const enclosed = buildEnclosed(actions, box, () => shown);
  const form = h("form", { class: "tell-form", "data-typing": "" }, enclosed.files, enclosed.plus, box, speaks.el, later, send, enclosed.adds);
  const waiting = h("div", { class: "tell-waiting" });
  const el = h("div", { class: "detail-tell", hidden: true }, form, waiting);
  let shown: Session | null = null;
  /** A turn runs that a message can wait for the end of. */
  let runs = false;
  let drawn = "";
  /** For whom the way was last looked for, and with which connections. */
  let looked: [string, unknown] | null = null;

  const fit = () => {
    box.style.height = "";
    // Not laid out, it has no height to go by: its line of text gives it one.
    if (box.scrollHeight) box.style.height = `${Math.min(MAX_HEIGHT, box.scrollHeight)}px`;
    send.disabled = !box.value.trim() && !(shown && enclosed.all(shown).length);
    later.hidden = !runs || send.disabled;
  };
  const atTheEnd = sends(form, box, actions, () => shown, fit, enclosed.all);
  box.addEventListener("keydown", (e) => {
    // Enter picks a word while one is being composed.
    if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    submits(form);
  });

  return {
    el,
    sync(s) {
      const hid = el.hidden;
      el.hidden = !canTell(s);
      speaks.place();
      const other = shown !== s || (hid && !el.hidden);
      shown = s;
      const works = s.hears && (s.state === "working" || s.state === "thinking" || s.state === "approval");
      const ran = runs;
      runs = works && !ONE_MOMENT.has(s.agent);
      enclosed.sync(s);
      const along = enclosed.all(s).length > 0;
      if (other || box.value !== s.draft || ran !== runs || send.disabled !== (!s.draft.trim() && !along)) {
        if (box.value !== s.draft) box.value = s.draft;
        // At once: the island takes its height from the page in this same pass.
        fit();
      }
      const hint = t(works ? "tell.placeholderBusy" : "tell.placeholder", { agent: agentName(s) });
      if (box.placeholder !== hint) {
        box.placeholder = hint;
        box.setAttribute("aria-label", hint);
      }
      // Claude Code runs no hooks while it waits: whether a message gets in then depends on more.
      const waits = !s.agent && !works && s.over;
      if (!waits) looked = null;
      else if (looked?.[0] !== s.id || looked[1] !== State.hooks) {
        looked = [s.id, State.hooks];
        actions.looksForTheWay(s.id);
      }
      const shut = waits ? s.shut : null;
      const next = `${s.id}\u0001${shut}\u0001${s.told.map((note) => note.id).join()}`;
      if (next === drawn) return;
      drawn = next;
      const lines: HTMLElement[] = s.told.map((note) =>
        h(
          "div",
          { class: "tell-note" },
          icon(CLOCK, 12),
          h("span", { class: "tell-when", text: t(note.after ? "tell.after" : "tell.waits") }),
          note.files?.length ? h("span", { class: "tell-along", title: note.files.join("\n") }, icon(CLIP, 11), note.files.length > 1 ? String(note.files.length) : null) : null,
          h("span", { class: "tell-text", text: toldText(note), title: toldText(note) }),
          h(
            "button",
            {
              class: "tell-back", type: "button", "data-key": String(note.id),
              title: t("tell.takeBack"), "aria-label": t("tell.takeBack"),
              onclick: () => actions.untell(s.id, note.id),
            },
            icon(CLOSE, 11),
          ),
        ),
      );
      if (shut) lines.unshift(opensTheWay(shut, () => actions.openSettings("ajanlar/claude")));
      refocus(waiting, lines);
    },
  };
}
