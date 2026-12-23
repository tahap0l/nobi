// Bildirimler: do not disturb and quiet hours, sounds (with previews), and the
// system's notifications.

import { Sound, SOUND_NAMES, type CustomSounds, type SoundName } from "../../core/sound";
import { dateFormat, getPlatform } from "../../i18n/core";
import { h } from "../../ui/dom";
import { api } from "../api";
import { t, type MsgKey } from "../i18n";
import { icon } from "../icons";
import { announce, app, go, rerender, rerenderSoon, type Tab } from "../nav";
import { same, settings, update } from "../store";
import { button, card, checkbox, fmtMinutes, fmtPct, notice, row, select, slider, toggle } from "../ui";

const SOUNDS: SoundName[] = [
  "approval",
  "danger",
  "finish",
  "error",
  "focus",
  "reminder",
  "hoot",
  "allow",
  "deny",
  "peek",
  "open",
  "close",
  "blip",
  "tick",
  "poke",
  "dizzy",
];

const TOAST_EVENTS = ["approval", "finished", "error", "waiting"] as const;

/** Key of the last test-notification result, so it follows a language switch. */
let testResult: MsgKey | null = null;

/** The user's own sound files, as Rust last read the folder. Null outside the app. */
let custom: CustomSounds | null = null;
/** The folder was just read again at the user's request: say what was found. */
let customReread = false;

async function loadCustom(announceIt = false) {
  const was = custom;
  custom = await api.customSounds(announceIt);
  Sound.setCustom(custom?.sounds ?? []);
  const said = customReread;
  customReread = announceIt;
  if (announceIt || said || !same(was, custom)) rerenderSoon("bildirimler");
  if (announceIt) announce(t("sounds.ownFound", { n: custom?.sounds.length ?? 0 }));
}

/** The buttons here play as the island would: its volume, its mascot, its voice. */
function tuneSounds() {
  const s = settings();
  Sound.setVolume(s.soundVolume);
  Sound.setVoice(s.mascotVoice ? s.mascotTheme : null);
}

// ── Quiet hours ───────────────────────────────────────────────────────────────
// Times are stored as 24-hour "HH:MM" and shown in the UI language's clock
// (23:00 in Turkish, 11:00 PM in English) everywhere in the card. The pickers
// are selects, not <input type="time">, which would follow the OS locale and
// could be left empty.

function toMin(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return 0;
  return (Number(m[1]) % 24) * 60 + (Number(m[2]) % 60);
}

function hhmm(min: number): string {
  const v = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
}

/** Whether the UI language reads the clock in 12 hours (English: en-US). */
function twelveHour(): boolean {
  const cycle = dateFormat({ hour: "numeric" }).resolvedOptions().hourCycle;
  return cycle === "h12" || cycle === "h11";
}

function at(min: number): Date {
  return new Date(2000, 0, 1, Math.floor(min / 60), min % 60);
}

/** "23:00" / "11:00 PM". */
function fmtClock(min: number): string {
  if (!twelveHour()) return hhmm(min);
  return dateFormat({ hour: "numeric", minute: "2-digit" }).format(at(min));
}

/** A stored "HH:MM" in the UI language's clock, as this tab shows it (General's summary too). */
export function clockText(stored: string): string {
  return fmtClock(toMin(stored));
}

/** Equal ends are an empty window: Rust's quiet::in_window is never true for it. */
export function noQuietHours(from: string, to: string): boolean {
  return toMin(from) === toMin(to);
}

/** Axis label for a whole hour (0…24): "06" / "6 AM"; the day's end reads 24 or 12 AM. */
function fmtHourTick(hour: number): string {
  if (!twelveHour()) return String(hour).padStart(2, "0");
  return dateFormat({ hour: "numeric" }).format(at((hour % 24) * 60));
}

/** "AM" / "PM" in the UI language. */
function dayPeriod(pm: boolean): string {
  const parts = dateFormat({ hour: "numeric", hourCycle: "h12" }).formatToParts(
    at(pm ? 13 * 60 : 60),
  );
  return parts.find((p) => p.type === "dayPeriod")?.value ?? (pm ? "PM" : "AM");
}

/**
 * Hour and minute selects (plus AM/PM in a 12-hour language) for one end of the
 * quiet window. Minutes go in steps of five; a stored minute in between stays
 * selectable.
 */
function timePicker(value: string, label: string, fk: string, onChange: (v: string) => void): HTMLElement {
  const total = toMin(value);
  const h12 = twelveHour();
  const minute = total % 60;
  const hour24 = Math.floor(total / 60);
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
  if (!minutes.includes(minute)) minutes.push(minute);
  minutes.sort((x, y) => x - y);

  const hourOpts = h12
    ? Array.from({ length: 12 }, (_, i) => [String(i), String(i === 0 ? 12 : i)] as const)
    : Array.from({ length: 24 }, (_, i) => [String(i), String(i).padStart(2, "0")] as const);
  const emit = () => {
    let hr = Number(hourSel.value);
    if (periodSel) hr = (hr % 12) + (periodSel.value === "pm" ? 12 : 0);
    onChange(hhmm(hr * 60 + Number(minSel.value)));
  };
  const hourSel = select(hourOpts, String(h12 ? hour24 % 12 : hour24), emit, {
    fk: `${fk}-h`,
    label: t("quiet.hourAria", { field: label }),
  });
  const minSel = select(
    minutes.map((m) => [String(m), String(m).padStart(2, "0")] as const),
    String(minute),
    emit,
    { fk: `${fk}-m`, label: t("quiet.minuteAria", { field: label }) },
  );
  const periodSel = h12
    ? select(
        [
          ["am", dayPeriod(false)],
          ["pm", dayPeriod(true)],
        ] as const,
        hour24 >= 12 ? "pm" : "am",
        emit,
        { fk: `${fk}-p`, label: t("quiet.periodAria", { field: label }) },
      )
    : null;
  return h(
    "div",
    { class: "time-field", role: "group", "aria-label": label },
    h("span", { text: label }),
    // One line: hour : minute [AM/PM].
    h("span", { class: "time-pick" }, hourSel, " : ", minSel, periodSel ? " " : null, periodSel),
  );
}

function quietStrip(from: string, to: string, on: boolean): HTMLElement {
  const a = toMin(from);
  const b = toMin(to);
  const strip = h("div", { class: `quiet-strip${on ? "" : " off"}`, "aria-hidden": "true" });
  const seg = (start: number, end: number) => {
    const s = h("span", { class: "qs-seg" });
    s.style.left = `${(start / 1440) * 100}%`;
    s.style.width = `${((end - start) / 1440) * 100}%`;
    strip.append(s);
  };
  // Equal ends are an empty window: Rust's quiet::in_window is never true for it.
  if (a < b) seg(a, b);
  else if (a > b) {
    seg(a, 1440);
    seg(0, b);
  }
  const now = new Date();
  const mark = h("span", { class: "qs-now", title: t("quiet.now") });
  mark.style.left = `${((now.getHours() * 60 + now.getMinutes()) / 1440) * 100}%`;
  strip.append(mark);
  const ticks = h("div", { class: "qs-ticks" });
  for (const hour of [0, 6, 12, 18, 24]) ticks.append(h("span", { text: fmtHourTick(hour) }));
  return h("div", { class: "quiet-vis" }, strip, ticks);
}

/** What the window does, in words; equal ends mean no quiet hours at all. */
function quietSummary(fromHhmm: string, toHhmm: string): HTMLElement {
  const a = toMin(fromHhmm);
  const b = toMin(toHhmm);
  if (a === b) return notice("warn", t("quiet.same"));
  const dur = fmtMinutes((b - a + 1440) % 1440);
  const from = fmtClock(a);
  const to = fmtClock(b);
  return h("p", {
    class: "fine",
    text: a > b ? t("quiet.wraps", { dur, from, to }) : t("quiet.range", { dur, from, to }),
  });
}

// ── Render ────────────────────────────────────────────────────────────────────

function render(): HTMLElement {
  const s = settings();
  const soundList = h("div", { class: `sound-list${s.soundEnabled ? "" : " dim"}` });
  const ownFiles = new Map((custom?.sounds ?? []).map((f) => [f.name, f.file]));
  for (const name of SOUNDS) {
    const muted = s.mutedSounds.includes(name);
    const label = t(`snd.${name}` as MsgKey);
    const ownFile = ownFiles.get(name);
    const soundRow = h(
      "div",
      { class: `sound-row${muted ? " muted-row" : ""}` },
      h(
        "button",
        {
          type: "button",
          class: "play-btn",
          title: t("sounds.play", { label }),
          "aria-label": t("sounds.play", { label }),
          "data-fk": `play:${name}`,
          onclick: () => {
            tuneSounds();
            Sound.preview(name);
          },
        },
        icon("play", 14),
      ),
      h(
        "div",
        { class: "row-text" },
        h(
          "div",
          { class: "row-label" },
          label,
          ownFile ? h("span", { class: "tag tag-accent own-sound", title: t("sounds.ownTag"), text: ownFile }) : null,
        ),
        h("div", { class: "row-hint", text: t(`snd.${name}Desc` as MsgKey) }),
      ),
      toggle(
        !muted,
        (on) => {
          update((x) => {
            const set = new Set(x.mutedSounds);
            if (on) set.delete(name);
            else set.add(name);
            x.mutedSounds = [...set];
          });
          // The label dims with its switch, without redrawing the tab.
          soundRow.classList.toggle("muted-row", !on);
        },
        { label: t("sounds.muteAria", { label }), fk: `mute:${name}` },
      ),
    );
    soundList.append(soundRow);
  }

  const toastOn = new Set(s.toastEvents);
  const toastGrid = h("div", { class: `toast-grid${s.toastEnabled ? "" : " dim"}` });
  for (const id of TOAST_EVENTS) {
    toastGrid.append(
      checkbox(
        toastOn.has(id),
        t(`toastEv.${id}`),
        (on) =>
          update((x) => {
            const set = new Set(x.toastEvents);
            if (on) set.add(id);
            else set.delete(id);
            x.toastEvents = TOAST_EVENTS.filter((e) => set.has(e));
          }),
        { desc: t(`toastEv.${id}Desc`), fk: `toast:${id}` },
      ),
    );
  }

  // Repainted in place when a time changes, so the pickers keep their focus.
  const quietVis = h("div", {});
  const quietText = h("div", {});
  const paintQuiet = () => {
    const q = settings();
    quietVis.replaceChildren(quietStrip(q.quietFrom, q.quietTo, q.quietEnabled));
    quietText.replaceChildren(quietSummary(q.quietFrom, q.quietTo));
  };
  paintQuiet();

  const fromPick = timePicker(s.quietFrom, t("quiet.from"), "quietFrom", (v) => {
    update((x) => (x.quietFrom = v));
    paintQuiet();
  });
  const toPick = timePicker(s.quietTo, t("quiet.to"), "quietTo", (v) => {
    update((x) => (x.quietTo = v));
    paintQuiet();
  });

  const ends = new Date(s.dndUntil * 1000);
  const endsAt = fmtClock(ends.getHours() * 60 + ends.getMinutes());
  return h(
    "div",
    { class: "tab-body" },
    card(
      { title: t("quiet.title"), icon: "moon", desc: t("quiet.desc") },
      row(
        h("span", { class: "dnd-label" }, icon("moon", 16), t("quiet.dnd")),
        s.dnd ? (s.dndUntil ? t("quiet.dndUntil", { at: endsAt }) : t("quiet.dndOnHint")) : t("quiet.dndOffHint"),
        h(
          "div",
          { class: "btn-row" },
          s.dnd
            ? select<string>(
                [["", t("quiet.dndFor.off")], ["60", t("quiet.dndFor.hour")], ["morning", t("quiet.dndFor.morning")], ...(s.dndUntil ? [["now", endsAt] as [string, string]] : [])],
                s.dndUntil ? "now" : "",
                (long) => void (long !== "now" && api.setDnd(true, long || null)),
                { fk: "dndFor", label: t("quiet.dndFor") },
              )
            : null,
          toggle(
            s.dnd,
            (v) => {
              update((x) => (x.dnd = v));
              rerender("bildirimler");
            },
            { label: t("quiet.dnd"), fk: "dnd" },
          ),
        ),
        `row-dnd${s.dnd ? " on" : ""}`,
      ),
      row(
        t("quiet.hours"),
        t("quiet.hoursHint"),
        toggle(
          s.quietEnabled,
          (v) => {
            update((x) => (x.quietEnabled = v));
            rerender("bildirimler");
          },
          { label: t("quiet.hours"), fk: "quietEnabled" },
        ),
      ),
      h(
        "div",
        { class: `quiet-box${s.quietEnabled ? "" : " dim"}` },
        h(
          "div",
          { class: "quiet-times" },
          fromPick,
          h("span", { class: "qt-arrow", text: "→", "aria-hidden": "true" }),
          toPick,
        ),
        quietVis,
        quietText,
      ),
      row(
        t("quiet.fullscreen"),
        t("quiet.fullscreenHint"),
        toggle(s.quietFullscreen && app.fullscreenSupported, (v) => update((x) => (x.quietFullscreen = v)), {
          label: t("quiet.fullscreen"),
          fk: "quietFullscreen",
          disabled: !app.fullscreenSupported,
        }),
      ),
      row(
        t("quiet.seen"),
        t("quiet.seenHint"),
        toggle(s.quietWhenSeen, (v) => update((x) => (x.quietWhenSeen = v)), { label: t("quiet.seen"), fk: "quietWhenSeen" }),
      ),
    ),
    card(
      { title: t("sounds.title"), icon: "speaker", desc: t("sounds.desc") },
      row(
        t("sounds.title"),
        null,
        toggle(
          s.soundEnabled,
          (v) => {
            update((x) => (x.soundEnabled = v));
            rerender("bildirimler");
          },
          { label: t("sounds.title"), fk: "soundEnabled" },
        ),
      ),
      row(
        t("sounds.volume"),
        null,
        slider({
          value: Math.round(s.soundVolume * 100),
          min: 0,
          max: 100,
          step: 5,
          format: (v) => fmtPct(v, 100),
          onChange: (v) => update((x) => (x.soundVolume = v / 100)),
          fk: "volume",
          label: t("sounds.volume"),
        }),
      ),
      row(
        t("sounds.voiceRow"),
        t(s.mascotVoice ? "sounds.byMascot" : "sounds.byTones"),
        button(t("sounds.toMascot"), { small: true, fk: "toMascot", onClick: () => go("maskot") }),
      ),
      soundList,
      row(
        t("sounds.own"),
        t("sounds.ownHint", { names: SOUND_NAMES.join(", ") }),
        h(
          "div",
          { class: "btn-row" },
          button(t("sounds.ownOpen"), {
            kind: "ghost",
            icon: "folder",
            small: true,
            fk: "soundsFolder",
            onClick: () => void api.openLocation("sounds"),
          }),
          button(t("sounds.ownReload"), {
            kind: "ghost",
            icon: "reset",
            small: true,
            fk: "soundsReload",
            onClick: () => void loadCustom(true),
          }),
        ),
      ),
      customReread ? notice("info", t("sounds.ownFound", { n: custom?.sounds.length ?? 0 })) : null,
      custom?.tooLarge.length ? notice("warn", t("sounds.ownTooLarge", { files: custom.tooLarge.join(", ") })) : null,
      customReread && custom?.unknown?.length ? notice("warn", t("sounds.ownUnknown", { files: custom.unknown.join(", ") })) : null,
    ),
    card(
      {
        title: t("toasts.title"),
        icon: "bildirimler",
        desc: t("toasts.desc"),
        actions: [
          button(t("toasts.test"), {
            kind: "subtle",
            small: true,
            icon: "play",
            fk: "toasts:test",
            onClick: async () => {
              const shown = await api.notify("approval", "Nobi", t("toasts.testBody"), false);
              testResult = shown ? "toasts.sent" : shown === false ? "toasts.notShown" : "toasts.onlyInApp";
              rerender("bildirimler");
              announce(t(testResult));
            },
          }),
        ],
      },
      row(
        t("toasts.title"),
        t("toasts.titleHint"),
        toggle(
          s.toastEnabled,
          (v) => {
            update((x) => (x.toastEnabled = v));
            rerender("bildirimler");
          },
          { label: t("toasts.title"), fk: "toastEnabled" },
        ),
      ),
      toastGrid,
      row(
        t("toasts.onlyHidden"),
        t("toasts.onlyHiddenHint"),
        toggle(s.toastOnlyWhenHidden, (v) => update((x) => (x.toastOnlyWhenHidden = v)), {
          label: t("toasts.onlyHidden"),
          fk: "toastOnlyWhenHidden",
        }),
      ),
      testResult
        ? notice(
            "info",
            t(testResult),
            testResult === "toasts.sent" && getPlatform() !== "linux"
              ? button(t("toasts.system"), { small: true, icon: "external", fk: "toasts:system", onClick: () => void api.openLocation("notifications") })
              : null,
          )
        : null,
    ),
  );
}

export const bildirimlerTab: Tab = {
  id: "bildirimler",
  title: () => t("notif.title"),
  subtitle: () => t("notif.subtitle"),
  icon: "bildirimler",
  render,
  onShow: () => void loadCustom(),
  onAway: () => {
    const had = !!testResult || customReread;
    testResult = null;
    customReread = false;
    return had;
  },
};
