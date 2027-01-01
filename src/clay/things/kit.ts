// What the figures wear, hold and show is made like they are: solids, cast once into meshes, lit by the studio's one
// light. A thing is small (some hundreds of corners), and it is cast when it is first shown, while nobody waits.
//
// Lengths are the figures' own units: y is down, z comes towards whoever looks.

import { castForm, mixed, rgb, soft, type Form, type Mesh, type Paint, type Rgb } from "../cast";
import { STRIDE } from "../cast";
import { later, pending, type Bones } from "../figure";
import type { Solid, V3 } from "../solids";
import type { M4, Stuff, Studio } from "../studio";

/** One piece of a thing: its form, and what it is made of. What bends does so about `root`, as the parts of a figure do. */
export interface Bit {
  form: Form;
  stuff: Stuff;
  root?: V3;
}

/** A colour to take on, and how far (0..1): light as the studio reckons with it (`rgb`). */
export type Tint = readonly [number, number, number, number];

const made = new WeakMap<Form, Map<number, Mesh>>();
/** A form that is another one in other colours: its mesh is that one's, painted anew. */
const alike = new WeakMap<Form, Form>();

/** The same form in other colours; it is cast once for all of them. */
export function dyed(form: Form, paint: Paint): Form {
  const other = { ...form, paint };
  alike.set(other, alike.get(form) ?? form);
  return other;
}

function painted(mesh: Mesh, paint: Paint): Mesh {
  const data = new Float32Array(mesh.data);
  for (let i = 0; i < data.length; i += STRIDE) {
    const c = paint(data[i], data[i + 1], data[i + 2], data[i + 3], data[i + 4], data[i + 5]);
    [data[i + 6], data[i + 7], data[i + 8]] = c;
  }
  return { data, index: mesh.index };
}

function cast(form: Form, grain: number): Mesh {
  const of = alike.get(form);
  return of ? painted(meshOf(of, grain, true)!, form.paint) : castForm(form, grain);
}

/** The mesh of a form: null until it has been cast, which begins now; `wait`: at once, for a picture that is taken only once. */
export function meshOf(form: Form, grain: number, wait = false): Mesh | null {
  let all = made.get(form);
  if (!all) made.set(form, (all = new Map()));
  const known = all.get(grain);
  if (known) return known;
  if (wait) {
    const mesh = cast(form, grain);
    all.set(grain, mesh);
    return mesh;
  }
  if (!pending(form, grain)) later(form, grain, () => (all.has(grain) || all.set(grain, cast(form, grain)), true));
  return null;
}

const NONE = [0, 0, 0] as const;

/**
 * Where things are shown this frame: on a figure's bones, in the studio's picture of it. What is glass comes after
 * everything else (`end`).
 */
export class Shown {
  private readonly glass: (() => void)[] = [];
  /** How much wider the grid of a thing is: less than a figure's, as a thing is all thin walls and small parts. */
  readonly grain: number;

  constructor(
    readonly studio: Studio, readonly bones: Bones,
    /** How coarse the figure is (`grainOf`), and whether what has not been cast yet is waited for. */
    coarse: number, private readonly wait = false,
  ) {
    this.grain = coarse > 1 ? 1.35 : 1;
  }

  /** Draws a piece where `bone` has it, faded by `fade` and taken towards `tint`. False: it has not been cast yet. */
  bit(bit: Bit, bone: M4, fade = 1, tint?: Tint, bend: V3 = NONE): boolean {
    const a = fade * this.bones.here;
    if (a < 0.01) return true;
    const mesh = meshOf(bit.form, this.grain, this.wait);
    if (!mesh) return false;
    const draw = () => this.studio.part(mesh, bone, bit.stuff, bend, bit.root, tint, a);
    if (bit.stuff.clear) this.glass.push(draw);
    else draw();
    return true;
  }

  /** What is of glass, now that everything else is there. */
  end(): void {
    for (const draw of this.glass) draw();
    this.glass.length = 0;
  }
}

// ── What many things are made of ─────────────────────────────────────────────

/** Smooth and a little glazed, as a toy of vinyl. */
export const VINYL: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.42 };
/** Glazed, as enamel or a sweet. */
export const GLAZE: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.8 };
export const METAL: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.88 };
/** Dull: paper, felt, wood. */
export const MATT: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.1 };
/** Wool: soft, with a little of its yarn showing. */
export const WOOL: Stuff = { skin: 2, size: 1.5, depth: 0.22, gloss: 0 };
export const FLUFF: Stuff = { skin: 2, size: 0.8, depth: 0.42, gloss: 0 };

/** From one colour to another along a solid's distance: `a` inside of it by `deep`, `b` at its edge and outside. */
export function shaded(of: Solid, inside: string, edge: string, deep = 3): Paint {
  const [a, b] = [rgb(inside), rgb(edge)];
  return (x, y, z) => mixed(b, a, soft(-of(x, y, z), 0, deep));
}

/** A little lighter where it looks up and darker where it looks down, so that a small thing is round at every size. */
export function rounded(paint: Paint, much = 0.16): Paint {
  return (x, y, z, nx, ny, nz) => {
    const c = paint(x, y, z, nx, ny, nz);
    const k = 1 - much * ny;
    return [c[0] * k, c[1] * k, c[2] * k];
  };
}

export const hex = (c: string): Rgb => rgb(c);
/** A colour as a tint, all the way. */
export const tintOf = (c: string, a = 1): Tint => { const [r, g, b] = rgb(c); return [r, g, b, a]; };
