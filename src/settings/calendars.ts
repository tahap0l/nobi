// Kartlar › Gün: the calendars the user keeps elsewhere (src-tauri/src/agenda/calendars.rs), a line for each. A
// calendar's address goes straight to Rust, which keeps it in the system's credential store; this page never
// gets it back.

import type { CalendarStanding } from "../core/bridge";
import { h } from "../ui/dom";
import { api, errText } from "./api";
import { t, type MsgKey } from "./i18n";
import { rerender, rerenderSoon } from "./nav";
import { same } from "./store";
import { button, fmtMinutes, fmtWhen, inlineConfirm, select, textInput } from "./ui";

/** So many colours the day card has (src/tones.css). */
const COLORS = 8;
/** How many minutes before an event begins it can remind. */
const EARLY = [0, 5, 10, 15, 30];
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
/** The field for another one is open. */
let adding = false;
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

function change(c: CalendarStanding, what: Partial<Pick<CalendarStanding, "name" | "color" | "early">>): void {
  const { name, color, early } = { ...c, ...what };
  void api.calendarChange(c.id, name, color, early).then((next) => show(next), () => void loadCalendars());
}

/** Where the keyboard goes on from. */
const handTo = (fk: string) => document.querySelector<HTMLElement>(`[data-fk="${fk}"]`)?.focus();

async function add(): Promise<void> {
  if (reading || !typed.trim()) return;
  handTo("cal:address"); // Pressed with the button, which is off while it reads: the keyboard would go on to a link.
  reading = true;
  problem = "";
  rerender("kartlar");
  try {
    all = await api.calendarAdd(typed);
    typed = "";
    adding = false;
  } catch (err) {
    problem = troubleText(errText(err));
  }
  reading = false;
  rerender("kartlar");
  handTo(problem ? "cal:address" : "cal:add");
}

/** What there is to know of it: what it has, or what went wrong and how old the copy at hand is. */
function stands(c: CalendarStanding): string {
  if (!c.trouble) return t("cal.ahead", { n: c.ahead });
  return [troubleText(c.trouble), c.read ? t("cal.last", { when: fmtWhen(c.read) }) : ""].filter(Boolean).join(" ");
}

const remindName = (early: number): string => (early ? t("cal.remind.before", { time: fmtMinutes(early) }) : t("cal.remind.at"));

function calendarLine(c: CalendarStanding): HTMLElement {
  const fk = `cal:${c.id}`;
  const color = h("button", {
    type: "button", class: "cal-color", style: `--cal: var(--cal-${c.color})`, title: t("cal.color"), "aria-label": `${c.name}: ${t("cal.color")}`,
    "data-fk": `${fk}:color`, onclick: () => change(c, { color: (c.color + 1) % COLORS }),
  });
  const name = textInput({ value: c.name, label: t("cal.name"), cls: "cal-name", fk: `${fk}:name`, onChange: (v) => change(c, { name: v }), onEnter: (_, el) => el.blur() });
  name.maxLength = 60;
  const early = [...new Set([...EARLY, c.early ?? 0])].sort((a, b) => a - b);
  const remind = select<string>(
    [["", t("cal.remind.none")], ...early.map((n): [string, string] => [String(n), remindName(n)])],
    c.early == null ? "" : String(c.early),
    (v) => change(c, { early: v ? Number(v) : null }),
    { label: `${c.name}: ${t("cal.remind")}`, fk: `${fk}:early`, cls: "select-sm" },
  );
  return h("div", { class: "row cal-row" }, color,
    h("div", { class: "row-text" }, name, h("div", { class: `cal-stands${c.trouble ? " bad" : ""}`, title: c.host, text: stands(c) })),
    h("div", { class: "row-ctl" }, remind, inlineConfirm({
      label: t("common.remove"), kind: "subtle", small: true, fk: `${fk}:remove`,
      question: t("cal.removeQ"), confirmLabel: t("common.remove"),
      onConfirm: async () => show(await api.calendarRemove(c.id)),
    })));
}

function addLine(): HTMLElement {
  if (!adding) return h("div", { class: "row" }, button(t("cal.add"), { small: true, fk: "cal:add", onClick: () => { adding = true; rerender("kartlar"); handTo("cal:address"); } }));
  const address = textInput({
    value: typed, label: t("cal.address"), placeholder: t("cal.address"), fk: "cal:address", mono: true,
    onInput: (v) => { typed = v; }, onEnter: () => void add(),
  });
  address.readOnly = reading;
  return h("div", { class: "row row-stack" },
    h("div", { class: "field-row" }, address, button(t(reading ? "cal.reading" : "common.add"), { fk: "cal:read", disabled: reading, onClick: () => void add() })),
    problem ? h("div", { class: "field-hint bad", role: "alert", text: problem }) : null,
    h("div", { class: "cal-where" }, h("span", { text: t("cal.where") }), ...PROVIDERS.map((name) =>
      h("button", { type: "button", class: "cal-provider", "data-fk": `cal:help:${name}`, text: name, onclick: () => void api.openLocation(`calendar-${name.toLowerCase()}`) }))));
}

export const calendarRows = (): HTMLElement[] => [...all.map(calendarLine), addLine()];
