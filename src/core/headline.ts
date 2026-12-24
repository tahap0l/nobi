// What a request comes to, in one line: the card's headline, and the first words of
// its notification.

import { t } from "../i18n/island";
import type { Approval } from "./state";

type Asked = Pick<Approval, "risk" | "writes">;

/** What becomes of the file a Write names, in a sentence; null where that isn't known. */
export function fateOf({ writes }: Asked): string | null {
  if (!writes) return null;
  if (!writes.was) return t(writes.was === null ? "ap.writesNew" : "ap.writesEmpty", { n: writes.lines });
  return t("ap.writesOver", { was: writes.was, n: writes.lines });
}

/** The worst that was found in it; without a finding, what it does. */
export function headlineOf(a: Asked): string {
  return a.risk.findings[0]?.label ?? fateOf(a) ?? t(`ap.wants.${a.risk.kind}`);
}
