// What a mascot wears on its body, beside what is on its head (`GARMENTS` in src/core/outfit.ts): a scarf, a bow
// tie, a cape, a backpack, a pocket watch, headphones round its neck, knitted booties.
//
// Here is what one engine has on, and how that is drawn flat: simply, in the body's frame, its neck at 0, `neck`.
// The figure in the round has them as things of clay that hang, swing and trail (src/clay/things/garments.ts).
// Their gradients are kept under "on/", as a hat's are.

import { Spring, clamp } from "../core/anim";
import type { Garment } from "../core/outfit";
import type { Character } from "./cast";
import { SEEN } from "./clothes";
import type { Stage } from "./stage";

const TAU = Math.PI * 2;

/** Where a body has room for them, in owl units. */
export interface Fit {
  /** How high its neck is, and half as wide as what is tied round it. */
  neck: number;
  half: number;
  /** How far from its middle each foot stands; null: it has none, and its booties hang round its neck by their cord. */
  feet: number | null;
}

/** What the figure in the round is told of it (src/clay/things/garments.ts). */
export interface Garbed {
  piece: Garment;
  /** How far on it is: it hops into place. */
  on: number;
  /** How far what hangs on it swings after the body. */
  sway: number;
}

export const COLOURS = {
  scarf: { main: "#D8453B", dark: "#8E1F2A", stripe: "#FFE9C4" },
  bowtie: { main: "#3557D6", dark: "#1A2A7A", dot: "#FFF3DC" },
  cape: { main: "#3A2E8F", dark: "#1D1650", lining: "#C7334F", clasp: "#FFD66B" },
  backpack: { main: "#2F9C86", dark: "#14544E", flap: "#F2A33C", strap: "#1C6B62" },
  watch: { gold: "#F2C25E", dark: "#A8741E", dial: "#FFFDF4", ink: "#3A3344" },
  phones: { band: "#2A2F45", cup: "#7C8AFF", dark: "#4A55C8" },
  patik: { main: "#C8434F", dark: "#7E1F33", band: "#FFF3DC", stitch: "#2F9C86" },
} as const;

/** The colour `k` of the way from one (#rrggbb) to another. */
function mix(from: string, to: string, k: number): string {
  const part = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => clamp(Math.round(part(from, i) + (part(to, i) - part(from, i)) * k), 0, 255).toString(16).padStart(2, "0")).join("");
}

/** Fills the path from a lighter tone at its top to a darker one below: all the shading a small flat thing needs. */
function shaded(s: Stage, id: string, y0: number, y1: number, main: string, dark: string): void {
  s.ctx.fillStyle = s.down2(`on/${id}${main}`, y0, y1, mix(main, "#FFFFFF", 0.14), mix(main, dark, 0.55));
  s.ctx.fill();
}

// ── The pieces ──────────────────────────────────────────────────────────────

/** Wound once round the neck, one end hanging down in front. With a session's colour it is of that, so that it hides none of it. */
function scarf(s: Stage, { neck, half }: Fit, sway: number, accent: string | null, dark: string): void {
  const { ctx } = s;
  const C = accent === null ? COLOURS.scarf : { main: accent, dark, stripe: "#FFFFFF" };
  const x = -0.46 * half;
  // The end that hangs: it swings after the body, and trails when that goes.
  ctx.save();
  ctx.translate(x, neck - 1);
  ctx.rotate(0.12 + 0.9 * sway);
  ctx.beginPath();
  ctx.moveTo(-4.4, 0);
  ctx.lineTo(-5, 15);
  for (let i = 0; i < 4; i++) ctx.lineTo(-5 + 2.5 * i + 1.25, 15 + (i % 2 ? 2.4 : 3.2)), ctx.lineTo(-2.5 + 2.5 * i, 15);
  ctx.lineTo(4.4, 0);
  ctx.closePath();
  shaded(s, "scarf-end", 0, 18, C.main, C.dark);
  s.fade(s.d1, () => {
    ctx.beginPath();
    for (const y of [5.4, 9.4]) ctx.rect(-4.8, y, 9.6, 1.9);
    ctx.fillStyle = C.stripe;
    ctx.fill();
  });
  ctx.restore();
  // The loop round the neck, thick as wool is.
  ctx.beginPath();
  ctx.ellipse(0, neck - 8.4, half + 1.6, 9.4, 0, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.ellipse(0, neck - 13.4, half + 0.4, 8.2, 0, 0.86 * Math.PI, 0.14 * Math.PI, true);
  ctx.closePath();
  shaded(s, "scarf", neck - 8, neck + 2, C.main, C.dark);
  s.fade(s.d1, () => {
    ctx.beginPath();
    for (const k of [-0.62, -0.2, 0.22, 0.64]) {
      const [x0, y0] = [k * (half + 1), neck - 8.4 + 9.4 * Math.sqrt(1 - k * k) - 0.6];
      ctx.moveTo(x0 - 1, y0);
      ctx.lineTo(x0 - 1 - 1.6 * k, y0 - 5.6);
      ctx.lineTo(x0 + 1 - 1.6 * k, y0 - 5.6);
      ctx.lineTo(x0 + 1, y0);
      ctx.closePath();
    }
    ctx.fillStyle = C.stripe;
    ctx.fill();
  });
}

/** At its throat, two wings and a knot. A session's colour is that tie. */
function bowtie(s: Stage, { neck }: Fit, sway: number, accent: string | null, dark: string): void {
  const { ctx } = s;
  const C = accent === null ? COLOURS.bowtie : { main: accent, dark, dot: "#FFFFFF" };
  ctx.save();
  ctx.translate(0, neck + 0.6);
  ctx.rotate(0.5 * sway);
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(0, -1.2);
    ctx.quadraticCurveTo(side * 5, -6.4, side * 10.4, -5.2);
    ctx.quadraticCurveTo(side * 11.6, 0, side * 10.4, 5.2);
    ctx.quadraticCurveTo(side * 5, 6.4, 0, 1.2);
    ctx.closePath();
  }
  shaded(s, "tie", -6, 6, C.main, C.dark);
  s.fade(s.d1, () => {
    ctx.beginPath();
    for (const [x, y] of [[-7.4, -1.8], [-5.2, 2.2], [7.4, -1.8], [5.2, 2.2]]) ctx.moveTo(x + 0.9, y), ctx.arc(x, y, 0.9, 0, TAU);
    ctx.fillStyle = C.dot;
    ctx.fill();
  });
  s.dot(0, 0, 2.6, 3.1, mix(C.main, "#FFFFFF", 0.2));
  ctx.restore();
}

/** Behind it, from its shoulders down: its hem goes out after the body. */
function cape(s: Stage, who: Character, sway: number): void {
  const { ctx } = s;
  const C = COLOURS.cape;
  const [top, out] = [who.shoulder.y - 5, (who.body ?? who.head).a + 7];
  const lean = 9 * sway;
  ctx.beginPath();
  ctx.moveTo(-who.shoulder.x * 0.72, top);
  ctx.quadraticCurveTo(-out - 2, top + 16, -out + lean, 42);
  // A hem in three bows.
  for (let i = 0; i < 3; i++) {
    const [x0, x1] = [-out + (2 * out * i) / 3, -out + (2 * out * (i + 1)) / 3];
    ctx.quadraticCurveTo((x0 + x1) / 2 + lean, 47.5, x1 + lean, 42);
  }
  ctx.quadraticCurveTo(out + 2, top + 16, who.shoulder.x * 0.72, top);
  ctx.closePath();
  // From the front it is its lining that shows.
  shaded(s, "cape", top, 46, C.lining, C.dark);
}

/** The cord that holds the cape, and its clasp. */
function clasp(s: Stage, { neck, half }: Fit): void {
  s.strokes(COLOURS.cape.clasp, 1.5, (c) => {
    c.moveTo(-0.8 * half, neck - 3.4);
    c.quadraticCurveTo(0, neck + 3, 0.8 * half, neck - 3.4);
  });
  s.dot(0, neck - 0.2, 2.5, 2.5, COLOURS.cape.clasp);
}

/** On its back: what shows of it from the front is its top over one shoulder, and its sides. */
function backpack(s: Stage, who: Character, sway: number): void {
  const { ctx } = s;
  const C = COLOURS.backpack;
  const [top, out] = [who.shoulder.y - 9, Math.min((who.body ?? who.head).a + 5, who.shoulder.x + 10)];
  ctx.save();
  ctx.translate(2.5 * sway, 0);
  ctx.beginPath();
  ctx.moveTo(-out + 4, top);
  ctx.quadraticCurveTo(-out - 1, top + 1, -out, top + 9);
  ctx.lineTo(-out + 1, 33);
  ctx.quadraticCurveTo(-out + 1.4, 38, -out + 6, 38);
  ctx.lineTo(out - 6, 38);
  ctx.quadraticCurveTo(out - 1.4, 38, out - 1, 33);
  ctx.lineTo(out, top + 9);
  ctx.quadraticCurveTo(out + 1, top + 1, out - 4, top);
  ctx.closePath();
  shaded(s, "pack", top, 38, C.main, C.dark);
  // A rolled blanket on top of it.
  ctx.beginPath();
  ctx.ellipse(0, top - 1.6, out - 3, 3.6, 0, 0, TAU);
  shaded(s, "roll", top - 5, top + 2, C.flap, "#8A4A12");
  ctx.restore();
}

/** Its two straps, over the shoulders and down to where the arms begin. */
function straps(s: Stage, who: Character, { neck, half }: Fit): void {
  s.strokes(COLOURS.backpack.strap, 3, (c) => {
    for (const side of [-1, 1]) {
      c.moveTo(side * 0.9 * half, neck - 4);
      c.quadraticCurveTo(side * (half + 2), neck + 6, side * Math.max(half, who.shoulder.x - 7), who.shoulder.y + 15);
    }
  });
}

/** On its chain, which goes round the neck: it swings like what it is, a small weight. */
function watch(s: Stage, { neck, half }: Fit, sway: number): void {
  const { ctx } = s;
  const C = COLOURS.watch;
  s.strokes(C.gold, 1.3, (c) => c.ellipse(0, neck - 8.8, half * 0.86, 9, 0, 0.14 * Math.PI, 0.86 * Math.PI));
  ctx.save();
  ctx.translate(0.3 * half, neck - 0.4);
  ctx.rotate(0.1 - 1.1 * sway);
  s.strokes(C.gold, 1.3, (c) => {
    c.moveTo(0, 0);
    c.lineTo(0, 7);
  });
  ctx.beginPath();
  ctx.arc(0, 12.2, 5.6, 0, TAU);
  shaded(s, "watch", 6, 18, C.gold, C.dark);
  s.dot(0, 12.2, 4, 4, C.dial);
  s.fade(s.d1, () =>
    s.strokes(C.ink, 0.9, (c) => {
      c.moveTo(0, 12.2);
      c.lineTo(0, 9.4);
      c.moveTo(0, 12.2);
      c.lineTo(2, 13.2);
    }),
  );
  s.dot(0, 6.4, 1.3, 1.3, C.gold);
  ctx.restore();
}

/** Round its neck until there is music: a band behind it, a cup to either side of its chin. */
function phones(s: Stage, { neck, half }: Fit, music: number): void {
  const C = COLOURS.phones;
  // They go up to its ears as the ones it listens with come down.
  s.fade(1 - clamp(music * 1.6, 0, 1), () => {
    s.ctx.save();
    s.ctx.translate(0, -12 * clamp(music, 0, 1));
    s.strokes(C.band, 3, (c) => c.ellipse(0, neck - 8.6, half + 1, 9.2, 0, 0.16 * Math.PI, 0.84 * Math.PI));
    for (const side of [-1, 1]) {
      s.ctx.beginPath();
      s.ctx.ellipse(side * (half + 0.6), neck - 3.4, 4.4, 6.4, side * 0.3, 0, TAU);
      shaded(s, "cup", neck - 10, neck + 3, C.cup, C.dark);
    }
    s.ctx.restore();
  });
}

/** One bootie, its sole at 0, 0 and its toe to the front: knitted, with a turned cuff and a stitch across. */
function bootie(s: Stage, size = 1): void {
  const { ctx } = s;
  const C = COLOURS.patik;
  ctx.save();
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(-6.4, -0.6);
  ctx.quadraticCurveTo(-7.4, -6.4, -3.4, -8.2);
  ctx.lineTo(3.4, -8.2);
  ctx.quadraticCurveTo(7.4, -6.4, 6.4, -0.6);
  ctx.quadraticCurveTo(0, 1.4, -6.4, -0.6);
  ctx.closePath();
  shaded(s, "patik", -8, 1, C.main, C.dark);
  s.fade(s.d1, () => {
    ctx.beginPath();
    for (let i = -2; i <= 2; i++) {
      ctx.moveTo(2.2 * i, -5.2);
      ctx.lineTo(2.2 * i + 1.1, -3.6);
      ctx.lineTo(2.2 * i, -2);
      ctx.lineTo(2.2 * i - 1.1, -3.6);
      ctx.closePath();
    }
    ctx.fillStyle = C.stitch;
    ctx.fill();
  });
  ctx.beginPath();
  ctx.ellipse(0, -8.2, 4.4, 1.9, 0, 0, TAU);
  ctx.fillStyle = C.band;
  ctx.fill();
  ctx.restore();
}

/** On its feet, and going with them step for step; who has no feet has them round its neck, by the cord that ties them. */
function patik(s: Stage, { neck, half, feet }: Fit, sway: number): void {
  const { ctx } = s;
  if (feet !== null) {
    for (const x of [-feet, feet]) {
      s.foot(x, () => {
        ctx.save();
        ctx.translate(0, 50.2);
        bootie(s);
        ctx.restore();
      });
    }
    return;
  }
  s.strokes(COLOURS.patik.band, 1.2, (c) => c.ellipse(0, neck - 8.8, half * 0.86, 9, 0, 0.14 * Math.PI, 0.86 * Math.PI));
  for (const [x, turn] of [[-0.22 * half, 0.22], [0.26 * half, -0.16]] as const) {
    ctx.save();
    ctx.translate(x, neck - 0.6);
    ctx.rotate(turn - 0.9 * sway);
    s.strokes(COLOURS.patik.band, 1.2, (c) => {
      c.moveTo(0, 0);
      c.lineTo(0, 4.4);
    });
    ctx.translate(0, 11.4);
    bootie(s, 0.72);
    ctx.restore();
  }
}

// ── Putting it on ───────────────────────────────────────────────────────────

/** What one engine has on its body: it puts a piece away before it takes the next, and lets it swing a little by itself. */
export class Garb {
  private piece: Garment | null = null;
  private wanted: Garment | null = null;
  /** How far on it is: it hops into place. */
  private readonly on = new Spring(0, 0.4, 0.52);
  /** What hangs on it swings after the body, and trails when that goes. */
  private readonly sway = new Spring(0, 0.4, 0.16);

  /** Wears `garment` from now on; `there`: it has had it on all along. */
  put(garment: Garment | null, there: boolean): void {
    this.wanted = garment;
    if (!there) return;
    this.piece = garment;
    this.on.set(garment ? 1 : 0);
  }

  /** What is on just now, for whoever shows it in the round. */
  get worn(): Garbed | null {
    const { piece } = this;
    return piece === null ? null : { piece, on: this.on.value, sway: this.sway.value };
  }

  /** Something is being put on or taken off. */
  get hops(): boolean {
    return this.piece !== this.wanted || !this.on.settled;
  }

  /** Nothing of it moves. */
  get calm(): boolean {
    return !this.hops && (this.piece === null || this.sway.settled);
  }

  /** How fast its quickest part goes now, in hundredths of the mascot's width a second (`OwlEngine.pause`). */
  get speed(): number {
    return this.piece === null ? 0 : Math.max(15 * Math.abs(this.on.velocity), 9 * Math.abs(this.sway.velocity));
  }

  /** `turn`: how fast it turns and rolls; `pace`: how much of a walk shows, and which way. */
  step(dt: number, turn: number, pace: number): void {
    if (this.piece !== this.wanted && this.on.value < 0.04) {
      this.piece = this.wanted;
      this.sway.set(0);
    }
    this.on.target = this.piece !== null && this.piece === this.wanted ? 1 : 0;
    if (this.piece === null && this.on.settled) return;
    this.on.step(dt);
    this.sway.target = clamp(-turn * 0.12 - 0.32 * pace, -0.6, 0.6);
    this.sway.step(dt);
  }

  /** How much of it shows on a mascot of this size: none where nobody could tell what it is. */
  private seen(s: Stage): number {
    const fade = clamp(this.on.value * 1.6, 0, 1);
    return s.alone ? 0 : clamp((100 / s.px - SEEN[0]) / (SEEN[1] - SEEN[0]), 0, 1) * fade;
  }

  /** What of it is behind the body: a cape, a pack on its back. */
  behind(s: Stage, who: Character): void {
    const { piece } = this;
    if (piece !== "cape" && piece !== "backpack") return;
    const sway = s.still ? 0 : this.sway.value;
    s.fade(this.seen(s), () => this.dropped(s, who, () => (piece === "cape" ? cape(s, who, sway) : backpack(s, who, sway))));
  }

  /**
   * The rest of it, before its chest and on its feet. `music`: how far its headphones are on its ears. With a
   * session's colour to wear, a scarf and a bow tie are of that.
   */
  front(s: Stage, who: Character, fit: Fit, music: number, accent: string | null, dark: string): void {
    const { piece } = this;
    if (piece === null) return;
    const sway = s.still ? 0 : this.sway.value;
    s.fade(this.seen(s), () =>
      this.dropped(s, who, () => {
        if (piece === "scarf") scarf(s, fit, sway, accent, dark);
        else if (piece === "bowtie") bowtie(s, fit, sway, accent, dark);
        else if (piece === "cape") clasp(s, fit);
        else if (piece === "backpack") straps(s, who, fit);
        else if (piece === "watch") watch(s, fit, sway);
        else if (piece === "phones") phones(s, fit, music);
        else patik(s, fit, sway);
      }),
    );
  }

  /**
   * It comes from above and lands; holding still it is where it belongs. On one whose neck is beside its body
   * (`Character.throat`) it is drawn there, as small as that neck is.
   */
  private dropped(s: Stage, who: Character, draw: () => void): void {
    const up = s.still ? 0 : (1 - this.on.value) * 12;
    const aside = who.throat?.(s);
    if (aside && aside[2] < 0.03) return;
    if (!aside && Math.abs(up) < 0.01) return draw();
    s.ctx.save();
    s.ctx.translate(0, -up);
    if (aside) {
      s.ctx.translate(aside[0], aside[1]);
      s.ctx.scale(aside[2], aside[2]);
    }
    draw();
    s.ctx.restore();
  }
}
