// Where a mascot looks. Eyes do not glide after things: they jump, rest on something for a moment, and jump on;
// they go first, and the head comes after, if it comes at all. There is one thing at a time that it looks at: the
// pointer while that is up to something, whatever has just happened beside it, something it thought it saw, or
// whoever sits in front of it. It gets used to a thing and looks away, and back once it has forgotten it.
//
// Nothing here draws or keeps time: the engine (owl.ts) says what there is to see, a step at a time, and turns
// eyes and head to what this says. Its numbers come from a stream that is the same for the same seed.

/** What there is to see, and how it is, for one step. */
export interface Sees {
  /** Where the pointer is from its face, −1 to 1 (right and up are +). */
  px: number;
  py: number;
  /** How it is (temper.ts), 0 to 1 each. */
  curiosity: number;
  energy: number;
  /** How much it keeps its eyes off the pointer, 0 to 1: told to be quiet, or sulking. */
  shy: number;
  /** It may look about by itself: no more than its eyes on the pointer where it is to be calm. */
  wanders: boolean;
  /** Its eyes are needed elsewhere: at what it does, at where it goes. It still notices what happens. */
  taken: boolean;
  /** Where its eyes rest between two looks, −1 to 1 (right and up are +); without: ahead. */
  rx?: number;
  ry?: number;
}

export type Focus = "front" | "pointer" | "thing" | "away";

/** A pointer that has gone this far (of the −1 to 1 it is given in) since the eyes last jumped to it is jumped to again. */
const CATCH_UP = 0.1;
/** No two jumps after the pointer sooner than this (s). */
const REFIX_S = 0.09;
/** So interesting it has to be for the eyes to go there, and so little for them to leave. */
const TURNS_TO = 0.4;
const TURNS_FROM = 0.2;
/** The head goes along with a look that is this far from where it points, and comes round lazily to one half as far that lasts. */
const HEAD_FAR = 0.34;
const HEAD_NEAR = 0.16;
const LASTS_S = 0.55;
/** Its eyes go to where they rest once that is this far from where they are, and they have rested for so long (s). */
const RESTS_OFF = 0.12;
const SETTLES_S = 0.45;

export class Gaze {
  /** Where its eyes are sent, −1 to 1, and where its head is. */
  x = 0;
  y = 0;
  hx = 0;
  hy = 0;
  /** How far the eyes go in the jump that began in this step; 0: they rest, or follow. */
  jumped = 0;
  focus: Focus = "front";

  private readonly rnd: () => number;
  /** Seconds the look it is at has lasted, and how long it lasts at most. */
  private held = 0;
  private fix = 0;
  /** Seconds until the head comes after the eyes; negative: it stays. */
  private headIn = -1;
  /** The pointer: where it was, how much it has been up to of late (0 to 1), for how long it has lain still, and how new that it moves is. */
  private wasX = 0;
  private wasY = 0;
  private stirs = 0;
  private lies = 9;
  private fresh = 0;
  /** How used to the pointer it is, 0 to 1, and seconds since its eyes last jumped after it. */
  private bored = 0;
  private refix = 0;
  /** Seconds until it reacts to a pointer that has become interesting; negative: it has not. */
  private reacts = -1;
  /** For how long the pointer has been dull while it looks at it. */
  private dull = 0;
  /** Something that has just happened, and seconds until it looks there. */
  private thing: { x: number; y: number; hold: number; head: boolean; in_: number } | null = null;
  /** Seconds until it next looks about by itself, and looks at the same again. */
  private wander: number;
  private again = 0;
  /** Where its eyes rest when nothing has them. */
  private restX = 0;
  private restY = 0;

  /** `rnd`: numbers from 0 to 1. */
  constructor(rnd: () => number) {
    this.rnd = rnd;
    this.wander = 1.5 + 3 * rnd();
  }

  /** Something happens at x, y (−1 to 1, from its face): it looks there, for about `hold` seconds. `much`: how much it matters, 0 to 2. */
  attend(x: number, y: number, much = 1, hold = 1.4): void {
    if (!(much > 0)) return;
    // What matters little is not looked at while something else has just been.
    if (this.thing && much < 1) return;
    this.thing = { x: clamp(x), y: clamp(y), hold: hold * (0.8 + 0.4 * this.rnd()), head: much >= 0.8 || Math.abs(x) > 0.5, in_: 0.1 + 0.14 * this.rnd() };
  }

  /** Seconds until it does something by itself, as far as it knows: no drawing may be late for it. */
  get before(): number {
    let s = Infinity;
    if (this.thing) s = Math.min(s, this.thing.in_);
    if (this.headIn >= 0) s = Math.min(s, this.headIn);
    if (this.reacts >= 0) s = Math.min(s, this.reacts);
    if (this.focus === "thing" || this.focus === "away") s = Math.min(s, this.fix - this.held);
    else if (this.focus === "front") s = Math.min(s, this.wander);
    return Math.max(0, s);
  }

  /** Looks ahead again, at once: something else has its eyes. */
  rest(): void {
    this.focus = "front";
    this.x = this.y = this.hx = this.hy = 0;
    this.headIn = this.reacts = -1;
    this.thing = null;
    this.held = 0;
  }

  step(dt: number, sees: Sees): void {
    this.jumped = 0;
    const { rnd } = this;
    const tired = 1 - sees.energy;
    [this.restX, this.restY] = [clamp(sees.rx ?? 0), clamp(sees.ry ?? 0)];

    // The pointer: has it moved, is that news, and is it still worth a look?
    const went = Math.hypot(sees.px - this.wasX, sees.py - this.wasY);
    this.wasX = sees.px;
    this.wasY = sees.py;
    if (went > 1e-4) {
      if (this.lies > 1.5) this.fresh = 1;
      this.lies = 0;
      this.stirs = Math.min(1, this.stirs + 2.4 * went);
    } else this.lies += dt;
    this.stirs *= Math.exp(-dt / 0.9);
    this.fresh *= Math.exp(-dt / 1.5);
    const watching = this.focus === "pointer";
    this.bored = clamp01(this.bored + (watching ? dt / (4 + 5 * sees.curiosity) : -dt / 14));
    this.refix += dt;
    this.held += dt;
    const interest = (0.2 + 0.7 * this.stirs + 0.5 * this.fresh) * (1 - this.bored) * (0.6 + 0.8 * sees.curiosity) * (1 - sees.shy) * (this.lies < 6 ? 1 : 0);

    // Something has just happened: that comes before all else, a moment later.
    if (this.thing) {
      this.thing.in_ -= dt;
      if (this.thing.in_ <= 0) {
        const { x, y, hold, head } = this.thing;
        this.thing = null;
        this.look("thing", x, y, hold, head);
      }
    }

    if (sees.taken) {
      // Its eyes are at what it does. What happened beside it is looked at all the same; the rest waits.
      if (this.focus !== "thing") {
        this.focus = "front";
        this.x = this.y = this.hx = this.hy = 0;
        this.headIn = this.reacts = -1;
      } else if (this.held >= this.fix) this.rest();
      this.comes(dt);
      return;
    }

    if (this.focus === "pointer") {
      // It follows in small jumps, the head now and then.
      if (this.refix > REFIX_S && Math.hypot(sees.px - this.x, sees.py - this.y) > CATCH_UP) {
        const far = Math.hypot(sees.px - this.x, sees.py - this.y);
        this.x = sees.px;
        this.y = sees.py;
        this.refix = 0;
        if (far > 0.45) this.jumped = far;
        if (this.headIn < 0 && Math.hypot(this.x - this.hx, this.y - this.hy) > HEAD_NEAR) this.headIn = 0.08 + 0.18 * rnd() + 0.2 * tired;
      }
      this.dull = interest < TURNS_FROM ? this.dull + dt : 0;
      // It has lain still for a while, or it has seen enough of it.
      if (this.dull > 0.5 + 0.9 * this.again || this.bored >= 1) {
        this.dull = 0;
        this.again = rnd();
        // Away from it rather than back to the front, when it has had enough.
        if (this.bored >= 1 && sees.wanders && rnd() < 0.6) this.glance(-Math.sign(sees.px || 1), tired);
        else this.look("front", this.restX, this.restY, 0, true);
        this.wander = this.pause(sees, tired);
      }
    } else if (interest > TURNS_TO && this.focus !== "thing") {
      // It has caught its eye: a moment, and it looks.
      if (this.reacts < 0) this.reacts = 0.1 + 0.16 * rnd() + 0.25 * tired;
      else if ((this.reacts -= dt) <= 0) {
        this.reacts = -1;
        this.dull = 0;
        this.look("pointer", sees.px, sees.py, 0, Math.hypot(sees.px - this.hx, sees.py - this.hy) > HEAD_NEAR);
      }
    } else this.reacts = -1;

    if ((this.focus === "thing" || this.focus === "away") && this.held >= this.fix) {
      // Once more, somewhere near: what was that? Or back to the front.
      if (this.focus === "away" && sees.wanders && this.again < 0.28) {
        this.again = 1;
        this.look("away", clamp(this.x + (rnd() - 0.5) * 0.7), clamp(this.y + (rnd() - 0.3) * 0.5), 0.3 + 0.5 * rnd(), false);
      } else this.look("front", this.restX, this.restY, 0, true);
    } else if (this.focus === "front" && sees.wanders) {
      // What its eyes rest on is somewhere else now: they go there as they would to anything, once they have rested.
      if (this.held > SETTLES_S && Math.hypot(this.restX - this.x, this.restY - this.y) > RESTS_OFF) {
        this.look("front", this.restX, this.restY, 0, true);
      } else if ((this.wander -= dt) <= 0) {
        this.again = rnd();
        this.glance(rnd() < 0.5 ? -1 : 1, tired);
        this.wander = this.pause(sees, tired);
      }
    }
    this.comes(dt);
  }

  /** The head comes after the eyes: at once to a look that is far off, lazily to one that lasts. */
  private comes(dt: number): void {
    if (this.headIn >= 0) {
      this.headIn -= dt;
      if (this.headIn < 0) {
        this.hx = this.x;
        this.hy = this.y;
      }
      return;
    }
    const off = Math.hypot(this.x - this.hx, this.y - this.hy);
    if (this.focus !== "away" && off > HEAD_NEAR && this.held > LASTS_S) this.headIn = 0.05 + 0.2 * this.rnd();
  }

  /** The eyes go to x, y; the head after them if it is `head`'s business, or the look is far off. */
  private look(focus: Focus, x: number, y: number, fix: number, head: boolean): void {
    this.jumped = Math.hypot(x - this.x, y - this.y);
    this.focus = focus;
    this.x = x;
    this.y = y;
    this.held = 0;
    this.fix = fix;
    this.refix = 0;
    const far = Math.hypot(x - this.hx, y - this.hy);
    // A look about is the eyes' own, unless it is meant to take the head along.
    this.headIn = head || (focus !== "away" && far > HEAD_FAR) ? 0.07 + 0.15 * this.rnd() : -1;
  }

  /** A look to one side by itself: mostly level, now and then up, seldom down at its feet; the eyes alone more often than not. */
  private glance(side: number, tired: number): void {
    const r = this.rnd();
    const x = side * (0.35 + 0.6 * this.rnd());
    const y = r < 0.6 ? -0.1 + 0.3 * this.rnd() : r < 0.88 ? 0.35 + 0.4 * this.rnd() : -0.5 - 0.3 * this.rnd();
    this.look("away", x, y, 0.4 + 0.9 * this.rnd() + 0.6 * tired, Math.abs(x) > 0.62 && this.rnd() < 0.55);
  }

  /** How long it looks ahead before it next looks about: longer the less it wants to know, and the more tired it is. */
  private pause(sees: Sees, tired: number): number {
    return (2.2 + 5.5 * this.rnd()) * (1.45 - 0.9 * sees.curiosity) * (1 + 0.8 * tired);
  }
}

const clamp = (v: number): number => Math.max(-1, Math.min(1, v));
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
