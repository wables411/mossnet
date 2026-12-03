// The cast: characters from radbro.gg (credits in README), one to a place, met in the maze. A rigged,
// lit, shadow-casting model with its own clips (cut down for the maze by build/maze_cast.mjs). It stands
// about in the open, idling; come within ten metres or so where it can see you and it greets you once
// (the Grey waves, Radcat hops), then walks off toward the way out, jogging if you are close, until it is
// round a corner and gone; a while later it is somewhere else ahead of you. Clips are in place, so the
// walk's playback rate is set from the ground covered, and the feet do not slide.
// Come close to it (CLOSE) and it does not run: it is gone in a streak of light to the far end of the hallway it
// is in, on the way out, and waits there, watching, until you have it in sight again; then it walks on toward
// the way out as before, and flashes away again only if you come too near. So it can be followed.
import * as THREE from '../lib/three.module.js?v=88cddb5c';
import { GLTFLoader } from '../lib/GLTFLoader.js';
import { MeshoptDecoder } from '../lib/meshopt_decoder.module.js';

// per place: the model, its height in metres, the greeting clip, walk and jog speeds (m/s), and how far one
// loop of each clip carries it (m), from the clips themselves
export const CAST = {
  williamson: { file: 'schizo-grey.glb', name: 'Schizo Grey', height: 1.55, greet: 'wave', walk: [1.2, 1.15], jog: [2.8, 1.5] },
  wistmans: { file: 'radcat.glb', name: 'Radcat', height: 1.05, greet: 'hop', walk: [1.0, 0.62], jog: [2.6, 0.95] },
};

const GREET = 10.5;   // it notices you from here, in the open
const CLOSE = 5;      // nearer than this it is off down the hallway
// the streak: how fast it goes (m/s), how long it is drawn out along the way, how long the light it leaves lasts (s)
const WARP = { speed: 48, stretch: 5, fade: 0.75, wide: 0.8, bright: 1, burst: 0.5 };      // wide: the beam's radius (m); bright: all of it; burst: how long the bloom at each end lasts (s)

// The light is drawn, not modelled: a tube down the hallway and a ball round the figure, both of which are only
// glow. They are brightest where the surface faces you and nothing at their edges, so there is no outline to see;
// the tube is a cloud of lit dust blown along the hallway, motes of every size, in colours that turn through the rainbow.
const GLOW_V = `varying vec2 vUv; varying vec3 vN, vV;
void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const GLOW_F = `uniform float uA, uT, uLen, uBeam; varying vec2 vUv; varying vec3 vN, vV;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); i.x = mod(i.x, per); float x1 = mod(i.x + 1., per);
  return mix(mix(hash(i), hash(vec2(x1, i.y)), f.x), mix(hash(i + vec2(0., 1.)), hash(vec2(x1, i.y + 1.)), f.x), f.y); }
// drifting cloud: four sizes of soft noise laid over each other (it joins up round the tube)
float fbm(vec2 p, float per) { float a = .5, s = 0.; for (int k = 0; k < 4; k++) { s += a * vn(p, per); p = vec2(p.x * 2., p.y * 2.03 + 11.); per *= 2.; a *= .5; } return s; }
// dust: one soft mote in some of the squares of a grid, each its own size, place and brightness
float grains(vec2 p, float seed) { vec2 i = floor(p), f = fract(p) - .5; float h = hash(i + seed); vec2 o = vec2(hash(i + seed + 3.1), hash(i + seed + 7.7)) - .5;
  float r = .07 + .2 * hash(i + seed + 1.3); return step(.5, h) * smoothstep(r, 0., length(f - o * .6)) * (.35 + .65 * fract(h * 37.)); }
vec3 hue(float t) { return .5 + .5 * cos(6.2832 * (t + vec3(0., .33, .67))); }
void main() {
  float f = abs(dot(normalize(vN), normalize(vV)));
  vec3 col; float a;
  if (uBeam > .5) {
    float along = vUv.y, run = along * uLen;
    float cloud = fbm(vec2(vUv.x * 6., run * .45 - uT * 2.5), 6.);
    float dust = grains(vec2(vUv.x * 64., run * 13. - uT * 34.), 0.) * 1.5 + grains(vec2(vUv.x * 128., run * 26. - uT * 21.), 17.) * 1.1 + grains(vec2(vUv.x * 32., run * 6.5 - uT * 50.), 41.) * 1.8;
    vec3 c = mix(hue(along * 1.3 + vUv.x - uT * .9), vec3(1.), .3);
    col = c * cloud * cloud * 1.1 * pow(f, 1.5) + mix(c, vec3(1.), .5) * dust * (.35 + 1.3 * cloud) * smoothstep(0., .3, f);
    a = uA * smoothstep(0., .14, along) * smoothstep(1., .9, along) * (.3 + .7 * along) * smoothstep(.22, .6, cloud + f * .3);
  } else {
    float cloud = fbm(vec2(vUv.x * 8., vUv.y * 7. - uT * 1.6), 8.);
    float dust = grains(vec2(vUv.x * 48., vUv.y * 26. - uT * 5.), 3.) + grains(vec2(vUv.x * 96., vUv.y * 52. + uT * 3.), 23.);
    vec3 c = mix(hue(uT * .8 + f * .7), vec3(1.), .4);
    col = c * pow(f, 2.5) * (.3 + 2. * cloud * cloud) + vec3(1.) * pow(f, 9.) * .7 + mix(c, vec3(1.), .5) * dust * 1.6 * smoothstep(0., .3, f);
    a = uA * smoothstep(.15, .6, cloud + f * .5);
  }
  gl_FragColor = vec4(col * a, 1.);
}`;
function glow(geo, beam) {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: GLOW_V, fragmentShader: GLOW_F, uniforms: { uA: { value: 0 }, uT: { value: 0 }, uLen: { value: 1 }, uBeam: { value: beam ? 1 : 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.frustumCulled = false; m.scale.setScalar(0.001); return m;      // (always drawn, unseen: nothing is compiled as it goes)
}
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);

export function buildCast(ctx) {
  const spec = CAST[ctx.loc.id]; if (!spec) return null;
  const { c, group, floorY, openCells, maze, open } = ctx;
  const isOpen = (gx, gz) => gx >= 0 && gz >= 0 && gx < maze.W && gz < maze.H && open(gx, gz);
  const los = (ax, az, bx, bz) => {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.25);
    for (let i = 1; i < n; i++) { const t = i / n; if (!isOpen(Math.floor((ax + (bx - ax) * t) / c), Math.floor((az + (bz - az) * t) / c))) return false; }
    return true;
  };
  // steps over open tiles from one tile to every tile it can reach
  const flood = (sx, sz) => {
    const d = new Int32Array(maze.W * maze.H).fill(-1);
    if (!isOpen(sx, sz)) return d;
    const q = [sx, sz]; d[sz * maze.W + sx] = 0;
    for (let i = 0; i < q.length; i += 2) {
      const x = q[i], z = q[i + 1], v = d[z * maze.W + x];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (!isOpen(nx, nz) || d[nz * maze.W + nx] >= 0) continue;
        d[nz * maze.W + nx] = v + 1; q.push(nx, nz);
      }
    }
    return d;
  };
  // like the animal of the place, it knows the way out: it waits on a shortest way from you to the exit, and when it
  // goes it walks on along that way
  const a = { flood, toExit: flood(maze.exit.x, maze.exit.y), W: maze.W, spec, c, floorY, openCells, isOpen, los, maze, ready: false, phase: 'hidden', next: 0, pos: new THREE.Vector3(), yaw: 0, path: [], step: 0, cell: null };
  a.root = new THREE.Group(); a.root.visible = false; group.add(a.root);
  // the light it leaves down the hallway (there from the start, unseen, so nothing is made as it goes)
  a.streak = glow(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).rotateX(Math.PI / 2), true); group.add(a.streak); a.streakA = 0; a.long = 1; a.time = 0;
  a.inner = glow(a.streak.geometry, true); a.inner.scale.set(0.55, 0.55, 1); a.streak.add(a.inner);      // a second, narrower cloud inside the first, so it has depth
  const ball = new THREE.SphereGeometry(1, 32, 20);
  a.aura = glow(ball, false); group.add(a.aura);      // round the figure as it goes and for a moment after
  a.bursts = [glow(ball, false), glow(ball, false)]; a.bursts.forEach(b => { b.userData.a = 0; group.add(b); });      // a bloom where it leaves and where it lands
  // fetched per build (the browser keeps the file): the maze disposes a place's geometry when it leaves
  loader.load('models/cast/' + spec.file, g => {
    const model = g.scene;
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.material) o.material.envMapIntensity = 0.6; } });
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const s = spec.height / Math.max(1e-6, box.max.y - box.min.y);
    model.scale.multiplyScalar(s); model.position.y -= box.min.y * s;
    a.root.add(model);
    a.mixer = new THREE.AnimationMixer(model);
    const act = n => { const clip = g.animations.find(x => x.name === n); return clip ? a.mixer.clipAction(clip) : null; };
    a.idle = act('idle'); a.walk = act('walk'); a.jog = act('jog'); a.greet = act(spec.greet);
    if (a.greet) { a.greet.setLoop(THREE.LoopOnce, 1); a.greet.clampWhenFinished = true; }
    a.mixer.addEventListener('finished', e => { if (e.action === a.greet && a.phase === 'greeting') a.phase = 'leaving-start'; });
    a.ready = true;
  }, undefined, e => console.warn('cast did not load', spec.file, e));
  return a;
}

// one clip at a time, faded over a fifth of a second
function play(a, action, rate = 1) {
  if (!action) return;
  action.timeScale = rate;
  if (a.current === action) return;
  action.reset().play();
  if (a.current) a.current.crossFadeTo(action, 0.2, false);
  a.current = action;
}

// a place to stand: open, 12-24 m from you, not where you can already see it (it is found, not spawned in view)
function place(a, pp, first) {
  const { c } = a, cands = [];
  const px = Math.floor(pp.x / c), pz = Math.floor(pp.z / c);
  if (!a.isOpen(px, pz)) return false;
  const mine = a.toExit[pz * a.W + px]; if (mine < 0) return false;
  const fromMe = a.flood(px, pz);
  for (const [gx, gz] of a.openCells) {
    const x = (gx + 0.5) * c, z = (gz + 0.5) * c, d = Math.hypot(x - pp.x, z - pp.z);
    if (d < (first ? 10 : 12) || d > 24) continue;
    const i = gz * a.W + gx;
    if (a.toExit[i] < 0 || fromMe[i] < 0 || fromMe[i] + a.toExit[i] !== mine) continue;   // on a shortest way from you to the exit
    if (Math.abs(gx - a.maze.exit.x) + Math.abs(gz - a.maze.exit.y) < 3) continue;
    if (!first && a.los(pp.x, pp.z, x, z)) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => a.isOpen(gx + dx, gz + dz)).length < 2) continue;   // never a dead end: it must have a way on
    cands.push([gx, gz, x, z]);
  }
  if (!cands.length) return false;
  const [gx, gz, x, z] = cands[Math.floor(Math.random() * cands.length)];
  a.cell = [gx, gz]; a.pos.set(x, a.floorY(x, z), z);
  // facing the way out, as if on its way there
  let best = 0;
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz], i) => { if (a.isOpen(gx + dx, gz + dz) && a.toExit[(gz + dz) * a.W + gx + dx] === a.toExit[gz * a.W + gx] - 1) best = i; });
  a.yaw = [Math.PI / 2, -Math.PI / 2, 0, Math.PI][best];
  a.phase = 'idling'; a.greeted = false; a.root.visible = true; play(a, a.idle);
  return true;
}

// on toward the way out: each step one tile nearer the exit, a dozen tiles at a time. At the exit itself it has
// nowhere left to lead you and is gone.
function leave(a, pp) {
  const { c } = a;
  let cur = [Math.floor(a.pos.x / c), Math.floor(a.pos.z / c)], v = a.isOpen(cur[0], cur[1]) ? a.toExit[cur[1] * a.W + cur[0]] : -1;
  const cells = [];
  while (v > 0 && cells.length < 12) {
    let next = null;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur[0] + dx, nz = cur[1] + dz;
      if (a.isOpen(nx, nz) && a.toExit[nz * a.W + nx] === v - 1) { next = [nx, nz]; break; }
    }
    if (!next) break;
    cells.push(next); cur = next; v--;
  }
  a.path = cells.map(([gx, gz]) => [(gx + 0.5) * c, (gz + 0.5) * c]); a.step = 0;
  if (a.path.length) { a.phase = 'leaving'; return; }
  a.phase = 'hidden'; a.root.visible = false; a.next = (a.mazeTime || 0) + 35 + Math.random() * 30; a.current = null; a.mixer.stopAllAction();
}

// the tiles from where it stands to the far end of the hallway it is in, along the way out (and round the first
// corner if the hallway is a short one); never onto the doorstep of the exit itself
function hallway(a) {
  const { c } = a;
  let cur = [Math.floor(a.pos.x / c), Math.floor(a.pos.z / c)];
  if (!a.isOpen(cur[0], cur[1])) return [];
  let v = a.toExit[cur[1] * a.W + cur[0]], dir = null; const cells = [];
  while (v > 3 && cells.length < 18) {
    const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => a.isOpen(cur[0] + dx, cur[1] + dz) && a.toExit[(cur[1] + dz) * a.W + cur[0] + dx] === v - 1);
    if (!ways.length) break;
    const on = dir && ways.find(w => w[0] === dir[0] && w[1] === dir[1]);
    if (dir && !on && cells.length >= 3) break;      // the hallway turns here: this is its end
    const w = on || ways[0];
    cur = [cur[0] + w[0], cur[1] + w[1]]; cells.push(cur); dir = w; v--;
  }
  return cells.map(([gx, gz]) => [(gx + 0.5) * c, (gz + 0.5) * c]);
}
function gone(a, hooks) { a.phase = 'hidden'; a.root.visible = false; a.next = hooks.mazeTime + 35 + Math.random() * 30; a.current = null; a.mixer.stopAllAction(); }
function burst(a, i) { const b = a.bursts[i]; b.userData.a = 1; b.position.set(a.pos.x, a.pos.y + a.spec.height * 0.55, a.pos.z); }
function warp(a, hooks) {
  const path = hallway(a);
  if (hooks.warp) hooks.warp(a.pos);
  burst(a, 0);
  if (path.length < 2) { gone(a, hooks); return; }      // nowhere further to lead: it is simply gone
  a.warp = { path, i: 0, t: 0, from: [a.pos.x, a.pos.z] };
  a.phase = 'warping'; play(a, a.jog || a.walk, 2.5);
}
// the light down the hallway, from one point to another at chest height
function lay(a, x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.01) return;
  a.streak.position.set((x0 + x1) / 2, a.floorY((x0 + x1) / 2, (z0 + z1) / 2) + a.spec.height * 0.55, (z0 + z1) / 2);
  a.streak.rotation.y = Math.atan2(x1 - x0, z1 - z0); a.streak.scale.set(WARP.wide, WARP.wide, len); a.streak.material.uniforms.uLen.value = len;
}

export function updateCast(a, dt, player, hooks) {
  if (!a || !a.ready) return;
  const pp = player.pos;
  a.mazeTime = hooks.mazeTime;
  // the streak's light dies away, and the figure comes back to its own shape
  a.time += dt;
  a.streakA *= Math.exp(-dt / WARP.fade); if (a.streakA < 0.01) a.streak.scale.setScalar(0.001);
  a.streak.material.uniforms.uA.value = WARP.bright * a.streakA; a.streak.material.uniforms.uT.value = a.time;
  a.inner.material.uniforms.uA.value = WARP.bright * a.streakA; a.inner.material.uniforms.uT.value = a.time * 1.3 + 5; a.inner.material.uniforms.uLen.value = a.streak.material.uniforms.uLen.value;
  const going = a.phase === 'warping' ? 1 : a.streakA;
  a.aura.material.uniforms.uA.value = WARP.bright * 0.8 * going; a.aura.material.uniforms.uT.value = a.time;
  if (going < 0.01) a.aura.scale.setScalar(0.001); else { a.aura.position.set(a.pos.x, a.pos.y + a.spec.height * 0.55, a.pos.z); a.aura.scale.setScalar(a.spec.height * (0.75 + 0.12 * Math.sin(a.time * 9))); }
  for (const b of a.bursts) {
    b.userData.a *= Math.exp(-dt / (WARP.burst * 0.4));
    b.material.uniforms.uA.value = WARP.bright * 1.4 * b.userData.a; b.material.uniforms.uT.value = a.time + 0.4;
    b.scale.setScalar(b.userData.a < 0.01 ? 0.001 : a.spec.height * (0.5 + 1.6 * (1 - b.userData.a)));
  }
  a.long += ((a.phase === 'warping' ? WARP.stretch : 1) - a.long) * (1 - Math.exp(-dt * 26));
  a.root.scale.set(1 / Math.sqrt(a.long), 1, a.long);
  if (a.phase === 'hidden') {
    if (hooks.mazeTime >= a.next && !place(a, pp, a.next === 0)) a.next = hooks.mazeTime + 3;
  } else {
    const dx = pp.x - a.pos.x, dz = pp.z - a.pos.z, d = Math.hypot(dx, dz);
    const sees = d < GREET && a.los(a.pos.x, a.pos.z, pp.x, pp.z);
    if (a.phase === 'idling' && sees && !a.greeted) {
      a.phase = 'greeting'; a.greeted = true; a.face = Math.atan2(dx, dz);
      if (a.greet && d > CLOSE) play(a, a.greet); else { warp(a, hooks); if (a.phase === 'hidden') return; }
    }
    // too near while it walks, or while it waits: off down the hallway
    if ((a.phase === 'leaving' || a.phase === 'waiting' || a.phase === 'greeting') && d < CLOSE && sees) { warp(a, hooks); if (a.phase === 'hidden') return; }
    if (a.phase === 'warping') {
      const W = a.warp; W.t += dt;
      let adv = WARP.speed * Math.min(1, 0.2 + W.t / 0.1) * dt;
      while (adv > 0 && W.i < W.path.length) {
        const t = W.path[W.i], tx = t[0] - a.pos.x, tz = t[1] - a.pos.z, td = Math.hypot(tx, tz);
        if (td > 1e-4) a.yaw = Math.atan2(tx, tz);
        if (td <= adv) { a.pos.x = t[0]; a.pos.z = t[1]; adv -= td; W.i++; if (W.i < W.path.length) { const n = W.path[W.i]; if (Math.abs(Math.atan2(n[0] - t[0], n[1] - t[1]) - a.yaw) > 0.1) W.from = [t[0], t[1]]; } }
        else { a.pos.x += tx / td * adv; a.pos.z += tz / td * adv; adv = 0; }
      }
      a.pos.y = a.floorY(a.pos.x, a.pos.z);
      a.streakA = 1; lay(a, W.from[0], W.from[1], a.pos.x, a.pos.z);
      if (W.i >= W.path.length) { a.warp = null; a.phase = 'waiting'; a.waited = 0; play(a, a.idle); burst(a, 1); }
    }
    // at the end of the hallway: it stands and watches for you. Left alone a long while, out of sight, it goes
    if (a.phase === 'waiting') {
      a.yaw = turn(a.yaw, Math.atan2(dx, dz), dt * 4);
      a.waited = sees || d < 14 ? 0 : (a.waited || 0) + dt;
      if (a.waited > 50) { gone(a, hooks); return; }
      if (sees && d >= CLOSE) { a.seen = (a.seen || 0) + dt; if (a.seen > 0.6) { a.seen = 0; a.phase = 'leaving-start'; } } else a.seen = 0;      // you have caught it up: it walks on toward the way out
    }
    // greeted already and no way past you yet: it waits, watching you, and tries again
    if (a.phase === 'idling' && a.greeted) { a.phase = 'waiting'; a.waited = 0; }
    if (a.phase === 'greeting' && a.face !== undefined) a.yaw = turn(a.yaw, a.face, dt * 4);
    if (a.phase === 'leaving-start') { leave(a, pp); if (a.phase === 'hidden') return; }
    if (a.phase === 'leaving') {
      const target = a.path[a.step];
      if (!target) {
        // round the corner and out of sight: gone, and somewhere else later; still in view: on again
        if (!a.los(pp.x, pp.z, a.pos.x, a.pos.z) && d > 6) { a.phase = 'hidden'; a.root.visible = false; a.next = hooks.mazeTime + 35 + Math.random() * 30; a.current = null; a.mixer.stopAllAction(); return; }
        leave(a, pp); if (a.phase === 'hidden') return;
      } else {
        const [speed, loop] = a.spec.walk;
        const tx = target[0] - a.pos.x, tz = target[1] - a.pos.z, td = Math.hypot(tx, tz), adv = speed * dt;
        if (td <= adv) { a.pos.x = target[0]; a.pos.z = target[1]; a.step++; }
        else { a.pos.x += tx / td * adv; a.pos.z += tz / td * adv; }
        a.yaw = turn(a.yaw, Math.atan2(tx, tz), dt * 6);
        a.pos.y = a.floorY(a.pos.x, a.pos.z);
        const clip = a.walk;
        play(a, clip, clip ? speed / loop * clip.getClip().duration : 1);
      }
    }
  }
  a.root.position.copy(a.pos); a.root.rotation.y = a.yaw;
  a.mixer.update(dt);
}

function turn(from, to, k) {
  let d = to - from; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  return from + d * Math.min(1, k);
}
