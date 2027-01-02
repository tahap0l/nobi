// Ajanlar › Makineler: the user's other machines, by the names in their ~/.ssh/config, and the containers of this computer
// (src-tauri/src/far.rs). Each has a line: its name, which agents are connected there, how the line to it stands, and the one
// thing to do about it, if there is one. Opened, it says which agents are there, and each is connected as one of this computer
// is: what would be written is shown first, and nothing goes there without that press (review.ts).

import type { Far } from "../core/far";
import { farIcon } from "../ui/far-mark";
import { h } from "../ui/dom";
import { agentMark, type AgentFace } from "./agent-card";
import { api, errText, type FarAgent, type FarLooked, type FarPreview, type FarRow } from "./api";
import { t, type MsgKey } from "./i18n";
import type { IconName } from "./icons";
import { rerender, rerenderSoon } from "./nav";
import { reviewDialog } from "./review";
import { button, card, fmtBytes, iconButton, modal, notice, pill, textInput, toast, toggle } from "./ui";

/** An agent's mark and name, as the page has them for one of this computer. */
type FaceOf = (id: FarAgent["id"]) => Pick<AgentFace, "id" | "mark" | "title">;

interface Machine {
  row: FarRow;
  /** What the last look there came to. */
  looked: FarLooked | null;
  looking: boolean;
  busy: boolean;
  message: { ok: boolean; text: () => string } | null;
  /** Nobody can take out there what is Nobi's: it goes off the list all the same, if the user says so. */
  asks: boolean;
}

const blank = (row: FarRow): Machine => ({ row, looked: null, looking: false, busy: false, message: null, asks: false });

/** As the list has them; null before it was read. */
let machines: Machine[] | null = null;
/** Those whose agents are in view. */
const opened = new Set<string>();
/** Those a terminal was opened for: once its user is back they are looked at again. */
const answered = new Set<string>();

const keyOf = ({ kind, name }: Far) => `${kind}:${name}`;
const draw = () => rerender("ajanlar");

// ── How one stands ────────────────────────────────────────────────────────────

type Tone = Parameters<typeof pill>[0];

const TONES: Record<FarRow["stands"], [Tone, MsgKey]> = {
  off: ["muted", "agents.statusMissing"],
  calling: ["muted", "far.s.calling"],
  on: ["ok", "agents.statusOwned"],
  taken: ["warn", "far.s.taken"],
  busy: ["warn", "far.s.busy"],
  away: ["warn", "far.s.away"],
  unknown: ["bad", "far.s.unknown"],
  changed: ["bad", "far.s.changed"],
  refused: ["bad", "far.s.refused"],
  silent: ["warn", "far.s.silent"],
  settings: ["bad", "far.s.settings"],
  noRelay: ["bad", "far.s.noRelay"],
  oldRelay: ["warn", "far.s.oldRelay"],
  stopped: ["muted", "far.s.stopped"],
  noEngine: ["warn", "far.s.noEngine"],
  noSsh: ["bad", "far.s.noSsh"],
  notLinux: ["bad", "far.s.notLinux"],
};

const isLost = (stands: FarRow["stands"]): boolean => TONES[stands][0] !== "ok" && TONES[stands][0] !== "muted";

/** What ssh asks or says there, a terminal shows. */
const IN_A_TERMINAL: readonly string[] = ["unknown", "changed", "refused", "silent"];

/** In a word or two. `line`: what the line says; where nobody is connected yet, what the last look said. */
export function standsOf(row: FarRow, looked: FarLooked | null): FarRow["stands"] | "own" | "switchedOff" {
  if (!row.on) return "switchedOff";
  if (row.agents.length && row.stands !== "off") return row.stands === "on" && row.old ? "oldRelay" : row.stands;
  if (looked?.own) return "own";
  if (looked?.why) return looked.why;
  return looked && !looked.can ? "noRelay" : "off";
}

function standsPill({ row, looked, looking }: Machine): HTMLElement {
  if (looking) return pill("muted", t("far.s.looking"));
  const how = standsOf(row, looked);
  if (how === "switchedOff") return pill("muted", t("far.s.off"));
  if (how === "own") return pill("muted", t("far.s.own"));
  const [tone, words] = TONES[how];
  const sign: Partial<Record<Tone, IconName>> = { ok: "check", warn: "warn", bad: "warn" };
  return pill(tone, t(words), sign[tone]);
}

// ── What is done ──────────────────────────────────────────────────────────────

/** Reads the list again. `looks`: somebody does, so whoever was out of reach is called again. */
async function read(looks: boolean): Promise<void> {
  const rows = (await api.farList(looks)) ?? [];
  const was = JSON.stringify(machines?.map(({ row }) => row));
  machines = rows.map((row) => {
    const had = machines?.find((m) => keyOf(m.row) === keyOf(row));
    if (!had) return blank(row);
    // What went well is no news once the line is lost.
    if (had.message?.ok && isLost(row.stands)) had.message = null;
    return Object.assign(had, { row });
  }).concat((machines ?? []).filter((m) => m.looking && !rows.some((row) => keyOf(row) === keyOf(m.row))));
  if (JSON.stringify(rows) !== was) rerenderSoon("ajanlar");
}

const sorry = (err: unknown): Machine["message"] => ({ ok: false, text: () => errText(err) });

async function look(m: Machine): Promise<void> {
  if (m.looking) return;
  [m.looking, m.message, m.asks] = [true, null, false];
  draw();
  try {
    m.looked = await api.farLook(m.row);
  } catch (err) {
    m.message = sorry(err);
  }
  m.looking = false;
  await read(false);
  draw();
}

/** What takes a moment, and may not work. True: it did. */
async function at(m: Machine, work: () => Promise<unknown>): Promise<boolean> {
  [m.busy, m.message, m.asks] = [true, null, false];
  draw();
  try {
    await work();
    return true;
  } catch (err) {
    m.message = sorry(err);
    return false;
  } finally {
    m.busy = false;
    await read(false);
    draw();
  }
}

/** On its own machine, as scp writes it. */
const placed = (m: Machine, paths: string) => paths.split(", ").map((path) => `${m.row.name}:${path}`).join(", ");

async function review(m: Machine, agent: FarAgent | null, install: boolean): Promise<void> {
  let shown: FarPreview | null = null;
  const made = await at(m, async () => (shown = await api.farPreview(m.row, agent?.id ?? null, install)));
  const preview = shown as FarPreview | null;
  if (!made || !preview) return;
  const renews = install && !!agent?.installed;
  reviewDialog({
    title: t(!install ? "agents.reviewRemove" : renews ? "agents.reviewUpdate" : "agents.reviewInstall"),
    noChange: t(install ? "agents.noChange" : "agents.noChangeRemove"),
    preview: {
      ...preview,
      settingsPath: placed(m, preview.settingsPath),
      backup: preview.backup && placed(m, preview.backup),
    },
    along: preview.relay && { path: placed(m, preview.relay.path), size: fmtBytes(preview.relay.bytes) },
    confirmLabel: t(!install ? "agents.confirmRemove" : renews ? "agents.confirmUpdate" : "agents.confirmInstall"),
    danger: !install,
    apply: (fingerprint) => api.farApply(m.row, fingerprint),
    onApplied: async () => {
      await read(false);
      // All of it went, and the machine with it.
      if (!agent) return draw();
      agent.installed = install;
      agent.stale = false;
      const said: MsgKey = !install ? "agents.removed" : agent.id === "codex" ? "agents.codexTrust" : "agents.written";
      m.message = { ok: true, text: () => t(said) };
      draw();
    },
    again: () => void review(m, agent, install),
  });
}

/** Takes out there what is Nobi's, and the machine off the list. Whoever can't be reached keeps what they have. */
async function drop(m: Machine): Promise<void> {
  if (m.row.there) {
    if (!m.looked || m.looked.why) await look(m);
    if (!m.looked || m.looked.why) {
      m.asks = true;
      return draw();
    }
    if (!m.looked.own) return review(m, null, false);
  }
  await at(m, () => api.farForget(m.row));
}

function inTerminal(m: Machine): void {
  answered.add(keyOf(m.row));
  void api.farTerminal(m.row);
}

// ── Picking one ───────────────────────────────────────────────────────────────

/** So many are found by looking at them. */
const AT_A_GLANCE = 8;

function pick(): void {
  const list = h("div", { class: "far-offers" }, h("span", { class: "spinner" }));
  const names = h("div", {}, list);
  const m = modal({ title: t("far.add"), body: [names], cls: "modal-far" });
  void api.farOffered().then((found) => {
    const all = found ?? [];
    const shown = (words: string) => {
      const some = all.filter((one) => `${one.name} ${one.folder ?? ""}`.toLowerCase().includes(words.trim().toLowerCase()));
      list.replaceChildren(
        ...some.map((one) =>
          h(
            "button",
            {
              type: "button", class: "menu-item", "data-fk": `far-offer:${keyOf(one)}`,
              onclick: () => {
                m.close();
                void add(one);
              },
            },
            farIcon(one, 18),
            h("span", { class: "menu-text" }, h("span", { text: one.name }), one.folder ? h("span", { class: "menu-hint mono", text: one.folder }) : null),
          ),
        ),
        ...(some.length ? [] : [h("p", { class: "fold-text", text: t("far.none") })]),
      );
    };
    shown("");
    if (all.length <= AT_A_GLANCE) return list.querySelector<HTMLElement>("button")?.focus();
    const filter = textInput({ value: "", placeholder: t("far.find"), fk: "far-offer-filter", onInput: shown });
    names.prepend(filter);
    filter.focus();
  });
}

async function add(far: Far): Promise<void> {
  opened.add(keyOf(far));
  const m = blank({ kind: far.kind, name: far.name, on: true, stands: "off", old: false, agents: [], there: false });
  machines = [...(machines ?? []).filter((one) => keyOf(one.row) !== keyOf(far)), m];
  await look(m);
  // There was no place for another.
  if (m.message && !machines?.includes(m)) toast(m.message.text(), "error");
}

// ── The card ──────────────────────────────────────────────────────────────────

function agentLine(m: Machine, agent: FarAgent, face: ReturnType<FaceOf>): HTMLElement {
  const fk = `far:${keyOf(m.row)}:${agent.id}`;
  const off = m.busy || m.looking || !m.looked?.can;
  const act = (what: string, label: MsgKey, ic: IconName) =>
    button(t(label), { kind: "ghost", small: true, icon: ic, disabled: off, fk: `${fk}:${what}`, onClick: () => void review(m, agent, true) });
  return h(
    "div",
    { class: "row agent-row" },
    agentMark(face),
    h("div", { class: "row-text" }, h("div", { class: "row-label", text: face.title }), h("div", { class: "row-hint mono", text: agent.settingsPath })),
    agent.readError ? h("span", { title: agent.readError }, pill("bad", t("agents.statusUnreadable"), "warn"))
    : !agent.installed ? act("install", "agents.install", "download")
    : agent.stale ? act("update", "agents.update", "reset")
    : pill("ok", t("agents.statusOwned"), "check"),
    agent.installed ? iconButton("trash", t("agents.remove"), () => void review(m, agent, false), { disabled: m.busy || m.looking, fk: `${fk}:remove` }) : null,
  );
}

function area(m: Machine, faceOf: FaceOf): HTMLElement {
  const key = keyOf(m.row);
  const { looked } = m;
  const agents = looked && !looked.why && !looked.own ? looked.agents.filter((one) => one.found || one.installed || one.readError) : null;
  return h(
    "div",
    { class: "far-area" },
    agents?.length ? h("div", { class: "agent-list" }, ...agents.map((one) => agentLine(m, one, faceOf(one.id)))) : null,
    agents?.length === 0 ? h("p", { class: "fold-text", text: t("far.noAgents") }) : null,
    m.message ? notice(m.message.ok ? "ok" : "error", h("span", { class: "verbatim", text: m.message.text() })) : null,
    m.asks
      ? notice("warn", h("span", { text: t("far.stays") }), h("div", { class: "notice-actions" },
          button(t("common.remove"), { kind: "danger", small: true, fk: `far:${key}:forget`, onClick: () => void at(m, () => api.farForget(m.row)) }),
          button(t("common.cancel"), { kind: "subtle", small: true, onClick: () => { m.asks = false; draw(); } })))
      : null,
    h(
      "div",
      { class: "btn-row" },
      button(t("far.look"), { kind: "ghost", small: true, icon: "reset", disabled: m.busy, busy: m.looking, fk: `far:${key}:look`, onClick: () => void look(m) }),
      h("span", { class: "spacer" }),
      button(t("common.remove"), { kind: "subtle", small: true, icon: "trash", disabled: m.busy || m.looking, fk: `far:${key}:drop`, onClick: () => void drop(m) }),
    ),
  );
}

/** The one thing to do about how it stands. */
function does(m: Machine): HTMLElement | null {
  const key = keyOf(m.row);
  const how = standsOf(m.row, m.looked);
  const off = m.busy || m.looking;
  if (how === "oldRelay" && m.row.old)
    return button(t("far.renew"), { kind: "ghost", small: true, icon: "upload", disabled: off, fk: `far:${key}:renew`, onClick: () => void at(m, () => api.farUpdate(m.row)) });
  if (m.row.kind === "ssh" && IN_A_TERMINAL.includes(how))
    return button(t("far.terminal"), { kind: "ghost", small: true, icon: "external", disabled: off, fk: `far:${key}:terminal`, onClick: () => inTerminal(m) });
  return null;
}

function line(m: Machine, faceOf: FaceOf): HTMLElement {
  const key = keyOf(m.row);
  const open = opened.has(key);
  const more = iconButton("down", t(open ? "agents.less" : "agents.more"), () => {
    if (!opened.delete(key)) opened.add(key);
    draw();
    if (opened.has(key) && !m.looked) void look(m);
  }, { cls: open ? "open" : "", fk: `far:${key}:more` });
  more.setAttribute("aria-expanded", String(open));
  return h(
    "div",
    { class: "far-machine" },
    h(
      "div",
      { class: "row agent-row" },
      h("span", { class: "agent-mark", "aria-hidden": "true" }, farIcon(m.row, 18)),
      h(
        "div",
        { class: "row-text" },
        h("div", { class: "row-label", text: m.row.name }),
        m.row.agents.length ? h("div", { class: "row-hint", text: m.row.agents.map((id) => faceOf(id).title).join(" · ") }) : null,
      ),
      does(m),
      standsPill(m),
      more,
      toggle(m.row.on, (on) => void at(m, () => api.farSwitch(m.row, on)), { label: m.row.name, fk: `far:${key}:on`, disabled: m.busy }),
    ),
    open ? area(m, faceOf) : null,
  );
}

export function machinesCard(faceOf: FaceOf): HTMLElement {
  return card(
    { title: t("far.title"), fk: "far", cls: "far-card", actions: [button(t("common.add"), { kind: "ghost", small: true, icon: "plus", fk: "far:new", onClick: pick })] },
    ...(machines ?? []).map((m) => line(m, faceOf)),
  );
}

let hears = false;

/** The page is shown. From the first time on it hears of every change. */
export async function machinesShown(): Promise<void> {
  if (!hears) {
    hears = true;
    void api.onEvent<null>("far-changed", () => void read(false));
    window.addEventListener("focus", () => {
      for (const m of machines ?? []) if (answered.delete(keyOf(m.row))) void look(m);
    });
  }
  await read(true);
  // Those that are open have something to show.
  for (const m of machines ?? []) if (opened.has(keyOf(m.row)) && !m.looked) void look(m);
}

/** What a button came to goes with the page. True: there was something. */
export function forgetMachines(): boolean {
  const had = (machines ?? []).filter((m) => m.message || m.asks);
  for (const m of had) [m.message, m.asks] = [null, false];
  return had.length > 0;
}
