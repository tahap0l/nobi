// `nobi notify` and `nobi ask` from a script, and `nobi mcp` for an agent that is to ask on the island: lines to copy
// that work on this computer as they stand (src-tauri/src/command.rs), and the link that makes `nobi` enough. One fold
// on the page Agents, beside "Any other tool".

import { getPlatform } from "../i18n/core";
import { h } from "../ui/dom";
import { nowhere, type Connection } from "./agent-card";
import { api, errText, type CommandHow } from "./api";
import { cache } from "./data";
import { t } from "./i18n";
import { rerender, rerenderSoon } from "./nav";
import { copyButton, fold, notice, row, toggle } from "./ui";

/** As last read; null: not yet. */
let how: CommandHow | null = null;
/** What the system said to the last press on the switch. */
let failed = "";

/** The page is shown: the link may have come or gone since. */
export async function scriptsShown(): Promise<void> {
  const now = await api.commandHow();
  if (JSON.stringify(now) === JSON.stringify(how)) return;
  how = now;
  rerenderSoon("ajanlar");
}

async function link(on: boolean) {
  try {
    how = await api.commandLink(on);
    failed = "";
  } catch (err) {
    failed = errText(err);
  }
  rerender("ajanlar");
}

const isHere = (agent: Connection | null | undefined) => !!agent && !nowhere(agent);

export function scriptsFold(): HTMLElement | null {
  if (!how) return null;
  const { call, program, link: its } = how;
  const onWindows = getPlatform() === "windows";
  const line = (id: string, label: string, command: string) =>
    h(
      "div",
      { class: "cmd-row", role: "group", "aria-label": label },
      h("span", { class: "cmd-label", "aria-hidden": "true", text: label }),
      h("pre", { class: "cmd-snippet", text: command }),
      copyButton(command, `scripts:${id}`),
    );
  const ask = `${call} ask "${t("scripts.askText")}"`;
  // PowerShell takes the dashes for itself unless they stand in quotes, and the one that comes with Windows knows no &&.
  const dashes = onWindows ? '"--"' : "--";
  const agents = [
    isHere(cache.hookStatus) ? line("claude", "Claude Code", `claude mcp add --scope user nobi ${dashes} ${program} mcp`) : null,
    isHere(cache.agentStatus.codex) ? line("codex", "Codex", `codex mcp add nobi ${dashes} ${program} mcp`) : null,
  ].filter((it) => it !== null);
  return fold(
    "scripts",
    t("scripts.title"),
    "nobi notify · nobi ask",
    line("notify", t("scripts.notify"), `${call} notify "${t("scripts.notifyText")}"`),
    line("ask", t("scripts.ask"), onWindows ? `${ask}; if ($?) { .\\migrate.ps1 }` : `${ask} && ./migrate.sh`),
    ...(agents.length ? agents : [line("mcp", "MCP", `${call} mcp`)]),
    its ? row(t("scripts.link"), h("code", { class: "path", text: its.at }), toggle(its.there, (on) => void link(on), { label: t("scripts.link"), fk: "scripts:link" })) : null,
    failed ? notice("error", failed) : null,
  );
}
