// Entry point: boot the bridge, wire the island, start the greeting.

import "./tones.css";
import "./ui/plan.css";
import "./ui/media.css";
import "./ui/weather-icon.css";
import "./ui/talk-sign.css";
import "./style.css";
import "./ui/system.css";
import "./ui/cards/controls.css";
import "./ui/weather.css";
import "./ui/day.css";
import "./ui/shelf.css";
import "./ui/session.css";
import "./ui/finish.css";
import "./ui/picture.css";
import "./ui/made.css";
import "./ui/said.css";
import "./ui/planned.css";
import "./ui/far-mark.css";
import { Bridge, follow, IslandBridge, IS_TAURI, onEvent, type HookConnections } from "./core/bridge";
import type { LiveNews } from "./core/live";
import { Lows } from "./core/low";
import { tellScale } from "./core/page-scale";
import { DEFAULT_DENY_REASONS } from "./core/settings-model";
import { First } from "./core/first";
import { Murmur } from "./core/murmur";
import { Sound } from "./core/sound";
import { markNewsSeen } from "./core/news";
import type { WorktreeLeft } from "./core/launcher";
import { State, type Settings } from "./core/state";
import { guardWebview } from "./core/webview";
import { colon, dateFormat, getLang, isLang, onLangChange, resolveLang, setLang, setPlatform, setSystemLang, type Lang } from "./i18n/core";
import { t } from "./i18n/island";
import type { IslandAt } from "./island/carry";
import { Island } from "./island/island";
import type { Below } from "./island/way";
import { hearEnclosed } from "./island/enclosed";
import { hearMade } from "./island/made";
import { injectHook, registerHookHandlers, restoreLimits, restorePending } from "./island/hooks";
import { hearSaid } from "./island/said";
import { watchPlans } from "./island/planned";
import { restoreSessions } from "./island/standing";
import { room } from "./ui/cards/system-parts";

async function main() {
  const root = document.getElementById("root");
  if (!root) return;

  // No "Reload" from the webview's own menu or keys: a reload would drop the
  // cards on screen while Claude Code waits on them.
  if (IS_TAURI) guardWebview();

  const island = new Island(root);

  // The website's live demo is this page, built with VITE_WEB_DEMO=1 (vite.config.ts);
  // the app's own build has neither flag, so the demo code is dropped from it.
  const demoBuild = import.meta.env.DEV || import.meta.env.VITE_WEB_DEMO === "1";
  // `?lang=de` forces a language in the browser preview (README screenshots).
  const forced = demoBuild ? new URLSearchParams(location.search).get("lang") : null;
  const pickLang = (): Lang => (isLang(forced) ? forced : resolveLang(State.settings.language));

  // Told once, as soon as the page has asked how things stand, which is what it does next: it has to be listening by then.
  await onEvent<Below>("island-way", (way) => island.lies(way));

  const boot = await Bridge.boot();
  if (boot) {
    State.settings = { ...State.settings, ...boot.settings };
    State.version = boot.version;
    First.start(boot.firstStart, boot.settings.onboarded);
    if (!boot.settings.onboarded) {
      // Whoever meets Nobi for the first time has no news to be told.
      markNewsSeen();
      // They have met before, and left the setup alone: the mascot doesn't wait for it any more.
      if (!First.due) void Bridge.welcoming(false);
    }
    setSystemLang(boot.systemLang);
    setPlatform(boot.platform, boot.wayland);
    // Where the click guard cannot vouch for a hold (Linux), HIGH and
    // CRITICAL requests are not allowed from the island. An older Rust
    // that does not say goes by the platform.
    State.holdApprovals = boot.holdApprovals ?? boot.platform !== "linux";
    State.hooks = boot.hooks ?? null;
    State.hooksOld = boot.hooksOld;
    State.voiceGone = !!boot.voiceGone;
    if (boot.seat) island.sits(boot.seat);
    // A page that loads anew is on watch, whatever the one before it was.
    void Bridge.islandPaused(State.paused);
  }
  onLangChange(() => island.relocalize());
  await setLang(pickLang());
  // Without Rust (the browser preview, the website's demo) the deny reasons are
  // the built-in ones, in the page's language as Rust would pick them.
  if (!boot) State.settings.denyReasons = [...DEFAULT_DENY_REASONS[getLang() === "tr" ? "tr" : "en"]];
  // The system's text size enlarges the page: the window has to grow with it.
  tellScale();
  // Quiet hours or a full-screen app may already be on: ask before the greeting's hoot.
  await island.refreshQuiet();
  island.applySettings();

  await onEvent<{ x: number; y: number }>("cursor", ({ x, y }) => island.onCursor(x, y));
  await onEvent<null>("strip-called", () => island.called());
  await onEvent<IslandAt>("island-at", (at) => island.placed(at));
  await onEvent<"open" | "fold" | "away">("island-do", (what) => island.does(what));
  await onEvent<boolean>("menu-open", (open) => island.menu(open));
  if (boot?.platform === "linux") document.documentElement.addEventListener("mouseleave", () => island.onLeave());

  await onEvent("alive", () => void IslandBridge.alive());

  if (boot?.accident) {
    const time = dateFormat({ hour: "2-digit", minute: "2-digit" }, getLang()).format(boot.accident);
    window.setTimeout(() => island.says(t("fl.accident", { time }), "warn", 12_000), 1_500);
  }
  await onEvent<null>("settings-not-kept", () => island.says(t("fl.notKept"), "error"));
  // Said once the greeting is over: the shortcut the user knows does something else now, or nothing.
  const letters = boot?.hotkeyLetters ?? [];
  if (letters.length) {
    const [was, now, letter] = letters[0];
    const text =
      letters.length > 1 ? t("fl.hotkeysLetters", { list: letters.map(([was]) => was).join(", ") })
      : now ? t("fl.hotkeyMoved", { was, now, letter })
      : t("fl.hotkeyLetter", { was, letter });
    window.setTimeout(() => island.says(text, letters.every(([, now]) => now) ? "info" : "warn", 12_000), 9_000);
  }

  await onEvent<string>("tray", (what) => {
    switch (what) {
      case "open":
        if (State.paused) island.togglePause();
        island.setView(State.defaultView());
        break;
      case "recap":
        void island.showRecap(true);
        break;
      case "stop":
        island.stop(null);
        break;
      case "pause":
        island.togglePause();
        if (State.paused && !State.approvals.length) island.fsm.forceHidden();
        else if (!State.paused) island.reveal();
        break;
    }
  });

  // A letter of the mascot's leads to the session it is from.
  await onEvent<string>("session-show", (id) => {
    if (State.paused) island.togglePause();
    if (State.session(id)) island.showSession(id);
    else island.setView(State.defaultView());
  });

  // A file is held over Nobi, or has come: the bubble has it now (given.rs).
  await onEvent<boolean>("file-near", (near) => island.reach(near));
  await onEvent<null>("file-taken", () => island.collapse());

  // A worktree that was to go once nobody works in it has gone, or stays after all.
  await onEvent<WorktreeLeft>("worktree-left", (tree) => {
    const { name, gone, branch, commits } = tree;
    if (!gone) island.says(t("fl.treeStays", { name }), "warn");
    else island.says(branch ? name + colon() + t("wt.branchStays", { branch, n: commits }) : t("fl.treeGone", { name }), "ok");
  });

  await onEvent<null>("screen-changed", () => void Bridge.reposition());

  // The settings window is in use: fold away so its title bar is reachable.
  await onEvent<null>("settings-focused", () => island.settingsFocused());

  // The settings window writes preferences; apply them here without a restart.
  await onEvent<Settings>("settings-changed", (s) => {
    const wasDnd = State.settings.dnd;
    State.settings = { ...State.settings, ...s };
    void setLang(pickLang());
    island.applySettings();
    if (wasDnd !== s.dnd) island.says(s.dnd ? t("fl.dndOn") : t("fl.dndOff"), "info");
    // Quiet hours may have been switched on or moved.
    void island.refreshQuiet();
  });

  // A connection changed (Settings connected or removed an agent's hooks).
  await onEvent<HookConnections>("hooks-changed", (hooks) => {
    State.hooks = hooks;
    // Renewed, or taken out: a session's page asks anew what is in the way of a message.
    State.hooksOld = false;
    for (const s of State.sessions) s.shut = null;
    State.notify();
  });

  // Whether any agent can reach Nobi at all.
  await follow("out-of-reach", Bridge.outOfReach, (now) => {
    const was = State.outOfReach;
    State.outOfReach = now;
    if (now && !was) island.says(`${now.says} ${now.why}`, "error", 12_000);
    State.notify();
  });
  // Which shortcuts Nobi has: a card names no other.
  await follow("hotkeys-changed", Bridge.hotkeysStatus, (now) => {
    State.hotkeys = now;
    State.notify();
  });

  // Claude Code has loaded Nobi's mod in this session: what is written to it goes straight in.
  await onEvent<string>("session-listens", (id) => {
    const s = State.session(id);
    if (!s?.shut) return;
    s.shut = null;
    State.notify();
  });

  // Claude Code had taken a message in, and threw it out after all.
  await onEvent<{ session: string; text: string }>("session-lost", ({ session, text }) => island.lost(session, text));

  // What lies in the box on a session's page, and the picture of the screen that was asked for there.
  await hearEnclosed((news) => void island.looked(news));
  await hearMade();
  // The picture on the mascot's line is for one of them.
  await onEvent<{ session: string; id: string; line: string }>("session-given", (given) => void island.given(given));

  // Global shortcuts (registered in Rust).
  await onEvent<string>("hotkey", (action) => island.onHotkey(action));

  // An agent is about to run out of battery, or out of room (machine.rs): said once.
  await Lows.load(() => island.says(Lows.says(room, false), "warn", 12_000));

  // Somebody talks with the mascot out loud: its microphone is open (live.rs).
  await onEvent<LiveNews>("live", (news) => island.talks(news));
  // The sounds to concentrate by: quieter under news, and over when the music was to stop by itself.
  Sound.onNews = (seconds) => Murmur.under(seconds);
  await onEvent("media-lulled", () => Murmur.rest());
  await onEvent<[number, number]>("live-loud", (loud) => island.talkLoud(loud));

  // The plan limits Claude Code last reported, until it reports again: a restart
  // of Nobi does not blank them for the hours they still hold.
  if (IS_TAURI) restoreLimits();
  registerHookHandlers(island);
  // What was planned looks for its sessions among them.
  if (IS_TAURI) void restoreSessions().finally(watchPlans);
  // What scripts and agents say and ask (`nobi notify`, `nobi ask`).
  await hearSaid(island);

  // Hooks that were installed but have disappeared: say so once the greeting is done.
  if (boot?.hooksLost) window.setTimeout(() => island.says(t("fl.hooksLost"), "warn"), 4500);
  if (boot?.hooksUnreadable) window.setTimeout(() => island.says(t("fl.hooksUnreadable"), "warn"), 4500);

  const demo = demoBuild && !IS_TAURI
    ? new URLSearchParams(location.search).get("demo") ?? (import.meta.env.VITE_WEB_DEMO === "1" ? "overview" : null)
    : null;
  if (demo) {
    const { runDemo } = await import("./demo");
    await runDemo(island, demo);
  } else {
    // Requests still waiting when the island (re)loaded come back first, without
    // the greeting: Claude Code is waiting on them. So does a card whose
    // hook event came in while the island booted, and a script's question: the greeting would fold it away.
    const restored = IS_TAURI ? await restorePending(island) : 0;
    if (!restored && !State.approvals.length && !State.waitingAsk) island.launch();
  }

  if (!IS_TAURI) {
    // Plain browser (`npm run dev`): audio needs a gesture, and there is no Rust
    // to feed events — `nobi.inject({...})` in the console fakes a hook event.
    document.addEventListener("click", () => Sound.resume(), { once: true });
    (window as unknown as { nobi: unknown }).nobi = {
      State,
      island,
      inject: (p: Parameters<typeof injectHook>[1]) => injectHook(island, p),
    };
  }
}

void main();
