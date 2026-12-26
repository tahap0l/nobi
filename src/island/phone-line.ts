// What a turn came to, in one line for the phone (phone.rs `phone_done`): the project's name, how sure anybody can be of
// it, the tests and how many files. No command, no file and nothing that anybody has written.

import { IslandBridge } from "../core/bridge";
import { ownOf, verdictOf } from "../core/result";
import { State, type Session } from "../core/state";
import { t } from "../i18n/island";
import { countsText } from "../ui/result-card";

export function phoneLine(s: Session): string {
  const r = s.result;
  const own = r && ownOf(r);
  const files = r?.turned ? r.turned.files.length + r.turned.more : 0;
  const said = [r ? t(`res.v.${verdictOf(r)}`) : "", own?.counts ? countsText(own.counts) : "", files ? t("turn.files", { n: files }) : ""];
  return `${s.failure || (r && verdictOf(r) === "failed") ? "✗" : "✓"} ${s.name}: ${said.filter(Boolean).join(" · ")}`;
}

export function tellPhone(s: Session): void {
  const { phoneApprovals, phoneDone } = State.settings;
  if (phoneApprovals && phoneDone && !State.paused) void IslandBridge.phoneDone(phoneLine(s));
}
