// The weekly recap as a picture to keep or share: where everything sits on a
// 1080 × 1920 card. Pure — it only lays out; ui/recap-image.ts paints it. The
// card holds what the caller hands over and nothing else: a project's name is
// on it only when the caller puts it in `facts`.

export const CARD_W = 1080;
export const CARD_H = 1920;
const MARGIN = 96;

export type CardTone = "text" | "muted" | "ok" | "bad" | "accent" | "panel" | "track";

export interface CardRect {
  kind: "rect";
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  tone: CardTone;
}

export interface CardText {
  kind: "text";
  /** Left edge, centre or right edge, by `align`. */
  x: number;
  /** Baseline. */
  y: number;
  text: string;
  size: number;
  weight: number;
  tone: CardTone;
  align: "left" | "center" | "right";
  /** The painter cuts a longer text with an ellipsis. */
  maxWidth: number;
}

export type CardOp = CardRect | CardText;

export interface CardTile {
  n: number;
  label: string;
  tone?: "ok" | "bad";
}

export interface CardDay {
  n: number;
  /** The weekday's short name. */
  label: string;
}

export interface CardModel {
  title: string;
  /** The week's dates, as the island writes them. */
  range: string;
  total: CardTile;
  tiles: CardTile[];
  days: CardDay[];
  facts: string[];
  foot: string;
}

/** Where the mascot's head goes, for the painter. */
export const CARD_MASCOT = { cx: MARGIN + 84, cy: 236, size: 168 };

/** How many facts fit under the bars. */
export const CARD_FACTS = 5;

const FOOT_Y = CARD_H - 84;
const FOOT_SIZE = 30;
/** From the footer's baseline up to the lowest baseline a fact may have. */
const FOOT_CLEAR = FOOT_SIZE + 36;

const text = (
  x: number,
  y: number,
  value: string,
  size: number,
  weight: number,
  tone: CardTone,
  align: CardText["align"] = "left",
  maxWidth = CARD_W - 2 * MARGIN,
): CardText => ({ kind: "text", x, y, text: value, size, weight, tone, align, maxWidth });

const rect = (x: number, y: number, w: number, h: number, r: number, tone: CardTone): CardRect => ({
  kind: "rect",
  x,
  y,
  w,
  h,
  r,
  tone,
});

/** The card's drawing, top to bottom. */
export function recapCard(model: CardModel): CardOp[] {
  const ops: CardOp[] = [];
  const inner = CARD_W - 2 * MARGIN;

  ops.push(text(MARGIN + 200, 262, "Nobi", 76, 700, "text", "left", inner - 200));
  ops.push(text(MARGIN, 470, model.title, 92, 700, "text"));
  ops.push(text(MARGIN, 540, model.range, 42, 500, "muted"));

  ops.push(text(MARGIN, 790, String(count(model.total.n)), 220, 700, "text"));
  ops.push(text(MARGIN, 856, model.total.label, 46, 500, "muted"));

  const tiles = model.tiles.slice(0, 3);
  const gap = 24;
  const tileW = tiles.length ? (inner - gap * (tiles.length - 1)) / tiles.length : 0;
  tiles.forEach((tile, i) => {
    const x = MARGIN + i * (tileW + gap);
    ops.push(rect(x, 930, tileW, 190, 32, "panel"));
    const n = count(tile.n);
    ops.push(text(x + 32, 1024, String(n), 76, 700, n && tile.tone ? tile.tone : "text", "left", tileW - 64));
    ops.push(text(x + 32, 1082, tile.label, 34, 500, "muted", "left", tileW - 64));
  });

  const most = Math.max(0, ...model.days.map((d) => count(d.n)));
  let y = 1200;
  if (most > 0 && model.days.length) {
    const barsH = 220;
    const slot = inner / model.days.length;
    const barW = Math.min(88, slot - 24);
    const top = model.days.findIndex((d) => count(d.n) === most);
    model.days.forEach((day, i) => {
      const x = MARGIN + i * slot + (slot - barW) / 2;
      const fill = Math.max(8, Math.round((count(day.n) / most) * barsH));
      ops.push(rect(x, y, barW, barsH, 20, "track"));
      ops.push(rect(x, y + barsH - fill, barW, fill, 20, i === top ? "accent" : "muted"));
      ops.push(text(x + barW / 2, y + barsH + 52, day.label, 32, 500, "muted", "center", slot));
    });
    y += barsH + 110;
  }

  // The facts share what is left above the footer: under the bars five of
  // them need a tighter step than a quiet week's.
  const facts = model.facts.slice(0, CARD_FACTS);
  const step = Math.min(66, (FOOT_Y - FOOT_CLEAR - y) / Math.max(1, facts.length - 1));
  facts.forEach((fact, i) => {
    ops.push(text(MARGIN, y + i * step, fact, 40, 500, "text"));
  });

  ops.push(text(MARGIN, FOOT_Y, model.foot, FOOT_SIZE, 500, "muted"));
  return ops;
}

function count(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** The picture's file name for a week (recap.ts `weekId`), or null for anything else. */
export function cardFileName(week: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(week) ? `nobi-recap-${week}.png` : null;
}
