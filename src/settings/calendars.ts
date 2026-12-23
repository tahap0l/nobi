// Kartlar › Takvimler: the calendars the user keeps elsewhere (src-tauri/src/agenda/calendars.rs). A calendar's
// address goes straight to Rust, which keeps it in the system's credential store; this page never gets it back.

import type { CalendarStanding } from "../core/bridge";
import { h } from "../ui/dom";
import { api, errText } from "./api";
import { t, type MsgKey } from "./i18n";
import { rerender, rerenderSoon } from "./nav";
import { same } from "./store";
import { button, card, fmtWhen, inlineConfirm, textInput, toggle } from "./ui";

/** So many colours the day card has (src/tones.css). */
const COLORS = 8;
/** Those with a page of their own on how a calendar's address is come by (agenda/calendars.rs `help_page`). */
const PROVIDERS = ["Google", "Outlook", "iCloud", "Proton", "Fastmail", "Nextcloud"] as const;

const TROUBLES: Record<string, MsgKey> = {
  address: "cal.errAddress",
  page: "cal.errPage",
  gone: "cal.errGone",
  away: "cal.errAway",
  large: "cal.errLarge",
  store: "phone.errStore",
  known: "cal.errKnown",
  many: "cal.errMany",
};
const troubleText = (code: string): string => (TROUBLES[code] ? t(TROUBLES[code]) : code);

let all: CalendarStanding[] = [];
/** The address as typed, for as long as it is not taken: a slip can be corrected. */
let typed = "";
let reading = false;
/** What the last try said. */
let problem = "";

function show(next: CalendarStanding[] | null, soon = false): void {
  if (!next || same(all, next)) return;
  all = next;
  (soon ? rerenderSoon : rerender)("kartlar");
}

export async function loadCalendars(): Promise<void> {
  show(await api.calendars(), true);
}

const change = (id: string, what: { name?: string; color?: number; on?: boolean }) =>
  void api.calendarChange(id, what).then((next) => show(next), () => void loadCalendars());

async function add(): Promise<void> {
  if (reading || !typed.trim()) return;
  reading = true;
  problem = "";
  rerender("kartlar");
  try {
    all = await api.calendarAdd(typed);
    typed = "";
  } catch (err) {
    problem = troubleText(errText(err));
  }
  reading = false;
  rerender("kartlar");
}

/** What there is to know of it: what it has, or what went wrong and how old the copy at hand is. */
function stands(c: CalendarStanding): HTMLElement {
  const old = c.trouble && c.read ? t("cal.last", { when: fmtWhen(c.read) }) : "";
  const text = c.trouble ? [troubleText(c.trouble), old].filter(Boolean).join(" ") : c.on ? t("cal.ahead", { n: c.ahead }) : c.host;
  return h("div", { class: `cal-stands${c.trouble ? " bad" : ""}`, title: c.host, text });
}

function calendarRow(c: CalendarStanding): HTMLElement {
  const color = h("button", {
    type: "button", class: "cal-color", style: `--cal: var(--cal-${c.color})`, title: t("cal.color"), "aria-label": `${c.name}: ${t("cal.color")}`,
    "data-fk": `cal:${c.id}:color`, onclick: () => change(c.id, { color: (c.color + 1) % COLORS }),
  });
  const name = textInput({ value: c.name, label: t("cal.name"), cls: "cal-name", fk: `cal:${c.id}:name`, onChange: (v) => change(c.id, { name: v }), onEnter: (_, el) => el.blur() });
  name.maxLength = 60;
  return h("div", { class: "row cal-row" }, color, h("div", { class: "row-text" }, name, stands(c)), h("div", { class: "row-ctl" },
    inlineConfirm({
      label: t("common.remove"), kind: "subtle", small: true, fk: `cal:${c.id}:remove`,
      question: t("cal.removeQ", { name: c.name }), confirmLabel: t("common.remove"),
      onConfirm: async () => show(await api.calendarRemove(c.id)),
    }),
    toggle(c.on, (on) => change(c.id, { on }), { label: c.name, fk: `cal:${c.id}:on` })));
}

export function calendarsCard(): HTMLElement {
  const address = textInput({
    value: typed, label: t("cal.address"), placeholder: t("cal.address"), fk: "cal:address", mono: true,
    onInput: (v) => { typed = v; }, onEnter: () => void add(),
  });
  address.disabled = reading;
  return card(
    { title: t("cal.title"), icon: "calendar", cls: "card-calendars" },
    ...all.map(calendarRow),
    h("div", { class: "row row-stack" },
      h("div", { class: "field-row" }, address, button(t(reading ? "cal.reading" : "common.add"), { fk: "cal:add", disabled: reading, onClick: () => void add() })),
      problem ? h("div", { class: "field-hint bad", role: "alert", text: problem }) : null,
      h("div", { class: "cal-where" }, h("span", { text: t("cal.where") }), ...PROVIDERS.map((name) =>
        h("button", { type: "button", class: "cal-provider", "data-fk": `cal:help:${name}`, text: name, onclick: () => void api.openLocation(`calendar-${name.toLowerCase()}`) })))),
  );
}
