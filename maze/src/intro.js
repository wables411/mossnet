// The opening, before he wakes on the floor of the moss. One look at the club: his face, close, the room going
// on behind him, only the bass of it heard, and he goes under. Then the dark, and in it a voice, and what it
// says typed a line at a time. The dark it ends on is the dark the waking-up (main.js) opens its eyes from.
//
// The people are Pockit Miladys (the rigged VRMs, fetched by token number from the Pockit CDN, as the Milady
// Tracker does) and they and Radbro move to Mixamo clips carried over to their rig (build/pockit/moves.mjs).
// If the CDN gives nothing, the floor is filled with the drawn figures below instead.
//
// It has its own scene and camera and draws straight to the canvas (nothing of the maze is touched), a 2D canvas
// over the picture for the lines of type, and its own sound, made here.
import * as THREE from '../lib/three.module.js?v=88cddb5c';
import { GLTFLoader } from '../lib/GLTFLoader.js';
import { MeshoptDecoder } from '../lib/meshopt_decoder.module.js';
import * as SkeletonUtils from '../lib/SkeletonUtils.js';

const BPM = 174, BEAT = 60 / BPM, STEP = BEAT / 4;
const ROOM = { x: 11, z: 16, h: 7 };
const EYE = 1.5;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(sx, sy, sz));
// a limb: a thin cylinder from a joint, the way it points
function limb(from, dir, len, r) {
  const d = dir.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d);
  return [new THREE.CylinderGeometry(r, r * 0.9, len, 7), new THREE.Matrix4().compose(from.clone().addScaledVector(d, len / 2), q, V3(1, 1, 1))];
}
// several shapes as one, each with the part of the figure it is (skin 0, hair 1, cloth 2, dark 3, the face 4)
function merge(parts) {
  const pos = [], nor = [], prt = [], uvs = [];
  for (const [geo, part, m] of parts) {
    const g = geo.toNonIndexed(); if (m) g.applyMatrix4(m);
    const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv.array;
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
    for (let i = 0; i < u.length; i++) uvs.push(u[i]);
    for (let i = 0; i < p.length / 3; i++) prt.push(part);
    g.dispose(); geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('part', new THREE.Float32BufferAttribute(prt, 1));
  return out;
}

// --- the people on the floor: small bodies, big heads, big dark eyes, hair in a few cuts. Four kinds:
// 0 a bob, both arms up; 1 twin tails, arms down; 2 a boy in a cap of hair and a hoodie, arms up; 3 long hair, one arm up
function figureGeometry(kind) {
  const P = [], boy = kind === 2;
  for (const s of [-1, 1]) {
    P.push([new THREE.CylinderGeometry(0.045, 0.04, 0.5, 7), boy ? 2 : 0, M4(s * 0.075, 0.27, 0)]);
    P.push([new THREE.BoxGeometry(0.09, 0.06, 0.17), 3, M4(s * 0.075, 0.03, 0.02)]);
  }
  P.push([boy ? new THREE.CylinderGeometry(0.15, 0.17, 0.5, 10) : new THREE.CylinderGeometry(0.1, 0.23, 0.52, 12), 2, M4(0, 0.76, 0)]);
  P.push([new THREE.SphereGeometry(0.23, 18, 14), 0, M4(0, 1.22, 0, 0, 0, 0, 1, 0.95, 0.95)]);
  P.push([new THREE.SphereGeometry(0.234, 14, 10, Math.PI / 2 - 0.92, 1.84, Math.PI / 2 - 0.62, 1.2), 4, M4(0, 1.22, 0, 0, 0, 0, 1, 0.95, 0.95)]);      // the face, drawn (faces())
  P.push([new THREE.SphereGeometry(0.262, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.47), 1, M4(0, 1.225, -0.03, -0.62, 0, 0, 1, 0.98, 1)]);      // the hair, back off the face
  P.push([new THREE.BoxGeometry(0.36, 0.06, 0.05), 1, M4(0, 1.385, 0.165, 0.5, 0, 0)]);      // a fringe
  P.push([new THREE.SphereGeometry(0.13, 10, 8), 2, M4(0, 0.98, 0, 0, 0, 0, 1.25, 0.5, 0.8)]);      // shoulders
  if (kind === 0) for (const s of [-1, 1]) P.push([new THREE.BoxGeometry(0.08, 0.3, 0.22), 1, M4(s * 0.225, 1.14, -0.01)]);
  if (kind === 1) for (const s of [-1, 1]) P.push([new THREE.CylinderGeometry(0.07, 0.03, 0.62, 7), 1, M4(s * 0.31, 1.0, -0.05, 0, 0, s * 0.33)]);
  if (kind === 3) P.push([new THREE.BoxGeometry(0.42, 0.62, 0.1), 1, M4(0, 0.98, -0.19, 0.08, 0, 0)]);
  const up = [kind === 0 || kind === 2, kind === 0 || kind === 2 || kind === 3];
  [-1, 1].forEach((s, i) => {
    const [g, m] = limb(V3(s * 0.15, 1.0, 0), up[i] ? V3(s * 0.32, 1, 0.12) : V3(s * 0.2, -1, 0.06), 0.42, 0.036);
    P.push([g, up[i] && !boy ? 0 : 2, m]);
  });
  return merge(P);
}
const HAIR = ['#e9d48c', '#f3a9ca', '#17171c', '#5b3c29', '#86b8ea', '#e9e9ef', '#86d8a6', '#c84040', '#2b2440', '#f0c060'];
const CLOTH = ['#f4f1ea', '#101014', '#f6b6cf', '#b9d8f2', '#d9f0c0', '#30284a', '#c8362e', '#f2e58a', '#1d3a2a', '#e8e8e8'];

// four faces, side by side: the big eyes, the lashes, the small mouth, each a little different
function faces() {
  return canvasTex(1024, 256, (g, W, H) => {
    const iris = ['#3a6ea8', '#6a4a2a', '#3f8a5a', '#8a3a6a'];
    for (let k = 0; k < 4; k++) {
      g.save(); g.translate(k * 256, 0);
      g.fillStyle = '#f2d1bd'; g.fillRect(0, 0, 256, 256);
      g.fillStyle = 'rgba(240,120,130,0.33)'; for (const x of [52, 204]) { g.beginPath(); g.ellipse(x, 176, 30, 15, 0, 0, 7); g.fill(); }
      for (const s of [-1, 1]) {
        const x = 128 + s * 56, y = 118;
        g.fillStyle = '#fbfbfb'; g.beginPath(); g.ellipse(x, y, 33, 40, 0, 0, 7); g.fill();
        g.fillStyle = iris[k]; g.beginPath(); g.ellipse(x + s * 2, y + 5, 26, 33, 0, 0, 7); g.fill();
        g.fillStyle = '#0c0c10'; g.beginPath(); g.ellipse(x + s * 2, y + 7, 14, 20, 0, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 9, y - 12, 8, 0, 7); g.fill(); g.beginPath(); g.arc(x + 10, y + 16, 4, 0, 7); g.fill();
        g.strokeStyle = '#141018'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.ellipse(x, y, 35, 42, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
        g.lineWidth = 5; g.beginPath(); g.moveTo(x + s * 33, y - 12); g.lineTo(x + s * 46, y - 22); g.stroke();
        g.lineWidth = 4; g.strokeStyle = 'rgba(60,40,36,0.8)'; g.beginPath(); g.moveTo(x - 24, 58 + (k === 2 ? s * 5 : 0)); g.quadraticCurveTo(x, 48, x + 24, 58 - (k === 2 ? s * 5 : 0)); g.stroke();
      }
      g.strokeStyle = '#7a3a3a'; g.fillStyle = '#7a3a3a'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath();
      if (k === 0) { g.moveTo(116, 196); g.quadraticCurveTo(128, 206, 140, 196); g.stroke(); }
      if (k === 1) { g.ellipse(128, 200, 7, 9, 0, 0, 7); g.fill(); }
      if (k === 2) { g.moveTo(114, 198); g.quadraticCurveTo(121, 206, 128, 198); g.quadraticCurveTo(135, 206, 142, 198); g.stroke(); }
      if (k === 3) { g.moveTo(120, 200); g.lineTo(136, 200); g.stroke(); }
      g.restore();
    }
  });
}

class Crowd {
  constructor(scene, time) {
    this.time = time; this.kinds = []; this.count = [0, 0, 0, 0]; this.all = [];
    const CAP = 90;
    this.material = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const face = { value: faces() };
    this.material.onBeforeCompile = sh => {
      sh.uniforms.uBeat = time; sh.uniforms.uFace = face;
      sh.vertexShader = 'attribute vec3 aHair; attribute vec3 aCloth; attribute vec4 aAnim; attribute float part; uniform float uBeat; varying vec3 vCol; varying vec3 vFace;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vFace = vec3((uv.x + aAnim.w) * 0.25, uv.y, part);
        float hop = abs(sin((uBeat * aAnim.z + aAnim.x) * 3.14159265));
        float hh = clamp(transformed.y / 1.5, 0., 1.);
        transformed.y += hop * aAnim.y * (0.35 + 0.65 * hh);
        transformed.x += sin((uBeat * 0.5 + aAnim.x * 1.7) * 3.14159265) * aAnim.y * 0.7 * hh;
        vCol = part < 0.5 ? vec3(0.95, 0.82, 0.74) : part < 1.5 ? aHair : part < 2.5 ? aCloth : vec3(0.02);`);
      sh.fragmentShader = 'varying vec3 vCol; varying vec3 vFace; uniform sampler2D uFace;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vFace.z > 3.5 ? texture2D(uFace, vFace.xy).rgb : vCol;');
    };
    for (let k = 0; k < 4; k++) {
      const g = figureGeometry(k);
      g.setAttribute('aHair', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3));
      g.setAttribute('aCloth', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3));
      g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4));
      const m = new THREE.InstancedMesh(g, this.material, CAP); m.count = 0; m.frustumCulled = false;
      scene.add(m); this.kinds.push(m);
    }
    this.col = new THREE.Color(); this.mat = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
  }
  add(kind, x, z, yaw, r, o = {}) {
    const m = this.kinds[kind], i = this.count[kind]++; m.count = this.count[kind];
    const g = m.geometry, h = { kind, i, x, z, yaw, y: o.y || 0, s: o.s || 0.94 + r() * 0.14, amp: o.amp === undefined ? 0.05 + r() * 0.09 : o.amp, group: o.group || 'floor' };
    this.col.set(o.hair || HAIR[Math.floor(r() * HAIR.length)]).convertSRGBToLinear().toArray(g.attributes.aHair.array, i * 3);
    this.col.set(o.cloth || CLOTH[Math.floor(r() * CLOTH.length)]).convertSRGBToLinear().toArray(g.attributes.aCloth.array, i * 3);
    g.attributes.aAnim.array.set([r(), h.amp, r() < 0.3 ? 2 : 1, Math.floor(r() * 4)], i * 4);
    this.all.push(h); this.put(h);
    return h;
  }
  put(h, x = h.x, z = h.z, yaw = h.yaw, y = h.y) {
    h.x = x; h.z = z; h.yaw = yaw; h.y = y;
    this.mat.compose(V3(x, y, z), this.q.setFromEuler(this.e.set(0, yaw, 0)), V3(h.s, h.hide ? 0.0001 : h.s, h.s));
    const m = this.kinds[h.kind]; m.setMatrixAt(h.i, this.mat); m.instanceMatrix.needsUpdate = true;
  }
  play() {}
  still(h, amp) { const a = this.kinds[h.kind].geometry.attributes.aAnim; a.array[h.i * 4 + 1] = amp; a.needsUpdate = true; }
  show(group, on) { for (const h of this.all) if (h.group === group) { h.hide = !on; this.put(h); } }
  seen(on) { for (const m of this.kinds) m.visible = on; }
}

// --- the Pockit Miladys, and the moves
const POCKIT = id => `https://prnth.com/Pockit/web/${id}.vrm`;
const TOKENS = [7, 111, 444, 700, 77, 800, 999, 500, 888, 1100, 188, 666];
const DANCES = ['dance1', 'dance2', 'dance3', 'dance4'];
async function loadMoves(url) {
  const b = await (await fetch(url)).arrayBuffer(), n = new DataView(b).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), base = 4 + n, M = { fps: head.fps, bones: head.bones, clips: {} };
  for (const c of head.clips) M.clips[c.name] = { frames: c.frames, q: new Int16Array(b, base + c.q, c.frames * head.bones.length * 4), p: new Int16Array(b, base + c.p, c.frames * 3) };
  return M;
}
// a figure's bones as the moves name them, and how high its hips rest
function rigOf(root) {
  const names = {}; let hips = null;
  root.traverse(o => { if (o.isBone) { const n = o.name.replace(/^mixamorig\d*:?/, ''); if (!names[n]) names[n] = o.name; if (n === 'Hips' && !hips) hips = o; } });
  return hips ? { names, hipsY: hips.position.y, key: hips.name + hips.position.y.toFixed(4) } : null;
}
const CLIPS = new Map();
function makeClip(M, name, rig, inPlace) {
  const key = name + '|' + rig.key + (inPlace ? '|p' : ''); if (CLIPS.has(key)) return CLIPS.get(key);
  const c = M && M.clips[name]; if (!c) return null;
  const nb = M.bones.length, times = new Float32Array(c.frames), tracks = []; for (let f = 0; f < c.frames; f++) times[f] = f / M.fps;
  M.bones.forEach((b, i) => {
    const node = rig.names[b]; if (!node) return;
    const v = new Float32Array(c.frames * 4); for (let f = 0; f < c.frames; f++) for (let k = 0; k < 4; k++) v[f * 4 + k] = c.q[(f * nb + i) * 4 + k] / 32767;
    tracks.push(new THREE.QuaternionKeyframeTrack(node + '.quaternion', times, v));
  });
  const pos = new Float32Array(c.frames * 3);
  for (let f = 0; f < c.frames; f++) { pos[f * 3] = inPlace ? 0 : c.p[f * 3] / 4096 * rig.hipsY; pos[f * 3 + 1] = c.p[f * 3 + 1] / 4096 * rig.hipsY; pos[f * 3 + 2] = inPlace ? 0 : c.p[f * 3 + 2] / 4096 * rig.hipsY; }
  tracks.push(new THREE.VectorKeyframeTrack(rig.names.Hips + '.position', times, pos));
  const clip = new THREE.AnimationClip(name, c.frames / M.fps, tracks); CLIPS.set(key, clip); return clip;
}
// the floor, as people: each a copy of one of the Miladys, with a move of its own. Answers to the same calls as
// the drawn Crowd above, so whatever is filmed does not care which it got
class Dancers {
  constructor(scene, moves, models) {
    this.moves = moves; this.all = []; this.kinds = []; this.root = new THREE.Group(); scene.add(this.root); this.fwd = new THREE.Vector3();
    for (const gl of models) {
      const src = gl.scene, rig = rigOf(src); if (!rig) continue;
      src.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(src.getObjectByName('Body') || src);
      src.traverse(o => {
        if (!o.isMesh) return;
        const ms = [].concat(o.material).map(m => {
          if (m.userData.lam) return m.userData.lam;
          const l = new THREE.MeshLambertMaterial({ map: m.map, color: m.color, transparent: m.transparent, alphaTest: m.alphaTest, side: m.side, depthWrite: m.depthWrite, emissive: m.map ? 0xffffff : m.color, emissiveMap: m.map, emissiveIntensity: 0.1 });
          l.name = m.name; m.userData.lam = l; return l;
        });
        o.material = Array.isArray(o.material) ? ms : ms[0];
      });
      this.kinds.push({ src, rig, k: 1.46 / Math.max(0.2, box.max.y - box.min.y), y0: box.min.y });
    }
  }
  add(kind, x, z, yaw, r, o = {}) {
    const K = this.kinds[(o.who !== undefined ? o.who : Math.floor(r() * this.kinds.length)) % this.kinds.length];
    const g = new THREE.Group(), turn = new THREE.Group(), body = SkeletonUtils.clone(K.src), s = o.s || 0.94 + r() * 0.14;
    body.position.y = -K.y0; turn.rotation.y = Math.PI; turn.scale.setScalar(K.k); turn.add(body); g.add(turn); g.scale.setScalar(s);
    const h = { x, z, yaw, y: o.y || 0, s, amp: o.amp === undefined ? 0.1 : Math.max(0.01, o.amp), group: o.group || 'floor', g, K, acts: {}, mixer: new THREE.AnimationMixer(body) };
    this.play(h, o.move || DANCES[Math.floor(r() * DANCES.length)], r() * 9, 0.9 + r() * 0.22);
    this.root.add(g); this.all.push(h); this.put(h); h.mixer.update(0);
    return h;
  }
  act(h, name) { if (!h.acts[name]) { const c = makeClip(this.moves, name, h.K.rig); if (!c) return null; h.acts[name] = h.mixer.clipAction(c); } return h.acts[name]; }
  play(h, name, at = 0, rate = 1) {
    const a = this.act(h, name); if (!a || a === h.cur) return;
    for (const k in h.acts) h.acts[k].stop();
    a.reset(); a.time = at % a.getClip().duration; a.timeScale = rate; a.setEffectiveWeight(1); a.play(); h.cur = a;
  }
  put(h, x = h.x, z = h.z, yaw = h.yaw, y = h.y) { h.x = x; h.z = z; h.yaw = yaw; h.y = y; h.g.position.set(x, y, z); h.g.rotation.y = yaw; }
  // less of the dance, more of just standing there
  still(h, amp) {
    const k = Math.max(0, Math.min(1, amp / h.amp)), idle = this.act(h, 'idle'); if (!idle || !h.cur || h.cur === idle) return;
    if (!idle.isRunning()) { idle.reset(); idle.time = Math.abs(h.x * 3) % 5; idle.play(); }
    h.cur.setEffectiveWeight(k); idle.setEffectiveWeight(1 - k);
  }
  show(group, on) { for (const h of this.all) if (h.group === group) h.hide = !on; }
  seen(on) { this.root.visible = on; }
  // only the ones the camera can see are moved
  update(dt, cam) {
    cam.getWorldDirection(this.fwd); const fx = this.fwd.x, fz = this.fwd.z, fl = Math.hypot(fx, fz), cx = cam.position.x, cz = cam.position.z;
    for (const h of this.all) {
      let on = !h.hide;
      if (on) { const dx = h.x - cx, dz = h.z - cz, d = Math.hypot(dx, dz); on = d < 34 && (d < 3 || fl < 0.3 || (dx * fx + dz * fz) / (d * fl) > 0.3); }
      h.g.visible = on; if (on) h.mixer.update(dt);
    }
  }
}

// --- what things are made of, drawn here
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function concrete(g, w, h, r, cracks = 14) {
  g.fillStyle = '#6d6c68'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { const s = 2 + r() * 46, v = 80 + r() * 60; g.fillStyle = `rgba(${v},${v},${v - 4},${0.03 + r() * 0.05})`; g.beginPath(); g.arc(r() * w, r() * h, s, 0, 7); g.fill(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(20,18,16,${0.05 + r() * 0.12})`; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 90, 10 + r() * 50, r() * 3, 0, 7); g.fill(); }
  g.lineCap = 'round';
  for (let i = 0; i < cracks; i++) {
    let x = r() * w, y = r() * h, a = r() * 6.28; g.strokeStyle = 'rgba(12,12,10,0.8)'; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 30; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * (8 + r() * 22); y += Math.sin(a) * (8 + r() * 22); g.lineTo(x, y); }
    g.stroke();
  }
  // expansion joints
  g.strokeStyle = 'rgba(10,10,10,0.7)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
}
// the patch of floor he falls onto: the same concrete, close, and green coming up through its cracks
function landing(moss) {
  return canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(77); concrete(g, w, h, r, 0);
    const pat = moss && moss.image ? g.createPattern(moss.image, 'repeat') : '#3f6a2a';
    const runs = [];
    for (let i = 0; i < 7; i++) {
      let x = i < 3 ? w * 0.5 : r() * w, y = i < 3 ? h * 0.5 : r() * h, a = r() * 6.28; const pts = [[x, y]];
      for (let k = 0; k < 26; k++) { a += (r() - 0.5) * 0.8; x += Math.cos(a) * (14 + r() * 26); y += Math.sin(a) * (14 + r() * 26); pts.push([x, y]); }
      runs.push(pts);
    }
    g.lineCap = g.lineJoin = 'round';
    const stroke = (style, width, alpha, jitter) => { g.strokeStyle = style; g.globalAlpha = alpha; for (const pts of runs) { g.lineWidth = width * (0.6 + r() * 0.8); g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x + (r() - 0.5) * jitter, y + (r() - 0.5) * jitter) : g.moveTo(x, y)); g.stroke(); } g.globalAlpha = 1; };
    stroke('rgba(8,8,6,1)', 9, 0.9, 0);
    stroke('rgba(20,34,14,1)', 26, 0.55, 5);
    stroke(pat, 18, 1, 4);
    // cushions where a crack widens
    for (const pts of runs) for (let i = 2; i < pts.length; i += 3 + Math.floor(r() * 4)) { g.fillStyle = pat; g.beginPath(); g.ellipse(pts[i][0], pts[i][1], 10 + r() * 26, 8 + r() * 18, r() * 3, 0, 7); g.fill(); g.fillStyle = 'rgba(190,230,120,0.12)'; g.beginPath(); g.ellipse(pts[i][0] - 4, pts[i][1] - 4, 6 + r() * 10, 4 + r() * 8, 0, 0, 7); g.fill(); }
  });
}
// the poster: hand-made and loud, after the real ones on the wiki. Milady Rave Denver, 2 March 2023
function poster() {
  return canvasTex(768, 1088, (g, w, h) => {
    const r = rng(5);
    // sky to candy, rays, a tiled floor going away, bubbles: the look of the real ones
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#6fb6ff'); sky.addColorStop(0.45, '#ffb6e6'); sky.addColorStop(0.75, '#c9a4ff'); sky.addColorStop(1, '#7be0c4'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, 330); for (let k = 0; k < 28; k++) { g.rotate(Math.PI * 2 / 28); g.fillStyle = k % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(255,240,120,0.16)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-70, -900); g.lineTo(70, -900); g.fill(); } g.restore();
    for (let row = 0; row < 9; row++) { const y0 = 800 + row * row * 3.6, y1 = 800 + (row + 1) * (row + 1) * 3.6, sp = 60 + row * 26; for (let c = -9; c < 9; c++) { g.fillStyle = (row + c) & 1 ? '#d8ff6a' : '#fff'; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(w / 2 + c * sp, y0); g.lineTo(w / 2 + (c + 1) * sp, y0); g.lineTo(w / 2 + (c + 1) * (sp + 26), y1); g.lineTo(w / 2 + c * (sp + 26), y1); g.fill(); } } g.globalAlpha = 1;
    for (let k = 0; k < 46; k++) { const x = r() * w, y = r() * h, rad = 14 + r() * 46, hue = [320, 200, 280, 50, 140][k % 5]; const b = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 2, x, y, rad); b.addColorStop(0, '#fff'); b.addColorStop(0.35, `hsl(${hue},95%,68%)`); b.addColorStop(1, `hsl(${hue},90%,38%)`); g.fillStyle = b; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); }
    // the mirror ball, and the smiley
    g.fillStyle = '#b9c2cf'; g.beginPath(); g.arc(w / 2, 96, 62, 0, 7); g.fill(); g.strokeStyle = 'rgba(40,50,70,0.55)'; g.lineWidth = 2; for (let k = -5; k <= 5; k++) { g.beginPath(); g.ellipse(w / 2, 96, Math.abs(Math.cos(k * 0.28)) * 62, 62, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(w / 2 - 62, 96 + k * 11); g.lineTo(w / 2 + 62, 96 + k * 11); g.stroke(); }
    const smile = (x, y, q) => { g.fillStyle = '#ffe234'; g.strokeStyle = '#111'; g.lineWidth = q * 0.07; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#111'; g.beginPath(); g.ellipse(x - q * 0.3, y - q * 0.3, q * 0.11, q * 0.3, 0.12, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + q * 0.3, y - q * 0.3, q * 0.11, q * 0.3, -0.12, 0, 7); g.fill(); g.beginPath(); g.arc(x, y + q * 0.05, q * 0.62, 0.25, Math.PI - 0.25); g.stroke(); };
    smile(118, 150, 70); smile(w - 96, 760, 54);
    // the name
    const loud = (t, x, y, px, fill, edge, tilt = 0) => { g.save(); g.translate(x, y); g.rotate(tilt); g.font = `italic 900 ${px}px "Arial Black", "Impact", sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round'; g.fillStyle = 'rgba(40,0,60,0.55)'; g.fillText(t, 7, 9); g.strokeStyle = edge; g.lineWidth = px * 0.16; g.strokeText(t, 0, 0); g.strokeStyle = '#fff'; g.lineWidth = px * 0.06; g.strokeText(t, 0, 0); g.fillStyle = fill; g.fillText(t, 0, 0); g.restore(); };
    loud('Milady Rave', w / 2, 300, 112, '#ff3fa4', '#2a1e8f', -0.05);
    loud('DENVER', w / 2, 420, 128, '#fff35a', '#ff3fa4', -0.05);
    const pill = (t, x, y, bg, fg = '#fff', px = 30) => { g.font = `900 ${px}px "Arial Black", sans-serif`; const tw = g.measureText(t).width + px * 1.1; g.fillStyle = bg; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.roundRect(x - tw / 2, y - px * 0.85, tw, px * 1.5, px * 0.75); g.fill(); g.stroke(); g.fillStyle = fg; g.textAlign = 'center'; g.fillText(t, x, y + px * 0.22); };
    pill('THU MAR 2', 580, 70, '#ff3fa4'); pill('11PM – 3AM', 600, 128, '#2a1e8f'); pill('SECRET LOCATION', w / 2 - 150, 500, '#19b36b'); pill('RSVP', w / 2 + 190, 500, '#ff7a1a');
    // a card for each set
    const acts = [['Grant Sabadash', '#ff8fc0'], ['Wables + 0x9813', '#8fd0ff'], ['DJ Muta', '#fff07a'], ['Etherean', '#c9a4ff']];
    acts.forEach(([name, col], k) => {
      const x = 44 + (k % 2) * 350, y = 560 + Math.floor(k / 2) * 150, cw = 330, ch = 130;
      g.save(); g.translate(x + cw / 2, y + ch / 2); g.rotate((k % 2 ? 1 : -1) * 0.025); g.fillStyle = '#fff'; g.fillRect(-cw / 2, -ch / 2, cw, ch); g.strokeStyle = col; g.lineWidth = 12; g.strokeRect(-cw / 2 + 6, -ch / 2 + 6, cw - 12, ch - 12);
      g.fillStyle = '#111'; g.textAlign = 'center'; g.font = '900 24px "Arial Black", sans-serif'; g.fillText('DJ Set', 0, -22); g.font = `italic 900 ${name.length > 12 ? 30 : 38}px "Arial Black", sans-serif`; g.fillStyle = '#ff3fa4'; g.fillText(name, 0, 28); g.restore();
    });
    g.fillStyle = '#2a1e8f'; g.textAlign = 'center'; g.font = '900 19px "Arial Black", sans-serif'; g.fillText('wallet checked at the door  ·  livestreamed in the village', w / 2, 880);
    // printed cheap: dithered
    for (let y = 0; y < h; y += 3) for (let x = (y / 3 & 1) * 3; x < w; x += 6) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,40,0.10)' : 'rgba(255,255,255,0.10)'; g.fillRect(x, y, 3, 3); }
    // tape, a tear, and the damp coming up from the bottom edge, green
    g.fillStyle = 'rgba(210,200,150,0.75)'; g.fillRect(40, -6, 120, 44); g.fillRect(w - 170, -8, 130, 46);
    const grad = g.createLinearGradient(0, h - 240, 0, h); grad.addColorStop(0, 'rgba(60,70,40,0)'); grad.addColorStop(1, 'rgba(40,58,24,0.75)'); g.fillStyle = grad; g.fillRect(0, h - 240, w, 240);
    for (let i = 0; i < 520; i++) { const x = r() * w, y = h - Math.pow(r(), 2.2) * 150; g.fillStyle = `rgba(${50 + r() * 50},${95 + r() * 80},${30 + r() * 30},${0.5 + r() * 0.5})`; g.beginPath(); g.arc(x, y, 2 + r() * 7, 0, 7); g.fill(); }
  });
}

// --- the sound
class RaveSound {
  constructor(ctx) {
    this.ctx = ctx; const now = ctx.currentTime;
    this.out = ctx.createGain(); this.out.gain.value = 0.16; this.out.connect(ctx.destination);   // (0.85 clipped, and stood 16 dB over the voice that follows)
    this.bus = ctx.createGain(); this.bus.gain.value = 1;
    this.hp = ctx.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 20;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 140; this.lp.Q.value = 0.7;
    this.drive = ctx.createWaveShaper(); this.setDrive(1);
    this.level = ctx.createGain(); this.level.gain.value = 0;
    this.bus.connect(this.hp); this.hp.connect(this.lp); this.lp.connect(this.drive); this.drive.connect(this.level); this.level.connect(this.out);
    this.duck = ctx.createGain(); this.duck.connect(this.bus);      // what the kick pushes down
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
    // the people: a wash of voices, only in the phone's ear and his
    this.murmur = ctx.createGain(); this.murmur.gain.value = 0;
    const src = ctx.createBufferSource(); src.buffer = n; src.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    src.connect(bp); bp.connect(this.murmur); this.murmur.connect(this.bus); src.start(); this.murmurSrc = src;
    this.t0 = now + 0.08; this.step = 0; this.live = true; this.nodes = [];
  }
  setDrive(k) { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } this.drive.curve = c; }
  beat() { return Math.max(0, (this.ctx.currentTime - this.t0) / BEAT); }
  // where it is heard from: through a wall, in the street, by a phone, by him
  mode(name, glide = 0.02) {
    const t = this.ctx.currentTime, M = { wall: [20, 120, 1, 0.95, 0], street: [20, 260, 1, 0.7, 0], phone: [190, 4800, 6, 0.5, 0.05], room: [20, 15000, 1.6, 0.8, 0.035], gone: [20, 15000, 1, 0, 0], under: [20, 150, 2.2, 1.6, 0] }[name];
    this.hp.frequency.setTargetAtTime(M[0], t, glide); this.lp.frequency.setTargetAtTime(M[1], t, glide); this.setDrive(M[2]);
    this.level.gain.setTargetAtTime(M[3], t, glide); this.murmur.gain.setTargetAtTime(M[4], t, 0.05);
  }
  env(g, t, peak, dur) { g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
  kick(t, v = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.09);
    this.env(g, t, 1.1 * v, 0.2); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.22);
    this.duck.gain.setValueAtTime(0.25, t); this.duck.gain.linearRampToValueAtTime(1, t + 0.14);
  }
  hit(t, v, freq, dur, type = 'bandpass') {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = 0.9; this.env(g, t, v, dur);
    s.connect(f); f.connect(g); g.connect(this.bus); s.start(t, Math.random() * 0.8, dur + 0.02);
  }
  snare(t, v = 1, rate = 1) {
    this.hit(t, 0.55 * v, 1900 * rate, 0.11);
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(210 * rate, t); o.frequency.exponentialRampToValueAtTime(140 * rate, t + 0.06);
    this.env(g, t, 0.35 * v, 0.08); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.1);
  }
  voice(t, f, dur, v, type, cut, dest) {
    const c = this.ctx, g = c.createGain(), fl = c.createBiquadFilter(); fl.type = cut < 0 ? 'highpass' : 'lowpass'; fl.frequency.value = Math.abs(cut); fl.Q.value = cut < 0 ? 0.7 : 5;
    for (const det of [-11, 9]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(fl); o.start(t); o.stop(t + dur + 0.03); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    fl.connect(g); g.connect(dest);
  }
  // the bars: a break, a break, four on the floor, a break; a break, floor, floor, a fill
  tick() {
    if (!this.live) return;
    const c = this.ctx, ahead = c.currentTime + 0.18;
    for (;;) {
      const t = this.t0 + this.step * STEP; if (t > ahead) break;
      const s = this.step % 16, bar = Math.floor(this.step / 16), kind = 'AABAABBC'[bar % 8];
      if (t > c.currentTime - 0.02) {
        if (kind === 'A') { if (s === 0 || s === 6 || s === 10) this.kick(t); if (s === 4 || s === 12) this.snare(t); if (s === 7 || s === 9 || s === 15) this.snare(t, 0.45, 1.15); if (s % 2 === 0) this.hit(t, 0.16, 8000, 0.03, 'highpass'); }
        if (kind === 'B') { if (s % 4 === 0) this.kick(t, 1.1); if (s % 4 === 2) this.hit(t, 0.24, 9000, 0.05, 'highpass'); if (s === 4 || s === 12) this.snare(t, 0.8); }
        if (kind === 'C') { if (s === 0) this.kick(t); this.snare(t, 0.35 + s * 0.035, 1 + s * 0.05); if (s > 11) this.snare(t + STEP / 2, 0.5, 1.3 + s * 0.05); }
        if (s === 0 || s === 8) this.voice(t, [43.65, 43.65, 51.91, 38.89][bar % 4], STEP * 7, 0.5, 'sawtooth', 260, this.duck);
        const scale = [698.46, 830.61, 932.33, 1046.5, 1244.5, 1396.9];
        if (kind !== 'C' && (s * 5 + bar * 3) % 3 !== 0) this.voice(t, scale[(s * 7 + bar * 5 + (s >> 2)) % 6] * (bar % 2 ? 1 : 0.5), STEP * 0.9, 0.055, 'sawtooth', -500, this.duck);
      }
      this.step++;
    }
  }
  // the room cut out for the length of a flash, and back
  hole(dur) { const t = this.ctx.currentTime, g = this.level.gain; g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.setValueAtTime(0.8, t + dur); }
  // going down: everything closes to one held pitch, and that thins to the ringing he wakes with
  fall() {
    const c = this.ctx, t = c.currentTime;
    this.lp.frequency.cancelScheduledValues(t); this.lp.frequency.setTargetAtTime(160, t, 0.45);
    this.level.gain.cancelScheduledValues(t); this.level.gain.setTargetAtTime(0.0001, t + 0.9, 0.5); this.murmur.gain.setTargetAtTime(0, t, 0.2);
    const held = c.createOscillator(), hg = c.createGain(); held.frequency.setValueAtTime(466.16, t); held.frequency.exponentialRampToValueAtTime(932.33, t + 2.2);
    hg.gain.setValueAtTime(0.0001, t); hg.gain.exponentialRampToValueAtTime(0.16, t + 1.6); hg.gain.setTargetAtTime(0.0001, t + 2.6, 0.5);
    held.connect(hg); hg.connect(this.out); held.start(t); held.stop(t + 6);
    const ring = c.createOscillator(), rg = c.createGain(); ring.frequency.value = 5600;
    rg.gain.setValueAtTime(0.0001, t + 1.2); rg.gain.exponentialRampToValueAtTime(0.03, t + 3.2); rg.gain.setTargetAtTime(0.0001, t + 7.5, 2.4);
    ring.connect(rg); rg.connect(this.out); ring.start(t); ring.stop(t + 20);
    setTimeout(() => { this.live = false; }, 2500);
  }
  // going under: the bass closes down and is gone, and nothing takes its place
  sink() {
    const t = this.ctx.currentTime;
    this.lp.frequency.cancelScheduledValues(t); this.lp.frequency.setTargetAtTime(55, t, 0.6);
    this.level.gain.cancelScheduledValues(t); this.level.gain.setTargetAtTime(0.0001, t + 0.3, 0.45);
    setTimeout(() => { this.live = false; }, 2300);
  }
  thud() { const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.2); this.env(g, t, 0.9, 0.35); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.4); }
  stop(quick) {
    this.live = false; const t = this.ctx.currentTime;
    if (quick) { this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, 0.05); }
    try { this.murmurSrc.stop(t + (quick ? 0.3 : 21)); } catch { /* stopped already */ }
    setTimeout(() => { try { this.out.disconnect(); } catch { /* gone */ } }, quick ? 600 : 22000);
  }
}

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const gltf = url => new Promise((ok, no) => loader.load(url, ok, undefined, no));

export class Intro {
  constructor(renderer) {
    this.renderer = renderer; this.ready = null; this.on = false; this.T = 0;
    this.time = { value: 0 };      // beats, for everything that moves to the music
  }
  load() { return this.ready || (this.ready = this.build()); }

  async build() {
    const scene = this.scene = new THREE.Scene(); scene.background = new THREE.Color(0x020203); scene.fog = new THREE.FogExp2(0x06060a, 0.05);
    this.camera = new THREE.PerspectiveCamera(66, 9 / 16, 0.05, 80);
    const tl = new THREE.TextureLoader(), tex = u => new Promise(ok => tl.load(u, t => ok(t), undefined, () => ok(null)));
    const late = (pr, ms) => Promise.race([pr.catch(() => null), new Promise(ok => setTimeout(() => ok(null), ms))]);
    const cast = Promise.all([late(loadMoves('models/intro/moves.bin'), 15000), ...TOKENS.map(id => late(gltf(POCKIT(id)), 20000))]);
    const [brick, brickN, moss, rad, idle, grey] = await Promise.all([tex('tex/brick/color.jpg'), tex('tex/brick/normal.jpg'), tex('tex/moss1/color.jpg'),
      gltf('models/intro/radbro.glb').catch(() => null), null, gltf('models/cast/schizo-grey.glb').catch(() => null), document.fonts ? document.fonts.load('40px "Monocraft"').catch(() => 0) : 0, document.fonts ? document.fonts.load('40px "Jersey 10"').catch(() => 0) : 0]);
    const r = rng(1998);
    const wallMat = (rx, ry, tint) => {
      const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.9 });
      if (brick) { m.map = brick.clone(); m.map.colorSpace = THREE.SRGBColorSpace; m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.repeat.set(rx, ry); m.map.needsUpdate = true; }
      if (brickN) { m.normalMap = brickN.clone(); m.normalMap.wrapS = m.normalMap.wrapT = THREE.RepeatWrapping; m.normalMap.repeat.set(rx, ry); m.normalMap.needsUpdate = true; }
      return m;
    };
    const add = (geo, mat, x, y, z, ry = 0, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); scene.add(m); return m; };
    // the floor, inside and the wet pavement outside
    const floorTex = canvasTex(1024, 1024, (g, w, h) => concrete(g, w, h, rng(3)), [4, 6]);
    add(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.z * 2), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62, metalness: 0.05 }), 0, 0, 0, 0, -Math.PI / 2);
    add(new THREE.PlaneGeometry(40, 14), new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.22, metalness: 0.2 }), 0, -0.01, ROOM.z + 7.2, 0, -Math.PI / 2);
    add(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.z * 2), new THREE.MeshLambertMaterial({ color: 0x08080a }), 0, ROOM.h, 0, 0, Math.PI / 2);
    // walls: inside painted dark, the street side bare brick
    const inside = wallMat(22, 7, 0x4a474f), side = wallMat(32, 7, 0x4a474f);
    add(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.h), inside, 0, ROOM.h / 2, -ROOM.z);
    add(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.h), inside, 0, ROOM.h / 2, ROOM.z, Math.PI);
    add(new THREE.PlaneGeometry(ROOM.z * 2, ROOM.h), side, -ROOM.x, ROOM.h / 2, 0, Math.PI / 2);
    add(new THREE.PlaneGeometry(ROOM.z * 2, ROOM.h), side, ROOM.x, ROOM.h / 2, 0, -Math.PI / 2);
    add(new THREE.PlaneGeometry(40, 9), wallMat(40, 9, 0x9a8f88), 0, 4.5, ROOM.z + 0.25);
    // the door: light and haze coming out of it
    this.door = add(new THREE.PlaneGeometry(1.3, 2.25), new THREE.MeshBasicMaterial({ color: 0xff5aa0 }), 0.65, 1.125, ROOM.z + 0.27);
    add(new THREE.BoxGeometry(1.6, 2.5, 0.12), new THREE.MeshLambertMaterial({ color: 0x0a0a0c }), 0.65, 1.25, ROOM.z + 0.2);
    // pillars and the steel overhead
    const conc = new THREE.MeshStandardMaterial({ color: 0x5c5b58, roughness: 0.85 });
    this.pillars = [];
    for (const px of [-5, 5]) for (const pz of [-8, 0, 8]) { add(new THREE.BoxGeometry(0.5, ROOM.h, 0.5), conc, px, ROOM.h / 2, pz); this.pillars.push([px, pz]); }
    const steel = new THREE.MeshLambertMaterial({ color: 0x141418 });
    for (const pz of [-12, -4, 4, 12]) add(new THREE.BoxGeometry(ROOM.x * 2, 0.25, 0.25), steel, 0, 6.3, pz);
    // the booth, the stacks, the wall of light behind
    add(new THREE.BoxGeometry(8, 1, 2.6), steel, 0, 0.5, -14.4);
    add(new THREE.BoxGeometry(3, 0.25, 0.8), new THREE.MeshLambertMaterial({ color: 0x222228 }), 0, 1.95, -13.9);
    for (const sx of [-6.6, 6.6]) {
      add(new THREE.BoxGeometry(1.5, 3.4, 1.1), new THREE.MeshLambertMaterial({ color: 0x0c0c0e }), sx, 1.7, -14.7);
      for (const cy of [0.7, 1.75, 2.75]) add(new THREE.RingGeometry(0.12, 0.42, 20), new THREE.MeshLambertMaterial({ color: 0x2a2a30 }), sx, cy, -14.14);
    }
    this.led = add(new THREE.PlaneGeometry(7.4, 3.2), new THREE.ShaderMaterial({ uniforms: { uT: this.time, uC: { value: new THREE.Color(1, 0.2, 0.6) }, uK: { value: 1 } }, fog: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uT, uK; uniform vec3 uC; varying vec2 vUv;
        void main(){ vec2 p = vUv * vec2(74., 32.); vec2 c = fract(p) - .5; float dot_ = smoothstep(.42, .2, length(c));
          float bars = step(.5, fract(vUv.x * 6. - uT * .5)) * step(fract(vUv.y * 3. + floor(uT) * .37), .6);
          float ring = smoothstep(.06, .0, abs(length(vUv - .5) * 1.6 - fract(uT * .5)));
          gl_FragColor = vec4(uC * dot_ * (.15 + bars * .9 + ring * 1.4) * uK * 5., 1.); }` }), 0, 3.1, -15.85);
    // the ball
    this.ball = add(new THREE.IcosahedronGeometry(0.42, 3), new THREE.MeshPhongMaterial({ color: 0x9a9aa6, specular: 0xffffff, shininess: 260, flatShading: true }), 0, 5.5, -2);
    this.flecks = []; const fgeo = new THREE.CircleGeometry(0.075, 10), fmat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.05, 1.4), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.fleckMesh = new THREE.InstancedMesh(fgeo, fmat, 90); this.fleckMesh.frustumCulled = false; scene.add(this.fleckMesh);
    for (let i = 0; i < 90; i++) { const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u); this.flecks.push(V3(s * Math.cos(a), u * 0.8 - 0.25, s * Math.sin(a)).normalize()); }
    // the poster and its bulb, on the street side
    this.poster = add(new THREE.PlaneGeometry(0.62, 0.88), new THREE.MeshStandardMaterial({ map: poster(), roughness: 0.8 }), 5.4, 1.62, ROOM.z + 0.262);
    this.poster.rotation.z = -0.025;
    this.bulb = new THREE.PointLight(0xffd9a0, 5, 9, 1.6); this.bulb.position.set(5.4, 2.75, ROOM.z + 0.75); scene.add(this.bulb);
    add(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7, 4) }), 5.4, 2.75, ROOM.z + 0.6);
    // light: almost none of its own; the strobe; three lamps that sweep; the wall's colour; the street
    scene.add(this.fill = new THREE.HemisphereLight(0x2a2a40, 0x050505, 0.12));
    this.strobe = new THREE.PointLight(0xffffff, 0, 60, 1.6); this.strobe.position.set(0, 6.3, -9.5); scene.add(this.strobe);
    this.spots = [0xff2a8a, 0x2ad4ff, 0xffb02a].map((col, i) => {
      const s = new THREE.SpotLight(col, 260, 34, 0.24, 0.7, 1.3); s.position.set(-6 + i * 6, 6.2, -11.5); scene.add(s); scene.add(s.target);
      // (the beam in the haze: only glow, strongest where it leaves the lamp and where it is seen through its length)
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 1, 1, 28, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(col) }, uA: { value: 0.5 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
        vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 uC; uniform float uA; varying vec2 vUv; varying vec3 vN, vV; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.5); gl_FragColor = vec4(uC * uA * e * (.08 + .92 * pow(vUv.y, 2.2)), 1.); }' }));
      cone.position.copy(s.position); scene.add(cone);
      return { light: s, cone, ph: i * 2.1 };
    });
    this.wash = new THREE.PointLight(0xff3399, 40, 26, 1.4); this.wash.position.set(0, 3.2, -13.2); scene.add(this.wash);
    this.street = new THREE.PointLight(0xffa24a, 170, 34, 1.4); this.street.position.set(-5, 6, ROOM.z + 5); scene.add(this.street);
    this.doorGlow = new THREE.PointLight(0xff5aa0, 26, 10, 1.5); this.doorGlow.position.set(0.65, 1.6, ROOM.z + 1); scene.add(this.doorGlow);
    this.torch = new THREE.PointLight(0xffffff, 0, 7, 1.7); scene.add(this.torch);      // a phone's own light, for the one clip that has it on
    // where he lands
    this.patch = add(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshStandardMaterial({ map: landing(moss), roughness: 0.7 }), 0, 0.004, 0, 0, -Math.PI / 2);
    this.patch.visible = false;

    // --- the people
    const [moves, ...pockit] = await cast; this.moves = moves;
    const models = pockit.filter(Boolean);
    const crowd = this.crowd = moves && models.length ? new Dancers(scene, moves, models) : new Crowd(scene, this.time);
    // (kept clear: where the cameras stand, where he stands and walks, and the ways between that have to be seen down)
    const clear = [[-1.5, 3.6, 1.1], [-2.9, 0.9, 0.7], [-1.9, 0.3, 0.7], [-2.6, -0.5, 0.7], [0.9, -9.4, 0.9], [3.3, -4, 1.0], [2.45, -7.2, 1.1], [4.4, -3.5, 0.7], [-4.6, -6.6, 1.0], [0.65, 14.6, 1.6]];
    const lanes = [[[-1.5, 3.6], [-2.4, 0.4], 0.95], [[0.9, -9.4], [0, -13], 0.5], [[4.1, 9.4], [3.5, -3.4], 0.6], [[2.2, -8.2], [3.3, -4], 0.5], [[3.3, -4], [-4.6, -6.6], 1.0], [[1.5, -1.9], [3.3, -4], 0.9]];
    const blocked = (x, z) => {
      for (const [cx, cz, cr] of clear) if (Math.hypot(x - cx, z - cz) < cr) return true;
      for (const [px, pz] of this.pillars) if (Math.abs(x - px) < 0.6 && Math.abs(z - pz) < 0.6) return true;
      for (const [[ax, az], [bx, bz], w] of lanes) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < w) return true; }
      return false;
    };
    const stood = [], many = crowd.update ? 130 : 230;
    for (let i = 0, tries = 0; i < many && tries < 6000; tries++) {
      const z = -12.4 + Math.pow(r(), 1.5) * 26, x = (r() * 2 - 1) * (ROOM.x - 0.9);
      if (blocked(x, z) || stood.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 0.62)) continue;
      stood.push([x, z]); i++;
      crowd.add(Math.floor(r() * 4), x, z, Math.PI + (r() - 0.5) * 1.1 + Math.atan2(x, 30), r, { amp: z < 2 ? 0.07 + r() * 0.1 : 0.02 + r() * 0.07, hair: r() < 0.2 ? '#ff8fc0' : undefined });
    }
    crowd.add(2, 0, -14.3, 0, r, { y: 1, hair: '#17171c', cloth: '#101014', amp: 0.04, group: 'booth', who: 10, move: 'dance1', s: 1.05 });
    // the queue along the wall, and the one on the door with the list
    for (let i = 0; i < 9; i++) crowd.add([1, 3, 1, 2][i % 4], -0.9 - i * 0.78 + r() * 0.2, ROOM.z + 1.05 + r() * 0.3, Math.PI / 2 + (r() - 0.5) * 0.7, r, { amp: 0.006, group: 'street', move: ['idle', 'talk2', 'idle', 'talk'][i % 4] });
    crowd.add(2, 1.9, ROOM.z + 0.95, -Math.PI / 2, r, { amp: 0, hair: '#17171c', cloth: '#101014', group: 'street', s: 1.08, move: 'idle', who: 11 });
    // the ones the camera goes close to, and the one who waves at him
    this.friends = {
      a: crowd.add(0, -2.9, 0.9, 0, r, { hair: '#e9d48c', cloth: '#101014', amp: 0.14, s: 1, who: 0, move: 'dance1' }),
      b: crowd.add(3, -1.9, 0.3, 0, r, { hair: '#86b8ea', cloth: '#f6b6cf', amp: 0.14, s: 1, who: 4, move: 'dance1' }),
      c: crowd.add(1, -2.6, -0.5, 0, r, { hair: '#f3a9ca', cloth: '#f4f1ea', amp: 0.14, s: 1, who: 8, move: 'dance4' }),
      hi: crowd.add(0, 4.4, -3.5, 0, r, { hair: '#e9e9ef', cloth: '#f6b6cf', amp: 0.13, s: 1, who: 9, move: 'dance1' }),
    };
    this.stood = stood;

    // --- Radbro
    this.rad = new THREE.Group(); scene.add(this.rad);
    if (rad) {
      const model = rad.scene; model.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material) { o.material.metalness = 0; o.material.roughness = 0.85; } } });
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model), s = 1.62 / Math.max(1e-6, box.max.y - box.min.y);
      model.scale.multiplyScalar(s); model.position.y -= box.min.y * s; this.rad.add(model);
      // his bones, by name; he is stood by hand from the pose he was made in (pose()): no clip made for him fits this rig
      const B = this.radBones = { all: [] };
      model.traverse(o => { if (o.isBone) { o.userData.q0 = o.quaternion.clone(); B.all.push(o); const n = o.name.replace(/^mixamorig:?/, ''); if (!B[n]) B[n] = o; } });
      this.radHead = B.Head; this.radHand = B.RightHandIndex1 || B.RightHand;
      // (which way he faces, from his toes)
      if (B.LeftFoot && B.LeftToeBase) { const a = B.LeftFoot.getWorldPosition(V3(0, 0, 0)), b = B.LeftToeBase.getWorldPosition(V3(0, 0, 0)); if (b.z < a.z) { const turn = new THREE.Group(); turn.rotation.y = Math.PI; this.rad.remove(model); turn.add(model); this.rad.add(turn); } }
      this.radModel = model;
      const rig = rigOf(model);
      if (moves && rig) {
        this.radMixer = new THREE.AnimationMixer(model); this.radActs = {};
        for (const n of ['idle', 'idle2', 'walk', 'fall', 'yawn']) { const c = makeClip(moves, n, rig, n === 'walk'); if (c) this.radActs[n] = this.radMixer.clipAction(c); }
        this.radWalk = 1.55 * rig.hipsY * model.scale.y;
      }
    }
    this.ember = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 2.6, 0.5), fog: false })); scene.add(this.ember);
    this.emberGlow = new THREE.PointLight(0xff6a20, 0.25, 1.6, 2); scene.add(this.emberGlow);
    this.key = new THREE.PointLight(0xfff2e6, 0, 4.5, 1.4); scene.add(this.key);      // a little light of his own, so he can be found at the back of a picture
    // --- the Grey, once
    this.grey = new THREE.Group(); this.grey.visible = false; scene.add(this.grey);
    if (grey) {
      const model = grey.scene; model.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model), s = 1.55 / Math.max(1e-6, box.max.y - box.min.y);
      model.scale.multiplyScalar(s); model.position.y -= box.min.y * s; this.grey.add(model);
      this.greyMixer = new THREE.AnimationMixer(model);
      const wave = grey.animations.find(a => a.name === 'wave') || grey.animations[0]; if (wave) this.greyWave = this.greyMixer.clipAction(wave);
    }
    // --- the one in the bear suit: small, still, the only one not dancing
    this.bear = this.makeBear(); this.bear.visible = false; scene.add(this.bear);

    // --- what is laid over the picture
    const hud = this.hud = document.createElement('canvas');
    hud.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;display:none';
    document.body.appendChild(hud); this.g = hud.getContext('2d');
    this.shots = this.script();
    this.lens();
    // everything drawn once, small and unseen, while the wait is still a wait: the first sight of a thing (its
    // shaders for this lens, his pictures going up to the card) otherwise stops the film for seconds mid-song
    {
      const r = this.renderer, R = this.rt, P = this.pass, cam = this.camera, hid = [];
      scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } });
      scene.traverse(o => { const ms = o.material ? [].concat(o.material) : []; for (const m of ms) for (const k in m) { const t = m[k]; if (t && t.isTexture && t.image) r.initTexture(t); } });
      await new Promise(ok => setTimeout(ok, 0));
      for (const t of [R.scene, R.a, R.b, R.acc[0], R.acc[1]]) t.setSize(16, 16);
      cam.position.set(0, 60, 0.01); cam.lookAt(0, 0, 0); cam.fov = 100; cam.far = 200; cam.updateProjectionMatrix();
      r.setRenderTarget(R.scene); r.compile(scene, cam); r.render(scene, cam);
      P.bright.uniforms.t.value = R.scene.texture; this.draw(P.bright, R.a);
      P.blur.uniforms.t.value = R.a.texture; this.draw(P.blur, R.b);
      P.comp.uniforms.tScene.value = R.scene.texture; P.comp.uniforms.tBloom.value = R.a.texture; P.comp.uniforms.tPrev.value = R.acc[1].texture; this.draw(P.comp, R.acc[0]);
      P.copy.uniforms.t.value = R.acc[0].texture; this.draw(P.copy, R.b);
      r.setRenderTarget(null);
      for (const o of hid) o.visible = false;
      cam.fov = 66; cam.far = 80; cam.updateProjectionMatrix(); R.w = 0; R.h = 0;
    }
    return this;
  }

  // --- the lens. The room is drawn to a picture of its own, the bright parts of it are spread into a glow, and
  // the two are put together the way a camera would: exposed, rolled off, grained, dark at the corners. What was
  // bright a moment ago stays a moment (a phone smears a little; his own eyes hold a flash much longer).
  lens() {
    const rt = (depth) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt = { scene: rt(true), a: rt(false), b: rt(false), acc: [rt(false), rt(false)], w: 0, h: 0, i: 0 };
    const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.pass = {
      bright: mat('uniform sampler2D t; uniform float uTh; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(min(c, vec3(24.)) * smoothstep(uTh, uTh + .6, l), 1.); }', { t: { value: null }, uTh: { value: 0.9 } }),
      blur: mat(`uniform sampler2D t; uniform vec2 uDir; varying vec2 vUv;
        void main(){ vec3 c = texture2D(t, vUv).rgb * .227; c += (texture2D(t, vUv + uDir * 1.385).rgb + texture2D(t, vUv - uDir * 1.385).rgb) * .316; c += (texture2D(t, vUv + uDir * 3.231).rgb + texture2D(t, vUv - uDir * 3.231).rgb) * .0703; gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, uDir: { value: new THREE.Vector2() } }),
      comp: mat(`uniform sampler2D tScene, tBloom, tPrev; uniform float uExp, uBloom, uGrain, uTrail, uT, uPhone, uVig; uniform vec2 uRes; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec2 uv = vUv;
          // a phone's picture comes in blocks when there is little light
          vec2 q = mix(uv, (floor(uv * uRes / 2.) + .5) * 2. / uRes, uPhone * .35);
          vec3 c = texture2D(tScene, q).rgb, b = texture2D(tBloom, uv).rgb;
          // the glow, and a smear of it sideways as off a greasy lens
          b += (texture2D(tBloom, uv + vec2(.03, 0.)).rgb + texture2D(tBloom, uv - vec2(.03, 0.)).rgb + texture2D(tBloom, uv + vec2(.07, 0.)).rgb + texture2D(tBloom, uv - vec2(.07, 0.)).rgb) * .22 * uPhone;
          c = (c + b * uBloom) * uExp;
          c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.);
          float l = dot(c, vec3(.3, .6, .1));
          c = mix(c, vec3(l), uPhone * .25 * (1. - l));
          float n = hash(floor(uv * uRes / (1. + uPhone)) + fract(uT) * 91.7) - .5;
          c += n * uGrain * (1.2 - l) + uPhone * vec3(.012, .012, .02);
          vec2 d = uv - .5; c *= 1. - uVig * dot(d, d) * 1.6;
          c = pow(max(c, 0.), vec3(1. / 2.2));
          gl_FragColor = vec4(max(c, texture2D(tPrev, uv).rgb * uTrail), 1.);
        }`, { tScene: { value: null }, tBloom: { value: null }, tPrev: { value: null }, uExp: { value: 1 }, uBloom: { value: 0.8 }, uGrain: { value: 0.05 }, uTrail: { value: 0 }, uT: { value: 0 }, uPhone: { value: 1 }, uVig: { value: 0.6 }, uRes: { value: new THREE.Vector2(1, 1) } }),
      copy: mat('uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.); }', { t: { value: null } }),
    };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.pass.copy); this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad); this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  draw(mat, target) { this.quad.material = mat; this.renderer.setRenderTarget(target); this.renderer.render(this.quadScene, this.quadCam); }

  // --- how he stands: arms let down out of the pose he was made in, a breath, his weight on one leg; and now and
  // then the right hand comes up to his mouth with the cigarette (k: 0 at his side, 1 at his mouth)
  pose(T, k, moved) {
    const B = this.radBones; if (!B || !B.LeftArm) return;
    if (!moved) for (const b of B.all) b.quaternion.copy(b.userData.q0);
    const yaw = this.rad.rotation.y, up = V3(0, 1, 0), a = V3(0, 0, 0), c = V3(0, 0, 0), q = new THREE.Quaternion(), pq = new THREE.Quaternion();
    // turn a bone, in the world, so that it points from itself to its child along a given way (given as he faces)
    const point = (bone, child, x, y, z) => {
      if (!bone || !child) return;
      this.rad.updateMatrixWorld(true);
      bone.getWorldPosition(a); child.getWorldPosition(c); c.sub(a).normalize();
      q.setFromUnitVectors(c, V3(x, y, z).normalize().applyAxisAngle(up, yaw));
      bone.parent.getWorldQuaternion(pq);
      bone.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
    };
    if (moved) {      // a clip is moving him: only the hand that comes up with the cigarette is laid over it
      if (k > 0.01) {
        const qa = B.RightArm.quaternion.clone(), qf = B.RightForeArm.quaternion.clone();
        point(B.RightArm, B.RightForeArm, -0.3, -0.8, 0.55); point(B.RightForeArm, B.RightHand, 0.42, 0.86, 0.36);
        B.RightArm.quaternion.copy(qa.slerp(B.RightArm.quaternion.clone(), k)); B.RightForeArm.quaternion.copy(qf.slerp(B.RightForeArm.quaternion.clone(), k));
      }
      this.rad.updateMatrixWorld(true); return;
    }
    if (B.Spine) B.Spine.rotateX(0.03 + Math.sin(T * 1.5) * 0.015);
    if (B.Hips) B.Hips.rotateZ(0.035);
    if (B.Spine1) B.Spine1.rotateZ(-0.03);
    point(B.LeftArm, B.LeftForeArm, 0.2, -1, 0.04); point(B.LeftForeArm, B.LeftHand, 0.1, -1, 0.2);
    point(B.RightArm, B.RightForeArm, lerp(-0.2, -0.3, k), lerp(-1, -0.8, k), lerp(0.04, 0.55, k));
    point(B.RightForeArm, B.RightHand, lerp(-0.1, 0.42, k), lerp(-1, 0.86, k), lerp(0.2, 0.36, k));
    this.rad.updateMatrixWorld(true);
  }

  // which clip he is in
  radPlay(name, fade = 0) {
    const a = this.radActs && this.radActs[name]; if (!a || a === this.radAct) return;
    a.reset(); if (name === 'fall') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = 1.6; }
    a.play(); if (this.radAct) { if (fade) a.crossFadeFrom(this.radAct, fade, false); else this.radAct.stop(); }
    this.radAct = a;
  }

  makeBear() {
    const g = new THREE.Group(), fur = new THREE.MeshLambertMaterial({ color: 0xb48a5c }), pale = new THREE.MeshLambertMaterial({ color: 0xf3e3d6 }), dark = new THREE.MeshBasicMaterial({ color: 0x0a0a0c });
    const put = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m; };
    put(new THREE.CapsuleGeometry(0.19, 0.34, 6, 14), fur, 0, 0.55, 0);
    for (const s of [-1, 1]) { put(new THREE.CapsuleGeometry(0.075, 0.2, 4, 8), fur, s * 0.09, 0.17, 0); put(new THREE.CapsuleGeometry(0.06, 0.3, 4, 8), fur, s * 0.24, 0.6, 0).rotation.z = s * 0.12; put(new THREE.SphereGeometry(0.085, 12, 10), fur, s * 0.17, 1.3, -0.02); put(new THREE.SphereGeometry(0.045, 10, 8), fur, s * 0.17, 1.3, 0.04).material = new THREE.MeshLambertMaterial({ color: 0xe0b890 }); put(new THREE.SphereGeometry(0.034, 10, 8), dark, s * 0.07, 1.05, 0.215, 1, 1.3, 0.4); }
    put(new THREE.SphereGeometry(0.27, 20, 16), fur, 0, 1.06, 0);
    put(new THREE.SphereGeometry(0.19, 18, 14), pale, 0, 1.03, 0.1, 1, 1, 0.75);
    put(new THREE.BoxGeometry(0.3, 0.06, 0.04), new THREE.MeshLambertMaterial({ color: 0x3a2a20 }), 0, 1.16, 0.2);      // her fringe, under the hood
    return g;
  }

  // --- what is shown, in order. Each shot: how long, where the sound is heard from, and what it does as it runs
  // (t: seconds into the shot)
  script() {
    const R = this.rad, cam = this.camera, F = this.friends, crowd = this.crowd, self = this, Z = ROOM.z;
    const radAt = (x, z, yaw) => { R.position.set(x, 0, z); R.rotation.y = yaw; R.visible = true; self.lookK = 0; };
    const at = (x, y, z) => cam.position.set(x, y, z);
    const face = (h, x, z) => crowd.put(h, h.x, h.z, Math.atan2(x - h.x, z - h.z));
    const inside = on => { crowd.show('street', !on); crowd.show('floor', on); crowd.show('booth', on); self.street.intensity = on ? 0 : 170; self.bulb.intensity = on ? 0 : 5; self.doorGlow.intensity = on ? 0 : 26; self.fill.intensity = on ? 0.3 : 0.3; self.scene.fog.density = on ? 0.06 : 0.04; self.lampsOn = on; };
    // he walks from one place towards another, at the pace his legs are going
    const walk = (t, x0, z0, x1, z1) => { const d = Math.hypot(x1 - x0, z1 - z0), k = Math.min(1, t * (self.radWalk || 1.3) / d); R.position.set(lerp(x0, x1, k), 0, lerp(z0, z1, k)); R.rotation.y = Math.atan2(x1 - x0, z1 - z0); };
    const head = V3(0, 0, 0), headAt = () => { if (self.radHead) { R.updateMatrixWorld(true); self.radHead.getWorldPosition(head); } else head.set(R.position.x, 1.3, R.position.z); return head; };
    const S = [];
    // --- all there is of the club: his face, close, the room going on behind him, and of the music only the bass,
    // as through water. His head goes, the picture goes with it. (The longer falls are kept in build/pockit.)
    const ME = V3(3.3, EYE, -4.0), FACING = 0, h0 = V3(0, 0, 0), look = V3(0, 0, 0);
    S.push({ dur: 5.2, sound: 'under', key: 2.2, exp: 1.25, smoke: false,
      begin() {
        inside(true); crowd.seen(true); self.bear.visible = false; self.fell = false;
        radAt(ME.x, ME.z, FACING); self.radPlay('idle'); h0.copy(headAt()); look.copy(h0); cam.fov = 26;
      },
      run(t) {
        const go = ease((t - 2.9) / 1.6);                       // 0 awake, 1 gone
        if (t > 3.5 && !self.fell) { self.fell = true; self.radPlay('fall', 0.5); }
        if (t > 2.9 && self.sound && !self.sunk) { self.sunk = true; self.sound.sink(); }
        self.lookK = 0.7 * (1 - go);
        // the lens stays where it was; it follows his face down a little way, late
        look.lerp(headAt(), 0.08);
        at(h0.x + Math.sin(FACING) * 0.9 + Math.sin(t * 0.6) * 0.012, h0.y + 0.09, h0.z + Math.cos(FACING) * 0.9);
        self.aim(look.x, look.y + 0.1, look.z, 0.5);      // (the head's bone is at his jaw: the face is above it)
        cam.fov = 26 - 2.5 * ease(t / 3.2);
        self.dark = ease((t - 3.3) / 1.5);
      },
      // his head, after the clip has had its say: it nods, comes back up, and then tips back for good
      after(t) {
        const H = self.radHead; if (!H) return;
        const nod = Math.max(0, Math.sin((t - 0.9) * 2.1)) * ease((t - 0.7) / 0.5) * (1 - ease((t - 2.6) / 0.4)), go = ease((t - 2.9) / 1.2);
        H.rotateX(nod * 0.3 - go * 0.55); H.rotateZ(Math.sin(t * 1.3) * 0.05 + go * 0.2);
      } });
    // the dark, and the voice in it. What it says is all there is of an opening: wake up, Radbro
    // One recording (audio/intro/wake.mp3, the owner's, 10.2 s, four phrases starting 0.19 / 2.17 / 4.25 / 6.47 s in);
    // each typed line starts with its phrase and is typed in the time it takes to say (the third number). The words are the owner's.
    S.push({ dur: 11.2, black: true, sound: 'gone', type: [[0.8, 'good morning radbro', 1.0], [2.75, 'its time to wake up', 1.0], [4.85, 'radbro, wake up', 1.2], [7.05, 'i dont know how you got here,', 1.2], [8.5, 'youve been out for quite some time', 1.45]], voice: [[0.6, 'wake']], begin() { self.dark = 1; } });
    let T = 0; for (const s of S) { s.at = T; T += s.dur; }
    this.length = T;
    return S;
  }

  // the camera looks at a point, held in a hand that is dancing a little (k: how much)
  aim(x, y, z, k) {
    const c = this.camera, b = this.time.value, T = this.T;
    c.lookAt(x, y, z);
    c.rotateX((Math.sin(T * 2.3) * 0.006 + Math.sin(T * 5.1 + 1) * 0.004 + Math.abs(Math.sin(b * Math.PI)) * 0.006) * k);
    c.rotateY((Math.sin(T * 1.7 + 2) * 0.008 + Math.sin(T * 4.3) * 0.004) * k);
    c.rotateZ((Math.sin(T * 1.1) * 0.012 + Math.sin(T * 3.7 + 0.5) * 0.004) * k);
    c.position.y += Math.abs(Math.sin(b * Math.PI)) * 0.012 * k;
  }

  // --- running
  start(ambience, done) {
    this.on = true; this.T = 0; this.done = done; this.shot = null; this.sunk = false; this.dark = 0; this.flash = 0; this.single = false; this.lookK = 0;
    this.sound = ambience && ambience.ctx ? new RaveSound(ambience.ctx) : null;
    if (this.sound && ambience.muted) this.sound.out.gain.value = 0;
    this.voice = {}; this.said = 0;
    if (ambience && ambience.ctx) for (const k of ['wake']) fetch(`audio/intro/${k}.mp3`).then(r => r.arrayBuffer()).then(b => ambience.ctx.decodeAudioData(b)).then(buf => { this.voice[k] = buf; }).catch(() => 0);
    this.say = k => { const c = ambience && ambience.ctx, buf = this.voice[k]; if (!c || !buf || ambience.muted) return; const src = c.createBufferSource(), g = c.createGain(); src.buffer = buf; g.gain.value = 0.38;      /* 0.9 was too loud (owner): now it peaks with the bass before it */ src.connect(g); g.connect(c.destination); src.start(); };
    this.hud.style.display = 'block'; this.size();
    this.onKey = e => { if (this.T > 1.2 && (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); e.stopPropagation(); this.skip(); } };
    this.onTap = () => { if (this.T > 1.2) { if (this.T - (this.tapT || -9) < 0.6) this.skip(); this.tapT = this.T; } };
    addEventListener('keydown', this.onKey, true); addEventListener('pointerdown', this.onTap, true);
  }
  skip() { if (!this.on) return; if (this.sound) this.sound.stop(true); this.sound = null; this.finish(); }
  finish() {
    if (!this.on) return; this.on = false;
    if (this.shot && this.shot.end) this.shot.end();
    if (this.sound) this.sound.stop(false);
    removeEventListener('keydown', this.onKey, true); removeEventListener('pointerdown', this.onTap, true);
    const r = this.renderer; r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight);
    this.hud.style.display = 'none';
    const done = this.done; this.done = null; if (done) done();
  }
  size() {
    const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d);
    if (this.hud.width !== w || this.hud.height !== h) { this.hud.width = w; this.hud.height = h; }
  }

  update(dt) {
    if (!this.on) return;
    this.T += dt; const T = this.T;
    if (T >= this.length) { this.finish(); return; }
    if (this.sound) this.sound.tick();
    const beat = this.time.value = this.sound ? this.sound.beat() : T / BEAT;
    const shot = this.shots.find(s => T >= s.at && T < s.at + s.dur);
    if (shot !== this.shot) {
      if (this.shot && this.shot.end) this.shot.end();
      this.shot = shot; this.cut = true; this.said = 0; this.camera.fov = 66; this.dragK = 0; this.dark = 0; this.single = false; this.flash = 0; this.ownAim = false;
      if (shot.begin) shot.begin();
      if (this.sound) this.sound.mode(shot.sound, shot.own ? 0.25 : 0.012);
      this.torch.intensity = shot.torch || (shot.phone ? 0.75 : 0);
    }
    const t = T - shot.at;
    if (shot.voice) while (this.said < shot.voice.length && t >= shot.voice[this.said][0]) this.say(shot.voice[this.said++][1]);
    // the lights, to the music
    const bar = Math.floor(beat / 4), fb = beat - Math.floor(beat), fast = bar % 4 === 1 || bar % 4 === 3;
    let st = fast ? ((beat * 4) % 1 < 0.4 ? 1 : 0) : Math.exp(-fb * 7) * 0.45;
    if (shot.run) shot.run(t);
    if (this.single) st = this.flash; else if (shot.stream) st *= 0.22;
    const lamps = this.lampsOn ? 1 : 0;
    this.strobe.intensity = lamps * st * (this.single ? (shot.own ? 1300 : 220) : 420);
    const hue = (bar * 0.17 + 0.9) % 1; this.led.material.uniforms.uC.value.setHSL(hue, 1, 0.55); this.led.material.uniforms.uK.value = lamps * (this.single ? st : 0.35 + Math.exp(-fb * 5));
    this.wash.color.setHSL(hue, 1, 0.55); this.wash.intensity = lamps * (this.single ? st * 30 + 10 : 22 + 30 * Math.exp(-fb * 5));
    this.spots.forEach((s, i) => {
      const a = beat * 0.21 + s.ph, tx = Math.sin(a) * 8, tz = -3 + Math.cos(a * 0.7 + i) * 9;
      s.light.target.position.set(tx, 0, tz); s.light.intensity = lamps * (this.single ? 0 : 260); s.cone.visible = lamps > 0 && !this.single;
      const len = Math.hypot(tx - s.light.position.x, s.light.position.y, tz - s.light.position.z); s.cone.lookAt(tx, 0, tz); s.cone.scale.set(len * 0.25, len * 0.25, len);
    });
    this.door.material.color.setHSL(hue, 0.9, 0.3 + 0.3 * Math.exp(-fb * 5));
    // the ball turns, and its flecks go round the walls
    this.ball.rotation.y = T * 0.5; this.fleckMesh.visible = lamps > 0 && !this.single;
    if (this.fleckMesh.visible) {
      const B = this.ball.position, m = new THREE.Matrix4(), q = new THREE.Quaternion(), d = V3(0, 0, 0), n = V3(0, 0, 0), p = V3(0, 0, 0), ca = Math.cos(T * 0.5), sa = Math.sin(T * 0.5);
      this.flecks.forEach((f, i) => {
        d.set(f.x * ca - f.z * sa, f.y, f.x * sa + f.z * ca);
        let best = 1e9; n.set(0, 1, 0);
        const tryPlane = (dist, dv, nx, ny, nz) => { if (dv > 1e-4) { const tt = dist / dv; if (tt < best) { best = tt; n.set(nx, ny, nz); } } };
        tryPlane(ROOM.x - B.x, d.x, -1, 0, 0); tryPlane(B.x + ROOM.x, -d.x, 1, 0, 0); tryPlane(ROOM.z - B.z, d.z, 0, 0, -1); tryPlane(B.z + ROOM.z, -d.z, 0, 0, 1); tryPlane(B.y, -d.y, 0, 1, 0); tryPlane(ROOM.h - B.y, d.y, 0, -1, 0);
        p.copy(B).addScaledVector(d, best).addScaledVector(n, 0.02); q.setFromUnitVectors(V3(0, 0, 1), n);
        const sc = 0.6 + best * 0.09; m.compose(p, q, V3(sc, sc, sc)); this.fleckMesh.setMatrixAt(i, m);
      });
      this.fleckMesh.instanceMatrix.needsUpdate = true;
    }
    // him: breathing, the cigarette, and in the last clip the head that comes round
    const drag = this.radMixer ? this.dragK || 0 : shot.smoke === false ? 0 : ease(((T % 8.5) - 3.2) / 0.9) * (1 - ease(((T % 8.5) - 5.6) / 0.8));
    if (this.rad.visible) { if (this.radMixer) { this.radMixer.update(dt); this.pose(T, drag, true); } else this.pose(T, drag); }
    if (this.crowd.update) this.crowd.update(dt, this.camera);
    if (this.radHead && this.lookK > 0) { const q0 = this.radHead.quaternion.clone(); this.radHead.lookAt(this.camera.position); this.radHead.rotateY(Math.PI); this.radHead.quaternion.slerpQuaternions(q0, this.radHead.quaternion.clone(), this.lookK * 0.85); }
    if (shot.after && this.rad.visible) { shot.after(t); this.rad.updateMatrixWorld(true); }
    if (this.radHand && this.rad.visible) { this.rad.updateMatrixWorld(true); this.radHand.getWorldPosition(this.ember.position); this.ember.position.y -= 0.03; this.ember.visible = true; this.emberGlow.position.copy(this.ember.position); this.emberGlow.intensity = 0.25 + 0.1 * Math.sin(T * 3) + drag * 0.5; } else { this.ember.visible = false; this.emberGlow.intensity = 0; }
    if (this.rad.visible && !shot.own) { const p = this.rad.position, c = this.camera.position, d = Math.hypot(c.x - p.x, c.z - p.z) || 1; this.key.position.set(p.x + (c.x - p.x) / d * 1.1, 2.3, p.z + (c.z - p.z) / d * 1.1); this.key.intensity = shot.key === undefined ? 3 : shot.key; } else this.key.intensity = 0;
    if (this.greyMixer && this.grey.visible) this.greyMixer.update(dt);
    if (this.torch.intensity) this.torch.position.copy(this.camera.position);
    this.strobeNow = st * lamps;
    this.render(shot, t);
  }

  render(shot, t) {
    const r = this.renderer, W = innerWidth, H = innerHeight, cam = this.camera;
    this.size();
    const col = shot.phone ? Math.min(W, Math.round(H * 9 / 16)) : W, x0 = Math.round((W - col) / 2);
    cam.aspect = col / H; cam.updateProjectionMatrix();
    r.setScissorTest(false);
    if (!shot.black) {
      // the picture, at a phone's sharpness or at his
      const pr = r.getPixelRatio() * (shot.phone ? 0.8 : 1), w = Math.max(8, Math.round(col * pr)), h = Math.max(8, Math.round(H * pr)), R = this.rt, P = this.pass;
      if (R.w !== w || R.h !== h) { R.w = w; R.h = h; R.scene.setSize(w, h); R.a.setSize(w >> 2, h >> 2); R.b.setSize(w >> 2, h >> 2); R.acc[0].setSize(w, h); R.acc[1].setSize(w, h); }
      r.setRenderTarget(R.scene); r.setClearColor(0x000000, 1); r.clear(); r.render(this.scene, cam);
      P.bright.uniforms.t.value = R.scene.texture; this.draw(P.bright, R.a);
      for (const spread of [1, 2.2]) {
        P.blur.uniforms.t.value = R.a.texture; P.blur.uniforms.uDir.value.set(spread / (w >> 2), 0); this.draw(P.blur, R.b);
        P.blur.uniforms.t.value = R.b.texture; P.blur.uniforms.uDir.value.set(0, spread / (h >> 2)); this.draw(P.blur, R.a);
      }
      const U = P.comp.uniforms, own = !!shot.own, cur = R.acc[R.i], prev = R.acc[1 - R.i];
      U.tScene.value = R.scene.texture; U.tBloom.value = R.a.texture; U.tPrev.value = prev.texture; U.uRes.value.set(w, h); U.uT.value = this.T;
      U.uPhone.value = shot.phone ? 1 : shot.stream ? 0.85 : 0; U.uExp.value = shot.exp || (shot.phone ? 1.5 : 1.15); U.uBloom.value = shot.phone || shot.stream ? 1.1 : 0.9; U.uGrain.value = shot.phone ? 0.05 : shot.stream ? 0.07 : 0.03; U.uVig.value = own ? 1.1 : 0.6;
      U.uTrail.value = this.cut ? 0 : own ? (this.single ? 0.9 : 0.72) : shot.phone ? 0.45 : 0;
      this.cut = false;
      this.draw(P.comp, cur); R.i = 1 - R.i;
      P.copy.uniforms.t.value = cur.texture;
      r.setRenderTarget(null); r.setViewport(0, 0, W, H); r.setClearColor(0x000000, 1); r.clear();
      r.setViewport(x0, 0, col, H); r.setScissor(x0, 0, col, H); r.setScissorTest(true); this.quad.material = P.copy; r.render(this.quadScene, this.quadCam); r.setScissorTest(false);
    } else { r.setRenderTarget(null); r.setViewport(0, 0, W, H); r.setClearColor(0x000000, 1); r.clear(); }
    // --- over it
    const g = this.g, k = this.hud.width / W, w = this.hud.width, h = this.hud.height;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    if (shot.black || this.dark) { g.fillStyle = `rgba(0,0,0,${shot.black ? 1 : this.dark})`; g.fillRect(0, 0, w, h); }
    if (shot.type) {
      g.fillStyle = '#e8e8e4'; g.textAlign = 'center'; // one line at a time, in the middle: each goes when the next begins. The longest fits the width (a phone held upright)
      const longest = Math.max(...shot.type.map(l => l[1].length)), px = Math.round(Math.min(h * 0.052, w * 0.8 / (longest * 0.62)));
      g.font = `${px}px "Monocraft", monospace`;
      const line = shot.type.filter(l => t >= l[0]).pop();
      if (line && t < shot.dur - 0.5) { const [t0, s, say] = line; g.fillText(s.slice(0, Math.ceil((t - t0) * (say ? s.length / say : 14))), w / 2, h * 0.5 + px * 0.35); }
    }
    if (shot.phone) {
      const cx = x0 * k, cw = col * k, u = cw / 400;
      // a phone at a rave: the flash blows the picture out
      if (this.strobeNow > 0.5) { g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(cx, 0, cw, h); }
      g.font = `${Math.round(15 * u)}px "Monocraft", monospace`; g.textBaseline = 'middle'; g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 4 * u;
      const sec = Math.floor(t), fr = Math.floor((t % 1) * 30);
      if (Math.floor(this.T * 1.6) % 2 === 0) { g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(cx + 24 * u, 30 * u, 5.5 * u, 0, 7); g.fill(); }
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(`00:0${sec}:${String(fr).padStart(2, '0')}`, cx + 38 * u, 31 * u);
      g.textAlign = 'right'; g.fillText(shot.phone, cx + cw - 58 * u, 31 * u);
      g.strokeStyle = '#fff'; g.lineWidth = 1.4 * u; g.strokeRect(cx + cw - 48 * u, 24 * u, 26 * u, 13 * u); g.fillRect(cx + cw - 46 * u, 26 * u, 9 * u, 9 * u); g.fillRect(cx + cw - 21 * u, 28 * u, 2.5 * u, 5 * u);
      g.textAlign = 'center'; g.beginPath(); g.arc(cx + cw / 2, h - 56 * u, 17 * u, 0, 7); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill(); g.fillStyle = '#ffd60a'; g.font = `${Math.round(12 * u)}px "Monocraft", monospace`; g.fillText(shot.torch ? '0.5x' : '1x', cx + cw / 2, h - 55 * u);
      g.shadowBlur = 0; g.textBaseline = 'alphabetic';
    }
    if (shot.stream) {
      const u = h / 720, pw = Math.round(w * 0.27), px = w - pw;
      g.textBaseline = 'middle'; g.font = `${Math.round(15 * u)}px "Monocraft", monospace`;
      g.fillStyle = '#e02424'; g.beginPath(); g.roundRect(22 * u, 20 * u, 64 * u, 26 * u, 5 * u); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText('LIVE', 54 * u, 34 * u);
      g.textAlign = 'left'; g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 4 * u; g.fillText('milady village  ·  #rave-cam  ·  ' + shot.stream, 100 * u, 34 * u); g.fillText(`${212 + Math.floor(t * 3)} watching`, 22 * u, h - 28 * u); g.shadowBlur = 0;
      g.fillStyle = 'rgba(14,14,20,0.82)'; g.fillRect(px, 0, pw, h); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(px, 0, 1.5 * u, h);
      g.fillStyle = '#9aa0b4'; g.fillText('# rave-cam', px + 16 * u, 34 * u);
      const said = shot.chat.filter(c => t >= c[0]); const cols = ['#ff8fc0', '#8fd0ff', '#fff07a', '#c9a4ff', '#7be0c4'];
      said.forEach((c, i) => { const y = h - 40 * u - (said.length - 1 - i) * 52 * u; if (y < 70 * u) return; g.fillStyle = cols[(c[1].length + c[1].charCodeAt(0)) % cols.length]; g.fillText(c[1], px + 16 * u, y - 11 * u); g.fillStyle = '#e8e8ee'; g.fillText(c[2], px + 16 * u, y + 11 * u); });
      g.textBaseline = 'alphabetic';
    }
    if (this.T < 5 && this.T > 1.2) { g.globalAlpha = 0.32 * Math.min(1, (5 - this.T)); g.fillStyle = '#fff'; g.textAlign = 'right'; g.font = `${Math.round(h * 0.016)}px "Monocraft", monospace`; g.fillText('esc skips', w - h * 0.03, h - h * 0.03); g.globalAlpha = 1; }
  }

  dispose() {
    if (this.hud) this.hud.remove();
    if (this.rt) { for (const t of [this.rt.scene, this.rt.a, this.rt.b, ...this.rt.acc]) t.dispose(); for (const k in this.pass) this.pass[k].dispose(); }
    if (this.scene) this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) for (const x of Array.isArray(m) ? m : [m]) { for (const k of ['map', 'normalMap']) if (x[k]) x[k].dispose(); x.dispose(); } });
    this.scene = null;
  }
}
