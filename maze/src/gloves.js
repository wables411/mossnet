// Gloves, the way a shooter has them: one pair of hands, and a glove that is BUILT, not painted. A sport glove is
// cut from panels and sewn: a stretch fabric back, a leather palm, strips of mesh up the sides of every finger
// (the fourchettes), a cap over each fingertip, rubber ribs across the back of each finger, a moulded guard over
// the knuckles, cord piping where the back's panels meet, a strap across the wrist with a rubber pull tab, a knit
// cuff. All of that is laid out here on the hand itself, from where its own bones are: for every point of the
// surface the shader finds which finger it is on, how far along and how far round, or where on the back or the
// palm it lies, and from that which panel it belongs to, how high that panel stands (which becomes relief: the
// light catches seams, ribs and stitches) and what it is made of (how matt, how worn).
//
// A pair is a colourway on that construction: the colours of its panels, the cloth of its back, the print on it.
// The pairs are this game's own (the black pair he starts with, the eight places, and one a wallet alone unlocks).
//
// A pair is earned by getting out of a maze for the first time: the pair for maze N (GLOVES[N]).
import * as THREE from '../lib/three.module.js?v=88cddb5c';

const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
// main: the cloth of the back. panel: the back's side panels, the fingertip caps, the strap. trim: piping, the pull
// tab, the stitching. mesh: the sides of the fingers and the cuff. palm: the leather. guard: the rubber (knuckles,
// finger ribs). print: what is printed on the back's cloth (0 none, 1 camouflage, 2 weave, 3 grain, 4 chevrons,
// 5 twill, 6 stripes, 7 a run of colour from cuff to fingertips, 8 scales) in colours a and b. wear: 0 new .. 1 old.
export const GLOVES = [
  { id: 'field', name: 'Field Black', need: 0, main: 0x3a3d40, panel: 0x232426, trim: 0x8a9a45, mesh: 0x1c1d1f, palm: 0x4a443d, guard: 0x1a1a1c, print: 0, a: 0x3a3d40, b: 0x3a3d40, wear: 0.55 },
  { id: 'mosscamo', mark: 'feint', name: 'Moss Camo', need: 1, main: 0x6f8238, panel: 0x2c3320, trim: 0xd9c67a, mesh: 0x252b1a, palm: 0x8c7a55, guard: 0x1e2315, print: 1, a: 0x34461f, b: 0xa8ad68, wear: 0.6 },
  { id: 'crimson', mark: 'radbro', name: 'Olive Plate', need: 2, main: 0x66752f, panel: 0x111210, trim: 0x0d0e0c, mesh: 0x0e0f0e, palm: 0x23261c, guard: 0x55642a, print: 3, a: 0x47541f, b: 0x76863a, wear: 0.8 },
  { id: 'bone', mark: 'feint', name: 'Bone Leather', need: 3, main: 0xd6cab0, panel: 0xa89470, trim: 0x6a4a2c, mesh: 0x8a7a5c, palm: 0xb9a57e, guard: 0x5a4630, print: 3, a: 0xa8946f, b: 0xd9cdb4, wear: 0.7 },
  { id: 'hazard', mark: 'smiley', name: 'Remilia White', need: 4, main: 0xf1efe8, panel: 0xdad7ce, trim: 0xf5d312, mesh: 0xc9c6bd, palm: 0xe4e0d6, guard: 0xf5d312, print: 0, a: 0xf1efe8, b: 0xf1efe8, wear: 0.25 },
  { id: 'carbon', mark: 'lawb', name: 'Red Lawbster', need: 5, main: 0xdc2a18, panel: 0x7c120c, trim: 0xbfe6e2, mesh: 0x5c0d09, palm: 0x8e1b12, guard: 0x4a0a07, print: 8, a: 0x9c170e, b: 0xff5a30, wear: 0.3 },
  { id: 'tiger', mark: 'radbro', name: 'Tiger Stripe', need: 6, main: 0xff6a00, panel: 0xf05a00, trim: 0x0d0805, mesh: 0x1a0f07, palm: 0x2a1c12, guard: 0xff7a0a, print: 6, a: 0x0d0805, b: 0xff6a00, wear: 0.3 },
  { id: 'fade', mark: 'lawb', name: 'Dusk Run', need: 7, main: 0xd9338f, panel: 0x24276a, trim: 0xf2c23a, mesh: 0x1c1e55, palm: 0x35305a, guard: 0x191b47, print: 7, a: 0x3a4be0, b: 0xf08a3a, wear: 0.2 },
  { id: 'snake', mark: 'moss', name: 'Swamp Scale', need: 8, main: 0x13a05a, panel: 0x0c3a23, trim: 0xc9e86a, mesh: 0x0a2c17, palm: 0x26382b, guard: 0x08200f, print: 8, a: 0x073a22, b: 0x7fe09a, wear: 0.4 },
  // not a maze's pair (need -1): his only while a connected wallet holds what its mark asks for
  { id: 'remilia', mark: 'smiley', name: 'Remilia Yellow', need: -1, main: 0xf5d312, panel: 0x1b1b1d, trim: 0x0e0e10, mesh: 0x1c1c1e, palm: 0x2c2a27, guard: 0x141416, print: 0, a: 0xf5d312, b: 0xf5d312, wear: 0.3 },
];
export const gloveOf = id => GLOVES.find(g => g.id === id) || GLOVES[0];
// the pairs a player has: the first, and one for each maze got out of (records.fastest holds a time for each)
// A pair is also his for as long as a connected wallet holds something of the collection its mark belongs to
// (asked of the chains by the site with the moss perks: main.js checkPerks). what: said in the satchel.
export const GLOVE_HOLDS = {
  smiley: { set: 'cult', what: 'any Milady Cult Coin' },
  radbro: { set: 'radbro2', what: 'a Radbro Webring V2' },
  feint: { set: 'gardenbold', what: 'a Cigawrette' },
  lawb: { set: 'lawb', what: 'a Lawbster (any of the lawb collections)' },
};
export const glovesHeld = (records, held = {}) => GLOVES.filter(g => !g.need || (records.fastest && records.fastest[g.need]) || (GLOVE_HOLDS[g.mark] && held[GLOVE_HOLDS[g.mark].set] > 0));

// The hand's own measurements, for the glove to be cut to: every finger's joints and tip and how thick it is, in
// the hand's own space (metres: x along the fingers from the wrist, y to the thumb's side, z out of the palm).
//   mesh: the arm's skinned surface, at rest. bones: [thumb, index, middle, ring, little], three bones each.
//   toHand: a point of the world -> the hand's own space
export function handAnatomy(mesh, bones, toHand) {
  const J = [], R = [];
  const pos = mesh.geometry.attributes.position, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, sk = mesh.skeleton;
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  const lead = i => { let b = 0, bw = -1; for (let k = 0; k < 4; k++) { const x = sw.getComponent(i, k); if (x > bw) { bw = x; b = si.getComponent(i, k); } } return sk.bones[b]; };
  const owner = new Map(); bones.forEach((f, fi) => f.forEach((b, bi) => owner.set(b, fi * 3 + bi)));
  const mine = bones.map(() => [[], [], []]);
  for (let i = 0; i < pos.count; i++) { const o = owner.get(lead(i)); if (o === undefined) continue; v.fromBufferAttribute(pos, i); mesh.localToWorld(v); mine[Math.floor(o / 3)][o % 3].push(toHand(v.clone())); }
  bones.forEach((f, fi) => {
    const p = f.map(b => toHand(b.getWorldPosition(new THREE.Vector3())));
    const ax = p[2].clone().sub(p[1]).normalize();
    // the fingertip: as far as the last bone's own surface goes along it, less the roundness of the end
    let far = 0.015; const d = [];
    for (const q of mine[fi][2]) { const t = w.copy(q).sub(p[2]).dot(ax); far = Math.max(far, t); d.push(w.copy(q).sub(p[2]).addScaledVector(ax, -t).length()); }
    for (const q of mine[fi][1]) { const a2 = v.copy(p[2]).sub(p[1]).normalize(), t = w.copy(q).sub(p[1]).dot(a2); d.push(w.copy(q).sub(p[1]).addScaledVector(a2, -t).length()); }
    d.sort((a, b) => a - b);
    const r = d.length ? d[Math.floor(d.length * 0.6)] : 0.009;
    J.push(p[0], p[1], p[2], p[2].clone().addScaledVector(ax, Math.max(0.012, far - r * 0.8))); R.push(r);
  });
  // which way the back of the thumb faces: away from the middle of the palm
  const palmMid = J[8].clone().multiplyScalar(0.5); palmMid.z += 0.02;
  const tAx = J[2].clone().sub(J[1]).normalize(), tb = J[1].clone().add(J[2]).multiplyScalar(0.5).sub(palmMid); tb.addScaledVector(tAx, -tb.dot(tAx)).normalize();
  return { J, R, thumbBack: tb };
}

// what both the vertex and the fragment stage need: which finger a point is on, and where on it
const GEO = /* glsl */`
uniform vec3 uJ[20];        // each finger's root, two joints and tip: thumb, index, middle, ring, little
uniform float uFR[5];       // how thick each is (its radius)
uniform vec3 uThumbBack;
const float DECAL = 0.074;      // how wide the patch on the back of the hand is (all the back there is: from the wrist strap to over the knuckles, printed across the guard)
const float DECAL_X = 0.0655;   // how far from the wrist its middle lies
const float PALM_DECAL = 0.036; // the same mark printed in the palm: how wide, and where (from the wrist, toward the thumb)
const vec2 PALM_AT = vec2(0.054, 0.004);
const float KNUCKLE = 0.019;   // the knuckles lie this far behind the roots of the fingers (the rig's first joints are at the webs)
// gF: which finger (-1: none, the body of the hand). gS: metres along it from its root. gL: its length. gS1, gS2:
// where its two joints are. gPhi: the angle round it from the middle of its back. gRad: its radius. gD: how far from its bone
float gF, gS, gL, gS1, gS2, gPhi, gRad, gD;
float segD(vec3 p, vec3 a, vec3 b, out float t) { vec3 ab = b - a; t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); return length(p - a - ab * t); }
void gloveFinger(vec3 P) {
  gF = -1.0; gS = 0.0; gL = 0.08; gS1 = 0.04; gS2 = 0.06; gPhi = 0.0; gRad = 0.009; gD = 1.0;
  float best = 1.75;
  for (int f = 0; f < 5; f++) {
    vec3 a = uJ[f * 4], b = uJ[f * 4 + 1], c = uJ[f * 4 + 2], e = uJ[f * 4 + 3];
    float l0 = length(b - a), l1 = length(c - b), l2 = length(e - c), t0, t1, t2;
    float d0 = segD(P, a, b, t0), d1 = segD(P, b, c, t1), d2 = segD(P, c, e, t2);
    float d = d0, s = t0 * l0; vec3 ax = (b - a) / l0, cp = a + (b - a) * t0;
    if (d1 < d) { d = d1; s = l0 + t1 * l1; ax = (c - b) / l1; cp = b + (c - b) * t1; }
    if (d2 <= d) { d = d2; s = l0 + l1 + t2 * l2 + max(0.0, dot(P - e, (e - c) / l2)); ax = (e - c) / l2; cp = c + (e - c) * t2; }
    float r = uFR[f], from = (f == 0 ? 0.7 : 0.02) * l0, score = d / r;
    if (s > from && score < best) {
      best = score; gF = float(f); gS = s - from; gL = l0 + l1 + l2 - from + r * 0.8; gS1 = l0 - from; gS2 = l0 + l1 - from; gRad = r; gD = d;
      vec3 back = f == 0 ? uThumbBack : vec3(0.0, 0.0, -1.0);
      vec3 dors = normalize(back - ax * dot(back, ax)), lat = cross(ax, dors), q = P - cp;
      gPhi = atan(dot(q, lat), dot(q, dors));
    }
  }
}
// where the roots of the fingers are, across the hand: x at this y (they lie on an arc, the middle finger's furthest out)
float rootX(float y) {
  vec3 a = uJ[4], b = uJ[8], c = uJ[12], d = uJ[16];
  if (y > b.y) return mix(b.x, a.x, clamp((y - b.y) / (a.y - b.y), 0.0, 1.3));
  if (y > c.y) return mix(c.x, b.x, (y - c.y) / (b.y - c.y));
  return mix(d.x, c.x, clamp((y - d.y) / (c.y - d.y), -0.3, 1.0));
}
// how far the glove stands off the hand it is on (the broad shapes only: the cloth's thickness, the knuckle guard,
// the strap), metres
float gloveSwell(vec3 P, float zN) {
  float h = 0.0011;
  if (gF < 0.0 && zN < 0.2) {
    float g = 0.0;
    for (int i = 1; i < 5; i++) { vec3 k = uJ[i * 4]; vec2 q = (P.xy - k.xy - vec2(-KNUCKLE, 0.0)) / vec2(0.013, 0.0085); g = max(g, 1.0 - dot(q, q)); }
    h += 0.0024 * smoothstep(0.0, 0.7, g);
    h += 0.0012 * smoothstep(0.014, 0.011, abs(P.x - 0.016));
  }
  return h;
}
`;

const GLSL = /* glsl */`
uniform vec4 uGlove;        // x: print, y: how worn, z: +1 right hand, -1 left, w: unused
uniform vec3 uCMain, uCPanel, uCTrim, uCMesh, uCPalm, uCGuard, uCA, uCB;
uniform sampler2D uMark;    // the mark on the pull tab (its own colours; alpha: where it is)
uniform sampler2D uDecal;   // the patch sewn on the back of the hand (its own colours; alpha: where it is)
varying vec3 vHandP, vHandN;
float gMask = 0.0, gRough = 0.8, gMetal = 0.0, gHt = 0.0, gAO = 1.0;
float gHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gHash(i), gHash(i + vec3(1, 0, 0)), f.x), mix(gHash(i + vec3(0, 1, 0)), gHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(gHash(i + vec3(0, 0, 1)), gHash(i + vec3(1, 0, 1)), f.x), mix(gHash(i + vec3(0, 1, 1)), gHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float line(float d, float w) { return 1.0 - smoothstep(w * 0.55, w, abs(d)); }
// a thing with an edge. sd: its signed distance (inside negative). Returns how far it is in (0 out .. 1 well in),
// and puts a shadow just outside its edge
float raised(float sd, float bevel) { gAO *= 1.0 - 0.38 * smoothstep(0.0022, 0.0, sd) * step(0.0, sd); return smoothstep(0.0, -bevel, sd); }
// a sewn seam along sd = 0: the cut itself, and a row of stitches a millimetre and a half to one side
vec3 gThread;
void seam(float sd, float along, inout vec3 col, float side) {
  gHt -= 0.00035 * line(sd, 0.0007); col *= 1.0 - 0.55 * line(sd, 0.0006);
  float a = sd - side * 0.0016, fw = fwidth(along) / 0.0024;
  float dash = mix(step(fract(along / 0.0024), 0.62), 0.62, clamp(fw * 1.3 - 0.3, 0.0, 1.0));
  float st = line(a, 0.00055) * dash;
  col = mix(col, gThread, st * 0.85); gHt += 0.00018 * st;
}
// the cloth of the back, and what is printed on it
vec3 backCloth(vec3 P) {
  int pr = int(uGlove.x + 0.5);
  vec3 c = uCMain;
  if (pr == 1) {            // camouflage: three colours in soft-edged blots
    float n1 = gNoise(P * 55.0), n2 = gNoise(P * 104.0 + 11.0);
    c = mix(c, uCA, smoothstep(0.5, 0.55, n1)); c = mix(c, uCB, smoothstep(0.63, 0.67, n2));
  } else if (pr == 2) {     // a two-colour weave: fat threads over and under
    vec2 q = P.xy * 420.0, f = fract(q), id = floor(q);
    float over = mod(id.x + id.y, 2.0), t = over > 0.5 ? abs(f.x - 0.5) : abs(f.y - 0.5);
    c = mix(uCMain, uCA, smoothstep(0.12, 0.5, t)); gHt += 0.00012 * (0.5 - t);
    float d = abs(fract((P.x + P.y) * 38.0) - 0.5); c = mix(c, uCB, smoothstep(0.44, 0.48, d) * 0.9);
  } else if (pr == 3) {     // grain: one colour, mottled as hide is
    float g = gNoise(P * 240.0) * 0.6 + gNoise(P * 650.0) * 0.4;
    c = mix(uCA, uCB, smoothstep(0.25, 0.7, g)); gHt += 0.00012 * g; gRough -= 0.25;
  } else if (pr == 4) {     // chevrons, as on a barrier: black on yellow, pointing at the fingers
    float s = fract((P.x - abs(P.y - 0.004) * 0.9) * 46.0);
    c = mix(uCB, uCA, smoothstep(0.46, 0.5, s) - smoothstep(0.96, 1.0, s));
  } else if (pr == 5) {     // a twill: each tow catching the light along its length
    vec2 q = P.xy * 560.0, f = fract(q), id = floor(q);
    float tw = mod(id.x + id.y * 2.0, 4.0) < 2.0 ? f.x : f.y, sh = sin(tw * 3.14159);
    c = mix(uCA, uCB, sh * 0.8) * 0.6 + uCMain * 0.4; gRough -= 0.35 * sh; gMetal = 0.45; gHt += 0.0001 * sh;
  } else if (pr == 6) {     // stripes across the hand, broken and forked
    float w = gNoise(P * 30.0) * 5.0 + gNoise(P * 100.0) * 1.6, s = sin(P.x * 145.0 + w);
    float st = smoothstep(0.25, 0.4, s) * smoothstep(0.2, 0.5, gNoise(P * 48.0 + 5.0) + 0.25);
    c = mix(mix(uCMain, uCB, smoothstep(-1.0, 0.2, s) * 0.45), uCA, st);
  } else if (pr == 7) {     // one colour running into the next, cuff to fingertips
    float t = clamp((P.x - 0.01) / 0.17 + (gNoise(P * 30.0) - 0.5) * 0.1, 0.0, 1.0);
    c = t < 0.5 ? mix(uCMain, uCA, smoothstep(0.0, 0.5, t)) : mix(uCA, uCB, smoothstep(0.5, 1.0, t));
    gRough -= 0.3; gMetal = 0.3;
  } else if (pr == 8) {     // scales, each lit along its free edge
    vec2 g = vec2(P.x, P.y * 1.6) * 210.0; g.y += mod(floor(g.x), 2.0) * 0.5;
    vec2 f = fract(g) - 0.5; float d = length(vec2(f.x * 1.15 + 0.2, f.y)), rim = smoothstep(0.42, 0.56, d);
    c = mix(mix(uCMain, uCB, smoothstep(0.0, 0.5, f.x + 0.35) * 0.4), uCA, rim); gHt += 0.00022 * (1.0 - rim) * (0.5 + f.x); gRough -= 0.4 * (1.0 - rim);
  }
  // knit: the cloth's own fine rib, whatever is printed on it
  float kn = sin(P.y * 5200.0) * sin(P.x * 3100.0);
  gHt += 0.00005 * kn; return c * (0.94 + 0.08 * kn);
}
// the mesh up the sides of the fingers: a net of small holes
vec3 meshCloth(vec2 q) {
  vec2 g = q * 900.0; g.x += mod(floor(g.y), 2.0) * 0.5; vec2 f = fract(g) - 0.5;
  float hole = smoothstep(0.34, 0.22, length(f));
  float far = clamp(fwidth(q.x) * 900.0 * 1.2, 0.0, 1.0); hole = mix(hole, 0.3, far);
  gHt -= 0.00012 * hole; gRough = 0.95; return uCMesh * (1.0 - 0.6 * hole);
}
// leather: its colour, its grain, a little shine on the high points of the grain
vec3 leather(vec3 P, vec3 base) {
  // (the grain is finer than a pixel from any way off: it is let go of as it gets there, or it crawls)
  float px = length(fwidth(P)), k1 = clamp(1.6 - px * 520.0, 0.0, 1.0), k2 = clamp(1.6 - px * 1300.0, 0.0, 1.0);
  float g = mix(0.5, gNoise(P * 520.0), k1) * 0.55 + mix(0.5, gNoise(P * 1300.0), k2) * 0.45, big = gNoise(P * 70.0);
  gHt += 0.00009 * g; gRough = 0.62 - 0.2 * g + 0.15 * big; return base * (0.82 + 0.2 * g + 0.12 * big);
}
vec3 rubber(vec3 P, vec3 base) { gRough = 0.42 + 0.12 * gNoise(P * 400.0); return base * (0.9 + 0.2 * gNoise(P * 160.0)); }

vec3 gloveColour(vec3 P, vec3 N) {
  vec3 col; gHt = 0.0; gAO = 1.0; gRough = 0.9; gMetal = 0.0;
  gThread = mix(uCTrim, vec3(0.75), 0.25);
  gloveFinger(P);
  if (gF >= 0.0) {
    // ---- a finger: s along it, w round it from the middle of its back
    float s = gS, w = gPhi * gRad, ap = abs(gPhi), tip = gL - s, thumb = step(gF, 0.5);
    float zb = 0.98, zp = 2.25;                      // where the back panel ends and where the palm's begins, radians round
    float capS = 0.02 + 0.004 * cos(gPhi);            // the cap over the fingertip: this far back from the tip
    if (ap < zb) {
      col = backCloth(P);
      // the rubber ribs across the back of each bone of the finger; the joints between are left as cloth, pleated
      float a0 = 0.004, a1 = gS1 - 0.007, b0 = gS1 + 0.007, b1 = min(gS2 - 0.004, gL - capS - 0.004);
      float hw = gRad * 0.68;
      for (int k = 0; k < 2; k++) {
        float lo = k == 0 ? a0 : b0, hi = k == 0 ? a1 : b1, n = k == 0 ? (thumb > 0.5 ? 2.0 : 3.0) : 2.0;
        if (hi - lo < 0.006 || s < lo || s > hi) continue;
        float pitch = (hi - lo) / n, u = (fract((s - lo) / pitch) - 0.5) * pitch;
        float sd = sdBox(vec2(u, w), vec2(pitch * 0.36, hw), 0.0016), in_ = raised(sd, 0.0011);
        col = mix(col, rubber(P, uCGuard), in_); gHt += 0.0011 * in_;
        // a slot of the trim's colour let into each rib
        float slot = line(u, 0.0007) * step(abs(w), hw * 0.62) * in_; col = mix(col, uCTrim, slot); gHt -= 0.00025 * slot;
      }
      float pl = (1.0 - smoothstep(0.004, 0.0065, abs(s - gS1))) * (0.5 + 0.5 * cos((s - gS1) * 2094.0));
      gHt += 0.0003 * pl; col *= 1.0 - 0.18 * (1.0 - smoothstep(0.004, 0.0065, abs(s - gS1))) * (1.0 - pl);
    } else if (ap < zp) {
      col = meshCloth(vec2(s, w));
    } else {
      // the palm's side of the finger: leather, folded at the joints, with breathing holes
      col = leather(P, uCPalm);
      float cr = line(s - gS1, 0.0013) + line(s - gS2, 0.0011);
      gHt -= 0.00045 * cr; col *= 1.0 - 0.3 * cr;
      vec2 g = vec2(s, (3.14159 - ap) * gRad) / 0.0034; vec2 f = fract(g) - 0.5;
      float hole = smoothstep(0.2, 0.12, length(f)) * step((3.14159 - ap) * gRad, gRad * 0.5) * step(0.005, abs(s - gS1)) * step(s, gL - capS - 0.003);
      hole *= 1.0 - clamp(fwidth(s) / 0.0034 * 1.5 - 0.4, 0.0, 1.0);
      gHt -= 0.0003 * hole; col *= 1.0 - 0.7 * hole;
    }
    seam((ap - zb) * gRad, s, col, -1.0);
    seam((ap - zp) * gRad, s, col, 1.0);
    // the fingertip cap, sewn on over the lot; under the fingertip it is printed with rubber dots, for grip
    float csd = tip - capS, cin = raised(csd, 0.0008);
    vec3 cap = leather(P, uCPanel);
    if (ap > 1.7) { vec2 g = vec2(s, w) / 0.0026; g.x += mod(floor(g.y), 2.0) * 0.5; float dot_ = smoothstep(0.36, 0.26, length(fract(g) - 0.5)); dot_ *= 1.0 - clamp(fwidth(s) / 0.0026 * 1.5 - 0.4, 0.0, 1.0); cap = mix(cap, uCGuard * 1.6 + 0.01, dot_ * 0.8); gHt += 0.0002 * dot_ * cin; }
    col = mix(col, cap, cin); gHt += 0.0005 * cin;
    if (csd > -0.004) seam(csd + 0.0001, w, col, -1.0);
  } else {
    // ---- the body of the hand: x from the wrist toward the fingers, y toward the thumb
    float x = P.x, y = P.y;
    vec3 ki = uJ[4], kp = uJ[16];
    float kx = rootX(y);                                                           // where the fingers begin, at this y
    float u = x - kx + KNUCKLE;                                                    // from the knuckles (toward the wrist negative)
    float back = smoothstep(0.25, -0.25, N.z + P.z * 30.0);                        // 1 on the back of the hand, 0 on the palm
    float edge = 1.0 - smoothstep(0.35, 0.75, abs(N.z));                           // the hand's edges, between the two
    if (back > 0.5) {
      // the back: a middle panel of cloth, a panel either side of it, cord piping down the two joins
      float t = clamp((x - 0.03) / max(0.02, kx - KNUCKLE - 0.045), 0.0, 1.0);
      float yT = mix(0.012, ki.y - 0.003, t * t), yP = mix(-0.015, kp.y + 0.004, t);
      float mid = min(yT - y, y - yP);                                             // > 0 in the middle panel
      col = mid > 0.0 ? backCloth(P) : leather(P, uCPanel);
      float pipe = line(mid, 0.0013) * step(0.027, x) * step(u, -0.013);
      col = mix(col, uCTrim * (0.85 + 0.3 * gNoise(P * 500.0)), pipe); gHt += 0.0008 * pipe * (1.0 - smoothstep(0.0, 0.0013, abs(mid)) * 0.6);
      gAO *= 1.0 - 0.3 * (line(mid, 0.003) - line(mid, 0.0013)) * step(0.027, x) * step(u, -0.013);
      // the patch on the back of the hand, where a pair has one (its top toward the fingers, read from the wearer's eye)
      vec2 duv = vec2(0.5 - (y + 0.0015) / DECAL * uGlove.z, 0.5 + (x - DECAL_X) / DECAL);
      vec4 dc = texture2D(uDecal, duv) * step(abs(duv.x - 0.5), 0.5) * step(abs(duv.y - 0.5), 0.5);
      // vents: three short slits in the middle panel, by the wrist (not through a patch)
      for (int i = 0; i < 3; i++) { float vsd = sdBox(vec2(x - 0.047, y + 0.0015 - (float(i) - 1.0) * 0.0062), vec2(0.0075, 0.0012), 0.0011); float vin = smoothstep(0.0003, -0.0003, vsd) * step(0.0, mid) * (1.0 - dc.a); gHt -= 0.0005 * vin; col = mix(col, uCGuard * 0.5, vin); }
      gHt += 0.0006 * dc.a;
      // the knuckle guard: a rubber plate with a boss over each knuckle
      float gsd = sdBox(vec2(u, y - (ki.y + kp.y) * 0.5), vec2(0.0125, (ki.y - kp.y) * 0.5 + 0.0105), 0.007);
      float gin = raised(gsd, 0.0012);
      col = mix(col, rubber(P, uCGuard), gin); gHt += 0.0008 * gin;
      for (int i = 1; i < 5; i++) {
        vec3 k = uJ[i * 4]; float bsd = sdBox(vec2(x - k.x + KNUCKLE, y - k.y), vec2(0.0092, 0.0064), 0.0048), bin = raised(bsd, 0.0035);
        gHt += 0.0019 * bin * gin; col = mix(col, rubber(P, mix(uCGuard, uCPanel, 0.35)) * 1.25, bin * gin * 0.7);
        float slot = line(bsd + 0.003, 0.0006) * gin; col = mix(col, uCTrim, slot * 0.9); gHt -= 0.0002 * slot;
      }
      if (gsd > -0.003 && gsd < 0.004) seam(gsd - 0.0002, y + x, col, 1.0);
      // the patch is printed over the guard too (the bosses still stand up through it), and under the strap
      col = mix(col, dc.rgb * (0.9 + 0.2 * gNoise(P * 700.0)), dc.a * 0.96); gRough = mix(gRough, 0.62, dc.a);
      // the strap across the wrist: webbing, held by a rubber pull tab on the little finger's side
      float ssd = abs(x - 0.016) - 0.0105, sin_ = raised(ssd, 0.0007);
      vec3 web = uCPanel * (0.8 + 0.25 * sin(y * 4200.0) * sin(x * 900.0)) * 1.15 + 0.004;
      col = mix(col, web, sin_); gHt += 0.0011 * sin_ + 0.00008 * sin(y * 4200.0) * sin_; gRough = mix(gRough, 0.85, sin_);
      float e1 = line(abs(x - 0.016) - 0.0085, 0.0005) * sin_; col = mix(col, gThread, e1 * 0.6);
      float tsd = sdBox(vec2(x - 0.016, y + 0.021), vec2(0.0125, 0.0105), 0.0035), tin = raised(tsd, 0.0009);
      vec2 muv = vec2(0.5 - (y + 0.021) / 0.019 * uGlove.z, 0.5 + (x - 0.016) / 0.019);
      vec4 mk = texture2D(uMark, muv) * step(abs(muv.x - 0.5), 0.5) * step(abs(muv.y - 0.5), 0.5);
      col = mix(col, rubber(P, uCTrim), tin); gHt += 0.0016 * tin + 0.0004 * mk.a * tin; col = mix(col, mk.rgb, mk.a * tin * 0.92);
    } else {
      // the palm: leather, creased where a palm folds, a padded patch on its heel and a padded bar under the fingers
      col = leather(P, uCPalm);
      vec3 t1 = uJ[0];
      float c1 = line(length(vec2(x - t1.x - 0.012, y - t1.y - 0.012)) - 0.047, 0.0016) * step(y, t1.y + 0.004) * step(0.02, x);
      float c2 = line(u + 0.02 + (y - kp.y) * 0.12, 0.0016) * step(kp.y - 0.004, y);
      gHt -= 0.0005 * (c1 + c2); col *= 1.0 - 0.28 * (c1 + c2);
      vec3 pad = uCPanel * 0.9 + uCPalm * 0.25;
      float hsd = sdBox(vec2(x - 0.044, y + 0.021), vec2(0.024, 0.0155), 0.011), hin = raised(hsd, 0.0012);
      col = mix(col, leather(P, pad), hin); gHt += 0.0009 * hin;
      if (abs(hsd + 0.0022) < 0.004) seam(hsd + 0.0022, x + y, col, -1.0);
      float bsd = sdBox(vec2(u + 0.0115, y - (ki.y + kp.y) * 0.5), vec2(0.0072, (ki.y - kp.y) * 0.5 + 0.007), 0.005), bin = raised(bsd, 0.0012);
      col = mix(col, leather(P, pad), bin); gHt += 0.0009 * bin;
      float cut = (line(y - mix(kp.y, ki.y, 0.34), 0.0007) + line(y - mix(kp.y, ki.y, 0.68), 0.0007)) * bin; gHt -= 0.0005 * cut; col *= 1.0 - 0.45 * cut;
      if (abs(bsd + 0.002) < 0.004) seam(bsd + 0.002, y + x, col, -1.0);
      // the pair's mark again, printed on the leather of the palm (read from the wearer's eye when the palm is turned up)
      vec2 puv = vec2(0.5 + (y - PALM_AT.y) / PALM_DECAL * uGlove.z, 0.5 + (x - PALM_AT.x) / PALM_DECAL);
      vec4 pc = texture2D(uDecal, puv) * step(abs(puv.x - 0.5), 0.5) * step(abs(puv.y - 0.5), 0.5);
      col = mix(col, pc.rgb * (0.82 + 0.3 * gNoise(P * 700.0)) * (1.0 - 0.2 * (c1 + c2)), pc.a * 0.92); gHt += 0.0003 * pc.a; gRough = mix(gRough, 0.66, pc.a);
      // breathing holes in the open leather between them
      vec2 g = vec2(x, y) / 0.0042; g.x += mod(floor(g.y), 2.0) * 0.5;
      float hole = smoothstep(0.17, 0.1, length(fract(g) - 0.5)) * step(0.0015, hsd) * step(0.0015, bsd) * (1.0 - pc.a) * step(0.03, x) * step(u, -0.022) * step(y, t1.y - 0.004);
      hole *= 1.0 - clamp(fwidth(x) / 0.0042 * 1.5 - 0.4, 0.0, 1.0);
      gHt -= 0.0003 * hole; col *= 1.0 - 0.7 * hole;
      // the pull loop at the wrist
      float lsd = sdBox(vec2(x - 0.012, y - 0.002), vec2(0.0095, 0.0062), 0.002), lin = raised(lsd, 0.0006);
      col = mix(col, uCTrim * (0.8 + 0.25 * sin(x * 4200.0)), lin); gHt += 0.0009 * lin;
    }
    // the edges of the hand, between back and palm: mesh, sewn to both
    float ein = edge * step(0.03, x);
    if (ein > 0.5) { col = meshCloth(vec2(x, P.z * 2.0)); }
    // the cuff: ribbed knit, from the strap back under the sleeve
    float cuff = 1.0 - smoothstep(0.0035, 0.0055, x);
    float rib = sin(atan(P.z, P.y) * 58.0);
    col = mix(col, uCMesh * (0.75 + 0.35 * smoothstep(-0.2, 0.6, rib)) + 0.003, cuff); gHt = mix(gHt, 0.0004 * rib, cuff); gRough = mix(gRough, 0.95, cuff);
    gHt += 0.0006 * line(x - 0.0045, 0.0016); col = mix(col, uCTrim, line(x - 0.0045, 0.001) * 0.8);
  }
  // wear: dust and grey in the low places and across the cloth, the colour rubbed pale on what stands proud
  float wr = uGlove.y, n1 = gNoise(P * 85.0), n2 = gNoise(P * 330.0 + 7.0);
  float lum = dot(col, vec3(0.3333));
  col = mix(col, mix(vec3(lum), vec3(0.11, 0.105, 0.09), 0.5), wr * 0.42 * smoothstep(0.35, 0.8, n1 * 0.7 + n2 * 0.3));
  col = mix(col, col * 1.5 + 0.03, wr * 0.5 * smoothstep(0.0007, 0.0018, gHt) * smoothstep(0.45, 0.75, n2));
  gRough = clamp(gRough + wr * 0.12 * (n1 - 0.3), 0.12, 1.0);
  return col * gAO;
}
`;

// The marks. Each pair carries one, twice: small on the rubber pull tab at the wrist, and (all but the moss sprig)
// as a patch sewn on the back of the hand. They are the owner's own: the Remilia smiley (game/ref/logo.jpg: a yellow
// disc, two tall eyes let in from its top edge, a thin wide smile), the Radbro wordmark, the Winnsboro Feint
// "garden bold" pack with its eyes (the owner's picture, cut out: models/marks/feint.png), and a lobster for Lawbster.
const css = h => '#' + h.toString(16).padStart(6, '0');
const DRAW = {
  smiley(g, cx, cy, R) {
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = '#ffe014'; g.fill(); g.clip();
    g.fillStyle = '#0a0a0a';
    for (const sx of [-1, 1]) { const w = R * 0.25, x = cx + sx * R * 0.4 - w / 2, y1 = cy - R * 0.16; g.beginPath(); g.moveTo(x, cy - R * 1.2); g.lineTo(x + w, cy - R * 1.2); g.lineTo(x + w, y1 - w * 0.5); g.quadraticCurveTo(x + w, y1 + w * 0.35, x + w / 2, y1 + w * 0.62); g.quadraticCurveTo(x, y1 + w * 0.35, x, y1 - w * 0.5); g.closePath(); g.fill(); }
    g.restore();
    g.strokeStyle = '#0a0a0a'; g.lineCap = 'round'; g.lineWidth = R * 0.07; g.beginPath(); g.arc(cx, cy, R * 0.8, Math.PI * 0.035, Math.PI * 0.965); g.stroke();
    g.lineWidth = R * 0.08; g.beginPath(); g.arc(cx, cy, R * 0.96, 0, Math.PI * 2); g.stroke();          // a black edge, so it stands off a yellow glove
  },
  // Radbro: his face (lawb.xyz's icon of him) in a ring, and on the patch his name under it
  radbro(g, cx, cy, R, small) {
    const im = picture('radbro'), r = small ? R : R * 0.66, y = small ? cy : cy - R * 0.3;
    g.fillStyle = '#16171a'; g.beginPath(); g.arc(cx, y, r, 0, Math.PI * 2); g.fill();
    if (im) { g.save(); g.beginPath(); g.arc(cx, y, r * 0.93, 0, Math.PI * 2); g.clip(); g.drawImage(im, cx - r * 0.95, y - r * 0.9, r * 1.9, r * 1.9); g.restore(); }
    g.strokeStyle = '#ffe23a'; g.lineWidth = r * 0.08; g.beginPath(); g.arc(cx, y, r * 0.95, 0, Math.PI * 2); g.stroke();
    if (small) return;
    g.save(); g.translate(cx, cy + R * 0.66); g.rotate(-0.06); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.font = `italic 900 ${R * 0.5}px "Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif`;
    g.strokeStyle = '#0a0a0a'; g.lineWidth = R * 0.17; g.strokeText('Radbro', 0, 0); g.fillStyle = '#ffe23a'; g.fillText('Radbro', 0, 0);
    g.restore();
  },
  // Winnsboro Feint, garden bold: the owner's own picture of the pack with its two eyes, cut out of its ground
  // (models/marks/feint.png), as it is: nothing redrawn
  feint(g, cx, cy, R, small) {
    const im = picture('feint'), r = small ? R * 1.2 : R * 0.9;      // (on the back it stops short of the knuckles, whose bosses would stand up through its eyes)
    if (!small) cy += R * 0.12;
    if (!im) return;
    g.drawImage(im, cx - r, cy - r, r * 2, r * 2);
    // (its pale green burns out to white in daylight: taken down a little, on the pack only)
    g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(20,40,20,0.3)'; g.fillRect(cx - r, cy - r, r * 2, r * 2); g.restore();
  },
  // Lawb: lawb.xyz's own lobster on its sea-green check, as a round patch
  lawb(g, cx, cy, R, small) {
    const im = picture('lawb');
    g.fillStyle = '#bfe6e2'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    if (im) { g.save(); g.beginPath(); g.arc(cx, cy, R * 0.94, 0, Math.PI * 2); g.clip(); g.drawImage(im, cx - R, cy - R, R * 2, R * 2); g.restore(); }
    g.strokeStyle = '#e2401c'; g.lineWidth = R * 0.07; g.beginPath(); g.arc(cx, cy, R * 0.95, 0, Math.PI * 2); g.stroke();
  },
  // the game's own: a sprig of moss, three leaves on a stem, in a ring
  moss(g, cx, cy, R, small, ink) {
    g.save(); g.translate(cx - 64, cy - 64); g.strokeStyle = ink; g.fillStyle = ink; g.lineCap = 'round';
    g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(64, 100); g.lineTo(64, 44); g.stroke();
    const leaf = (x, y, r) => { g.save(); g.translate(x, y); g.rotate(r); g.beginPath(); g.ellipse(0, -13, 7.5, 15, 0, 0, Math.PI * 2); g.fill(); g.restore(); };
    leaf(64, 50, 0); leaf(62, 72, -0.95); leaf(66, 72, 0.95); leaf(62, 92, -1.15); leaf(66, 92, 1.15);
    g.restore();
  },
};
const marks = {}, pictures = {};
// a picture a mark is made from (maze/models/marks): null until it has come, and then every mark is drawn again
function picture(name) {
  const p = pictures[name] || (pictures[name] = { im: new Image(), ok: false });
  if (!p.im.src) { p.im.onload = () => { p.ok = true; for (const k in marks) marks[k].paint(); }; p.im.src = `models/marks/${name}.png`; }
  return p.ok ? p.im : null;
}
// a pair's two pictures: [the pull tab's, the back patch's]
function markTextures(gl) {
  const key = gl.mark || 'moss';
  if (marks[gl.id]) return marks[gl.id];
  const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const tab = document.createElement('canvas'); tab.width = tab.height = 128;
  const patch = document.createElement('canvas'); patch.width = patch.height = 512;
  const out = marks[gl.id] = [tex(tab), tex(patch)];
  out.paint = () => {
    let g = tab.getContext('2d'); g.clearRect(0, 0, 128, 128);
    DRAW[key](g, 64, 64, 50, true, css(gl.guard));
    g = patch.getContext('2d'); g.setLineDash([]); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, 512, 512);
    if (key !== 'moss') {
      DRAW[key](g, 256, 256, 232, false);
      // sewn on: a row of stitches just inside its edge, in the pair's own thread
      if (key === 'smiley') { g.strokeStyle = '#0a0a0a'; g.globalAlpha = 0.5; g.lineWidth = 4; g.setLineDash([14, 10]); g.beginPath(); g.arc(256, 256, 232 * 0.95, 0, Math.PI * 2); g.stroke(); }
    }
    out[0].needsUpdate = true; out[1].needsUpdate = true;
  };
  out.paint();
  return out;
}

// One arm's surface, made able to wear a pair. basis, origin: the hand's own frame in the mesh's space (see
// hands.js). anat: handAnatomy(). side: +1 the right hand, -1 the left
export function gloveMaterial(material, basis, origin, anat, side) {
  const V = () => ({ value: new THREE.Vector3() });
  const U = material.userData.glove = {
    uGlove: { value: new THREE.Vector4(0, 0.5, side, 0) }, uCMain: V(), uCPanel: V(), uCTrim: V(), uCMesh: V(), uCPalm: V(), uCGuard: V(), uCA: V(), uCB: V(),
    uHandBasis: { value: basis }, uHandOrigin: { value: origin }, uJ: { value: anat.J }, uFR: { value: anat.R }, uThumbBack: { value: anat.thumbBack }, uMark: { value: null }, uDecal: { value: null },
    uGloveBump: { value: 2.4 },
  };
  const tex = material.map;
  material.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.uniforms.uGloveBase = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHandP, vHandN; uniform mat3 uHandBasis; uniform vec3 uHandOrigin; uniform sampler2D uGloveBase;\n' + GEO)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vHandP = uHandBasis * (position - uHandOrigin); vHandN = uHandBasis * normal;
        { vec3 t0 = textureLod(uGloveBase, uv, 3.0).rgb; float isGlove = 1.0 - smoothstep(1.12, 1.4, t0.g / (t0.b + 0.003));
          gloveFinger(vHandP); transformed += normal * gloveSwell(vHandP, vHandN.z + vHandP.z * 30.0) * isGlove * smoothstep(-0.06, -0.02, vHandP.x); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGloveBump;\n' + GEO + GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 t0 = diffuseColor.rgb;
          gMask = 1.0 - smoothstep(1.12, 1.4, t0.g / (t0.b + 0.003));          // the glove, not the olive sleeve
          vec3 gc = gloveColour(vHandP, normalize(vHandN));
          diffuseColor.rgb = mix(t0, gc, gMask); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, gRough, gMask);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, gMetal, gMask);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { // the glove's own relief: its height, turned into the way the surface faces
          normal = normalize(mix(normal, nonPerturbedNormal, gMask * 0.75));
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          float hx = dFdx(gHt), hy = dFdy(gHt);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
          vec3 grad = sign(det) * (hx * r1 + hy * r2);
          float lim = abs(det) * 2.5; float gl = length(grad); if (gl > lim) grad *= lim / gl;
          normal = normalize(abs(det) * normal - uGloveBump * gMask * grad); }`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = 0.0;');      // (the hands' mark in the picture's alpha: post.js keeps them sharp)
  };
  material.customProgramCacheKey = () => 'held-glove-3';
  material.needsUpdate = true;
  return U;
}
export function wearGlove(U, g) {
  U.uGlove.value.x = g.print || 0; U.uGlove.value.y = g.wear ?? 0.5;
  const mk = markTextures(g); U.uMark.value = mk[0]; U.uDecal.value = mk[1];
  const set = (u, h) => u.value.fromArray(hex(h));
  set(U.uCMain, g.main); set(U.uCPanel, g.panel); set(U.uCTrim, g.trim); set(U.uCMesh, g.mesh); set(U.uCPalm, g.palm); set(U.uCGuard, g.guard); set(U.uCA, g.a); set(U.uCB, g.b);
}
