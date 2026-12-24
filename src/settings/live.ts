// Konuşma › Sohbet: talking with the mascot out loud (src-tauri/src/live.rs). Who takes the call, its voice, and how
// long a silence may last. Signing in happens at OpenAI, in the browser; this page learns only that somebody is.

import { voiceOf, voicesFor } from "../core/character";
import { endOf, signsIn, type LiveSigning, type LiveStanding } from "../core/live";
import { signInName, signInSays, whyNoCall } from "../core/live-said";
import { TALK_SILENCE, type Settings } from "../core/settings-model";
import { getLang } from "../i18n/core";
import { k } from "../i18n/talk";
import { canTalk } from "../talk/live-line";
import { withLogo } from "../ui/app-mark";
import { h } from "../ui/dom";
import { api } from "./api";
import { t } from "./i18n";
import { go, rerender, rerenderSoon } from "./nav";
import { same, update } from "./store";
import { button, card, fmtDuration, fmtNum, inlineConfirm, notice, pill, row, segmented, select } from "./ui";

/** Null until Rust has said how things stand. */
let standing: LiveStanding | null = null;
let signing: LiveSigning | null = null;
/** What was to go and didn't: the sign-in, or the program with it. */
let stayed: "" | "signIn" | "program" = "";

async function look(): Promise<void> {
  const now = await api.liveStanding();
  if (!now) return;
  // One that has turned out not to start is as good as none: then there is one to fetch, and the button says so.
  const how = await api.liveSigning();
  if (same(standing, now) && (!how || same(signing, how))) return;
  standing = now;
  signing = how ?? signing;
  rerenderSoon("sesli");
}

export function loadLive(): void {
  if (!canTalk()) return;
  stayed = "";
  void look();
  void api.liveSigning().then((now) => now && signingNews(now));
}

/** Events for this card, from when the window opens. */
export async function followLive(): Promise<void> {
  await api.onEvent<LiveSigning>("live-signing", signingNews);
}

function signingNews(now: LiveSigning): void {
  const goesOn = signing?.state === "fetches" && now.state === "fetches";
  if (same(signing, now)) return;
  signing = now;
  // Who it is now is asked anew.
  if (now.state === "in") {
    standing = null;
    void look();
  }
  // The bar goes on by itself; the page is drawn again only for what is new.
  if (goesOn && paintBar(now)) return;
  rerenderSoon("sesli");
}

function paintBar(now: LiveSigning): boolean {
  const bar = document.querySelector<HTMLElement>(".live-get");
  const said = bar?.previousElementSibling?.querySelector(".row-hint");
  if (!bar || !said) return false;
  bar.setAttribute("aria-valuenow", String(now.percent));
  (bar.firstElementChild as HTMLElement).style.width = `${now.percent}%`;
  said.textContent = signInSays(now);
  return true;
}

const PLANS: Record<string, string> = { free: "Free", go: "Go", plus: "Plus", pro: "Pro", prolite: "Pro", promax: "Pro", team: "Business", business: "Business", enterprise: "Enterprise", edu: "Edu" };

/** Who takes the call, or how to get somebody. */
function account(): (HTMLElement | null)[] {
  const is = (...controls: (HTMLElement | null)[]) => row(t("live.account"), null, h("div", { class: "btn-row" }, ...controls));
  if (signing?.state && signing.state !== "in") {
    const stop = button(t("common.cancel"), { fk: "live:stop", onClick: () => void api.liveSignInStop() });
    const { state, percent } = signing;
    const bar = h("div", { class: "update-bar live-get", role: "progressbar", "aria-label": t("live.account"), "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": percent }, h("span", { style: `width:${percent}%` }));
    return [row(t("live.account"), signInSays(signing), stop), state === "fetches" ? bar : null];
  }
  if (!standing) return [is(h("span", { class: "muted", text: "…" }))];
  const { way, plan, ours, why } = standing;
  // Whoever takes the calls: a sign-in that lies in Nobi's folder can always go.
  const out = ours ? button(t("gpt.out"), { kind: "subtle", fk: "live:out", onClick: () => void forget(false) }) : null;
  if (way === "codex") return [is(pill("ok", `ChatGPT ${PLANS[plan] ?? ""}`.trim()), out)];
  const end = way ? "" : endOf(why, "codex");
  if (end && !signsIn(end)) {
    const again = button(t("listen.tryAgain"), { fk: "live:again", onClick: () => { standing = null; rerender("sesli"); void look(); } });
    return [is(again, out), notice("error", whyNoCall(why))];
  }
  const signIn = withLogo(button(signInName(signing?.size ?? 0), { kind: way ? "ghost" : "primary", fk: "live:in", onClick: () => void api.liveSignIn(false) }));
  const withKey = button(t("live.withKey"), { kind: "ghost", fk: "live:key", onClick: () => go("yapayzeka/mind-openai") });
  return [way ? is(pill("ok", t("live.key")), signIn, out) : is(signIn, withKey, out), signing?.why ? notice("error", whyNoCall(signing.why)) : null];
}

async function forget(program: boolean): Promise<void> {
  const gone = await api.liveForget(program);
  stayed = gone === false ? (program ? "program" : "signIn") : "";
  rerenderSoon("sesli");
  await look();
}

function voiceRow(s: Settings): HTMLElement {
  const lang = getLang();
  const name = (voice: string) => voice.charAt(0).toUpperCase() + voice.slice(1);
  const all = voicesFor(lang);
  if (s.talkVoice && !all.includes(s.talkVoice)) all.push(s.talkVoice);
  return row(
    t("live.voice"),
    null,
    select(
      [["", t("live.voice.own", { voice: name(voiceOf(s.mascotTheme, lang)) })] as const, ...all.map((voice) => [voice, name(voice)] as const)],
      s.talkVoice,
      (v) => update((x) => (x.talkVoice = v)),
      { fk: "talkVoice", label: t("live.voice") },
    ),
  );
}

/** Null where the web view can't hold a call: Linux' can't. */
export function liveCard(s: Settings): HTMLElement | null {
  if (!canTalk()) return null;
  const takes = standing?.takes ?? 0;
  const begin = button(k("k.live.start"), { kind: "primary", small: true, icon: "wave", fk: "live:begin", onClick: () => void api.liveBegin() });
  return card(
    { title: t("live.card"), icon: "wave", actions: standing?.way ? [begin] : undefined },
    ...account(),
    stayed ? notice("error", stayed === "program" ? t("live.stayed") : whyNoCall("broken")) : null,
    // Through ChatGPT it is the one the user has chosen there.
    standing?.way === "key" ? voiceRow(s) : null,
    row(
      t("live.silence"),
      null,
      segmented(
        TALK_SILENCE.map((n) => [String(n), fmtDuration(n * 1000)] as const),
        String(s.talkSilence),
        (v) => update((x) => (x.talkSilence = Number(v))),
        { fk: "talkSilence", label: t("live.silence") },
      ),
    ),
    takes
      ? row(
          t("live.program"),
          null,
          inlineConfirm({
            label: t("listen.forgetDo", { n: fmtNum(takes) }),
            icon: "trash",
            kind: "subtle",
            small: true,
            question: t(standing?.ours ? "live.programAsk" : "listen.forgetAsk"),
            confirmLabel: t("common.delete"),
            fk: "live:forget",
            onConfirm: () => forget(true),
          }),
        )
      : null,
  );
}
