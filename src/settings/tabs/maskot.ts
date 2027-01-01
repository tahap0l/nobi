// Maskot: who keeps watch and what it wears, the copy of it that lives on the desktop, what that says by itself,
// and what it knows about the user.

import { mountMascot, type EmbeddedMascot } from "../../baykus/embed";
import type { Activity, OwlEmote, OwlMood } from "../../baykus/owl";
import { canBeRound } from "../../clay/index";
import { beLively, LIVELY, livelyOf } from "../../core/lively";
import type { MascotTheme } from "../../core/mascot-theme";
import { asName, LONGEST_NAME } from "../../core/called";
import { Me } from "../../core/me";
import { forgetDay, tellMe } from "../../core/me-tell";
import { onReducedMotion, prefersReducedMotion } from "../../core/motion";
import { wornNow } from "../../core/outfit";
import { MASCOT_SHAPE, SEARCHES, TALK_LEVELS, type Settings } from "../../core/settings-model";
import { dateFormat, getLang, quoted } from "../../i18n/core";
import { h } from "../../ui/dom";
import { mascotName } from "../../ui/labels";
import { dress } from "../../ui/tone";
import { api, errText } from "../api";
import { t, tn, type MsgKey } from "../i18n";
import { mascotPicker } from "../mascot-picker";
import { outfitPicker } from "../outfit-picker";
import { rerender, type Tab } from "../nav";
import { leaveMuse, museCard } from "../muse";
import { stageTalk } from "../stage-talk";
import { settings, update } from "../store";
import { button, card, fmtClock, fmtPct, iconButton, inlineConfirm, row, segmented, select, slider, textInput, toast, toggle } from "../ui";

// ── The stage: a live mascot, and a portrait of everyone else ────────────────

/** The animated mascot of the chosen theme; kept across redraws, stopped when the tab hides. */
let stage: { host: HTMLElement; mascot: EmbeddedMascot | null } | null = null;

function liveStage(theme: MascotTheme): HTMLElement {
  if (!stage) {
    const host = h("div", { class: "mascot-stage-canvas" });
    let mascot: EmbeddedMascot | null = null;
    try {
      mascot = mountMascot(host, theme);
      mascot.wave();
    } catch {
      mascot = null; // no canvas here: the portraits below still show every theme
    }
    stage = { host, mascot };
  }
  // An import or another window may have changed the theme since the last redraw.
  stage.mascot?.setTheme(theme);
  stage.mascot?.setOutfit(wornNow(settings().mascotOutfit));
  return stage.host;
}

function stopStage() {
  stage?.mascot?.destroy();
  stage = null;
}

/** What the stage plays, one click after another: caption, mood, and what it does or how it reacts. */
const ACTS: readonly (readonly [caption: MsgKey, mood: OwlMood, extra?: Activity | OwlEmote])[] = [
  ["genel.stage.read", "working", "read"],
  ["genel.stage.write", "working", "write"],
  ["genel.stage.run", "working", "run"],
  ["genel.stage.search", "working", "search"],
  ["genel.stage.web", "working", "web"],
  ["genel.stage.agents", "working", "agents"],
  ["genel.stage.approval", "approval"],
  ["genel.stage.danger", "danger"],
  ["genel.stage.approve", "idle", "approve"],
  ["genel.stage.deny", "idle", "deny"],
  ["genel.stage.finished", "finished"],
];
let acted = 0;

/** The chosen mascot in its light, and everyone else along the edge of it. */
function stageCard(s: Settings): HTMLElement {
  const live = liveStage(s.mascotTheme);
  const act = h("span", { "aria-live": "polite", text: t("genel.stage.tap") });
  /** Plays the next thing a mascot does; the caption says what it stands for. */
  const perform = () => {
    const mascot = stage?.mascot;
    if (!mascot) return;
    const [key, mood, extra] = ACTS[acted++ % ACTS.length];
    const activity = mood === "working" ? (extra as Activity) : null;
    mascot.setMood(mood);
    mascot.setActivity(activity);
    if (!activity && extra) mascot.emote(extra as OwlEmote);
    act.textContent = t(key);
  };
  // Its name is written where it stands. Without one of its own it goes by what it is.
  const name = h("input", { type: "text", class: "mascot-stage-name", maxlength: String(LONGEST_NAME), spellcheck: "false", autocomplete: "off", "aria-label": t("called.title"), title: t("called.title"), "data-fk": "mascotName" });
  const trait = h("span", { class: "mascot-stage-trait" });
  const is = (theme: MascotTheme) => {
    const kind = mascotName(theme);
    name.placeholder = kind;
    trait.textContent = [s.mascotName && kind, t(`genel.trait.${theme}`)].filter(Boolean).join(" · ");
  };
  name.value = s.mascotName;
  is(s.mascotTheme);
  name.addEventListener("change", () => {
    update((x) => (x.mascotName = asName(name.value)));
    rerender("maskot");
  });
  name.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) name.blur(); });
  const talk = stageTalk(s.mascotTheme, () => stage?.mascot ?? null);
  const picker = mascotPicker({
    fk: "mascotTheme",
    label: t("genel.mascotTheme"),
    onPreview: (theme) => {
      stage?.mascot?.setTheme(theme);
      is(theme);
      talk.meet(theme);
    },
    onChoose: () => {
      stage?.mascot?.emote("happy");
      // The clothes are shown on whoever wears them.
      rerender("maskot");
    },
  });
  const clothes = outfitPicker(s.mascotTheme, {
    onPreview: (outfit) => stage?.mascot?.setOutfit(outfit),
    onChoose: () => stage?.mascot?.emote("happy"),
  });
  const title = t("genel.mascotStageTitle");
  return h(
    "section",
    { class: "card stage-card" },
    h("h2", { class: "card-title sr-only", text: t("genel.mascotTheme") }),
    h(
      "div",
      { class: "mascot-stage" },
      h("div", { class: "mascot-stage-light", "aria-hidden": "true" }),
      h("button", { type: "button", class: "mascot-stage-play", title, "aria-label": title, onclick: perform }, live),
      h(
        "div",
        { class: "mascot-stage-text" },
        name,
        trait,
        talk.el,
        h("button", { type: "button", class: "btn btn-sm mascot-stage-act", title, onclick: perform }, act),
      ),
    ),
    picker,
    clothes,
    canBeRound()
      ? row(t("genel.shape"), null, segmented(MASCOT_SHAPE.map((shape) => [shape, t(`genel.shape.${shape}`)] as const), s.mascotShape, (shape) => {
          update((x) => (x.mascotShape = shape));
          dress(settings());
          rerender("maskot");
        }, { label: t("genel.shape"), fk: "mascotShape" }))
      : null,
  );
}

// ── On the desktop ────────────────────────────────────────────────────────────

/** Names that are the same in every language. */
const SEARCH_NAMES: Record<Settings["search"], string> = {
  google: "Google", duckduckgo: "DuckDuckGo", bing: "Bing", yandex: "Yandex", ecosia: "Ecosia", startpage: "Startpage",
};

/** Nowhere to be seen: sent away for a while, or out of sight. Its menu, its shortcut and the mouse do the rest. */
function whereIsIt(s: Settings): HTMLElement {
  if (s.buddyAway === -1 || s.buddyAway * 1000 > Date.now()) {
    const until = s.buddyAway === -1 ? t("genel.buddy.awayCalled") : t("genel.buddy.awayUntil", { at: fmtClock(s.buddyAway * 1000) });
    return row(until, null, button(t("genel.buddy.back"), { small: true, kind: "primary", fk: "buddyBack", onClick: () => void api.buddyAway("back") }));
  }
  return row(
    t("genel.buddy.reset"),
    null,
    button(t("genel.buddy.resetButton"), {
      small: true,
      fk: "buddyReset",
      onClick: () => void api.buddyResetPosition().then(() => toast(t("genel.buddy.resetDone"))),
    }),
  );
}

function deskCard(s: Settings): HTMLElement {
  const flip = toggle(
    s.buddy,
    (v) => {
      update((x) => (x.buddy = v));
      rerender("maskot");
    },
    { label: t("genel.buddy.title"), fk: "buddy" },
  );
  const rows = () => [
    row(
      t("genel.buddy.lively"),
      null,
      segmented(
        LIVELY.map((how) => [how, t(`genel.buddy.lively.${how}`)] as const),
        livelyOf(s, prefersReducedMotion()),
        (how) => update((x) => beLively(x, how, prefersReducedMotion())),
        { label: t("genel.buddy.lively"), fk: "buddyLively" },
      ),
    ),
    row(
      t("genel.buddy.size"),
      null,
      slider({
        value: s.buddySize,
        min: 60,
        max: 200,
        step: 5,
        format: (v) => fmtPct(v, 100),
        onChange: (v) => {
          void api.tryMascotSize("desktop", v);
          update((x) => (x.buddySize = v));
        },
        fk: "buddySize",
        label: t("genel.buddy.size"),
        ends: true,
      }),
    ),
    row(
      t("asst.click"),
      null,
      toggle(s.buddyClick === "talk", (on) => update((x) => (x.buddyClick = on ? "talk" : "poke")), { label: t("asst.click"), fk: "buddyClick" }),
    ),
    row(
      t("asst.search"),
      null,
      select<Settings["search"]>(
        SEARCHES.map((id) => [id, SEARCH_NAMES[id]] as const),
        s.search,
        (v) => update((x) => (x.search = v)),
        { label: t("asst.search"), fk: "search", cls: "select-weather" },
      ),
    ),
    whereIsIt(s),
  ];
  return card({ title: t("genel.buddy.title"), icon: "mascot", actions: [flip], cls: "switched" }, ...(s.buddy ? rows() : []));
}

// ── What it says, and what it knows ──────────────────────────────────────────

function saysCard(s: Settings): HTMLElement {
  const one = (key: MsgKey, fk: string, on: boolean, keep: (x: Settings, on: boolean) => void) =>
    row(t(key), null, toggle(on, (now) => update((x) => keep(x, now)), { label: t(key), fk }));
  const level = segmented(TALK_LEVELS.map((how) => [how, t(`says.level.${how}`)] as const), s.talkLevel, (how) => {
    const [was, now] = [s.talkLevel, how].map((one) => one === "silent");
    update((x) => (x.talkLevel = how));
    if (was !== now) rerender("maskot");
  }, { label: t("says.level"), fk: "talkLevel" });
  const first = row(t("says.level"), null, level);
  // Whoever is silent says none of the rest.
  if (s.talkLevel === "silent") return card({ title: t("says.title"), icon: "assistant" }, first);
  return card(
    { title: t("says.title"), icon: "assistant" },
    first,
    one("says.morning", "saysMorning", s.saysMorning !== "off", (x, on) => (x.saysMorning = on ? "on" : "off")),
    one("says.back", "saysBack", s.saysBack, (x, on) => (x.saysBack = on)),
    one("says.waits", "saysWaits", s.saysWaits, (x, on) => (x.saysWaits = on)),
    // Only who has said when they go out hears of it.
    s.weatherTimes.length ? one("says.rain", "saysRain", s.saysRain, (x, on) => (x.saysRain = on)) : null,
    one("says.days", "saysDays", s.saysDays, (x, on) => (x.saysDays = on)),
  );
}

/** Day and month, in the order the language has them. The year is nobody's business. */
function birthdayPicker(birthday: string): HTMLElement {
  const [month = "", day = ""] = birthday.split("-");
  const pad = (n: number) => String(n).padStart(2, "0");
  const names = dateFormat({ month: "long" }, getLang());
  const keep = () => {
    const [m, d] = [months.value, days.value];
    // Half of it says nothing yet, and half of what was there forgets it.
    if (m && d) void tellMe("birthday", `${m}-${pad(Math.min(Number(d), new Date(2028, Number(m), 0).getDate()))}`);
    else if (birthday) void tellMe("birthday", "");
  };
  const days = select([["", "–"], ...Array.from({ length: 31 }, (_, i) => [pad(i + 1), String(i + 1)] as const)], day, keep, { label: t("me.day"), fk: "meDay", cls: "select-sm" });
  const months = select([["", "–"], ...Array.from({ length: 12 }, (_, i) => [pad(i + 1), names.format(new Date(2028, i, 1))] as const)], month, keep, { label: t("me.month"), fk: "meMonth", cls: "select-sm" });
  const order = dateFormat({ day: "numeric", month: "long" }, getLang()).formatToParts(new Date(2028, 0, 1)).map((part) => part.type);
  return h("div", { class: "me-birthday" }, ...(order.indexOf("day") < order.indexOf("month") ? [days, months] : [months, days]));
}

/** "Fri, 8 January". */
const dayOf = (date: string) => dateFormat({ weekday: "short", day: "numeric", month: "long" }, getLang()).format(new Date(`${date}T12:00`));

export function knowsCard(): HTMLElement {
  const { name, birthday, words } = Me.known();
  const ahead = Me.ahead();
  const input = textInput({ value: name, label: t("me.name"), fk: "meName", cls: "me-name", onChange: (v) => void tellMe("name", v), onEnter: (_, el) => el.blur() });
  input.maxLength = 60;
  const forget = inlineConfirm({
    label: t("me.forget"), small: true, fk: "meForget",
    question: t("del.emptyQ"), confirmLabel: t("del.emptyYes"), onConfirm: () => api.meForget().then(Me.heard),
  });
  return card(
    { title: t("me.title"), icon: "user", actions: name || birthday || ahead.length || Object.keys(words).length ? [forget] : undefined },
    row(t("me.name"), null, input),
    row(t("me.birthday"), null, birthdayPicker(birthday)),
    // The days ahead that they have mentioned to it, in their own words (src/core/occasion.ts).
    ...ahead.map(({ id, said, date, time }) =>
      row(quoted(said), null, h("div", { class: "me-word" }, [dayOf(date), time].filter(Boolean).join(" · "), iconButton("close", t("common.remove"), () => void forgetDay(id), { fk: `meDay:${id}` })))),
    ...Object.entries(words).map(([word, program]) =>
      row(quoted(word), null, h("div", { class: "me-word" }, program, iconButton("close", t("common.remove"), () => void tellMe("word", "", word), { fk: `meWord:${word}` })))),
    misreadRow(),
  );
}
Me.subscribe(() => rerender("maskot"));

/** Lines the user said weren't meant as they were read (misread.rs); null until somebody has looked. */
let misread: number | null = null;
function misreadRow(): HTMLElement | null {
  if (misread === null) {
    misread = 0;
    void api.misreadCount().then((n) => {
      misread = n ?? 0;
      if (n) rerender("maskot");
    });
  }
  if (!misread) return null;
  const forget = inlineConfirm({
    label: t("misread.delete"), small: true, fk: "misreadForget",
    question: t("del.emptyQ"), confirmLabel: t("del.emptyYes"), onConfirm: () => api.misreadForget().then(() => { misread = 0; rerender("maskot"); }),
  });
  const save = button(t("misread.export"), { kind: "subtle", small: true, fk: "misreadExport", onClick: () => void api.misreadExport().then((path) => path && toast(path), (err) => toast(errText(err), "error")) });
  return row(t("misread.title"), tn(misread, "misread.one", "misread.other"), h("div", { class: "btn-row" }, save, forget));
}
// How lively it is hangs on the system, too.
onReducedMotion(() => rerender("maskot"));

function render(): HTMLElement {
  const s = settings();
  Me.load();
  return h("div", { class: "tab-body" }, stageCard(s), deskCard(s), s.buddy ? saysCard(s) : null, s.buddy ? museCard(s, (what) => stage?.mascot?.act(what)) : null, knowsCard());
}

export const maskotTab: Tab = {
  id: "maskot",
  title: () => t("maskot.title"),
  subtitle: () => t("maskot.subtitle"),
  icon: "mascot",
  render,
  onHide: () => {
    stopStage();
    leaveMuse();
  },
};
