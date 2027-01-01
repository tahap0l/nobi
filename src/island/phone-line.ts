// What a turn came to, in one line for the phone (phone.rs `phone_done`): the project's folder, how sure anybody can be of
// it, the tests and how many files. No command, no file and nothing that anybody has written.

import { asksYou } from "../core/attention";
import { IslandBridge } from "../core/bridge";
import { treeAt } from "../core/race";
import { ownOf, verdictOf } from "../core/result";
import { State, type Session } from "../core/state";
import { t } from "../i18n/island";
import { countsText } from "../ui/result-card";

/** The folder's own name. What the session is called may be a summary of what its user wrote. */
function projectOf(s: Session): string {
  const at = s.root || s.cwd;
  return (treeAt(at)?.home ?? at).split(/[\\/]/).filter(Boolean).pop() ?? "Nobi";
}

/** "Verified · 14 passed · 3 files": how sure anybody can be of it, and what there is of it. "" where nobody has looked. */
export function outcomeOf(s: Session): string {
  const r = s.result;
  const own = r && ownOf(r);
  const files = r?.turned ? r.turned.files.length + r.turned.more : 0;
  return [r ? t(`res.v.${verdictOf(r)}`) : "", own?.counts ? countsText(own.counts) : "", files ? t("turn.files", { n: files }) : ""].filter(Boolean).join(" · ");
}

/** There is something to say of it: a file it changed, or a check that ran. Of a turn that only talked it is over, and no more. */
export const hasOutcome = ({ result: r }: Session): boolean => !!r && (!!ownOf(r) || !!r.turned?.files.length);

/** That it asks something is said, and what it asks isn't. */
export function phoneLine(s: Session): string {
  const r = s.result;
  const asks = asksYou(s) !== null;
  const sign = s.failure || (r && verdictOf(r) === "failed") ? "✗" : asks ? "?" : "✓";
  return `${sign} ${projectOf(s)}: ${[asks ? t("state.asks") : "", outcomeOf(s)].filter(Boolean).join(" · ")}`;
}

export function tellPhone(s: Session): void {
  const { phoneApprovals, phoneDone } = State.settings;
  if (phoneApprovals && phoneDone && !State.paused) void IslandBridge.phoneDone(phoneLine(s));
}
