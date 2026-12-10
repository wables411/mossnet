// The marks he leaves to find his way by. Two kinds, from what he carries:
//  - a cut: the barber's razor drawn across the moss strips it away in a ragged strip down to the stone or bark
//    under it. A light cut is one slash, leaning one way and then the other, so two make an X; the heavy cut is a
//    long low gouge. The razor never runs out: the cost is the stopping to do it.
//  - a butt: every cigarette, finished or put out, is dropped where he stands and ground into the ground. It
//    scorches a small black patch there, and its ember glows on for a minute or so before it goes cold. Twenty to
//    a pack, so they are the trail that runs out.
// The moss itself gives way (materials.js CUT_MARKS: the shader reads the list), so a mark is the place's own
// surface and not a sticker on it. A maze holds CUT_MAX of them; past that the oldest grows back over. They are
// kept with the walk (main.js saveWalk), so a walk left off comes back with its marks.
import * as THREE from '../lib/three.module.js?v=88cddb5c';
import { CUT_MARKS, CUT_MAX } from './materials.js?v=371513c5';

const EMBER = 75;                 // seconds an ember glows on the ground
const BUTTS = 40;                 // butts kept lying about (the scorches under the oldest may have grown over)
const r3 = v => Math.round(v * 1000) / 1000;

function emberTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,236,190,1)'); grd.addColorStop(0.12, 'rgba(255,150,60,0.95)');
  grd.addColorStop(0.35, 'rgba(255,80,20,0.35)'); grd.addColorStop(1, 'rgba(255,40,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Marks {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.name = 'marks'; scene.add(this.group);
    this.cuts = [];               // [{ a: [x,y,z], b: [x,y,z], n: [x,y,z], w, burn }]
    this.butts = [];              // [{ x, y, z, yaw, born, wet, mesh, glow }]
    this.flip = false;            // which way the next light slash leans
    // a butt: the cork filter, a stub of paper, its end charred. Drawn a little larger than life (a real one is
    // hard to see from standing height, and this one is a waymark)
    const k = 1.35;
    this.geo = {
      filter: new THREE.CylinderGeometry(0.0043 * k, 0.0043 * k, 0.021 * k, 10).rotateZ(Math.PI / 2).translate(-0.0105 * k, 0, 0),
      paper: new THREE.CylinderGeometry(0.0042 * k, 0.0042 * k, 0.009 * k, 10).rotateZ(Math.PI / 2).translate(0.0045 * k, 0, 0),
      tip: new THREE.CylinderGeometry(0.0039 * k, 0.0042 * k, 0.003 * k, 10).rotateZ(Math.PI / 2).translate(0.0105 * k, 0, 0),
    };
    this.mat = {
      filter: new THREE.MeshStandardMaterial({ color: 0xc4874a, roughness: 0.85 }),
      paper: new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.9 }),
    };
    this.emberTex = emberTexture();
  }

  // --- the list, as the shader reads it
  upload() {
    const A = CUT_MARKS.uCutA.value, B = CUT_MARKS.uCutB.value, N = CUT_MARKS.uCutN.value;
    for (let i = 0; i < CUT_MAX; i++) {
      const m = this.cuts[i];
      if (!m) { A[i].set(0, 0, 0, 0); continue; }
      A[i].set(m.a[0], m.a[1], m.a[2], m.w); B[i].set(m.b[0], m.b[1], m.b[2], m.burn ? 1 : 0); N[i].set(m.n[0], m.n[1], m.n[2]);
    }
  }
  push(m) { this.cuts.push(m); while (this.cuts.length > CUT_MAX) this.cuts.shift(); this.upload(); return m; }

  // a cut through the moss at a point of a surface facing n (both world space). right: the view's right, for a
  // surface that faces up or down (a wall's own up is the world's up). heavy: the long low gouge
  cut(p, n, right, heavy) {
    const N = n.clone().normalize();
    let T = Math.abs(N.y) > 0.8 ? right.clone().addScaledVector(N, -right.dot(N)) : new THREE.Vector3(0, 1, 0).cross(N);
    if (T.lengthSq() < 1e-6) T.set(1, 0, 0);
    T.normalize();
    const U = new THREE.Vector3().crossVectors(N, T).normalize();
    const jit = (Math.random() - 0.5) * 0.25;
    let ang, len, w;
    if (heavy) { ang = (Math.random() < 0.5 ? -1 : 1) * 0.12 + jit * 0.5; len = 0.56; w = 0.06; }
    else { this.flip = !this.flip; ang = (this.flip ? 0.8 : -0.8) + jit; len = 0.42; w = 0.04; }
    const dir = T.multiplyScalar(Math.cos(ang)).addScaledVector(U, Math.sin(ang)).multiplyScalar(len / 2);
    const a = p.clone().sub(dir), b = p.clone().add(dir);
    return this.push({ a: a.toArray().map(r3), b: b.toArray().map(r3), n: N.toArray().map(r3), w, burn: false });
  }

  // a cigarette ground out at (x, y, z) on the ground: the scorch, and the butt lying in it. born: the maze's own
  // clock (main.js state.mazeTime), so its ember is as far gone as it should be when a walk is taken up again
  butt(x, y, z, yaw, born, wet, lit = true) {
    if (lit && !wet) this.push({ a: [r3(x), r3(y), r3(z)], b: [r3(x), r3(y), r3(z)], n: [0, 1, 0], w: 0.1, burn: true });
    const b = { x: r3(x), y: r3(y), z: r3(z), yaw: r3(yaw), born: Math.round(born * 10) / 10, wet: !!wet, lit: !!lit };
    this.place(b);
    this.butts.push(b);
    while (this.butts.length > BUTTS) this.drop(this.butts.shift());
    return b;
  }
  place(b) {
    const g = new THREE.Group();
    const tipMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 1, emissive: 0xff5a1e, emissiveIntensity: 0 });
    for (const [geo, mat] of [[this.geo.filter, this.mat.filter], [this.geo.paper, this.mat.paper], [this.geo.tip, tipMat]]) {
      const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = true; g.add(m);
    }
    g.position.set(b.x, b.y + 0.006, b.z); g.rotation.set(0, b.yaw, (Math.random() - 0.5) * 0.15);
    // (it lies on a scorch the moss has given way to; in water it floats a little higher)
    if (b.wet) g.position.y += 0.004;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.emberTex, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0 }));
    glow.scale.setScalar(0.07); glow.position.set(0.0105 * 1.35, 0.004, 0); g.add(glow);
    this.group.add(g);
    b.mesh = g; b.glow = glow; b.tipMat = tipMat;
  }
  drop(b) { if (!b.mesh) return; this.group.remove(b.mesh); b.tipMat.dispose(); b.glow.material.dispose(); b.mesh = null; }

  // one frame: the embers breathe and die down. t: the maze's clock
  update(t) {
    for (const b of this.butts) {
      if (!b.mesh) continue;
      const life = b.lit && !b.wet ? Math.max(0, 1 - (t - b.born) / EMBER) : 0;
      if (life <= 0) { if (b.glow.visible) { b.glow.visible = false; b.tipMat.emissiveIntensity = 0; } continue; }
      const breathe = 0.75 + 0.25 * Math.sin(t * 2.3 + b.x * 7) * Math.sin(t * 0.9 + b.z * 5);
      const k = Math.pow(life, 0.6) * breathe;
      b.glow.visible = true; b.glow.material.opacity = k; b.glow.scale.setScalar(0.035 + 0.045 * k);
      b.tipMat.emissiveIntensity = 2.5 * k;
    }
  }

  clear() { for (const b of this.butts) this.drop(b); this.butts = []; this.cuts = []; this.upload(); }

  // kept with the walk: short arrays, three decimals
  toJSON() {
    return {
      cuts: this.cuts.map(m => [m.burn ? 1 : 0, ...m.a, ...m.b, ...m.n, m.w]),
      butts: this.butts.map(b => [b.x, b.y, b.z, b.yaw, b.born, b.wet ? 1 : 0, b.lit ? 1 : 0]),
    };
  }
  restore(o) {
    this.clear();
    if (!o) return;
    const ok = a => Array.isArray(a) && a.every(Number.isFinite);
    for (const c of (o.cuts || []).slice(-CUT_MAX)) if (ok(c) && c.length === 11) this.cuts.push({ burn: !!c[0], a: c.slice(1, 4), b: c.slice(4, 7), n: c.slice(7, 10), w: c[10] });
    for (const c of (o.butts || []).slice(-BUTTS)) if (ok(c) && c.length >= 6) { const b = { x: c[0], y: c[1], z: c[2], yaw: c[3], born: c[4], wet: !!c[5], lit: c[6] !== 0 }; this.place(b); this.butts.push(b); }
    this.upload();
  }
}
