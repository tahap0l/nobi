// Konuşma: talking with the mascot (settings/live.ts), and saying what is to be done. Getting the
// model that understands commands (once, on a click), a place to try them where nothing happens,
// what can be said, and the voice and the language Nobi and its user speak.

import { mountMascot, type EmbeddedMascot } from "../../baykus/embed";
import { ANSWERS, COMMANDS, WAVE, type ListenFault, type ListenNews, type Sayable } from "../../core/listen";
import { wornNow } from "../../core/outfit";
import type { Settings } from "../../core/settings-model";
import { Speech } from "../../core/speech";
import { fmtPercent, getLang, getPlatform, LANGS, type Lang } from "../../i18n/core";
import { t as islandText } from "../../i18n/island";
import { h } from "../../ui/dom";
import { api, type ListenStanding } from "../api";
import { shortcut } from "../data";
import { t, type MsgKey } from "../i18n";
import { followLive, liveCard, loadLive } from "../live";
import { go, rerender, rerenderSoon, type Tab } from "../nav";
import { same, settings, update } from "../store";
import { button, card, fmtNum, fold, inlineConfirm, kbd, notice, row, select, toggle } from "../ui";
import { voicesHere } from "../voices";
import { refused } from "./kisayollar";

let standing: ListenStanding | null = null;
/** What can be said, in the language it is said in. */
let phrases: { lang: string; all: Sayable[] } | null = null;
/** How trying it goes; null before the first try. */
let trial: { news: ListenNews; levels: number[] } | null = null;

const tongue = (s: Settings): Lang => (s.listenLang in LANGS ? (s.listenLang as Lang) : getLang());

async function load() {
  const lang = tongue(settings());
  const [now, all] = await Promise.all([api.listenStanding(), api.listenPhrases()]);
  const news = !same(standing, now) || !same(phrases?.all, all) || phrases?.lang !== lang;
  standing = now;
  phrases = all ? { lang, all } : null;
  if (news) rerenderSoon("sesli");
}

/** Events for this page, from when the window opens (main.ts). */
export async function followListening(): Promise<void> {
  await followLive();
  await api.onEvent<ListenStanding>("listen-standing", (now) => {
    const came = !!standing && !standing.ready && now.ready;
    const moved = standing?.percent != null && now.percent != null;
    standing = now;
    // It was fetched to be used: on with it.
    if (came && !settings().listen) update((s) => (s.listen = true));
    // The bar goes on by itself; the page is drawn again only for what is new.
    if (moved && paintBar()) return;
    rerenderSoon("sesli");
  });
  // Closed by its title bar or minimised, the window says nothing any more: the microphone closes with it.
  const leave = () => {
    const state = trial?.news.state;
    if (state === "opening" || state === "listening") void api.listenDrop();
  };
  await api.onEvent<boolean>("settings-visible", (visible) => visible || leave());
  document.addEventListener("visibilitychange", () => document.hidden && leave());
  await api.onEvent<ListenNews>("listen-trial", (news) => {
    const live = news.state === "listening";
    const levels = live ? [...(trial?.news.state === "listening" ? trial.levels : []), news.level].slice(-WAVE) : [];
    const same = live && trial?.news.state === "listening";
    trial = { news, levels };
    ear?.mascot?.setMood(moodNow());
    ear?.mascot?.loud(live ? news.level : 0);
    if (same && paintWave()) return;
    rerenderSoon("sesli");
  });
}

// ── The mascot that listens ───────────────────────────────────────────────────

let ear: { host: HTMLElement; mascot: EmbeddedMascot | null } | null = null;

function moodNow() {
  const state = trial?.news.state;
  if (state === "listening" || state === "thinking") return state;
  if (state === "heard") return "finished";
  return "idle";
}

function listener(s: Settings): HTMLElement {
  if (!ear) {
    const host = h("div", { class: "now-canvas" });
    let mascot: EmbeddedMascot | null = null;
    try {
      mascot = mountMascot(host, s.mascotTheme);
    } catch {
      mascot = null; // no canvas here: the words stand alone
    }
    ear = { host, mascot };
  }
  ear.mascot?.setTheme(s.mascotTheme);
  ear.mascot?.setOutfit(wornNow(s.mascotOutfit));
  ear.mascot?.setMood(moodNow());
  return ear.host;
}

const bars = Array.from({ length: WAVE }, () => h("i"));

/** The voice as it comes in. False: it is not on the page. */
function paintWave(): boolean {
  if (!bars[0].isConnected || !trial) return false;
  const { levels } = trial;
  bars.forEach((bar, i) => (bar.style.transform = `scaleY(${(0.07 + 0.93 * (levels[i - WAVE + levels.length] ?? 0)).toFixed(3)})`));
  return true;
}

function paintBar(): boolean {
  const percent = standing?.percent;
  const bar = document.querySelector<HTMLElement>(".listen-get .update-bar");
  if (!bar || percent == null) return false;
  bar.setAttribute("aria-valuenow", String(percent));
  (bar.firstElementChild as HTMLElement).style.width = `${percent}%`;
  const said = document.querySelector(".listen-get b");
  if (said) said.textContent = fmtPercent(percent);
  return true;
}

// ── Why it can't hear ─────────────────────────────────────────────────────────

const FAULTS: Record<ListenFault, MsgKey> = {
  noModel: "listen.fault.noModel",
  noMicrophone: "listen.fault.noMicrophone",
  refused: "listen.fault.refused",
  asked: "listen.fault.asked",
  noRecorder: "listen.fault.noRecorder",
  silent: "listen.fault.silent",
  late: "listen.fault.late",
  broken: "listen.fault.broken",
};

/** Faults whose way out is the system's own page for the microphone. */
const IN_SYSTEM: readonly ListenFault[] = ["refused", "noMicrophone", "silent"];

const quoted = (what: string) => t("listen.quoted", { what });

/** What came of the last try, in a line and perhaps one more. */
function tried(): { title: string; text: string; bad?: ListenFault } | null {
  const news = trial?.news;
  switch (news?.state) {
    case "opening":
      return { title: t("listen.opening"), text: "" };
    case "listening":
      return { title: t("listen.listening"), text: t("listen.listeningText") };
    case "thinking":
      return { title: t("listen.thinking"), text: "" };
    case "heard":
      return { title: quoted(news.offer.label), text: t(`listen.do.${news.offer.command}`) };
    case "unsure":
      return { title: t("listen.unsure"), text: news.offers.map((o) => quoted(o.label)).join(" · ") };
    case "unknown":
      return { title: t("listen.unknown"), text: t("listen.unknownText") };
    case "nothing":
      return { title: t("listen.nothing"), text: t("listen.nothingText") };
    case "failed":
      return { title: t("listen.failed"), text: t(FAULTS[news.why]), bad: news.why };
    default:
      return null;
  }
}

// ── Cards ─────────────────────────────────────────────────────────────────────

const FETCH_FAILED: Record<string, MsgKey> = {
  unreachable: "listen.get.unreachable",
  broken: "listen.get.broken",
  disk: "listen.get.disk",
};

/** The way to the model that understands commands: a click, and how it comes along. */
function getting(now: ListenStanding): HTMLElement {
  if (now.percent != null) {
    const said = t("listen.getting");
    return h(
      "div",
      { class: "listen-get" },
      h("span", { class: "update-say" }, h("span", { text: said }), h("b", { text: fmtPercent(now.percent) })),
      h(
        "div",
        { class: "update-bar", role: "progressbar", "aria-label": said, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": now.percent },
        h("span", { style: `width:${now.percent}%` }),
      ),
      h("div", { class: "btn-row" }, button(t("common.cancel"), { fk: "listen:stop", onClick: () => void api.listenFetchStop() })),
    );
  }
  return h(
    "div",
    { class: "listen-get" },
    now.failed ? notice("error", h("span", { text: t(FETCH_FAILED[now.failed] ?? "listen.get.unreachable") })) : null,
    h(
      "div",
      { class: "btn-row" },
      button(t("listen.get", { n: fmtNum(now.megabytes) }), { kind: "primary", icon: "download", fk: "listen:get", onClick: () => void api.listenFetch() }),
    ),
  );
}

function heroCard(s: Settings): HTMLElement {
  const now = standing;
  const busy = trial?.news.state === "opening" || trial?.news.state === "listening" || trial?.news.state === "thinking";
  const live = trial?.news.state === "listening";
  const came = now?.ready ? tried() : null;
  const wave = h("div", { class: "listen-wave", "aria-hidden": "true" }, ...bars);
  wave.hidden = !busy;
  const lit = now?.ready && s.listen;
  // Only while the commands are on is their shortcut Nobi's, and its fate known.
  const held = s.listen ? shortcut("listen") : s.hotkeys.listen.trim();
  const text = came ? came.text : held ? t("listen.heroText") : "";
  return h(
    "section",
    { class: `card now-card listen-card${live ? " live" : ""}${busy && !live ? " thinking" : ""}${lit || busy ? "" : " resting"}` },
    h("div", { class: "now-light", "aria-hidden": "true" }),
    h("div", { class: "now-mascot" }, listener(s)),
    h(
      "div",
      { class: "now-text" },
      h("h2", { class: "card-title now-title", "aria-live": "polite", text: came?.title ?? t("listen.hero") }),
      text ? h("p", { class: "now-sub", text }) : null,
      wave,
      !now
        ? null
        : now.ready
          ? h(
              "div",
              { class: "btn-row" },
              button(t(busy ? "listen.said" : trial ? "listen.tryAgain" : "listen.try"), {
                kind: "primary",
                icon: "mic",
                fk: "listen:try",
                disabled: trial?.news.state === "thinking",
                onClick: () => void api.listenStart(),
              }),
              came?.bad && IN_SYSTEM.includes(came.bad) && getPlatform() !== "linux"
                ? button(t("listen.system"), { icon: "external", fk: "listen:system", onClick: () => void api.openLocation("microphone") })
                : null,
            )
          : getting(now),
    ),
  );
}

/** The commands themselves: on or off. */
function commandsCard(s: Settings): HTMLElement {
  const flip = toggle(
    s.listen,
    (on) => {
      update((x) => (x.listen = on));
      rerender("sesli");
    },
    { label: t("listen.card"), fk: "listen" },
  );
  const keys = s.hotkeys.listen.trim();
  const rows = () => [
    row(
      t("listen.key"),
      null,
      h(
        "div",
        { class: "btn-row" },
        refused("listen"),
        keys ? kbd(keys) : h("span", { class: "muted", text: t("hk.notSet") }),
        button(t("common.change"), { kind: "subtle", small: true, fk: "listen:key", onClick: () => go("kisayollar/hk:listen") }),
      ),
    ),
    row(
      t("listen.forget"),
      null,
      inlineConfirm({
        label: t("listen.forgetDo", { n: fmtNum(standing?.megabytes ?? 0) }),
        icon: "trash",
        kind: "subtle",
        small: true,
        question: t("listen.forgetAsk"),
        confirmLabel: t("common.delete"),
        fk: "listen:forget",
        onConfirm: async () => {
          trial = null;
          update((x) => (x.listen = false));
          await api.listenForget();
        },
      }),
    ),
  ];
  return card({ title: t("listen.card"), icon: "mic", actions: [flip], cls: "switched" }, ...(s.listen ? rows() : []));
}

/** Which of the computer's voices is Nobi's, wherever it says something in words; or how to get one. */
function voiceRow(s: Settings): HTMLElement {
  const lang = getLang();
  const voices = voicesHere();
  if (!voices?.length) return row(t("speech.voice"), voices ? t("speech.none", { language: LANGS[lang] }) : null, null);
  return row(
    t("speech.voice"),
    null,
    h(
      "div",
      { class: "btn-row" },
      select(
        [["", t("speech.auto")] as const, ...voices.map((v) => [v.name, v.name] as const)],
        voices.some((v) => v.name === s.speakVoice) ? s.speakVoice : "",
        (v) => update((x) => (x.speakVoice = v)),
        { fk: "speakVoice", label: t("speech.voice") },
      ),
      button(t("speech.try"), {
        kind: "ghost",
        icon: "play",
        small: true,
        fk: "speakTry",
        onClick: () => {
          Speech.apply(settings(), lang);
          Speech.preview(islandText("toast.approval", { name: "shop-web" }));
        },
      }),
    ),
  );
}

function languageCard(s: Settings): HTMLElement {
  const names = Object.entries(LANGS) as [Lang, string][];
  return card(
    { title: t("listen.voices"), icon: "speaker" },
    voiceRow(s),
    row(
      t("listen.lang"),
      null,
      select<string>(
        [["", t("listen.langAuto", { lang: LANGS[getLang()] })], ...names],
        s.listenLang,
        (v) => {
          update((x) => (x.listenLang = v));
          window.setTimeout(() => void load(), 400);
        },
        { fk: "listenLang", label: t("listen.lang"), cls: "select-lang" },
      ),
    ),
  );
}

function sayCard(): HTMLElement | null {
  if (!phrases) return null;
  const by = new Map(phrases.all.map((s) => [s.command, s.phrases]));
  const { lang } = phrases;
  return card(
    { cls: "folds" },
    fold(
      "say",
      t("listen.say"),
      null,
      h(
        "dl",
        { class: "say-list" },
        ...[...COMMANDS, ...ANSWERS].map((command) =>
          h(
            "div",
            { class: "say-row" },
            h("dt", { lang }, ...(by.get(command) ?? []).map((phrase, i) => h("span", { class: i ? "say-also" : "say-first", text: phrase }))),
            h("dd", { text: t(`listen.do.${command}`) }),
          )),
      ),
    ),
  );
}

function render(): HTMLElement {
  const s = settings();
  queueMicrotask(paintWave);
  return h("div", { class: "tab-body" }, liveCard(s), heroCard(s), standing?.ready ? commandsCard(s) : null, sayCard(), languageCard(s));
}

export const sesliTab: Tab = {
  id: "sesli",
  title: () => t("listen.title"),
  subtitle: () => t("listen.subtitle"),
  icon: "mic",
  render,
  onShow: () => {
    loadLive();
    void load();
  },
  onHide: () => {
    if (trial?.news.state === "opening" || trial?.news.state === "listening") void api.listenDrop();
    trial = null;
    ear?.mascot?.destroy();
    ear = null;
  },
  // What was said to try it, and what came of that, was for whoever sat there then.
  onAway: () => {
    const had = !!trial;
    trial = null;
    return had;
  },
  onLang: () => {
    phrases = null;
    rerender("sesli");
  },
};
