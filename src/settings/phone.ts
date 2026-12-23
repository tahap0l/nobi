// Güvenlik › Telefondan onay: connecting a phone through a Telegram bot of the
// user's own (src-tauri/src/phone.rs). The bot's token goes straight to Rust,
// which keeps it in the system's credential store; this page never gets it back.

import type { PhoneStatus } from "../core/bridge";
import { h } from "../ui/dom";
import { api, errText } from "./api";
import { t, type MsgKey } from "./i18n";
import { rerender, rerenderSoon } from "./nav";
import { same, settings, update } from "./store";
import { button, card, inlineConfirm, notice, pill, row, select, stateNotice, textInput, toast, toggle } from "./ui";

/** Null until Rust has said how things stand. */
let status: PhoneStatus | null = null;
/** What the last try at connecting said. */
let problem: string | null = null;
/** The token as typed, for as long as it is not taken: a slip can be corrected. */
let typed = "";

const TROUBLES: Record<string, MsgKey> = {
  shape: "phone.errShape",
  token: "phone.errToken",
  busy: "phone.errBusy",
  blocked: "phone.errBlocked",
  offline: "phone.errOffline",
  refused: "phone.errRefused",
  codes: "phone.errCodes",
  store: "phone.errStore",
};

function troubleText(code: string): string {
  const key = TROUBLES[code];
  return key ? t(key) : code;
}

export async function loadPhone(): Promise<void> {
  const was = status;
  try {
    status = await api.phoneStatus();
  } catch {
    status = { bot: null, name: null, pairing: null, trouble: null };
  }
  if (!same(was, status)) rerenderSoon("guvenlik");
}

/** Runs one of the phone's commands and shows what came of it. */
async function run(command: () => Promise<PhoneStatus>, said?: MsgKey) {
  problem = null;
  try {
    status = await command();
    if (said) toast(t(said));
  } catch (err) {
    problem = troubleText(errText(err));
  }
  rerender("guvenlik");
}

function connectView(): HTMLElement[] {
  const token = textInput({
    value: typed,
    type: "password",
    mono: true,
    placeholder: "123456789:AAE…",
    label: t("phone.token"),
    fk: "phone-token",
    onEnter: () => connect.click(),
  });
  token.autocomplete = "new-password";
  const connect = button(t("phone.connect"), {
    kind: "primary",
    fk: "phone-connect",
    onClick: () => {
      if (!token.value.trim()) {
        token.focus();
        return;
      }
      connect.disabled = true;
      typed = token.value;
      void run(async () => {
        const next = await api.phoneConnect(typed);
        typed = "";
        return next;
      });
    },
  });
  return [
    h(
      "ol",
      { class: "phone-steps" },
      h("li", { text: t("phone.step1") }),
      h("li", { text: t("phone.step2") }),
      h("li", { text: t("phone.step3") }),
    ),
    h("div", { class: "prompt-key-controls" }, token, connect),
  ];
}

function pairingView(p: NonNullable<PhoneStatus["pairing"]>): HTMLElement[] {
  // The digits in two groups, as people read them out; the bot takes both.
  const code = `${p.code.slice(0, 3)} ${p.code.slice(3)}`;
  return [
    h(
      "div",
      { class: "phone-pairing", role: "status" },
      h("div", { text: t("phone.sendCode", { bot: `@${p.bot}` }) }),
      h("div", { class: "phone-code mono", text: code }),
      h("div", { class: "row-hint", text: t("phone.codeHint", { link: `t.me/${p.bot}` }) }),
    ),
    h(
      "div",
      { class: "btn-row" },
      button(t("phone.cancel"), { kind: "ghost", fk: "phone-cancel", onClick: () => void run(() => api.phoneCancel()) }),
    ),
  ];
}

function connectedView(bot: string, name: string | null): HTMLElement[] {
  const s = settings();
  const after = [5, 10, 20, 30, 45, 60];
  if (!after.includes(s.phoneAfterSecs)) after.push(s.phoneAfterSecs);
  return [
    h("div", { class: "phone-who" }, pill("ok", t("phone.connected")), `@${bot}${name ? ` → ${name}` : ""}`),
    row(
      t("phone.on"),
      t("phone.onHint"),
      toggle(s.phoneApprovals, (v) => update((x) => (x.phoneApprovals = v)), { label: t("phone.on"), fk: "phoneApprovals" }),
    ),
    row(
      t("phone.after"),
      t("phone.afterHint"),
      select(
        after.sort((a, b) => a - b).map((n) => [String(n), t("phone.afterN", { n })] as const),
        String(s.phoneAfterSecs),
        (v) => update((x) => (x.phoneAfterSecs = Number(v))),
        { label: t("phone.after"), fk: "phoneAfterSecs" },
      ),
    ),
    h(
      "div",
      { class: "btn-row" },
      button(t("phone.test"), {
        kind: "ghost",
        fk: "phone-test",
        onClick: () =>
          void run(async () => {
            await api.phoneTest();
            return api.phoneStatus();
          }, "phone.testSent"),
      }),
      inlineConfirm({
        label: t("phone.remove"),
        kind: "subtle",
        icon: "trash",
        fk: "phone-remove",
        question: t("phone.removeQ"),
        confirmLabel: t("phone.removeYes"),
        onConfirm: () => void run(() => api.phoneDisconnect(), "phone.removed"),
      }),
    ),
  ];
}

export function phoneCard(): HTMLElement {
  const view = !status
    ? [notice("info", t("common.loading"))]
    : status.pairing
      ? pairingView(status.pairing)
      : status.bot
        ? connectedView(status.bot, status.name)
        : connectView();
  // What just went wrong is read out; how things stand is a note.
  const wrong = problem
    ? notice("error", problem)
    : status?.trouble
      ? stateNotice("warn", troubleText(status.trouble))
      : null;
  return card(
    { title: t("phone.title"), icon: "bildirimler", desc: t("phone.desc"), cls: "card-phone" },
    ...view,
    wrong,
    notice("info", t("phone.sends")),
    notice("info", t("phone.limits")),
  );
}
