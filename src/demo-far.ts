// Sessions on another machine and in a container, for the demo (demo.ts): `?demo=far` is the list, `&asks` a request from
// there, `&page` one session's page, `&down` the line to the machine lost, `&pill` the small island.

import type { RiskAssessment } from "./core/bridge";
import { ofRust as L } from "./i18n/of-rust";
import { lineIs } from "./core/far";
import { injectHook } from "./island/hooks";
import type { Island } from "./island/island";

const PROD = { session_id: "ssh://prod#1", cwd: "ssh://prod/srv/shop" };
const BOX = { session_id: "docker://blog-dev-1#1", cwd: "docker://blog-dev-1/workspaces/blog", agent_name: "Codex" };

export function pretendFar(island: Island, params: URLSearchParams, here: string): void {
  const ev = (fields: Record<string, unknown>) => injectHook(island, fields as never);
  ev({ session_id: "a", cwd: here, hook_event_name: "UserPromptSubmit", prompt: L("Sepet testlerini düzelt", "Fix the cart tests") });
  ev({ ...PROD, hook_event_name: "UserPromptSubmit", prompt: L("Kuyruk neden birikiyor, bak", "Find out why the queue piles up"), nobi_branch: "main" });
  ev({ ...PROD, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "journalctl -u worker --since today" } });
  ev({ ...BOX, hook_event_name: "UserPromptSubmit", prompt: L("Bağımlılıkları güncelle", "Update the dependencies") });
  ev({ ...BOX, hook_event_name: "Stop", nobi_answer: { text: L("Hepsi güncel, testler geçti.", "All up to date, and the tests pass."), cut: false } });
  if (params.has("down")) lineIs({ kind: "ssh", name: "prod" }, false);
  if (params.has("asks")) {
    const risk: RiskAssessment = {
      level: "medium", kind: "command", target: "sudo systemctl restart worker", preview: null, truncated: false,
      findings: [{ category: "service", level: "medium", label: L("Bir hizmeti yeniden başlatıyor", "Restarts a service"), excerpt: "systemctl restart worker" }],
    };
    ev({ ...PROD, hook_event_name: "PermissionRequest", request_id: "r1", tool_name: "Bash", tool_input: {}, risk, rule_note: null, policy: "normal" });
  }
  if (params.has("pill")) return island.fsm.forcePetit();
  if (params.has("page")) island.showSession(PROD.session_id);
  else if (!params.has("asks")) island.setView("overview");
}
