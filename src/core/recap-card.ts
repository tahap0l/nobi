// The weekly recap as a picture to keep or share: where everything sits on a
// 1080 × 1920 card. Pure — it only lays out; ui/recap-image.ts paints it. The
// card holds what the caller hands over and nothing else: a project's name is
// on it only when the caller puts it in `facts`.

export const CARD_W = 1080;
export const CARD_H = 1920;
const MARGIN = 96;

export type CardTone = "text" | "muted" | "ok" | "bad" | "accent" | "bar" | "panel" | "track";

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
  /** The painter sets a longer text smaller, and cuts it with an ellipsis when that is not enough. */
  maxWidth: number;
  /** In the letters headings and large numbers have. */
  display: boolean;
}

export type CardOp = CardRect | CardText;

interface CardTile {
  n: number;
  label: string;
  tone?: "ok" | "bad";
}

interface CardDay {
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

/** Where the mascot stands beside the week's total (its feet), and how wide its body is. */
export const CARD_MASCOT = { x: 772, y: 860, size: 384 };

/** How many facts fit under the bars. */
export const CARD_FACTS = 5;

/** Headings and numbers. */
const HEAVY = 600;
const FOOT_Y = CARD_H - 80;
const FOOT_SIZE = 30;
/** From the footer's baseline up to the lower edge of the facts' panel. */
const FOOT_CLEAR = FOOT_SIZE + 40;
const FACT_SIZE = 37;
/** Above the first fact and below the last, inside their panel. */
const FACTS_PAD = 22;

const text = (
  x: number,
  y: number,
  value: string,
  size: number,
  weight: number,
  tone: CardTone,
  align: CardText["align"] = "left",
  maxWidth = CARD_W - 2 * MARGIN,
): CardText => ({ kind: "text", x, y, text: value, size, weight, tone, align, maxWidth, display: weight === HEAVY });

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

  ops.push(text(MARGIN, 172, "Nobi", 60, HEAVY, "text"));
  ops.push(text(MARGIN, 322, model.title, 94, HEAVY, "text"));
  ops.push(text(MARGIN, 390, model.range, 42, 500, "muted"));

  // The total stands beside the mascot: smaller digits rather than a cut number.
  const total = String(count(model.total.n));
  const room = CARD_MASCOT.x - 0.67 * CARD_MASCOT.size - MARGIN;
  ops.push(text(MARGIN, 740, total, Math.min(230, Math.floor(room / (0.68 * total.length))), HEAVY, "text", "left", room));
  ops.push(text(MARGIN, 812, model.total.label, 46, 500, "muted", "left", room));

  const tiles = model.tiles.slice(0, 3);
  const gap = 24;
  const tileW = tiles.length ? (inner - gap * (tiles.length - 1)) / tiles.length : 0;
  tiles.forEach((tile, i) => {
    const x = MARGIN + i * (tileW + gap);
    ops.push(rect(x, 948, tileW, 176, 34, "panel"));
    const n = count(tile.n);
    ops.push(text(x + 34, 1038, String(n), 76, HEAVY, n && tile.tone ? tile.tone : "text", "left", tileW - 68));
    ops.push(text(x + 34, 1092, tile.label, 34, 500, "muted", "left", tileW - 68));
  });

  const most = Math.max(0, ...model.days.map((d) => count(d.n)));
  let y = 1172;
  if (most > 0 && model.days.length) {
    const barsH = 196;
    const slot = inner / model.days.length;
    const barW = Math.min(88, slot - 24);
    const top = model.days.findIndex((d) => count(d.n) === most);
    model.days.forEach((day, i) => {
      const x = MARGIN + i * slot + (slot - barW) / 2;
      const fill = Math.max(10, Math.round((count(day.n) / most) * barsH));
      ops.push(rect(x, y, barW, barsH, 22, "track"));
      ops.push(rect(x, y + barsH - fill, barW, fill, 22, i === top ? "accent" : "bar"));
      ops.push(text(x + barW / 2, y + barsH + 46, day.label, 32, 500, "muted", "center", slot));
    });
    y += barsH + 84;
  }

  // The facts share the panel above the footer: under the bars five of them
  // need a tighter step than a quiet week's.
  const facts = model.facts.slice(0, CARD_FACTS);
  if (facts.length) {
    const step = Math.min(66, (FOOT_Y - FOOT_CLEAR - y - 2 * FACTS_PAD) / facts.length);
    ops.push(rect(MARGIN, y, inner, facts.length * step + 2 * FACTS_PAD, 34, "panel"));
    facts.forEach((fact, i) => {
      const baseline = y + FACTS_PAD + (i + 0.5) * step + FACT_SIZE * 0.35;
      ops.push(text(MARGIN + 34, baseline, fact, FACT_SIZE, 500, "text", "left", inner - 68));
    });
  }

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
