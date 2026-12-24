// An event of another calendar on the day card: a bar in its calendar's colour, nothing to tick or to change, and
// its meeting to join. The pill and the bubble have the same button.

import { momentOf } from "../../core/agenda-rules";
import { spanTo } from "../../core/agenda-said";
import type { CalendarEvent } from "../../core/bridge";
import { Events, waits } from "../../core/events";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { LINE_ICONS, step } from "./shared";

/** As much of a host's name as a button holds. Its end says whose it is. */
const HOST = 26;

/** "Join"; where it leads to somebody's own server, that is said on the button. */
export function joinName(event: CalendarEvent): string {
  const { meet } = event;
  if (!meet?.includes(".")) return t("w.event.join");
  return `${t("w.event.join")} · ${meet.length > HOST ? `…${meet.slice(1 - HOST)}` : meet}`;
}

/** The bar's and the dot's colour (src/ui/day.css). */
export const colorOf = (event: CalendarEvent): string => `--cal: var(--cal-${Events.look(event)?.color ?? 0})`;

const clock = (moment: string) => moment.slice(11);

/** `ahead`: how long it is to it, for the one that comes next. */
export function eventRow(event: CalendarEvent, day: string, now: Date, ahead: string, failed: () => void): HTMLElement {
  const at = momentOf(now);
  const news = waits(event, at);
  const gone = event.end <= at && !news;
  const on = !event.allDay && !gone && event.start <= at;
  // One that goes on over midnight says on the second day when it ends.
  const time = event.allDay ? "" : event.start.startsWith(day) ? clock(event.start) : event.end.startsWith(day) ? `– ${clock(event.end)}` : "";
  const says = news ? spanTo(event.start, now) : on ? `– ${clock(event.end)}` : ahead;
  const hours = event.allDay ? "" : `${clock(event.start)} – ${clock(event.end)}`;
  const tip = [Events.title(event), hours, event.meet, event.place, Events.look(event)?.name].filter(Boolean).join("\n");
  const cls = ["agenda-item", "agenda-event", news && "waits", gone && "gone", (news || on) && "on"].filter(Boolean).join(" ");
  return h("li", { class: cls, style: colorOf(event) },
    h("span", { class: "agenda-bar", "aria-hidden": "true" }),
    h("span", { class: "agenda-text", title: tip },
      time ? h("time", { class: "agenda-at", text: time }) : null,
      h("span", { class: "agenda-label", text: Events.title(event) }),
      event.place ? h("span", { class: "agenda-place", text: event.place }) : null,
      says && says !== time ? h("span", { class: "agenda-in", text: says }) : null),
    event.meet && !gone ? h("button", {
      type: "button", class: "agenda-later agenda-join", text: joinName(event), title: event.meet,
      onclick: () => void Events.join(event).then((ok) => { if (!ok) failed(); }),
    }) : null,
    news ? step(LINE_ICONS.close, t("w.day.seen"), () => Events.over(event), 11) : null);
}
