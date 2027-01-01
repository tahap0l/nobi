// Where the figures are lit and photographed: one WebGL canvas a page, out of sight, in which one mascot after the
// other is drawn and from which its picture is taken over into the canvas it belongs in. No library: two programs, a
// soft light from the upper left, the sky above, what the floor throws back, and the island's own light at the edges.

import type { Mesh } from "./cast";
import { STRIDE } from "./cast";

/** How far away the eye is that looks, in units: far enough that nothing bulges, near enough that it is a thing in a room. */
const AWAY = 360;

export type M4 = Float32Array;

const LIGHT = `
precision highp float;
uniform vec3 uGlow;
uniform vec2 uEdge;
uniform vec4 uNear[4];
uniform float uDay;
varying vec3 vAt;
varying vec3 vN;
const vec3 KEY = vec3(-0.48, -0.66, 0.58);
const vec3 FILL = vec3(0.78, -0.12, 0.5);
// How much of the sky a ball of that size leaves, and how much of the lamp.
vec2 hidden(vec3 n) {
  float sky = 1.0;
  float lamp = 1.0;
  for (int i = 0; i < 4; i++) {
    float r = uNear[i].w;
    if (r <= 0.0) break;
    vec3 d = uNear[i].xyz - vAt;
    float l = length(d);
    vec3 u = d / l;
    float k = clamp(r / l, 0.0, 1.0);
    sky *= 1.0 - 0.62 * k * k * clamp(0.35 + dot(n, u), 0.0, 1.0);
    // Past the ball, seen from the lamp: soft, as a large lamp has it.
    float along = dot(d, KEY);
    float off = sqrt(max(l * l - along * along, 0.0));
    lamp *= 1.0 - 0.72 * smoothstep(r * 1.12, r * 0.5, off) * smoothstep(0.0, r * 0.7, along);
  }
  return vec2(sky, lamp);
}
vec3 shown(vec3 c) {
  // Bright places give way softly instead of running white, as on film.
  // The strongest of its three parts says how far, so that an amber stays amber.
  float m = max(max(c.r, c.g), max(c.b, 0.001));
  c = mix(c * ((1.0 - exp(-1.5 * m)) / m), 1.0 - exp(-1.5 * max(c, 0.0)), 0.25);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
vec3 lit(vec3 base, vec3 n, float sky, float gloss, float sheen) {
  vec3 v = normalize(vec3(0.0, 0.0, ${AWAY.toFixed(1)}) - vAt);
  vec2 left = hidden(n);
  sky *= left.x;
  float wrap = 0.38;
  float key = clamp((dot(n, KEY) + wrap) / (1.0 + wrap), 0.0, 1.0);
  key = key * key * (3.0 - 2.0 * key) * left.y;
  float up = 0.5 - 0.5 * n.y;
  // In the shade a colour gets deeper, not greyer.
  vec3 deep = base * base * 0.6 + base * vec3(0.17, 0.14, 0.2);
  vec3 air = mix(vec3(0.62, 0.46, 0.42), vec3(0.86, 0.95, 1.14), up) * (0.62 + 0.14 * uDay);
  vec3 c = mix(deep, base, 0.35 + 0.65 * sky) * air * (0.25 + 0.75 * sky);
  c += base * key * vec3(1.22, 1.13, 1.02);
  c += base * max(dot(n, FILL), 0.0) * vec3(0.2, 0.24, 0.34) * sky;
  float away = 1.0 - max(dot(n, v), 0.0);
  float rim = away * away * away;
  // Down and fur catch the light at their edges; what is glazed throws the lamp back.
  c += (base * 0.7 + 0.06) * rim * sheen * (0.5 + 0.5 * up) * sky;
  vec3 h = normalize(KEY + v);
  float shine = pow(max(dot(n, h), 0.0), mix(18.0, 190.0, gloss));
  c += vec3(1.0, 0.97, 0.92) * shine * mix(0.05, 1.25, gloss) * left.y;
  c += vec3(0.7, 0.82, 1.0) * rim * gloss * 0.5 * up;
  float side = smoothstep(0.35, 1.0, away) * smoothstep(-0.55, 0.9, dot(n, normalize(vec3(0.62, 0.42, -0.1))));
  c += uGlow * side * uEdge.x;
  return c;
}
`;

const VERTEX = `
attribute vec3 aAt;
attribute vec3 aN;
attribute vec3 aC;
attribute vec2 aMore;
uniform mat4 uBone;
uniform mat4 uView;
uniform vec3 uBend;
uniform vec3 uRoot;
varying vec3 vAt;
varying vec3 vN;
varying vec3 vC;
varying vec3 vHome;
varying float vSky;
vec3 swung(vec3 p, vec3 a) {
  vec2 s = vec2(sin(a.x), cos(a.x));
  p.yz = vec2(p.y * s.y + p.z * s.x, p.z * s.y - p.y * s.x);
  s = vec2(sin(a.y), cos(a.y));
  p.xz = vec2(p.x * s.y + p.z * s.x, p.z * s.y - p.x * s.x);
  s = vec2(sin(a.z), cos(a.z));
  p.xy = vec2(p.x * s.y - p.y * s.x, p.y * s.y + p.x * s.x);
  return p;
}
void main() {
  vec3 by = uBend * aMore.y;
  vec3 at = uRoot + swung(aAt - uRoot, by);
  vec4 world = uBone * vec4(at, 1.0);
  vAt = world.xyz;
  vN = mat3(uBone[0].xyz, uBone[1].xyz, uBone[2].xyz) * swung(aN, by);
  vC = aC;
  vHome = aAt;
  vSky = aMore.x;
  gl_Position = uView * world;
}
`;

const CLAY = `${LIGHT}
varying vec3 vC;
varying vec3 vHome;
varying float vSky;
uniform vec4 uSkin;
uniform vec4 uTint;
uniform float uFade;
uniform float uMarks;
float grain(vec3 p) {
  p = fract(p * vec3(0.1031, 0.11369, 0.13787));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(grain(i), grain(i + vec3(1, 0, 0)), f.x), mix(grain(i + vec3(0, 1, 0)), grain(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(grain(i + vec3(0, 0, 1)), grain(i + vec3(1, 0, 1)), f.x), mix(grain(i + vec3(0, 1, 1)), grain(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Rows of round tips, each over the roots of the next, as feathers lie.
float tips(vec3 p, float size) {
  float many = floor(190.0 / size);
  float a = atan(p.x, p.z) / 6.2831853 * many;
  float row = p.y / (size * 0.8);
  float r = floor(row) - 1.0;
  vec2 q = vec2(fract(a + 0.5 * mod(r, 2.0)) - 0.5, (row - r) * 0.5);
  // The one that began a row higher lies on top, as far as its round end reaches.
  float over = length(vec2(q.x * 1.75, max(q.y - 0.5, 0.0) * 2.1));
  if (over > 0.94) q.y = (row - r - 1.0) * 0.5;
  return q.y - 0.55 * q.x * q.x;
}
float high(vec3 p) {
  // A wing is flat: its feathers run down it, not round it.
  if (uSkin.x > 2.5) return tips(vec3(p.x * 0.05, p.y, 0.64), uSkin.y);
  if (uSkin.x < 1.5) return tips(p, uSkin.y);
  return noise(p * vec3(1.0, 0.34, 1.0) * uSkin.y) + 0.5 * noise(p * vec3(2.1, 0.7, 2.1) * uSkin.y);
}
void main() {
  vec3 n = normalize(vN);
  vec3 c = vC;
  float sky = vSky;
  if (uSkin.x > 0.5 && uSkin.w > 0.01) {
    float e = 0.55;
    float h = high(vHome);
    vec3 g = vec3(high(vHome + vec3(e, 0, 0)) - h, high(vHome + vec3(0, e, 0)) - h, high(vHome + vec3(0, 0, e)) - h) / e;
    float flat1 = 1.0 - 0.85 * smoothstep(0.55, 0.95, abs(n.y));
    g = clamp(g, -0.5, 0.5);
    n = normalize(n - g * uSkin.z * uSkin.w * flat1);
    c *= 1.0 + (h - 0.5) * 0.34 * uSkin.w * flat1 * (uSkin.x > 1.5 && uSkin.x < 2.5 ? 0.5 : 1.0);
  }
  if (uMarks > 0.0) c = mix(c, c * c * 0.9 + c * vec3(0.3, 0.2, 0.14), uMarks * smoothstep(0.62, 0.8, high(vHome)) * uSkin.w);
  c = mix(c, uTint.rgb, uTint.a);
  gl_FragColor = vec4(shown(lit(c, n, sky, uEdge.y, uSkin.x > 0.5 ? 1.0 : 0.45)), 1.0) * uFade;
}
`;

// An eye: a dome whose skin is reckoned here. Lids, joy and hearts are the same curves as in the drawn eye (owl.ts `drawEye`).
const EYE = `${LIGHT}
varying vec3 vHome;
varying vec3 vC;
varying float vSky;
uniform vec3 uIris;
uniform vec3 uRim;
uniform vec3 uPupil;
uniform vec3 uLid;
uniform vec3 uFace;
uniform vec3 uLine;
uniform vec4 uLook;
uniform vec4 uShape;
uniform vec4 uMood;
uniform vec4 uMore;
uniform vec3 uToEye;
uniform float uFade;
float heart(vec2 p, float s) {
  p /= s;
  p.y += 0.06;
  float a = abs(p.x);
  return length(vec2(p.x, p.y + 0.3 * sqrt(a) - 0.02)) - 0.44;
}
void main() {
  vec2 p = vHome.xy;
  float side = uShape.z;
  float R = uShape.y;
  float px = uMore.w;
  vec3 n = normalize(vN);
  // The iris lies behind the glass: looked at from the side it lies further in.
  vec2 deep = uToEye.xy / max(uToEye.z, 0.35) * (0.34 * max(0.0, 1.0 - dot(p, p)));
  vec2 q = p - deep;
  float far = length(q);
  vec3 c = uRim;
  float in1 = 1.0 - smoothstep(1.0 - px, 1.0 + px, far);
  float ray = 0.5 + 0.5 * sin(atan(q.y, q.x) * 22.0 + 3.0 * sin(atan(q.y, q.x) * 7.0));
  vec3 iris = uIris * (0.5 + 0.74 * smoothstep(-0.9, 0.95, q.y)) * (1.0 - 0.45 * smoothstep(0.62, 1.0, far));
  iris *= 1.0 + 0.16 * (ray - 0.5) * smoothstep(0.35, 0.7, far);
  iris += uIris * 0.35 * smoothstep(0.55, 0.0, length(q - vec2(0.1, 0.62)));
  c = mix(c, iris, in1);
  // The pupil.
  float pr = uLook.z;
  vec2 o = uLook.xy;
  vec2 u = (q - o) / vec2(max(pr * uLook.w, 0.001), max(pr * (1.0 + 0.18 * uMore.x), 0.001));
  float pd = (length(u) - 1.0) * pr;
  c = mix(c, uPupil, (1.0 - smoothstep(-px, px, pd)) * step(0.02, pr));
  if (uMood.z > 0.02) c = mix(c, vec3(1.0, 0.08, 0.2), 1.0 - smoothstep(-px, px, heart(q - vec2(0.0, 0.04), 1.5 * uMood.z)));
  if (uMood.w > 0.02) {
    float a = atan(q.y, q.x) - uMore.z;
    float s = abs(fract(far * 2.5 - a / 6.2831853) - 0.5) * 0.4;
    c = mix(c, mix(iris, uPupil, 1.0 - smoothstep(0.06, 0.06 + 2.0 * px, s)), uMood.w * in1);
  }
  // The upper lid's shade on what is under it.
  float t = 0.5 - 0.5 * p.x * side / R;
  // Wide open it is out of sight; shut it covers the rim as well.
  float y0 = mix(R + 0.02, -R - 0.06, uMood.x);
  float ds = uMood.y * 0.55;
  float yin = y0 + ds;
  float yout = y0 - ds;
  float bow = 0.5 * (yin + yout) + 0.22 * (1.0 - min(1.0, abs(uMood.y)));
  float lid = (1.0 - t) * (1.0 - t) * yout + 2.0 * t * (1.0 - t) * bow + t * t * yin;
  float under = p.y - lid;
  float seen = length(p);
  c *= 0.5 + 0.5 * smoothstep(-0.05, 0.62, under + 0.18);
  c *= 1.0 - 0.35 * smoothstep(R - 0.16, R, seen);
  vec3 v = normalize(vec3(0.0, 0.0, ${AWAY.toFixed(1)}) - vAt);
  vec2 left = hidden(n);
  float key = clamp(dot(n, KEY) * 0.5 + 0.5, 0.0, 1.0);
  vec3 e = c * (0.66 + 0.62 * key * left.y) * (0.6 + 0.4 * left.x);
  // A window and a lamp in it: the glass is round, so they go a little way with the head and no further.
  vec2 w = p - vec2(-0.33, -0.4) + 0.3 * uToEye.xy;
  float win = 1.0 - smoothstep(0.25, 0.25 + 2.0 * px, length(w * vec2(1.05, 0.92) + 0.14 * w.yx));
  float lamp = 1.0 - smoothstep(0.1, 0.1 + 2.0 * px, length(p - vec2(0.3, 0.36) + 0.22 * uToEye.xy));
  e = mix(e, vec3(1.25), (win * 0.96 + lamp * 0.6) * (1.0 - 0.7 * uMood.w));
  e += vec3(0.5, 0.62, 0.8) * pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.5;
  e += uGlow * uEdge.x * 0.12 * pow(1.0 - max(dot(n, v), 0.0), 2.0);
  // What is skin: the lid from above, joy from below.
  float skin = 1.0 - smoothstep(-px, px, under);
  float shut = 1.0 - smoothstep(0.0, 0.14, uMood.x);
  vec3 cover = uLid * mix(1.0, 0.82, smoothstep(0.35, 0.0, -under));
  vec3 s1 = lit(cover, n, vSky, 0.0, 0.6);
  float happy = uShape.w;
  float a2 = R + 1.0 / 11.0;
  float ctrl = -0.76;
  float K = (a2 * a2 * (0.3 - ctrl)) / (2.0 * 0.82 * 0.82);
  float mid = 0.5 * (0.3 + ctrl);
  float apex = happy < 0.6 ? mix(R + 0.1, mid, smoothstep(0.0, 0.6, happy)) : mix(mid, -1.7 * R, smoothstep(0.6, 1.0, happy));
  float cheek = p.y - (apex + K * (p.x / a2) * (p.x / a2));
  float joy = smoothstep(-px, px, cheek) * step(0.005, happy);
  float arc = smoothstep(0.45, 0.75, happy);
  vec3 out1 = mix(e, s1, skin);
  float lash = (1.0 - smoothstep(uMore.y - px, uMore.y + px, abs(under))) * step(0.03, uMood.x) * step(uMood.x + 0.3 * step(0.05, abs(uMood.y)), 1.27);
  out1 = mix(out1, uLine, lash * 0.9);
  // Shut, a line that rests.
  float rest = p.y - (-uMood.y * 0.25 * p.x * side / 0.82 + 0.28 * (1.0 - (p.x / 0.82) * (p.x / 0.82)));
  float line1 = (1.0 - smoothstep(uMore.y * 1.25 - px, uMore.y * 1.25 + px, abs(rest))) * step(abs(p.x), 0.84);
  out1 = mix(out1, uLine, line1 * shut);
  vec3 s2 = lit(uFace, n, vSky, 0.0, 0.6);
  out1 = mix(out1, s2, joy);
  out1 = mix(out1, uLine, joy * 0.0 + (1.0 - arc) * step(0.005, happy) * (1.0 - smoothstep(uMore.y - px, uMore.y + px, abs(cheek))) * step(seen, R));
  float smile = p.y - (mid + (0.3 - mid) * (p.x / 0.82) * (p.x / 0.82));
  float wide = uMore.y * 1.9;
  float end = length(max(vec2(abs(p.x) - 0.8, 0.0), 0.0));
  out1 = mix(out1, uLine, arc * (1.0 - smoothstep(wide - px, wide + px, length(vec2(smile * 0.72, end)))));
  float edge = 1.0 - smoothstep(R - 1.5 * px, R + 0.5 * px, seen);
  gl_FragColor = vec4(shown(out1), 1.0) * edge * uFade;
}
`;

/** What a part is made of. */
export interface Stuff {
  /** 0 clay, 1 down or feathers, 2 fur, 3 the feathers of a wing. */
  skin: 0 | 1 | 2 | 3;
  /** How large its tips are, or how fine its hair; and how deep. */
  size: number;
  depth: number;
  /** 0 dull to 1 glazed. */
  gloss: number;
  /** How dark the tips of its feathers are, 0 to 1. */
  marks?: number;
}

export interface Lamp {
  /** The island's own light: its colour and how strong it is. */
  glow: readonly [number, number, number];
  strong: number;
  /** 1 before a light page. */
  day: number;
}

export interface EyeLook {
  iris: readonly number[]; rim: readonly number[]; pupil: readonly number[]; lid: readonly number[]; face: readonly number[]; line: readonly number[];
  /** Where the pupil is, how large, how much of a slit. */
  at: readonly [number, number]; size: number; slit: number; isSlit: number;
  /** The rim's radius against the iris's; which eye (−1, 1). */
  around: number; side: number;
  open: number; slant: number; happy: number; love: number; spiral: number; turn: number;
  /** How thick a lash is, against the iris. */
  lash: number;
}

interface Program {
  it: WebGLProgram;
  at(name: string): WebGLUniformLocation | null;
}

interface Kept {
  data: WebGLBuffer;
  index: WebGLBuffer;
  n: number;
  type: number;
}

/** Whether the processor does a graphics card's work here: by its name, as the system gives it. */
function isBare(gl: WebGLRenderingContext): boolean {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return /llvmpipe|softpipe|swiftshader|software|basic render|swrast/i.test(name);
}

export class Studio {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGLRenderingContext;
  private clay!: Program;
  private eye!: Program;
  private readonly kept = new Map<Mesh, Kept>();
  private dome!: Mesh;
  private now: Program | null = null;
  private lamp: Lamp | null = null;
  private view = new Float32Array(16);
  /** The pictures taken so far in this go, and where the next one goes. */
  lost = false;
  /** No graphics card: fewer corners, no smoothing of its own, and a picture somewhat larger than it is needed. */
  readonly bare: boolean;
  private units = 1;
  /** What takes light away from the part that comes next: x, y, z and how large, four of them. */
  readonly near = new Float32Array(16);

  private constructor(canvas: HTMLCanvasElement, gl: WebGLRenderingContext, bare: boolean) {
    this.canvas = canvas;
    this.gl = gl;
    this.bare = bare;
    this.set();
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { this.kept.clear(); this.set(); this.lost = false; });
  }

  /** Null where the computer can't: the mascots are drawn flat there. */
  static open(): Studio | null {
    try {
      const look = (antialias: boolean) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 64;
        const gl = canvas.getContext("webgl", { alpha: true, antialias, depth: true, stencil: false, premultipliedAlpha: true, powerPreference: "low-power" });
        return gl && { canvas, gl };
      };
      let it = look(true);
      if (!it) return null;
      const bare = isBare(it.gl);
      if (bare) {
        it.gl.getExtension("WEBGL_lose_context")?.loseContext();
        it = look(false);
      }
      return it && new Studio(it.canvas, it.gl, bare);
    } catch (err) {
      console.error("[nobi] no studio for the mascots", err);
      return null;
    }
  }

  private set(): void {
    const { gl } = this;
    this.clay = this.program(VERTEX, CLAY);
    this.eye = this.program(VERTEX, EYE);
    this.dome = dome();
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.getExtension("OES_element_index_uint");
  }

  private program(vertex: string, fragment: string): Program {
    const { gl } = this;
    const it = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const one = gl.createShader(type)!;
      gl.shaderSource(one, text);
      gl.compileShader(one);
      if (!gl.getShaderParameter(one, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(one) ?? "shader");
      gl.attachShader(it, one);
    }
    ["aAt", "aN", "aC", "aMore"].forEach((name, i) => gl.bindAttribLocation(it, i, name));
    gl.linkProgram(it);
    if (!gl.getProgramParameter(it, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(it) ?? "program");
    const known = new Map<string, WebGLUniformLocation | null>();
    return { it, at: (name) => { let l = known.get(name); if (l === undefined) known.set(name, (l = gl.getUniformLocation(it, name))); return l; } };
  }

  /** A clean sheet of so many pixels for `wide` by `high` units, with their middle in its middle. */
  begin(w: number, h: number, wide: number, high: number, lamp: Lamp, middle = 0): void {
    const { gl, canvas } = this;
    if (canvas.width < w || canvas.height < h) {
      canvas.width = Math.max(canvas.width, w);
      canvas.height = Math.max(canvas.height, h);
    }
    gl.viewport(0, canvas.height - h, w, h);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, canvas.height - h, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const v = this.view;
    v.fill(0);
    v[0] = 2 / wide;
    v[5] = -2 / high;
    v[10] = -1 / 200;
    v[11] = -1 / AWAY;
    v[13] = (2 * middle) / high;
    v[15] = 1;
    this.lamp = lamp;
    this.now = null;
    this.units = wide / w;
  }

  private use(p: Program): void {
    if (this.now === p) return;
    const { gl, lamp } = this;
    this.now = p;
    gl.useProgram(p.it);
    gl.uniformMatrix4fv(p.at("uView"), false, this.view);
    gl.uniform3fv(p.at("uGlow"), lamp!.glow as unknown as number[]);
    gl.uniform1f(p.at("uDay"), lamp!.day);
  }

  private bind(mesh: Mesh): Kept {
    const { gl } = this;
    let k = this.kept.get(mesh);
    if (!k) {
      k = { data: gl.createBuffer()!, index: gl.createBuffer()!, n: mesh.index.length, type: mesh.index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
      gl.bindBuffer(gl.ARRAY_BUFFER, k.data);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, k.index);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);
      this.kept.set(mesh, k);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, k.data);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, k.index);
    for (const [i, n, off] of [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 2, 9]] as const) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, off * 4);
    }
    return k;
  }

  part(mesh: Mesh, bone: M4, stuff: Stuff, bend: readonly number[] = NONE, root: readonly number[] = NONE, tint: readonly number[] = CLEAR, fade = 1): void {
    const { gl, clay } = this;
    this.use(clay);
    const k = this.bind(mesh);
    gl.frontFace(mirrors(bone) ? gl.CCW : gl.CW);
    gl.uniformMatrix4fv(clay.at("uBone"), false, bone);
    gl.uniform4fv(clay.at("uNear"), this.near);
    gl.uniform3f(clay.at("uBend"), bend[0], bend[1], bend[2]);
    gl.uniform3f(clay.at("uRoot"), root[0], root[1], root[2]);
    // So small that nobody sees a hair of it, it only flickers.
    const fine = Math.max(0, Math.min(1, (1.15 - this.units) / 0.55));
    gl.uniform4f(clay.at("uSkin"), stuff.skin, stuff.size, stuff.depth, fine);
    gl.uniform2f(clay.at("uEdge"), this.lamp!.strong, stuff.gloss);
    gl.uniform4f(clay.at("uTint"), tint[0], tint[1], tint[2], tint[3]);
    gl.uniform1f(clay.at("uFade"), fade);
    gl.uniform1f(clay.at("uMarks"), stuff.marks ?? 0);
    gl.drawElements(gl.TRIANGLES, k.n, k.type, 0);
  }

  eyeball(bone: M4, size: number, look: EyeLook, fade = 1): void {
    const { gl, eye } = this;
    this.use(eye);
    const k = this.bind(this.dome);
    gl.frontFace(mirrors(bone) ? gl.CW : gl.CCW);
    gl.uniformMatrix4fv(eye.at("uBone"), false, bone);
    gl.uniform4fv(eye.at("uNear"), this.near);
    gl.uniform3f(eye.at("uBend"), 0, 0, 0);
    gl.uniform3f(eye.at("uRoot"), 0, 0, 0);
    gl.uniform2f(eye.at("uEdge"), this.lamp!.strong, 1);
    const three = (name: string, v: readonly number[]) => gl.uniform3f(eye.at(name), v[0], v[1], v[2]);
    three("uIris", look.iris); three("uRim", look.rim); three("uPupil", look.pupil); three("uLid", look.lid); three("uFace", look.face); three("uLine", look.line);
    gl.uniform4f(eye.at("uLook"), look.at[0], look.at[1], look.size, look.slit);
    gl.uniform4f(eye.at("uShape"), 1, look.around, look.side, look.happy);
    gl.uniform4f(eye.at("uMood"), look.open, look.slant, look.love, look.spiral);
    gl.uniform4f(eye.at("uMore"), look.isSlit, look.lash, look.turn, Math.max(0.012, (0.75 * this.units) / size));
    // The way to whoever looks, as the eye has it.
    const [x, y, z] = [-bone[12], -bone[13], AWAY - bone[14]];
    const along = (c: number) => { const l = Math.hypot(bone[c], bone[c + 1], bone[c + 2]) || 1; return (bone[c] * x + bone[c + 1] * y + bone[c + 2] * z) / l; };
    const [a, b, c] = [along(0), along(4), along(8)];
    const l = Math.hypot(a, b, c) || 1;
    gl.uniform3f(eye.at("uToEye"), a / l, b / l, c / l);
    gl.uniform1f(eye.at("uFade"), fade);
    gl.drawElements(gl.TRIANGLES, k.n, k.type, 0);
  }
}

/** Whether it turns left into right. */
const mirrors = (m: M4): boolean =>
  m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0;

const NONE = [0, 0, 0] as const;
const CLEAR = [0, 0, 0, 0] as const;
/** How far an eye's glass stands out, against its radius. */
export const BULGE = 0.42;

/** An eye's glass: 1 is the iris's radius, and it reaches a little further for its rim. */
function dome(): Mesh {
  const rings = 12;
  const round = 36;
  const R = 1.24;
  const data: number[] = [];
  const index: number[] = [];
  const high = (r: number) => BULGE * Math.sqrt(Math.max(0, 1 - (r / (R * 1.06)) ** 2));
  for (let i = 0; i <= rings; i++) {
    const r = (R * i) / rings;
    for (let j = 0; j < round; j++) {
      const a = (j / round) * Math.PI * 2;
      const slope = (BULGE * r) / ((R * 1.06) ** 2 * Math.sqrt(Math.max(0.02, 1 - (r / (R * 1.06)) ** 2)));
      const l = Math.hypot(slope, 1);
      data.push(r * Math.cos(a), r * Math.sin(a), high(r), (Math.cos(a) * slope) / l, (Math.sin(a) * slope) / l, 1 / l, 1, 1, 1, 1, 0);
      if (i < rings) {
        const [p, q] = [i * round + j, i * round + ((j + 1) % round)];
        index.push(p, q, p + round, q, q + round, p + round);
      }
    }
  }
  return { data: new Float32Array(data), index: new Uint16Array(index) };
}
