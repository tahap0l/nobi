// Who answers, chosen in the bubble: the row that stands on the page "AI" in Settings as well (ui/who.ts). It comes
// with a question that nobody here can answer yet, which then waits for it, and from the "+". Pressing a name is the
// yes, and the choice: Rust keeps it, and sends nothing before (mind.rs `agreed`).

import { Bridge, type Answerer, type Mind } from "../core/bridge";
import { k } from "../i18n/talk";
import { withLogo } from "../ui/app-mark";
import { h } from "../ui/dom";
import { firstOf, whoRow, type Who } from "../ui/who";
import { button, say } from "./does";

/** Those who could answer at once, as they were when it was last looked. */
let ready: readonly Mind[] = [];
const look = async () => {
  const all = (await Bridge.mindReady()) ?? [];
  ready = all.map(({ who }) => who);
  return all;
};

interface Picker {
  el: HTMLElement;
  /** A question waits for it. */
  waits: boolean;
  hears(mind: Answerer | null): void;
}
let pickers: Picker[] = [];
/** The user has called the sign-in off: the question may still go to somebody else, but only while he sees it. */
let calledOff = false;

export interface Choosing {
  mind: Answerer | null;
  /** Something has changed: who answers now is looked up, and told here (`answererIs`). */
  settled(): void;
  /** The others stand on the page in Settings. */
  others(): void;
  /** It has another size, maybe. */
  drawn?(): void;
  /** Somebody is there to answer, chosen here or in Settings. Called once: then the picker has done its work. */
  chosen?(): void;
  /** What stands over it, where the mascot says in its own words that somebody has to be asked. */
  title?: string;
}

export function chooser({ mind, settled, others, drawn, chosen, title }: Choosing): HTMLElement {
  const [row, needs] = [h("div"), h("div", { class: "answers" })];
  const el = h("div", { class: "answers" }, say(title || k("k.who.title")), row, needs);
  let picked: Mind | null = null;
  let leave: (() => void) | null = null;

  const press = async (who: Who) => {
    leave?.();
    leave = null;
    if (who === "off") return;
    if (!ready.includes(who)) {
      picked = who;
      return draw();
    }
    picked = null;
    await Bridge.mindChoose(who);
    settled();
  };
  const draw = () => {
    const shown: Who = picked ?? mind?.who ?? "off";
    row.replaceChildren(whoRow({
      label: k("k.who.title"),
      words: { own: k("k.who.own"), off: k("k.who.nobody"), others: k("k.who.others") },
      first: firstOf(ready, shown),
      shown,
      answers: mind ? (mind.agreed ? mind.who : null) : "off",
      press: (who) => void press(who),
      others,
    }));
    // Whoever signs in is not disturbed.
    if (!leave) {
      needs.hidden = shown !== "chatgpt" || ready.includes(shown);
      needs.replaceChildren(h("div", { class: "acts" }, withLogo(button(k("k.gpt.continue"), () => { leave = signIn(needs, signedIn); drawn?.(); }, true))));
    }
    drawn?.();
  };
  const signedIn = () => {
    leave = null;
    settled();
  };

  const picker: Picker = {
    el,
    waits: !!chosen,
    hears(now) {
      mind = now;
      if (!now?.agreed || !chosen) return draw();
      pickers = pickers.filter((one) => one !== picker);
      chosen();
    },
  };
  pickers.push(picker);
  if (chosen) calledOff = false;
  draw();
  void look().then(draw);
  return el;
}

/** Who answers now, whoever has changed it: the page in Settings, a sign-in, a press here. */
export async function answererIs(mind: Answerer | null): Promise<void> {
  pickers = pickers.filter(({ el }) => el.isConnected);
  // The next question may bring one: then it stands there at once as it is.
  if (pickers.length || !mind?.agreed) await look();
  for (const picker of pickers) picker.hears(mind);
}

/** Whether a question waits for somebody to answer it. */
export const waits = (): boolean => pickers.some(({ el, waits }) => waits && el.isConnected);

/** The bubble has gone: a question that nobody was to answer in the end waits no longer. */
export function outOfSight(): void {
  if (calledOff) waitNoMore();
}

/** There is one question at a time: another one is asked now. */
export function waitNoMore(): void {
  for (const { el, waits } of pickers) if (waits) el.remove();
  pickers = pickers.filter(({ waits }) => !waits);
}

/** Somebody else who could answer now, where those who were asked can't: one with a yes first. */
export const instead = async (than: readonly (Mind | undefined)[], can: (who: Mind) => boolean) =>
  (await look()).find(({ who }) => !than.includes(who) && can(who));

/** The user is at OpenAI's page in the browser until `view` says otherwise. The answer: to leave that. */
export function signIn(view: HTMLElement, done: () => void): () => void {
  /** The try that still counts. */
  let latest = 0;
  const acts = (one: HTMLElement) => h("div", { class: "acts" }, one);
  const again = (why: string) => {
    latest++;
    view.replaceChildren(say(why, "answer dim"), acts(withLogo(button(k("k.gpt.continue"), go, true))));
  };
  const leave = () => {
    latest++;
    void Bridge.chatgptCancel();
  };
  const go = () => {
    const mine = ++latest;
    calledOff = false;
    view.replaceChildren(say(k("k.gpt.waits")), acts(button(k("k.cancel"), () => { leave(); calledOff = true; again(k("k.gpt.off")); })));
    Bridge.chatgptSignIn(false).then(
      () => { if (mine === latest) done(); },
      (err) => { if (mine === latest) again(String(err instanceof Error ? err.message : err) || k("k.gpt.off")); },
    );
  };
  go();
  return leave;
}
