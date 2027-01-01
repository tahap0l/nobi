// Where the figures are lit and photographed: one WebGL canvas a page, out of sight, in which one mascot after the
// other is drawn and from which its picture is taken over into the canvas it belongs in. No library: two programs, a
// soft light from the upper left, the sky above, what the floor throws back, and the island's own light at the edges.

import type { Mesh } from "./cast";
import { STRIDE } from "./cast";
import { facing, front, type Solid } from "./solids";

/** How far away the eye is that looks, in units: far enough that nothing bulges, near enough that it is a thing in a room. */
export const AWAY = 360;

export type M4 = Float32Array;

const LIGHT = `
precision highp float;
uniform vec3 uGlow;
uniform vec2 uEdge;
uniform vec4 uNear[4];
uniform float uDay;
uniform sampler2D uShade;
uniform mat4 uSun;
uniform float uCast;
uniform vec4 uSpot;
uniform vec3 uSpotLight;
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
float deep(vec2 at) {
  vec4 c = texture2D(uShade, at);
  return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 0.0));
}
// What stands between a place and the lamp: looked up in the picture the lamp has of it, in a ring, as a large lamp's shadow is soft.
float shaded(vec3 n) {
  vec4 p = uSun * vec4(vAt + n * 1.1, 1.0);
  vec3 q = p.xyz * 0.5 + 0.5;
  float here = q.z - 0.0045;
  float sum = 0.0;
  const float R = ${(3.1 / 256).toFixed(5)};
  for (int i = 0; i < 9; i++) {
    float a = float(i) * 2.3999632;
    vec2 o = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 9.0) * R;
    sum += smoothstep(-0.006, 0.0015, deep(q.xy + o) - here);
  }
  return sum / 9.0;
}
vec3 shown(vec3 c) {
  // Bright places give way softly instead of running white, as on film.
  // The strongest of its three parts says how far, so that an amber stays amber.
  float m = max(max(c.r, c.g), max(c.b, 0.001));
  c = mix(c * ((1.0 - exp(-1.16 * m)) / m), 1.0 - exp(-1.16 * max(c, 0.0)), 0.22);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
vec3 lit(vec3 base, vec3 n, float sky, float gloss, float sheen) {
  vec3 v = normalize(vec3(0.0, 0.0, ${AWAY.toFixed(1)}) - vAt);
  vec2 left = hidden(n);
  if (uCast > 0.5) left.y = mix(0.26, 1.0, shaded(n));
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
  // A small light of its own near by: a screen, a flame, a firefly.
  if (uSpot.w > 0.0) {
    vec3 to = uSpot.xyz - vAt;
    float far = length(to);
    float near = max(0.0, 1.0 - far / uSpot.w);
    c += (base * 0.85 + 0.05) * uSpotLight * near * near * (0.3 + 0.7 * max(dot(n, to / max(far, 0.001)), 0.0));
  }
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
uniform vec2 uGlass;
uniform vec2 uFades;
uniform vec4 uUpTo;
uniform float uThin;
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
  // Only there below a plane of its own: what is poured into something.
  if (uUpTo.xyz != vec3(0.0) && dot(vHome, uUpTo.xyz) > uUpTo.w) discard;
  vec3 n = normalize(vN);
  // The far side of glass is looked at from within: it faces whoever looks through it.
  if (uGlass.x > 0.0 && !gl_FrontFacing) n = -n;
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
  if (uMarks > 0.0) c = mix(c, c * c * 0.5 + c * vec3(0.34, 0.25, 0.18), uMarks * smoothstep(0.62, 0.8, high(vHome)) * uSkin.w);
  c = mix(c, uTint.rgb, uTint.a);
  vec3 l = lit(c, n, sky, uEdge.y, uSkin.x > 0.5 ? 1.0 : 0.45);
  l = mix(l, c * 1.15 + c * c * 0.5, uGlass.y);
  float a = 1.0;
  // Clear towards one end only: not at all at the first height, all the way at the second.
  float clear = uGlass.x;
  if (uFades.x != uFades.y) { float t = clamp((vHome.y - uFades.x) / (uFades.y - uFades.x), 0.0, 1.0); clear *= t * t * (3.0 - 2.0 * t); }
  if (uGlass.x > 0.0) {
    // Glass shows most of itself where one looks along it, and the lamp in it.
    vec3 v = normalize(vec3(0.0, 0.0, ${AWAY.toFixed(1)}) - vAt);
    float away = 1.0 - max(dot(n, v), 0.0);
    float shine = pow(max(dot(n, normalize(KEY + v)), 0.0), 160.0) + 0.5 * pow(max(dot(n, normalize(FILL + v)), 0.0), 60.0);
    a = clamp(1.0 - clear + clear * (0.9 * (uThin > 0.5 ? pow(away, 6.0) : away * away) + shine), 0.0, 1.0);
    // Its far side is seen through its near one: much weaker, or it would stand before what is in it.
    if (!gl_FrontFacing) a *= 0.3;
    // What is all light and clear is light in the air: most where one looks through the middle of it, nothing at its edge.
    if (uGlass.y > 0.99) { a = clear * pow(1.0 - away, 2.2) * (gl_FrontFacing ? 1.0 : 0.0); l = c; }
    l += vec3(1.0) * shine * 0.9;
  }
  gl_FragColor = vec4(shown(l), 1.0) * uFade * a;
}
`;

// What is painted on a face: a mouth that smiles, talks and yawns, and cheeks that blush. It lies on a patch of the head itself.
const PAINT = `${LIGHT}
varying vec3 vHome;
varying vec3 vC;
varying float vSky;
uniform vec3 uLine;
uniform vec3 uInside;
uniform vec3 uTongue;
uniform vec4 uMouth;
uniform vec4 uHow;
uniform float uFade;
void main() {
  // vC.xy: where on the patch, in units, from its middle.
  vec2 p = vC.xy;
  float px = uHow.z;
  vec3 n = normalize(vN);
  vec4 c = vec4(0.0);
  if (uHow.w > 0.5) {
    float r = length(p * vec2(1.0, 1.55)) / uMouth.x;
    float a = uMouth.y * smoothstep(1.0, 0.25, r);
    c = vec4(lit(uLine, n, 1.0, 0.0, 0.4), 1.0) * a;
    gl_FragColor = vec4(shown(c.rgb / max(a, 0.001)), 1.0) * a * uFade;
    return;
  }
  float w = uMouth.x;
  float open = uMouth.y;
  float curl = uMouth.z;
  float two = uMouth.w;
  float u = clamp(abs(p.x) / w, 0.0, 1.0);
  // One bow, or two that meet under the nose; its corners go up with joy.
  float bow = curl * (1.0 - u * u);
  float pair = curl * 0.8 * sin(3.14159 * u) - curl * 0.1;
  float y = mix(bow, pair, two * (1.0 - min(1.0, open * 4.0))) - curl * 0.5;
  float end = max(abs(p.x) - w, 0.0);
  float thick = uHow.x;
  float line = 1.0 - smoothstep(thick - px, thick + px, length(vec2(end, p.y - y)));
  float tall = open * uHow.y;
  float hole = 0.0;
  if (open > 0.02) {
    vec2 q = vec2(p.x / (w * (0.74 + 0.12 * open)), (p.y - 0.42 * tall) / (tall * 0.62 + 0.7));
    float d = (length(q) - 1.0) * min(w * 0.74, tall * 0.62 + 0.7);
    hole = 1.0 - smoothstep(-px, px, d);
    vec3 in1 = mix(uInside, uTongue, smoothstep(0.1, 0.22, 1.0 - length((p - vec2(0.0, 0.95 * tall)) / vec2(w * 0.55, tall * 0.5 + 0.3))));
    in1 *= 0.55 + 0.45 * smoothstep(-1.0, 0.6, q.y);
    c = vec4(in1, 1.0) * hole;
    line *= 1.0 - min(1.0, open * 6.0);
  }
  c = mix(c, vec4(uLine, 1.0), line);
  gl_FragColor = vec4(shown(c.rgb / max(c.a, 0.001)), 1.0) * c.a * uFade;
}
`;

const DEPTH = `
precision highp float;
void main() {
  vec3 c = fract(gl_FragCoord.z * vec3(1.0, 255.0, 65025.0));
  gl_FragColor = vec4(c - c.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0), 1.0);
}
`;
/** How many places wide the lamp's picture is. */
const SHADE = 256;
const unit = (v: readonly number[]): [number, number, number] => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };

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
uniform float uLamp;
float heart(vec2 p, float s) {
  p /= s;
  p.y += 0.06;
  float a = abs(p.x);
  return length(vec2(p.x, p.y + 0.3 * sqrt(a) - 0.02)) - 0.44;
}
void main() {
  if (vSky < 0.5) {
    gl_FragColor = vec4(shown(lit(mix(uRim, uLid, 0.35), normalize(vN), 0.7, 0.2, 0.3)), 1.0) * uFade * (1.0 - max(smoothstep(0.45, 0.7, uShape.w), 1.0 - smoothstep(0.0, 0.14, uMood.x)));
    return;
  }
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
  e = mix(e, c * 1.35 + uIris * 0.12, uLamp);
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
  float apex = happy < 0.52 ? mix(R + 0.1, mid, smoothstep(0.0, 0.52, happy)) : mix(mid, -1.7 * R, smoothstep(0.52, 0.76, happy));
  float cheek = p.y - (apex + K * (p.x / a2) * (p.x / a2));
  float joy = smoothstep(-px, px, cheek) * step(0.005, happy);
  float arc = smoothstep(0.45, 0.7, happy);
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
  // Closed there is no glass and no rim: its skin runs out into the face round it.
  float closed = max(arc, shut);
  float edge = mix(1.0 - smoothstep(R * 1.02, R * 1.02 + px, seen), 1.0 - smoothstep(0.84 * R, 1.01 * R, seen), closed);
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
  /** Glass and water: how much of what is behind it shows, 0 to 1. It is drawn after everything else. */
  clear?: number;
  /** Glass so thin that only its very rim shows, and the lamp in it: an empty bowl. */
  thin?: boolean;
  /** It gives light of its own, 0 to 1. All of that and `clear`: a light in the air, as strong in its middle as it is clear. */
  glows?: number;
  /** What is clear is so towards one end only: not at all at the first height, all the way at the second (in its own frame). */
  fades?: readonly [number, number];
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
  /** It shines by itself, as on a screen, 0 to 1. */
  lamp?: number;
}

export interface MouthLook {
  line: readonly number[]; inside: readonly number[]; tongue: readonly number[];
  /** Half its width, how far open (0..1) and how high that is, how far its corners go up, how much it is two bows under a nose (0..1), how thick its line. */
  wide: number; open: number; tall: number; curl: number; two: number; thick: number;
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

/** So wide a line no card draws: it is the limit of Mesa's drawing without one (llvmpipe, softpipe, lavapipe). */
const NO_CARDS_LINE = 255;

/** Whether the processor does a graphics card's work here: by its name, or by what it can do where WebKit keeps the name to itself. */
function isBare(gl: WebGLRenderingContext): boolean {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const line = gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE) as Float32Array | null;
  return /llvmpipe|softpipe|swiftshader|software|basic render|swrast/i.test(name) || line?.[1] === NO_CARDS_LINE;
}

export class Studio {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGLRenderingContext;
  private clay!: Program;
  private eye!: Program;
  private paint!: Program;
  private shade: { program: Program; frame: WebGLFramebuffer; picture: WebGLTexture } | null = null;
  /** What is drawn now is only what the lamp sees: where things are, for their shadows. */
  shading = false;
  private cast = false;
  private sun = new Float32Array(16);
  private readonly kept = new Map<Mesh, Kept>();
  private dome!: Mesh;
  private now: Program | null = null;
  private lamp: Lamp | null = null;
  private view = new Float32Array(16);
  private gone = false;
  /** What it is on now, in the sheet: x, y, width and height. */
  private port: readonly [number, number, number, number] = [0, 0, 0, 0];
  /** No graphics card: fewer corners, and no smoothing of its own. */
  readonly bare: boolean;
  /** So many times as large as it is needed a picture is taken: where nothing smooths its edges, making it smaller does. */
  readonly larger: number;
  private units = 1;
  /** What takes light away from the part that comes next: x, y, z and how large, four of them. */
  readonly near = new Float32Array(16);
  /** A small light of its own in the picture: where, how far it reaches, and its colour. */
  private readonly spotAt = new Float32Array(4);
  private readonly spotLight = new Float32Array(3);

  private constructor(canvas: HTMLCanvasElement, gl: WebGLRenderingContext, bare: boolean) {
    this.canvas = canvas;
    this.gl = gl;
    this.bare = bare;
    this.larger = gl.getContextAttributes()?.antialias ? 1 : bare ? 1.2 : 2;
    this.set();
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.gone = true; });
    canvas.addEventListener("webglcontextrestored", () => { this.kept.clear(); this.set(); this.gone = false; });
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

  /** The graphics have started anew, and nothing is there to draw with: a moment before its event says so, too. */
  get lost(): boolean {
    return this.gone || this.gl.isContextLost();
  }

  private set(): void {
    const { gl } = this;
    this.clay = this.program(VERTEX, CLAY);
    this.eye = this.program(VERTEX, EYE);
    this.paint = this.program(VERTEX, PAINT);
    this.dome = dome();
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.getExtension("OES_element_index_uint");
    this.shade = this.bare ? null : this.darkroom();
  }

  /** Where the lamp's own picture is taken. Without one the head's shadow is reckoned as a ball's. */
  private darkroom(): { program: Program; frame: WebGLFramebuffer; picture: WebGLTexture } | null {
    const { gl } = this;
    const picture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHADE, SHADE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [what, how] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, what, how);
    const frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SHADE, SHADE);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // As the lamp sees it: from where the light comes, straight on, 190 units wide.
    const key = unit([-0.48, -0.66, 0.58]);
    const right = unit([key[2], 0, -key[0]]);
    const up: readonly [number, number, number] = [key[1] * right[2] - key[2] * right[1], key[2] * right[0] - key[0] * right[2], key[0] * right[1] - key[1] * right[0]];
    for (let c = 0; c < 3; c++) {
      this.sun[4 * c] = right[c] / 95;
      this.sun[4 * c + 1] = up[c] / 95;
      this.sun[4 * c + 2] = -key[c] / 110;
    }
    this.sun[15] = 1;
    return ok ? { program: this.program(VERTEX, DEPTH), frame, picture } : null;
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
    // Two rows more than it needs, and empty: a picture that is made smaller takes in a little of what is beside it.
    if (canvas.width < w + 2 || canvas.height < h + 2) {
      canvas.width = Math.max(canvas.width, w + 2);
      canvas.height = Math.max(canvas.height, h + 2);
    }
    this.port = [0, canvas.height - h, w, h];
    gl.viewport(0, canvas.height - h, w, h);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, canvas.height - h - 2, w + 2, h + 2);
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
    this.cast = false;
    this.spotAt.fill(0);
    this.units = wide / w;
  }

  /** Takes the lamp's picture of what `draw` draws: from then on that throws its shadow, until the next clean sheet. */
  shadows(draw: () => void): void {
    const { gl, shade } = this;
    if (!shade) return;
    const at = this.port;
    gl.bindFramebuffer(gl.FRAMEBUFFER, shade.frame);
    gl.viewport(0, 0, SHADE, SHADE);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.shading = true;
    this.now = null;
    draw();
    this.shading = false;
    this.now = null;
    this.cast = true;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.viewport(at[0], at[1], at[2], at[3]);
  }

  private use(p: Program): void {
    if (this.now === p) return;
    const { gl, lamp } = this;
    this.now = p;
    gl.useProgram(p.it);
    gl.uniformMatrix4fv(p.at("uView"), false, this.shading ? this.sun : this.view);
    if (this.shading) return;
    gl.uniform1f(p.at("uCast"), this.cast ? 1 : 0);
    if (this.cast) {
      gl.uniformMatrix4fv(p.at("uSun"), false, this.sun);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.shade!.picture);
      gl.uniform1i(p.at("uShade"), 0);
    }
    gl.uniform3fv(p.at("uGlow"), lamp!.glow as unknown as number[]);
    gl.uniform1f(p.at("uDay"), lamp!.day);
    gl.uniform4fv(p.at("uSpot"), this.spotAt);
    gl.uniform3fv(p.at("uSpotLight"), this.spotLight);
  }

  /**
   * A small light of its own for this picture, which everything near it takes: what a screen throws on whoever sits
   * before it. `reach` is how far it goes; its colour is as the studio reckons with light, and may be brighter than 1.
   */
  spot(at: readonly [number, number, number], light: readonly [number, number, number], reach: number): void {
    this.spotAt.set([at[0], at[1], at[2], reach]);
    this.spotLight.set(light);
    this.now = null;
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

  part(mesh: Mesh, bone: M4, stuff: Stuff, bend: readonly number[] = NONE, root: readonly number[] = NONE, tint: readonly number[] = CLEAR, fade = 1, upTo: readonly number[] = CLEAR): void {
    const { gl } = this;
    if (this.shading && (stuff.clear || fade < 0.5)) return;
    const clay = this.shading ? this.shade!.program : this.clay;
    this.use(clay);
    const k = this.bind(mesh);
    gl.frontFace(mirrors(bone) ? gl.CCW : gl.CW);
    gl.uniformMatrix4fv(clay.at("uBone"), false, bone);
    gl.uniform4fv(clay.at("uNear"), this.near);
    gl.uniform3f(clay.at("uBend"), bend[0], bend[1], bend[2]);
    gl.uniform3f(clay.at("uRoot"), root[0], root[1], root[2]);
    if (this.shading) return gl.drawElements(gl.TRIANGLES, k.n, k.type, 0);
    // So small that nobody sees a hair of it, it only flickers.
    const fine = Math.max(0, Math.min(1, (1.15 - this.units) / 0.55));
    gl.uniform4f(clay.at("uSkin"), stuff.skin, stuff.size, stuff.depth, fine);
    gl.uniform2f(clay.at("uEdge"), this.lamp!.strong, stuff.gloss);
    gl.uniform4f(clay.at("uTint"), tint[0], tint[1], tint[2], tint[3]);
    gl.uniform1f(clay.at("uFade"), fade);
    gl.uniform1f(clay.at("uMarks"), stuff.marks ?? 0);
    gl.uniform2f(clay.at("uGlass"), stuff.clear ?? 0, stuff.glows ?? 0);
    gl.uniform1f(clay.at("uThin"), stuff.thin ? 1 : 0);
    gl.uniform2f(clay.at("uFades"), stuff.fades?.[0] ?? 0, stuff.fades?.[1] ?? 0);
    gl.uniform4f(clay.at("uUpTo"), upTo[0], upTo[1], upTo[2], upTo[3]);
    if (!stuff.clear) return gl.drawElements(gl.TRIANGLES, k.n, k.type, 0);
    // Its far side first, then the near one. Glass hides nothing; what only lets a little light through (a fin, a veil)
    // does, or the far side of the glass it is in, which comes after it, would be drawn over it.
    gl.depthMask(stuff.clear < 0.5);
    gl.cullFace(gl.FRONT);
    gl.drawElements(gl.TRIANGLES, k.n, k.type, 0);
    gl.cullFace(gl.BACK);
    gl.drawElements(gl.TRIANGLES, k.n, k.type, 0);
    gl.depthMask(true);
  }

  /** A mouth on its patch of the head. */
  mouth(patch: Mesh, bone: M4, look: MouthLook, fade = 1): void {
    this.painted(patch, bone, look.line, look.inside, look.tongue, [look.wide, look.open, look.curl, look.two], [look.thick, look.tall, 0.6 * this.units, 0], fade);
  }

  /** A cheek, `r` wide and so red. */
  cheek(patch: Mesh, bone: M4, color: readonly number[], r: number, much: number, fade = 1): void {
    this.painted(patch, bone, color, color, color, [r, much, 0, 0], [0, 0, this.units, 1], fade);
  }

  private painted(patch: Mesh, bone: M4, line: readonly number[], inside: readonly number[], tongue: readonly number[], mouth: readonly number[], how: readonly number[], fade: number): void {
    const { gl, paint } = this;
    this.use(paint);
    const k = this.bind(patch);
    gl.frontFace(mirrors(bone) ? gl.CCW : gl.CW);
    gl.uniformMatrix4fv(paint.at("uBone"), false, bone);
    gl.uniform4fv(paint.at("uNear"), this.near);
    gl.uniform3f(paint.at("uBend"), 0, 0, 0);
    gl.uniform3f(paint.at("uRoot"), 0, 0, 0);
    gl.uniform2f(paint.at("uEdge"), 0, 0);
    gl.uniform3f(paint.at("uLine"), line[0], line[1], line[2]);
    gl.uniform3f(paint.at("uInside"), inside[0], inside[1], inside[2]);
    gl.uniform3f(paint.at("uTongue"), tongue[0], tongue[1], tongue[2]);
    gl.uniform4f(paint.at("uMouth"), mouth[0], mouth[1], mouth[2], mouth[3]);
    gl.uniform4f(paint.at("uHow"), how[0], how[1], how[2], how[3]);
    gl.uniform1f(paint.at("uFade"), fade);
    gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, k.n, k.type, 0);
    gl.depthMask(true);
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
    gl.uniform1f(eye.at("uLamp"), look.lamp ?? 0);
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

/** A patch of a solid's front round x, y, `lift` off it: what is painted on it lies as the solid does. Its colour is where on it a place is. */
export function patch(of: Solid, x: number, y: number, rx: number, ry: number, lift = 0.35): Mesh {
  const [nx, ny] = [16, 12];
  const data: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const [u, v] = [(2 * i) / nx - 1, (2 * j) / ny - 1];
      const [px, py] = [x + u * rx, y + v * ry];
      const z = front(of, px, py, 90, Number.NaN);
      const at = Number.isNaN(z) ? 0 : z;
      const n = facing(of, px, py, at, 0.8);
      data.push(px + n[0] * lift, py + n[1] * lift, at + n[2] * lift, n[0], n[1], n[2], u * rx, v * ry, 0, 1, 0);
      if (i < nx && j < ny) {
        const a = j * (nx + 1) + i;
        index.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
      }
    }
  }
  return { data: new Float32Array(data), index: new Uint16Array(index) };
}

/** An eye's glass: 1 is the iris's radius, and it reaches a little further for its rim. */
function dome(): Mesh {
  const rings = 12;
  const round = 36;
  const R = 1.13;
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
  // Its side goes back into the head, so that it is a ball and no button when it is seen from there.
  const base = data.length / STRIDE;
  for (const z of [high(R), -1.1]) for (let j = 0; j < round; j++) {
    const a = (j / round) * Math.PI * 2;
    data.push(R * Math.cos(a), R * Math.sin(a), z, Math.cos(a), Math.sin(a), 0.15, 1, 1, 1, 0, 0);
  }
  for (let j = 0; j < round; j++) {
    const [p, q] = [base + j, base + ((j + 1) % round)];
    index.push(p, q, p + round, q, q + round, p + round);
  }
  return { data: new Float32Array(data), index: new Uint16Array(index) };
}
