// Hakkında: version, privacy, files, the setup wizard, settings backup / restore /
// reset, licence.

import { h } from "../../ui/dom";
import { accelText } from "../../ui/keys";
import { NO_UPDATE, type Looser, type Replaced, type UpdateCheck, type UpdateState } from "../../core/bridge";
import { compareVersions } from "../../core/version";
import { api, errCode, errText } from "../api";
import { fmtPercent, getPlatform } from "../../i18n/core";
import { t, tn, type MsgKey } from "../i18n";
import { appIcon, icon, type IconName } from "../icons";
import { announce, app, refreshBadges, rerender, rerenderSoon, type Tab } from "../nav";
import { revealed } from "../revealed";
import { flush, replaceAll, settings, update as change } from "../store";
import { button, card, inlineConfirm, modal, notice, row, toggle } from "../ui";
import { openWizard } from "../wizard";

/**
 * Ours are re-translated on render, and so are Rust's coded errors (a file that
 * isn't Nobi's settings, say); Rust's own wording is shown as it came. With
 * both a key and an error, the key's sentence carries the error's text as {why}.
 */
let message: { kind: "ok" | "error" | "info" | "warn"; key?: MsgKey; path?: string; err?: unknown; back?: boolean } | null = null;

/**
 * A reset or an import whose save failed is still in effect: Rust applies the
 * settings (and tells every window) before it writes them. Only a save error
 * means that; anything else (not a Nobi file, unreadable JSON) changed nothing.
 */
/**
 * The licences of the packages Nobi is built from (public/THIRD-PARTY-NOTICES.txt,
 * written by scripts/third-party-notices.mjs and shipped in the app): read once,
 * the first time they are shown, and shown as text.
 */
const notices: { open: boolean; text: string | null; failed: boolean } = { open: false, text: null, failed: false };

async function toggleNotices(): Promise<void> {
  notices.open = !notices.open;
  if (notices.open && notices.text === null) {
    try {
      const res = await fetch("/THIRD-PARTY-NOTICES.txt");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      notices.text = await res.text();
      notices.failed = false;
    } catch {
      notices.failed = true;
    }
  }
  rerender("hakkinda");
}

function noticesView(): HTMLElement | null {
  if (!notices.open) return null;
  if (notices.failed || notices.text === null) return notice("error", t("about.noticesFailed"));
  return h("pre", { class: "notices", tabindex: 0, "aria-label": t("about.notices"), text: notices.text });
}

/**
 * The last answer of the update check (nothing is asked until the button is
 * clicked, or the daily look is on), and where an install stands (`update.rs`).
 */
const update: { busy: boolean; found: UpdateCheck | null; state: UpdateState } = { busy: false, found: null, state: NO_UPDATE };

async function checkForUpdate(): Promise<void> {
  if (update.busy) return;
  update.busy = true;
  rerender("hakkinda");
  let found: UpdateCheck | null = null;
  try {
    found = await api.updateCheck();
  } catch {
    found = null;
  }
  update.found = found ?? { status: "unreachable", latest: null };
  update.busy = false;
  rerender("hakkinda");
  const said = updateText();
  if (said && update.found.status !== "unreachable") announce(said);
}

/** Follows the install as Rust tells it, from this window's first moments on. */
export async function followUpdate(): Promise<void> {
  await api.onEvent<UpdateState>("update-state", (s) => {
    const before = update.state;
    update.state = s;
    rerender("hakkinda");
    if (s.newer !== before.newer) rerenderSoon("genel");
    // Said aloud when it moves on, not with every percent.
    if (s.step !== before.step || s.failed !== before.failed) {
      const said = updateText();
      if (said) announce(said);
    }
  });
  update.state = (await api.updateState()) ?? NO_UPDATE;
  if (update.state.newer || update.state.failed) {
    rerender("hakkinda");
    rerenderSoon("genel");
  }
}

/** The version one click installs or the releases page offers, if there is one. */
export function updateOffered(): string | null {
  return update.state.newer ?? (update.found?.status === "newer" ? update.found.latest : null);
}

const FAILED: Record<NonNullable<UpdateState["failed"]>, MsgKey> = {
  unreachable: "about.updateFailed.unreachable",
  missing: "about.updateFailed.missing",
  signature: "about.updateFailed.signature",
  install: "about.updateFailed.install",
};

function updateText(): string | null {
  const s = update.state;
  const current = app.version ?? "";
  const v = updateOffered() ?? "";
  if (s.step === "download") return t("about.updateDownload", { v });
  if (s.step === "waiting") return t("about.updateWaiting", { v });
  if (s.step === "install") return t("about.updateInstalling", { v });
  if (s.failed) return t(FAILED[s.failed], { v });
  if (v) return t("about.updateNewer", { latest: v, current });
  const found = update.found;
  if (!found) return null;
  if (found.status === "unreachable") return t("about.updateUnreachable");
  const latest = found.latest ?? "";
  return compareVersions(current, latest) > 0 ? t("about.updateAhead", { latest, current }) : t("about.updateCurrent", { current });
}

function updateView(): HTMLElement | null {
  const said = updateText();
  if (!said) return null;
  const s = update.state;
  if (s.step !== "idle") {
    const percent = s.step === "download" ? s.percent : 100;
    return h(
      "div",
      { class: "update-run" },
      h("span", { class: "update-say" }, h("span", { text: said }), percent == null || s.step !== "download" ? null : h("b", { text: fmtPercent(percent) })),
      h(
        "div",
        { class: `update-bar${percent == null ? " unknown" : ""}`, role: "progressbar", "aria-label": said, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": percent ?? undefined },
        h("span", { style: `width:${percent ?? 30}%` }),
      ),
    );
  }
  const bad = !!s.failed || (!updateOffered() && update.found?.status === "unreachable");
  return notice(bad ? "error" : updateOffered() ? "info" : "ok", h("span", { text: said }));
}

function updateCard(): HTMLElement {
  const s = update.state;
  const v = updateOffered();
  const running = s.step !== "idle";
  const here = !!v && s.here && !running;
  const page = !running && (!!v || update.found?.status === "unreachable");
  return card(
    { title: t("about.update"), icon: "download", desc: t("about.updateDesc") },
    updateView(),
    h(
      "div",
      { class: "btn-row" },
      here
        ? button(t(s.failed ? "about.updateRetry" : "about.updateNow"), {
            kind: "primary",
            icon: "download",
            fk: "about:install",
            onClick: () => void api.updateInstall(v),
          })
        : null,
      button(update.busy ? t("about.updateChecking") : t("about.updateCheck"), {
        kind: "ghost",
        icon: "reset",
        fk: "about:update",
        busy: update.busy,
        disabled: running,
        onClick: () => void checkForUpdate(),
      }),
      page
        ? button(t(here ? "about.updateNotes" : "about.updateOpen"), { kind: v && !here ? "primary" : "ghost", icon: "external", onClick: () => void api.updateOpen() })
        : null,
    ),
    here ? h("p", { class: "row-hint update-how", text: t("about.updateHow") }) : null,
    v && !s.here && !running && getPlatform() === "windows" ? h("p", { class: "row-hint update-how", text: t("about.updateStore") }) : null,
    row(
      t("about.updateNotify"),
      t("about.updateNotifyHint"),
      toggle(
        settings().updateNotify,
        (on) => {
          change((x) => (x.updateNotify = on));
          if (on && !update.found) void checkForUpdate();
        },
        { label: t("about.updateNotify"), fk: "updateNotify" },
      ),
      "update-notify",
    ),
  );
}

function appliedButUnsaved(err: unknown): boolean {
  const code = errCode(err)?.code;
  return code === "save_failed" || code === "settings_unreadable";
}

function promise(ic: IconName, title: string, text: string): HTMLElement {
  return h(
    "div",
    { class: "promise" },
    h("span", { class: "promise-ic" }, icon(ic, 18)),
    h("div", {}, h("strong", { text: title }), h("span", { text })),
  );
}

/** Everything that can go online: what for, where to, and whether it is on now. */
function connections(): HTMLElement {
  const s = settings();
  /** `on`: null for what goes out only when it is asked to. */
  const row = (ic: IconName, name: MsgKey, where: MsgKey, what: MsgKey, on: boolean | null) =>
    h(
      "li",
      { class: `net-row${on ? " on" : ""}` },
      icon(ic, 18),
      h("span", { class: "net-name" }, t(name), h("code", { text: t(where) })),
      h("span", { class: "net-state", text: t(on === null ? "about.net.asked" : on ? "about.net.on" : "about.net.off") }),
      h("span", { class: "net-what", text: t(what) }),
    );
  return h(
    "ul",
    { class: "net-list" },
    row("prompts", "about.net.ask", "about.net.ask.where", "about.net.ask.what", null),
    row("download", "about.net.update", "about.net.update.where", "about.net.update.what", s.updateNotify || null),
    row("mic", "about.net.listen", "about.net.listen.where", "about.net.listen.what", null),
    row("globe", "about.net.weather", "about.net.weather.where", "about.net.weather.what", !!s.islandWeatherCity),
    row("globe", "about.net.rates", "about.net.rates.where", "about.net.rates.what", null),
    row("guvenlik", "about.net.package", "about.net.package.where", "about.net.package.what", s.packageCheck),
    row("bildirimler", "about.net.phone", "about.net.phone.where", "about.net.phone.what", s.phoneApprovals),
  );
}

function messageText(m: NonNullable<typeof message>): string {
  const why = m.err === undefined ? "" : errText(m.err);
  return m.key ? t(m.key, { path: m.path ?? "", why }) : why;
}

function messageView(): HTMLElement | null {
  if (!message) return null;
  return notice(
    message.kind,
    h("span", { class: "verbatim", text: messageText(message) }),
    message.back
      ? h(
          "div",
          { class: "notice-actions" },
          button(t("about.back"), {
            small: true,
            icon: "undo",
            fk: "about:back",
            onClick: () => void others("about.backDone", "about.importUnsaved", "about.importFailed", api.settingsBack),
          }),
        )
      : null,
  );
}

/** Puts other settings in force with `bring`, and says what came of it and where the old ones are. */
async function others(done: MsgKey, unsaved: MsgKey, failed: MsgKey, bring: () => Promise<Replaced>) {
  try {
    const { settings: next, copy } = await bring();
    replaceAll(next);
    refreshBadges();
    message = { kind: "ok", key: done, path: copy ?? "", back: !!copy };
  } catch (err) {
    // In effect but not saved: Rust applies first, and the settings-changed it sent has
    // already put them on screen. Anything else changed nothing.
    message = appliedButUnsaved(err) ? { kind: "warn", key: unsaved, err } : { kind: "error", key: failed, err };
  }
  showMessage();
}

async function importSettings() {
  const take = (bring: () => Promise<Replaced>) => others("about.imported", "about.importUnsaved", "about.importFailed", bring);
  await flush();
  let read: Awaited<ReturnType<typeof api.settingsImport>>;
  try {
    read = await api.settingsImport();
  } catch (err) {
    return take(() => Promise.reject(err));
  }
  if (!read) {
    message = { kind: "info", key: "about.importCancelled" };
    return showMessage();
  }
  if ("done" in read) {
    const { done } = read;
    return take(async () => done);
  }
  const { looser } = read.asks;
  const go = (all: boolean) => {
    m.close();
    void take(() => api.settingsImportGo(all));
  };
  const m = modal({
    title: t("about.looserTitle"),
    subtitle: t("about.looserText"),
    body: [h("ul", { class: "looser" }, ...looser.map(looserLine))],
    foot: [
      button(t("common.cancel"), { kind: "subtle", onClick: () => m.close(), fk: "looser:cancel" }),
      h("span", { class: "spacer" }),
      button(t("about.looserAll"), { kind: "ghost", onClick: () => go(true), fk: "looser:all" }),
      button(t("about.looserWithout"), { kind: "primary", icon: "guvenlik", onClick: () => go(false), fk: "looser:without" }),
    ],
  });
}

/** One thing the file guards less, in the words of the page it stands on. */
function looserLine({ what, names }: Looser): HTMLElement {
  const words: Record<Looser["what"], string> = {
    brake: t("about.looser.brake"),
    bypass: t("about.looser.bypass"),
    guard: t("about.looser.guard"),
    hold: t("about.looser.hold"),
    ceiling: t("about.looser.ceiling", { level: names[0] === "medium" ? t("lvl.medium") : t("lvl.low") }),
    categories: tn(names.length, "about.looser.catOne", "about.looser.catOther"),
    rules: tn(names.length, "about.looser.ruleOne", "about.looser.ruleOther"),
    lost: tn(names.length, "about.looser.lostOne", "about.looser.lostOther"),
    trusted: tn(names.length, "about.looser.trustOne", "about.looser.trustOther"),
    strict: tn(names.length, "about.looser.strictOne", "about.looser.strictOther"),
    undo: names[0] === "0" ? t("about.looser.undoOff") : tn(Number(names[0]), "about.looser.undoOne", "about.looser.undoOther"),
    allowKey: t("about.looser.allowKey", { keys: accelText(names[0] ?? "") }),
    packages: t("about.looser.packages"),
    phone: t("about.looser.phone"),
    events: t("about.looser.events"),
    history: t("about.looser.history"),
  };
  const listed = ["categories", "rules", "lost", "trusted", "strict", "events"].includes(what);
  return h(
    "li",
    {},
    h("strong", { text: words[what] }),
    listed ? revealed(h("span", { class: "muted looser-names" }), names.slice(0, 8).join(", ") + (names.length > 8 ? " …" : "")) : null,
  );
}

/** Redraws the tab with `message`, said aloud unless it is an error (an alert already). */
function showMessage() {
  rerender("hakkinda");
  if (message && message.kind !== "error") announce(messageText(message));
}

function render(): HTMLElement {
  return h(
    "div",
    { class: "tab-body" },
    h(
      "section",
      { class: "hero" },
      appIcon(72),
      h(
        "div",
        { class: "hero-text" },
        h(
          "h2",
          { class: "hero-title" },
          "Nobi",
          app.version ? h("span", { class: "version", text: `v${app.version}` }) : null,
        ),
        h("p", { text: t("about.tagline") }),
      ),
    ),
    updateCard(),
    card(
      { title: t("about.privacy"), icon: "lock" },
      h(
        "div",
        { class: "promise-grid" },
        promise("eye", t("about.noTelemetry"), t("about.noTelemetryText")),
        promise("key", t("about.noSecrets"), t("about.noSecretsText")),
      ),
      h("p", { class: "net-intro" }, h("strong", { text: t("about.noNet") }), ` ${t("about.noNetText")}`),
      connections(),
    ),
    card(
      { title: t("about.setup"), icon: "sparkle", desc: t("about.setupDesc") },
      h(
        "div",
        { class: "btn-row" },
        button(t("about.reopenWizard"), {
          kind: "ghost",
          icon: "sparkle",
          fk: "wizard:open",
          onClick: () => openWizard(),
        }),
      ),
    ),
    card(
      { title: t("about.help"), icon: "question", desc: t("about.helpDesc") },
      h(
        "div",
        { class: "btn-row" },
        ...(
          [
            ["about.help.guide", "file", () => api.openLocation("guide")],
            ["about.help.news", "sparkle", () => api.updateOpen()],
            ["about.help.issue", "edit", () => api.openLocation("issues")],
            ["about.help.site", "globe", () => api.openLocation("site")],
            ["about.help.source", "claude", () => api.openLocation("source")],
            ["about.help.remove", "trash", () => api.openLocation("remove")],
          ] as const
        ).map(([label, ic, open]) => button(t(label), { kind: "ghost", icon: ic, fk: label, onClick: () => void open() })),
      ),
    ),
    card(
      { title: t("about.files"), icon: "folder", desc: t("about.filesDesc") },
      h(
        "div",
        { class: "btn-row" },
        button(t("about.log"), { kind: "ghost", icon: "file", onClick: () => void api.openLocation("log") }),
        button(t("about.data"), { kind: "ghost", icon: "folder", onClick: () => void api.openLocation("data") }),
        button(t("about.settingsFile"), {
          kind: "ghost",
          icon: "genel",
          onClick: () => void api.openLocation("settings"),
        }),
      ),
    ),
    card(
      { title: t("about.backup"), icon: "copy", desc: t("about.backupDesc") },
      h(
        "div",
        { class: "btn-row" },
        button(t("about.export"), {
          kind: "ghost",
          fk: "about:export",
          icon: "download",
          onClick: async () => {
            try {
              await flush();
              const path = await api.settingsExport();
              message = path
                ? { kind: "ok", key: "common.savedPath", path }
                : { kind: "info", key: "about.exportCancelled" };
            } catch (err) {
              message = { kind: "error", key: "about.exportFailed", err };
            }
            showMessage();
          },
        }),
        button(t("about.import"), {
          kind: "ghost",
          fk: "about:import",
          icon: "upload",
          onClick: () => void importSettings(),
        }),
        h("span", { class: "spacer" }),
        inlineConfirm({
          label: t("about.reset"),
          icon: "reset",
          question: t("about.resetQ"),
          confirmLabel: t("about.resetYes"),
          fk: "about:reset",
          onConfirm: async () => {
            await flush();
            await others("about.resetDone", "about.resetUnsaved", "about.resetFailed", api.settingsReset);
          },
        }),
      ),
      messageView(),
    ),
    card(
      { title: t("about.license"), icon: "file" },
      h("p", { class: "prose", text: t("about.lic1") }),
      h("p", { class: "prose", text: t("about.lic2") }),
      h("p", { class: "prose", text: t("about.noticesDesc") }),
      button(notices.open ? t("about.noticesHide") : t("about.notices"), {
        icon: "file",
        small: true,
        fk: "about:notices",
        onClick: () => void toggleNotices(),
      }),
      noticesView(),
      h("p", { class: "fine", text: t("about.heuristic") }),
    ),
  );
}

export const hakkindaTab: Tab = {
  id: "hakkinda",
  title: () => t("about.title"),
  subtitle: () => t("about.subtitle"),
  icon: "hakkinda",
  render,
  onAway: () => {
    const had = !!message;
    message = null;
    return had;
  },
};
