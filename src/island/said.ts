// What scripts and agents say (core/said.ts), as it comes: a line is told on the pill, a question brings its card.
// Rust has kept the limits (src-tauri/src/said.rs) and says whether it is quiet.

import { Bridge, follow, IslandBridge, type QuietReason } from "../core/bridge";
import type { Said, SaidNews } from "../core/said";
import { Sound } from "../core/sound";
import { Speech } from "../core/speech";
import { State } from "../core/state";
import { colon } from "../i18n/core";
import { t } from "../i18n/island";
import { saidBy } from "../ui/asked";
import { plainly } from "../ui/island-reveal";
import type { Island } from "./island";
import { notifyText } from "./hooks";

/** Listens for it; a page that is loaded anew gets back what stands there. */
export function hearSaid(island: Island): Promise<void> {
  const now = () => IslandBridge.saidNow().then((all) => all && { all });
  return follow<SaidNews>("said", now, (says) => says && took(island, says));
}

/** What stands there now, and what of it is new. */
export function took(island: Island, { all, news }: SaidNews) {
  const isFirst = !State.said.length;
  State.said = all;
  for (const id of State.askLater) if (!all.some((s) => s.id === id)) State.askLater.delete(id);
  const it = news && all.find((s) => s.id === news.id);
  if (news) {
    State.quiet = news.quiet as QuietReason;
    Sound.quiet = State.isQuiet;
    Speech.setQuiet(State.isQuiet);
  }
  if (it?.kind === "ask") asks(island, it, news?.sound ?? true);
  else if (it?.kind === "notify") tells(island, it, news?.sound ?? false);
  // A page that is loaded anew while one waits.
  else if (!news && isFirst) island.asks();
  State.notify();
}

/** A question calls the user, as whatever waits for them does, unless it was to come without a sound. */
function asks(island: Island, s: Said, sound: boolean) {
  const line = t("said.asks", { name: saidBy(s) });
  if (sound) say("hoot", `${line}${colon()}${plainly(s.title)}`, true);
  toast("waiting", line, s);
  island.asks();
}

/** A line is read in passing, and stands under the sessions from then on. */
function tells(island: Island, s: Said, sound: boolean) {
  const line = `${saidBy(s)}${colon()}${plainly(s.title)}`;
  if (sound) say("reminder", line, false);
  toast("finished", saidBy(s), s);
  if (State.isQuiet) return;
  island.flash(line, "said");
  island.glance();
}

function say(cue: "hoot" | "reminder", line: string, urgent: boolean) {
  Sound.play(cue);
  // A script's question waits for the user, its notice says that something is done.
  Speech.say(line, Sound.length(cue) + 0.15, urgent, cue === "hoot" ? "question" : "done");
}

/** A desktop notification, where the user wants them; Rust masks what looks like a secret in it. */
function toast(kind: "waiting" | "finished", title: string, s: Said) {
  const text = [plainly(s.title), plainly(s.body)].filter(Boolean).join("\n");
  void Bridge.notify(kind, title, notifyText(text), State.mode === "expanded", kind === "waiting" && !State.isQuiet);
}
