// Bildirimler: when Nobi keeps quiet (all of it is here), its sounds, and the system's
// notifications.

import type { Settings } from "../../core/settings-model";
import { Sound, SOUND_NAMES, type CustomSounds, type SoundName } from "../../core/sound";
import { Speech } from "../../core/speech";
import { dateFormat, getLang, getPlatform, LANGS } from "../../i18n/core";
import { t as islandText } from "../../i18n/island";
import { h } from "../../ui/dom";
import { api } from "../api";
import { t, type MsgKey } from "../i18n";
import { icon } from "../icons";
import { announce, app, rerender, rerenderSoon, type Tab } from "../nav";
import { ifChanged, onExternalChange, onLocalChange, same, settings, update } from "../store";
import { button, card, checkbox, fmtPct, fold, notice, row, segmented, select, slider, toggle } from "../ui";
import { voicesHere } from "../voices";

const SOUNDS: SoundName[] = [
  "approval",
  "danger",
  "finish",
  "error",
  "focus",
  "timer",
  "reminder",
  "knock",
  "hoot",
  "talk",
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
/** It speaks of the settings as they were at the press: it goes with the first change, made here or elsewhere. */
const forgetTest = () => {
  if (!testResult) return;
  testResult = null;
  rerenderSoon("bildirimler");
};
onLocalChange(forgetTest);
onExternalChange(forgetTest);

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

/** The day as a line, with what of it is quiet and where it stands now. */
function quietStrip(from: string, to: string): HTMLElement {
  const a = toMin(from);
  const b = toMin(to);
  const strip = h("div", { class: "quiet-strip", "aria-hidden": "true" });
  const seg = (start: number, end: number) => {
    const s = h("span", { class: "qs-seg" });
    s.style.left = `${(start / 1440) * 100}%`;
    s.style.width = `${((end - start) / 1440) * 100}%`;
    strip.append(s);
  };
  if (a < b) seg(a, b);
  else {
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

// ── Quiet: every reason for it, one under the other ───────────────────────────

/** A switch whose change says something else on the page, too. */
const flip = (on: boolean, label: string, fk: string, change: (s: Settings, on: boolean) => void) =>
  toggle(
    on,
    (v) => {
      update((s) => change(s, v));
      rerender("bildirimler");
    },
    { label, fk },
  );

function dndRow(s: Settings): HTMLElement {
  const ends = new Date(s.dndUntil * 1000);
  const endsAt = fmtClock(ends.getHours() * 60 + ends.getMinutes());
  const long = select<string>(
    [
      ["", t("quiet.dndFor.off")],
      ["60", t("quiet.dndFor.hour")],
      ["morning", t("quiet.dndFor.morning")],
      ...(s.dndUntil ? [["now", t("quiet.dndUntil", { at: endsAt })] as [string, string]] : []),
    ],
    s.dndUntil ? "now" : "",
    (v) => void (v !== "now" && api.setDnd(true, v || null)),
    { fk: "dndFor", label: t("quiet.dndFor") },
  );
  return row(
    t("quiet.dnd"),
    null,
    h("div", { class: "btn-row" }, s.dnd ? long : null, flip(s.dnd, t("quiet.dnd"), "dnd", (x, on) => (x.dnd = on))),
    `row-dnd${s.dnd ? " on" : ""}`,
  );
}

function hoursBox(s: Settings): HTMLElement {
  // Repainted in place when a time changes, so the pickers keep their focus.
  const strip = h("div", {});
  const paint = () => {
    const { quietFrom: from, quietTo: to } = settings();
    // Equal ends are an empty window: Rust's quiet::in_window is never true for it.
    strip.replaceChildren(toMin(from) === toMin(to) ? h("p", { class: "fine", text: t("quiet.same") }) : quietStrip(from, to));
  };
  const end = (field: "quietFrom" | "quietTo", label: string) =>
    timePicker(s[field], label, field, (v) => {
      update((x) => (x[field] = v));
      paint();
    });
  paint();
  return h(
    "div",
    { class: "quiet-box" },
    h("div", { class: "quiet-times" }, end("quietFrom", t("quiet.from")), h("span", { class: "qt-arrow", text: "→", "aria-hidden": "true" }), end("quietTo", t("quiet.to"))),
    strip,
  );
}

function quietCard(s: Settings): HTMLElement {
  return card(
    { title: t("quiet.title"), icon: "moon", desc: t("quiet.desc") },
    dndRow(s),
    row(t("quiet.hours"), null, flip(s.quietEnabled, t("quiet.hours"), "quietEnabled", (x, on) => (x.quietEnabled = on))),
    s.quietEnabled ? hoursBox(s) : null,
    app.fullscreenSupported
      ? row(t("quiet.fullscreen"), null, flip(s.quietFullscreen, t("quiet.fullscreen"), "quietFullscreen", (x, on) => (x.quietFullscreen = on)))
      : null,
    app.callSupported ? row(t("quiet.call"), t("quiet.callHint"), flip(s.quietCall, t("quiet.call"), "quietCall", (x, on) => (x.quietCall = on))) : null,
    row(t("quiet.focus"), t("quiet.focusHint"), flip(s.focusHush, t("quiet.focus"), "focusHush", (x, on) => (x.focusHush = on))),
    row(t("quiet.seen"), t("quiet.seenHint"), flip(s.quietWhenSeen, t("quiet.seen"), "quietWhenSeen", (x, on) => (x.quietWhenSeen = on))),
  );
}

// ── Sounds ────────────────────────────────────────────────────────────────────

/** How the news comes: as tones, as the mascot's own cry, or in a sentence as well. */
type Telling = "tones" | "voice" | "words";
const telling = (s: Settings): Telling => (s.speak ? "words" : s.mascotVoice ? "voice" : "tones");

function newsRow(s: Settings): HTMLElement {
  // Chosen on a computer that has no voice for it: how to get one.
  const mute = s.speak && voicesHere()?.length === 0;
  return row(
    t("sounds.news"),
    mute ? t("speech.none", { language: LANGS[getLang()] }) : null,
    segmented<Telling>(
      (["tones", "voice", "words"] as const).map((v) => [v, t(`sounds.news.${v}`)] as const),
      telling(s),
      (v) => {
        update((x) => {
          x.speak = v === "words";
          // A sentence comes after either sound: which of the two stays as it was.
          if (v !== "words") x.mascotVoice = v === "voice";
        });
        // Said at once, so that nobody has to wait for some news to know what was chosen.
        tuneSounds();
        Sound.preview("approval");
        if (v === "words") {
          Speech.apply(settings(), getLang());
          Speech.preview(islandText("toast.approval", { name: "shop-web" }));
        }
        rerender("bildirimler");
      },
      { fk: "news", label: t("sounds.news") },
    ),
  );
}

function soundRow(s: Settings, name: SoundName, ownFile: string | undefined): HTMLElement {
  const muted = s.mutedSounds.includes(name);
  const label = t(`snd.${name}` as MsgKey);
  const el = h(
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
        el.classList.toggle("muted-row", !on);
      },
      { label: t("sounds.muteAria", { label }), fk: `mute:${name}` },
    ),
  );
  return el;
}

function ownSounds(): (HTMLElement | null)[] {
  return [
    row(
      t("sounds.own"),
      t("sounds.ownHint", { names: SOUND_NAMES.join(", ") }),
      h(
        "div",
        { class: "btn-row" },
        button(t("sounds.ownOpen"), { kind: "ghost", icon: "folder", small: true, fk: "soundsFolder", onClick: () => void api.openLocation("sounds") }),
        button(t("sounds.ownReload"), { kind: "ghost", icon: "reset", small: true, fk: "soundsReload", onClick: () => void loadCustom(true) }),
      ),
    ),
    customReread ? notice("info", t("sounds.ownFound", { n: custom?.sounds.length ?? 0 })) : null,
    custom?.tooLarge.length ? notice("warn", t("sounds.ownTooLarge", { files: custom.tooLarge.join(", ") })) : null,
    customReread && custom?.unknown?.length ? notice("warn", t("sounds.ownUnknown", { files: custom.unknown.join(", ") })) : null,
  ];
}

function soundsCard(s: Settings): HTMLElement {
  const files = new Map((custom?.sounds ?? []).map((f) => [f.name, f.file]));
  const off = SOUNDS.filter((name) => s.mutedSounds.includes(name)).length;
  const rows = () => [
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
    newsRow(s),
    fold(
      "sounds",
      t("sounds.which"),
      off ? t("sounds.off", { n: off }) : null,
      h("div", { class: "sound-list" }, ...SOUNDS.map((name) => soundRow(s, name, files.get(name)))),
      ...ownSounds(),
    ),
  ];
  return card(
    { title: t("sounds.title"), icon: "speaker", cls: "switched", actions: [flip(s.soundEnabled, t("sounds.title"), "soundEnabled", (x, on) => (x.soundEnabled = on))] },
    ...(s.soundEnabled ? rows() : []),
  );
}

// ── The system's notifications ────────────────────────────────────────────────

async function testToast() {
  const shown = await api.notify("approval", "Nobi", t("toasts.testBody"), false);
  testResult = shown ? "toasts.sent" : shown === false ? "toasts.notShown" : "toasts.onlyInApp";
  rerender("bildirimler");
  announce(t(testResult));
}

function toastsCard(s: Settings): HTMLElement {
  const on = new Set(s.toastEvents);
  const rows = () => [
    h(
      "div",
      { class: "toast-grid" },
      ...TOAST_EVENTS.map((id) =>
        checkbox(
          on.has(id),
          t(`toastEv.${id}`),
          (v) => {
            if (v) on.add(id);
            else on.delete(id);
            update((x) => (x.toastEvents = TOAST_EVENTS.filter((e) => on.has(e))));
          },
          { fk: `toast:${id}` },
        )),
    ),
    ifChanged("toastOnlyWhenHidden", () =>
      row(
        t("toasts.onlyHidden"),
        null,
        toggle(s.toastOnlyWhenHidden, (v) => update((x) => (x.toastOnlyWhenHidden = v)), { label: t("toasts.onlyHidden"), fk: "toastOnlyWhenHidden" }),
      ),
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
  ];
  return card(
    {
      title: t("toasts.title"),
      icon: "bildirimler",
      cls: "switched",
      actions: [
        s.toastEnabled ? button(t("toasts.test"), { kind: "subtle", small: true, fk: "toasts:test", onClick: () => void testToast() }) : null,
        flip(s.toastEnabled, t("toasts.title"), "toastEnabled", (x, v) => (x.toastEnabled = v)),
      ],
    },
    ...(s.toastEnabled ? rows() : []),
  );
}

function render(): HTMLElement {
  const s = settings();
  return h("div", { class: "tab-body" }, quietCard(s), soundsCard(s), toastsCard(s));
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
