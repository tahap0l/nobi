// The ring round a place on the screen that an answer speaks of, and the thing's name beside it
// (src-tauri/src/point.rs). This page only shows: it hears where the ring goes, draws it there and says that it
// stands. What lies below its window gets the mouse.

import "../tones.css";
import "./ring.css";
import { Bridge, onEvent } from "../core/bridge";
import type { MascotTheme } from "../core/mascot-theme";
import { dress, type ToneChoice } from "../ui/tone";

/** In pixels of the display, from the window's corner. */
type Rect = [x: number, y: number, w: number, h: number];

/** What Rust says of it (point.rs `Drawn`). */
interface Ring {
  turn: number;
  /** Its inner edge. */
  ring: Rect;
  /** How large the window is. */
  wide: number;
  tall: number;
  side: "above" | "below" | "none";
  name: string;
  /** The window is cut to the line and the name: nothing in it can be half transparent. */
  cut: boolean;
  theme: MascotTheme;
  tone: ToneChoice;
}

const ring = document.getElementById("ring")!;
const name = document.getElementById("name")!;
/** The line round the inner edge, and the gap to the name (ring.css, point.rs). */
const LINE = 5;
const GAP = 7;

/** The ring that waits for its window. */
let waits: Ring | null = null;
let late = 0;
/** The window has its size by then, whatever became of the news of it. */
const LATE_MS = 600;

/** The window has just been moved here: until the page knows how large it is by now, all that is drawn ends where the old one did. */
function come(it: Ring | null): void {
  window.clearTimeout(late);
  waits = it;
  if (!it) return void document.body.classList.remove("there");
  late = window.setTimeout(() => draw(it), LATE_MS);
  fits();
}

function fits(): void {
  const fine = window.devicePixelRatio || 1;
  if (waits && window.innerWidth * fine > waits.wide - 2 && window.innerHeight * fine > waits.tall - 2) draw(waits);
}
window.addEventListener("resize", fits);

function draw(it: Ring): void {
  window.clearTimeout(late);
  waits = null;
  document.body.classList.add("there");
  dress({ tone: it.tone, mascotTheme: it.theme });
  document.body.classList.toggle("cut", it.cut);
  // How many of the display's pixels are one of the page's: its scale, and the system's text size.
  const fine = window.devicePixelRatio || 1;
  const [x, y, w, h] = it.ring.map((v) => v / fine);
  Object.assign(ring.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  const named = it.side !== "none" && !!it.name;
  [ring.hidden, name.hidden] = [false, !named];
  name.textContent = it.name;
  const { offsetWidth: wide, offsetHeight: tall } = name;
  const left = Math.max(2, Math.min(it.wide / fine - wide - 2, x + (w - wide) / 2));
  const top = it.side === "above" ? y - LINE - GAP - tall : y + h + LINE + GAP;
  Object.assign(name.style, { left: `${left}px`, top: `${top}px` });
  // The light begins anew.
  for (const el of [ring, name]) for (const all of el.getAnimations()) [all.currentTime] = [0];
  void Bridge.ringReady(it.turn, named ? [left * fine, top * fine, wide * fine, tall * fine] : null);
}

async function main(): Promise<void> {
  await onEvent<Ring | null>("ring", come);
  await Bridge.ringReady(0, null);
  if (!import.meta.env.DEV) return;
  // `ring.html?at=90,70,96,32&name=Kaydet&side=above&theme=fox&tone=day&cut`: how it looks, without the app.
  const asks = new URLSearchParams(location.search);
  if (!asks.has("at")) return;
  draw({
    turn: 1,
    ring: asks.get("at")!.split(",").map(Number) as Rect,
    wide: window.innerWidth * window.devicePixelRatio,
    tall: 0,
    side: (asks.get("side") as Ring["side"]) ?? "above",
    name: asks.get("name") ?? "",
    cut: asks.has("cut"),
    theme: (asks.get("theme") as MascotTheme) ?? "owl",
    tone: (asks.get("tone") as ToneChoice) ?? "night",
  });
}

void main();
