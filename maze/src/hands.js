// Radbro's hands, seen as he sees them: his own two arms (cut from his model by build/radbro_arms.py) held up in
// front of the camera the way a first-person game shows them, with what he is holding: the hand torch, a cigarette,
// the handheld. The four things are Meshy models (build/meshy_hands.mjs). Nothing here is a canned clip: each arm
// is solved every frame from where the hand should be (shoulder fixed, elbow found, wrist turned to the grip),
// the fingers are curled joint by joint, and the hand follows the walk and lags the turn of the head a little.
//
// The hands live in a scene of their own, drawn over the world into the same picture before the camera pass, so
// they never poke through a wall and they get the same exposure, grain and grade as everything else. They mark
// themselves in the picture's alpha, which is how the camera pass knows to keep them sharp (post.js).
import * as THREE from '../lib/three.module.js?v=88cddb5c';
import { GLTFLoader } from '../lib/GLTFLoader.js';
import { buildMQ01 } from './mq01.js?v=371513c5';
import { wind } from './wind.js?v=371513c5';
import { Razor } from './razor.js?v=371513c5';
import { gloveMaterial, wearGlove, gloveOf, handAnatomy } from './gloves.js?v=371513c5';

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
// The hands are a VIEWMODEL, built the way Counter-Strike builds its own, not a body seen from its eyes:
//  - a lens of their own, narrower than the world's (CS: viewmodel_fov 60 across a 4:3 picture, which is 47 up and down),
//    so they are drawn large and without the stretch a wide lens puts on a thing held close;
//  - arms sized for the picture, not for the character: Radbro's own hand is 12 cm long, a doll's, so the arms and
//    everything they hold are drawn VM times their size (his hand comes to 18 cm, a grown hand);
//  - shoulders put where the forearm runs up into the picture from its lower corner, not where a body would have them;
//  - the whole thing moved as one piece (this.rig): it trails the turn of the head, bobs with the walk, breathes.
export const VM = 1, VIEW_FOV = 47;
// the shoulders' middle, in the camera's space: low, and behind the eye, so the upper arms stay out of the picture
export const SHOULDERS = [0, -0.28, 0.1];

// Where a hand is and how it is turned, written for the RIGHT hand in the camera's own space (x right, y up, the
// view down -z, metres); the left hand uses the same poses mirrored. fwd: the way the knuckles point from the
// wrist. palm: the way the palm faces. curl: thumb across, thumb bend, then index, middle, ring, little finger.
export const POSES = {
  down:    { pos: [0.34, -0.7, -0.2], fwd: [-0.1, 0.5, -0.85], palm: [-1, 0, 0.1], curl: [0.5, 0.4, 0.6, 0.65, 0.7, 0.75], k: [0.75, 1, 0.6] },
  // the anglehead torch, held as one is: its body upright in a closed fist, thumb side up, the thumb wrapped over
  // the fingers, the head standing clear above the fist with its lens facing the way he looks
  torch:   { pos: [0.17, -0.17, -0.42], fwd: [-0.05, 0.05, -1], palm: [-0.93, 0, 0.36], curl: [1.0, 0.85, 1.25, 1.3, 1.34, 1.36], k: [1, 1.2, 0.85] },   // a fist round its body, the thumb laid over the fingers
  // a cigarette between the first two fingers, the hand resting low
  // (a hand at ease, the back of it up: the first two fingers out almost straight with the cigarette between them,
  // the other two curled a little more each, as a relaxed hand's fingers fall, never hooked under like a claw; the
  // thumb loosely in beside the forefinger. 2026-12-07: was curl [0.75, 0.5, 0.3, 0.36, 1.0, 1.12], k [0.8, 1, 0.7])
  cig:     { pos: [0.2, -0.16, -0.4], fwd: [-0.42, 0.5, -0.76], palm: [-0.5, -0.74, -0.2], curl: [0.4, 0.15, 0.12, 0.16, 0.62, 0.78], k: [0.9, 0.85, 0.45], fan: [0.1, -0.04, 0, 0], lean: 0.42 },
  // and at the mouth
  // (the palm to the face, the fingers lying across under the bottom of the picture, the cigarette standing up from
  // between them into view; the wrist's place is trimmed as he does it, so that the filter comes to MOUTH)
  cigMouth: { pos: [0.135, -0.133, -0.165], fwd: [-0.859, 0.108, -0.502], palm: [-0.513, -0.196, 0.839], curl: [0.8, 0.5, 0.12, 0.16, 1.0, 1.12], k: [0.8, 1, 0.7], fan: [0.1, -0.04, 0, 0], lean: 0.1 },
  // the pack, held up in the other hand to take one from: upright in the fingertips, its face to him, tipped back a little
  pack:    { pos: [0.17, -0.172, -0.332], fwd: [-0.819, 0.54, -0.195], palm: [0, 0.34, 0.94], curl: [0.6, 0.3, 0.3, 0.3, 0.3, 0.3] },
  // and the hand that takes one: come over the pack's open top, the palm to him and the fingers lying across, the
  // first two a little apart to take the cigarette standing out of the pack between them
  // taking one out of the pack: the hand over the pack, the back of it up, its thumb and forefinger down onto the
  // one that stands out (PINCHED); the other hand tips the pack a little toward it (packOffer). cigLips: where the
  // hand then is as it puts the filter between his lips (how it is turned is found from how the cigarette lies)
  cigLips: { pos: [0.1, -0.15, -0.3], fwd: [-0.86, -0.05, -0.5], palm: [-0.45, 0.35, 0.82], curl: [1.0, 0.8, 0.8, 0.9, 1.0, 1.1] },
  cigTake: { pos: [0.08, -0.19, -0.4], fwd: [-0.8, 0.08, -0.6], palm: [-0.15, -0.9, -0.3], curl: [1.0, 0.8, 0.8, 0.9, 1.0, 1.1] },
  packOffer: { pos: [0.12, -0.235, -0.45], fwd: [-0.819, 0.572, -0.049], palm: [0, 0.085, 0.996], curl: [0.6, 0.3, 0.3, 0.3, 0.3, 0.3] },
  // the lighter, brought up in front of the mouth: upright in the fist, the thumb on its wheel, its flame at the
  // end of the cigarette the other hand is holding there
  lighter: { pos: [0.08, -0.2, -0.3], fwd: [-0.55, 0.15, -0.82], palm: [-0.85, 0, 0.5], curl: [0.35, 0.75, 1.0, 1.0, 1.05, 1.1], k: [0.6, 1, 1] },
  // the handheld, cradled low with the screen tipped up to the eye
  device:  { pos: [0.246, -0.207, -0.394], fwd: [-0.819, 0.54, -0.195], palm: [0, 0.34, 0.94], curl: [0.6, 0.3, 0.2, 0.2, 0.2, 0.25] },
  // and brought right up to the face to read and type
  deviceUp: { pos: [0.074, -0.111, -0.242], fwd: [-0.819, 0.565, -0.098], palm: [0, 0.17, 0.985], curl: [0.6, 0.3, 0.2, 0.2, 0.2, 0.25] },
};

// where each thing sits in the hand: at [along the knuckles, out of the palm, to the thumb's side] in metres, and
// which way its own x and y axes go, in the same terms. gap: measured from between the first two fingers instead
// how strongly the place's light falls on the hands, and how the viewmodel moves (see Hands.update); both on MM to be tuned
// Where the cigarette's filter is brought to, in the camera's own space. Not where his lips truly are (4 cm under
// the eye, where a hand would fill the picture): the first-person place for it, just under the bottom edge of the
// picture in the middle, so the cigarette comes up into view from there with its lit end and the fingertips showing
// the hand the razor is rolled on: the forefinger out, the rest a fist (each finger's three joints); and how far the
// handle's middle line stands off the finger's
const ROLLJ = [[0.1, 0.16, 0.1], [1.45, 1.7, 0.9], [1.5, 1.7, 0.9], [1.5, 1.6, 0.9]], ROLL_OFF = 0.014;
// taking a cigarette out of the pack: how far one is shaken up out of the rest, how far it is then drawn (metres),
// and, counted from the fingers shutting on it: when the hand leaves for the mouth, the lid is shut, the pack goes
// back down, and the lighting begins
// at: how far from the filter's end the thumb and forefinger take it. back: how long his lips have it before the
// two fingers are on it again. end: how long after that the lighting begins
const TAKE = { rise: 0.03, pull: 0.075, at: 0.012, draw: 0.9, shut: 1.05, away: 1.25, back: 0.75, end: 0.3, speed: 1.7 };      // speed: the whole of it this much quicker than it was first timed (the clock and the arms both)
// the hand that takes it: every finger's three joints and the thumb's six (see Arm.update), shut on a cigarette's
// filter between the pads of the thumb and the forefinger; open, topen: how far the forefinger and the thumb are
// eased off it before they have it
export const PINCHED = { j: [[0.55, 0.75, 0.4], [0.95, 1.05, 0.5], [1.1, 1.2, 0.6], [1.2, 1.3, 0.6]], t: [0.9, 0.3, 0.4, 0.3, 0, 0], open: 0.22, topen: 0.25 };
// which way a cigarette in his lips points (from its filter to its end), as he sees it
const LIPS = [0.04, 0.2, -1];
export const MOUTH = [0, -0.094, -0.29];
export const LIGHT = { fill: 0.34, sun: 0.22, key: 0.95, keySun: 0.45, rim: 0.5 };
// the grip settling as the hand comes to rest: how much tighter the fingers take it (radians a joint, at its most),
// how soon after stopping that is (s), and how far the wrist gives under the weight (m). FLEXJ: how a finger's own
// movement is shared over its three joints (knuckle, middle, last)
export const SETTLE = { squeeze: 0.11, peak: 0.11, dip: 0.0045 };
const FLEXJ = [0.55, 1, 0.7];
// the hands' own life while they hold a thing still (see Hands.life): breathing in the fingers (radians), and how
// often (s, from..to) the hand does something of its own with what it holds. on: false puts the hands back to how
// they moved before all this (to compare)
export const LIFE = { breathe: 0.03, every: [4.5, 9], on: true, mouthSmooth: true };
export const MOTION = { follow: 5, max: 0.3, turn: 0.5, shift: 0.05, roll: 0.22, side: 0.011, up: 0.006, lower: 0.012, back: 0.012, tilt: 0.012, shove: 0.012, pitch: 1.2, breath: 0.0022 };
export const HOLD = {
  // A handle is held in the POWER GRIP: lying aslant across the palm from the root of the forefinger to the heel of
  // the hand below the little finger, against the crease the fingers fold on, the fingers wrapped round it and the
  // thumb laid over them.
  torch: { at: [0.098, 0.032, 0.012], x: [1, 0, -0.12], y: [0.12, 0, 1], grasp: true },
  // (the torch's own x is the way its lens faces, its y is up its body)
  // A flip-top lighter is held IN THE CROOK OF THE FOREFINGER, standing up out of the thumb's side of the hand and
  // leaning the way the fingers point (a thing in a fist lies aslant across it): its hinge edge in the crease the
  // forefinger folds on, its wheel edge toward the ball of the thumb, the forefinger hooked round it, the other
  // fingers curled in under its foot, and its top (the chimney, the wheel, the lid) clear above the forefinger with
  // the thumb laid over onto the wheel. The lid falls open away from the thumb.
  // Where it sits is where the thumb can reach the wheel without doubling up: this rig's fingers fold at the web,
  // not the knuckle, so the hollow of its fist is smaller than a real one and a lighter held deeper in it puts the
  // wheel beside the thumb's own middle joint. thumb: where the pad of the thumb lies, in the lighter's own space
  lighter: { at: [0.095, 0.03, 0.041], x: [-0.539, -0.766, 0.35], y: [0.545, 0, 0.838], grasp: true, hook: true, press: 0.8, thumb: [0.0135, 0.021, 0.0] },
  // A cigarette is held BETWEEN THE FIRST TWO FINGERS, across them, at the middle bone of each: its filter standing
  // out on the palm's side far enough to reach the lips (out), its lit end out past the backs of the fingers, and
  // leaning the way the fingers point (lean, radians). It is laid there every frame from where the two fingers
  // are (Hands.placeCig), so it stays between them however they are bent. along: how far from the middle joint
  // toward the last one it crosses
  // (gap, at, x, y: the old fixed place, measured from between the two fingers of an OPEN hand; his shadow's hands still use it, shadow.js)
  cig: { between: true, along: 0.5, out: 0.026, lean: 0.42, gap: true, at: [0.017, -0.019, 0.002], x: [0.75, -0.65, 0.1], y: [0.65, 0.75, 0] },
  // The handheld is held as a phone is in one hand: lying aslant across the fingers and the heel of the hand, its
  // far long edge in the hook of the fingertips, its near one against the ball of the thumb, the thumb come round
  // onto its face, and the upper half of it standing clear of the hand. (The hand's fingers point across it, not
  // up it: a hand cannot close on a thing as wide as itself that lies along its fingers, it can only be a shelf.)
  // The fingers find their hold on its box (grasp 'box'); thumb: where the thumb's pad lies, on its face
  // (the thumb lies along the lower face, near straight, its pad on the buttons and facing into it, as a thumb on a
  // phone does; 2026-12-07: it was sent to [-0.031, -0.036, 0.0175], too near its own root, and stood up off the
  // face in a hook)
  device: { at: [0.113, 0.021, 0.012], x: [0.819, 0, -0.574], y: [0.574, 0, 0.819], grasp: 'box', hook: true, press: 0.8, thumb: [0.002, -0.02, 0.012], thumbFace: [0, 0, -1] },
  // The pack is held as the handheld is, only smaller: across the fingers, its far edge in the hook of the
  // fingertips, the thumb on its face. (In the right hand it is turned about so its face is still outward.)
  pack: { at: [0.129, 0.024, 0.018], x: [0.819, 0, -0.574], y: [0.574, 0, 0.819], grasp: 'box', hook: true, press: 0.8, thumb: [-0.012, -0.012, 0.02] },
  // the razor, in the fist like a knife: its handle down through the fist and out past the little finger, its pin
  // just above the forefinger, the blade's edge toward the knuckles (it swings in the plane the fingers point in)
  // (it is hung by the middle of its handle, which is where the fingers have it and what it turns about in a flip)
  razor: { at: [0.096, 0.018, -0.02], x: [-0.12, 0, -1], y: [-1, 0, 0.12], grasp: 'handle' },
};

// Looking at his gloves, the way a shooter lets you look at yours: both hands brought up in front of him, fingers
// fanned, one showing its back and the other its palm; then both turned over; the fingers closed and opened once;
// and down. Keys are for the right hand's side of the picture (the left is the mirror of it): t seconds, then for
// each hand where its wrist is, the way the knuckles point, the way the palm faces, how far the fingers are bent.
const LK = {
  back: { pos: [0.17, -0.15, -0.4], fwd: [-0.16, 0.92, -0.36], palm: [0.1, -0.36, -0.93] },
  palm: { pos: [0.175, -0.155, -0.4], fwd: [-0.1, 0.93, -0.35], palm: [-0.1, 0.35, 0.93] },
  edge: { pos: [0.17, -0.145, -0.41], fwd: [-0.12, 0.93, -0.35], palm: [-0.99, -0.1, 0.1] },
};
const OPEN = [0.12, 0.1, 0.1, 0.06, 0.1, 0.16], HALF = [0.7, 0.6, 0.95, 1.0, 1.02, 1.05];
export const LOOK = [
  { t: 0.0, R: 'palm', L: 'back', c: [0.4, 0.3, 0.45, 0.5, 0.55, 0.6], sp: 0.2 },
  { t: 0.5, R: 'palm', L: 'back', c: OPEN, sp: 1 },
  { t: 1.75, R: 'palm', L: 'back', c: OPEN, sp: 1 },
  { t: 2.05, R: 'edge', L: 'edge', c: [0.2, 0.15, 0.22, 0.2, 0.24, 0.3], sp: 0.7 },
  { t: 2.4, R: 'back', L: 'palm', c: OPEN, sp: 1 },
  { t: 3.2, R: 'back', L: 'palm', c: OPEN, sp: 1 },
  { t: 3.6, R: 'back', L: 'palm', c: HALF, sp: 0.1 },
  { t: 3.85, R: 'back', L: 'palm', c: HALF, sp: 0.1 },
  { t: 4.25, R: 'back', L: 'palm', c: OPEN, sp: 0.9 },
  { t: 4.9, R: 'back', L: 'palm', c: OPEN, sp: 0.9 },
];
function lookPose(t, side) {
  const ks = LOOK; let i = 0; while (i < ks.length - 2 && t >= ks[i + 1].t) i++;
  const a = ks[i], b = ks[i + 1], x = ease((t - a.t) / (b.t - a.t)), A = LK[a[side[0]]], B = LK[b[side[0]]];
  const mx = (p, q) => p.map((v, j) => v + (q[j] - v) * x);
  return { pos: mx(A.pos, B.pos), fwd: mx(A.fwd, B.fwd), palm: mx(A.palm, B.palm), curl: mx(a.c, b.c), spread: a.sp + (b.sp - a.sp) * x, k: [0.9, 1.1, 0.7] };
}

export class Arm {
  // unit: how many times life size this skeleton is drawn (what it holds is drawn the same)
  constructor(model, side, unit = 1) {
    this.side = side; this.sg = side === 'Right' ? 1 : -1;
    const bone = n => { let b = null; model.traverse(o => { if (!b && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) b = o; }); return b; };
    const B = n => bone(side + n);
    this.upper = B('Arm'); this.fore = B('ForeArm'); this.hand = B('Hand');
    const wp = o => o.getWorldPosition(new THREE.Vector3()), wq = o => o.getWorldQuaternion(new THREE.Quaternion());
    this.S = wp(this.upper);
    const E = wp(this.fore), W = wp(this.hand);
    this.L1 = E.distanceTo(this.S); this.L2 = W.distanceTo(E);
    this.restU = wq(this.upper); this.restF = wq(this.fore); this.restH = wq(this.hand);
    this.parentQ = wq(this.upper.parent);
    this.dirU = E.clone().sub(this.S).normalize(); this.dirF = W.clone().sub(E).normalize();
    this.axisF = this.fore.children.find(c => c === this.hand).position.clone().normalize();   // the forearm's own long axis
    // the hand's own frame, from its bones: knuckles from the wrist, the thumb's side, the palm's face
    const idx = B('HandIndex1'), mid = B('HandMiddle1'), pnk = B('HandPinky1');
    const f0 = mid.position.clone().normalize();
    const t0 = idx.position.clone().sub(pnk.position); t0.addScaledVector(f0, -t0.dot(f0)).normalize();
    const n0 = f0.clone().cross(t0).multiplyScalar(-this.sg);
    this.local = new THREE.Matrix4().makeBasis(f0, t0, n0);
    this.free = unit !== 1 || !bone('Spine');     // a viewmodel's arm: no body behind it (see update)
    this.localT = this.local.clone().transpose();
    // the fingers: every joint's rest turn, and the axis it bends about (in its own space)
    const handQ = this.restH, bendW = f0.clone().cross(n0).applyQuaternion(handQ), fW = f0.clone().applyQuaternion(handQ), nW = n0.clone().applyQuaternion(handQ);
    const toLocal = (b, axisW) => axisW.clone().applyQuaternion(wq(b).invert()).normalize();
    this.fingers = FINGERS.map(name => [1, 2, 3].map(i => { const b = B('Hand' + name + i); return { b, rest: b.quaternion.clone(), axis: toLocal(b, bendW) }; }));
    // an open hand's fingers are spread; closing, they come together. How far each first joint is turned from the
    // middle finger's line, about the palm's own normal, is taken back out as the finger curls.
    { const dir = fi => wp(this.fingers[fi][1].b).sub(wp(this.fingers[fi][0].b)).normalize(), dm = dir(1);
      this.fingers.forEach((j, fi) => { const d = dir(fi); j[0].spread = Math.atan2(dm.clone().cross(d).dot(nW), dm.dot(d)); for (const q of j) q.nAxis = toLocal(q.b, nW); }); }
    const th = [1, 2, 3].map(i => B('HandThumb' + i));
    const tdW = wp(th[1]).sub(wp(th[0])).normalize();
    const tW = t0.clone().applyQuaternion(handQ);
    const oppSign = fW.clone().cross(tW).dot(nW) > 0 ? 1 : -1;
    this.thumb = th.map((b, i) => ({ b, rest: b.quaternion.clone(), opp: toLocal(b, fW.clone().multiplyScalar(oppSign)), bend: toLocal(b, tdW.clone().cross(nW).normalize()), swing: toLocal(b, nW.clone().multiplyScalar(this.sg)), i }));
    // the end of each finger and of the thumb, in its last bone's own space (the rig has no bone there): the last
    // bone carried on by 0.82 of its length (0.9 for the thumb), the way the one before it runs
    const tipOf = (b, k) => b.position.clone().applyQuaternion(b.quaternion.clone().invert()).multiplyScalar(k);
    this.tips = this.fingers.map(j => tipOf(j[2].b, 0.82)); this.thumbTip = tipOf(th[2], 0.9);
    // A thumb does not bend the way a finger does: its two end joints fold it ACROSS the hand, toward the fingers,
    // not straight out of the palm. How far round its own length the fold is turned (0: out of the palm, as a
    // finger's; a quarter turn: flat across, in the palm's own plane) is the thumb's sixth number. side: the axis
    // each of the two end bones folds about when it is turned that quarter
    this.thumb[1].along = th[2].position.clone().normalize(); this.thumb[2].along = this.thumbTip.clone().normalize();
    for (const j of [this.thumb[1], this.thumb[2]]) j.side = j.along.clone().cross(j.bend).multiplyScalar(-this.sg).normalize();
    // what the hand holds rides here: x along the knuckles, y out of the palm, z to the thumb's side (the little
    // finger's on the left hand), in metres
    this.holder = new THREE.Object3D();
    this.holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f0, n0, f0.clone().cross(n0)));
    this.holder.scale.setScalar(unit / this.hand.getWorldScale(new THREE.Vector3()).x);   // so that what is held is measured in metres (times the viewmodel's size)
    this.hand.add(this.holder);
    // where the cigarette goes: between the first two fingers, at their middle joints
    this.hand.updateMatrixWorld(true);
    const gap = wp(B('HandIndex2')).add(wp(B('HandMiddle2'))).multiplyScalar(0.5);
    this.gap = this.holder.worldToLocal(gap);
    this.cur = null;
    this._q = new THREE.Quaternion(); this._ax = new THREE.Vector3(); this._m = new THREE.Matrix4(); this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._c = new THREE.Vector3();
  }

  // for a skeleton that is walking about (his shadow's): where the shoulder is now and how its parent is turned,
  // in the frame the arm was measured in at rest. root: the thing that carries the skeleton through the world
  live(root, rootInv) {
    this.S = root.worldToLocal(this.upper.getWorldPosition(this.S));
    this.parentQ.copy(rootInv).multiply(this.upper.parent.getWorldQuaternion(this._q));
  }

  // a pose written for the right hand, as this hand's target: { pos, quat, curl }
  target(p, xs) {
    const m = this.sg, pos = new THREE.Vector3(p.pos[0] * m * xs, p.pos[1], p.pos[2]);
    const f = new THREE.Vector3(p.fwd[0] * m, p.fwd[1], p.fwd[2]).normalize();
    const n = new THREE.Vector3(p.palm[0] * m, p.palm[1], p.palm[2]); n.addScaledVector(f, -n.dot(f)).normalize();
    const t = f.clone().cross(n).multiplyScalar(this.sg);
    const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, t, n).multiply(this.localT));
    return { pos, quat, curl: p.curl.slice(), k: p.k || [1, 1.15, 0.8], spread: p.spread || 0, fan: p.fan, lean: p.lean };
  }

  // ease toward a target, then solve the arm to it
  update(tgt, k, add) {
    const tk = tgt.k || [1, 1.15, 0.8];
    if (!this.cur) this.cur = { pos: tgt.pos.clone(), quat: tgt.quat.clone(), curl: tgt.curl.slice(), k: tk.slice() };
    const c = this.cur;
    if (!c.p1) { c.p1 = c.pos.clone(); c.q1 = c.quat.clone(); c.spd = 0; c.st = 9; c.was = c.pos.clone(); }
    if (tgt.smooth) {
      // A hand does not leave at full speed and stop dead: it gathers speed and comes in softly. Two easings one
      // after the other (each a little quicker, so the whole takes about as long) start it from still.
      const k2 = 1 - Math.pow(1 - k, 1.7);
      c.p1.lerp(tgt.pos, k2); c.q1.slerp(tgt.quat, k2); c.pos.lerp(c.p1, k2); c.quat.slerp(c.q1, k2);
    } else { c.pos.lerp(tgt.pos, k); c.quat.slerp(tgt.quat, k); c.p1.copy(c.pos); c.q1.copy(c.quat); }
    // and when it comes to rest with a thing in it, the fingers take it a little tighter and ease off again, and the
    // wrist gives under its weight: the grip SETTLES (st: seconds since the hand came to rest)
    if (tgt.dt > 0) {
      const v = c.was.distanceTo(c.pos) / tgt.dt; c.was.copy(c.pos);
      c.pk = Math.max(v, (c.pk || 0) * Math.exp(-tgt.dt * 1.5));          // how fast it has lately been going
      if (c.pk > 0.35 && v < 0.12 && c.st > 0.6) { c.st = 0; c.pk = 0; }
      c.spd += (v - c.spd) * Math.min(1, tgt.dt * 14); c.st += tgt.dt;
    }
    const sq = tgt.settle ? SETTLE.squeeze * (c.st / SETTLE.peak) * Math.exp(1 - c.st / SETTLE.peak) : 0;
    c.sq = sq;
    for (let i = 0; i < 6; i++) c.curl[i] += (tgt.curl[i] - c.curl[i]) * k;
    for (let i = 0; i < 3; i++) c.k[i] += (tk[i] - c.k[i]) * k;
    c.sp = (c.sp || 0) + ((tgt.spread || 0) - (c.sp || 0)) * k;
    if (tgt.lean !== undefined) c.lean = c.lean === undefined ? tgt.lean : c.lean + (tgt.lean - c.lean) * k;       // how a cigarette between the fingers leans (see HOLD.cig)
    if (!c.fan) c.fan = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) c.fan[i] += ((tgt.fan ? tgt.fan[i] : 0) - c.fan[i]) * k;       // how far the fingers are fanned apart (0 together .. 1 as wide as they go)
    // every joint's own angle: from a grip found on the thing itself (tgt.joints, tgt.thumb; see grasp) or, with
    // nothing held, from the pose's one curl a finger
    if (!c.j) { c.j = [0, 1, 2, 3].map(() => [0, 0, 0]); c.th = [0, 0, 0, 0, 0, 0]; }
    const gl = tgt.loose || [1, 1, 1, 1], g = (gl[0] + gl[1] + gl[2] + gl[3]) / 4;
    // (flex: what the hand's own life adds to each finger, see Hands.life; spread over its joints as a finger moves of itself)
    const fx = tgt.flex, kf = tgt.fingerK || k;
    for (let fi = 0; fi < 4; fi++) for (let i = 0; i < 3; i++) {
      let want = tgt.joints ? tgt.joints[fi][i] * gl[fi] : tgt.curl[2 + fi] * tk[i];
      if (fx) want += fx[fi] * FLEXJ[i];
      if (sq) want += sq * FLEXJ[i];
      c.j[fi][i] += (want - c.j[fi][i]) * kf;
    }
    { const wt = tgt.thumb ? tgt.thumb.map((v, i) => i < 4 ? v * (0.5 + 0.5 * g) : v) : [tgt.curl[0], tgt.curl[1] * 0.35, tgt.curl[1] * 0.8, tgt.curl[1] * 0.8];
      const tf = tgt.tflex; if (tf) for (let i = 0; i < 6; i++) wt[i] = (wt[i] || 0) + (tf[i] || 0);
      if (sq) { wt[2] = (wt[2] || 0) + sq * 0.5; wt[3] = (wt[3] || 0) + sq * 0.7; }
      const kt = tgt.thumbK || kf; for (let i = 0; i < 6; i++) c.th[i] += ((wt[i] || 0) - c.th[i]) * kt; }
    const T = this._a.copy(c.pos).add(add);
    if (sq) T.y -= sq / SETTLE.squeeze * SETTLE.dip;
    // shoulder to wrist: the elbow sits on the circle both bones allow, swung down and out
    const d3 = this._b.copy(T).sub(this.S); let d = d3.length();
    if (this.free) return this.solveFree(T, c);
    const reach = (this.L1 + this.L2) * 0.995;
    if (d > reach) { d3.multiplyScalar(reach / d); d = reach; T.copy(this.S).add(d3); }
    const dir = d3.clone().multiplyScalar(1 / d);
    const a = (this.L1 * this.L1 - this.L2 * this.L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, this.L1 * this.L1 - a * a));
    const pole = this._c.set(0.55 * this.sg, -1, 0.35); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const E = this.S.clone().addScaledVector(dir, a).addScaledVector(pole, h);
    const qU = new THREE.Quaternion().setFromUnitVectors(this.dirU, E.clone().sub(this.S).normalize()).multiply(this.restU);
    const qF = new THREE.Quaternion().setFromUnitVectors(this.dirF, T.clone().sub(E).normalize()).multiply(this.restF);
    // the forearm takes up most of the wrist's roll, as a forearm does (or the sleeve wrings like a rag)
    const rel = qF.clone().invert().multiply(c.quat), ax = this.axisF, dot = rel.x * ax.x + rel.y * ax.y + rel.z * ax.z;
    const tw = new THREE.Quaternion(ax.x * dot, ax.y * dot, ax.z * dot, rel.w).normalize();
    qF.multiply(new THREE.Quaternion().slerp(tw, 0.7));
    this.upper.quaternion.copy(this.parentQ).invert().multiply(qU);
    this.fore.quaternion.copy(qU).invert().multiply(qF);
    this.hand.quaternion.copy(qF).invert().multiply(c.quat);
    this.curlFingers(c);
  }

  // A viewmodel's arm has no body to hang from, and must never show a broken wrist. So the forearm is not found
  // from a shoulder: it is laid BEHIND THE HAND, along the way the knuckles point, leaned toward the lower outside
  // corner of the picture it has to come in from, and never more than WRIST away from the hand's own line. The
  // upper arm (unseen, unskinned) is then simply put behind the elbow.
  solveFree(T, c) {
    const sg = this.sg, WRIST = 0.42;
    const fw = this._fw || (this._fw = new THREE.Vector3()); fw.set(1, 0, 0).applyMatrix4(this._m.makeRotationFromQuaternion(c.quat).multiply(this.local)).normalize();
    const dir = this._b.set(T.x - 0.34 * sg, T.y + 0.46, T.z - 0.02).normalize().multiplyScalar(0.45).addScaledVector(fw, 0.55).normalize();
    const ang = Math.acos(Math.max(-1, Math.min(1, dir.dot(fw))));
    if (ang > WRIST) dir.lerp(fw, 1 - WRIST / ang).normalize();
    const E = this._c.copy(T).addScaledVector(dir, -this.L2);
    const up = (this._up || (this._up = new THREE.Vector3())).set(0.1 * sg, -0.3, 1).normalize();
    const S = (this._s2 || (this._s2 = new THREE.Vector3())).copy(E).addScaledVector(up, this.L1);
    this.upper.parent.updateWorldMatrix(true, false);
    this.upper.position.copy(this.upper.parent.worldToLocal(S.clone()));
    const qU = new THREE.Quaternion().setFromUnitVectors(this.dirU, up.clone().negate()).multiply(this.restU);
    const qF = new THREE.Quaternion().setFromUnitVectors(this.dirF, dir).multiply(this.restF);
    const rel = qF.clone().invert().multiply(c.quat), ax = this.axisF, dot = rel.x * ax.x + rel.y * ax.y + rel.z * ax.z;
    const tw = new THREE.Quaternion(ax.x * dot, ax.y * dot, ax.z * dot, rel.w).normalize();
    qF.multiply(new THREE.Quaternion().slerp(tw, 0.75));
    this.upper.quaternion.copy(this.parentQ).invert().multiply(qU);
    this.fore.quaternion.copy(qU).invert().multiply(qF);
    this.hand.quaternion.copy(qF).invert().multiply(c.quat);
    this.curlFingers(c);
  }
  curlFingers(c) {
    this.fingers.forEach((joints, fi) => {
      // (the model's fingers are modelled spread wide; a hand at ease holds them together)
      const sp0 = joints[0].spread || 0, open = 1 - 0.8 * (c.sp || 0), s = sp0 * (0.82 + 0.18 * Math.min(1, c.j[fi][0] / 0.6)) * open;
      // A closing hand's fingers come TOGETHER: each folds about the line across the palm, turned a little so that
      // its tip heads for the middle of the hand (a fist's fingertips lie side by side, they do not fan). Taking
      // the spread out turns the finger's own axes with it, so the fold's axis is turned back by as much, and on.
      // fan: a finger held apart from its neighbours on purpose (toward the thumb's side), as the two that hold a cigarette are
      const fan = c.fan ? c.fan[fi] * this.sg : 0;
      const turn = s + fan + Math.max(-0.14, Math.min(0.14, sp0 * 0.45)) * open;
      joints.forEach((j, i) => {
        j.b.quaternion.copy(j.rest);
        if (i === 0 && (s || fan)) j.b.quaternion.multiply(this._q.setFromAxisAngle(j.nAxis, -s - fan));
        j.b.quaternion.multiply(this._q.setFromAxisAngle(turn ? this._ax.copy(j.axis).applyAxisAngle(j.nAxis, turn) : j.axis, c.j[fi][i]));
      });
    });
    for (const j of this.thumb) {
      j.b.quaternion.copy(j.rest);
      if (j.i === 0) { j.b.quaternion.multiply(this._q.setFromAxisAngle(j.opp, c.th[0])); if (c.th[4]) j.b.quaternion.multiply(this._q.setFromAxisAngle(j.swing, c.th[4])); }   // across the palm; and swung in the palm's own plane, toward the fingers
      if (j.side && c.th[5]) j.b.quaternion.multiply(this._q.setFromAxisAngle(this._ax.copy(j.bend).multiplyScalar(Math.cos(c.th[5])).addScaledVector(j.side, Math.sin(c.th[5])), c.th[j.i + 1]));
      else j.b.quaternion.multiply(this._q.setFromAxisAngle(j.bend, c.th[j.i + 1]));
    }
  }

  // HOW A HAND TAKES HOLD OF A THING. A hand does not go to a remembered shape: it closes until it meets what it
  // is holding. So the grip is found on the thing itself, the way a hand finds it. Each finger in turn: the
  // knuckle bends until the first bone of the finger lies on the thing, then the middle joint until the second
  // does, then the last joint until the fingertip does; no joint past what a real one allows (knuckle 85, middle
  // joint 105, last joint 65 degrees). The thumb is brought across the palm until it meets the thing, then bent
  // onto it. A finger that finds nothing to close on rests half curled, as an idle finger does.
  //   pts: the thing's surface, as points in the world (Float32Array xyz), with the thing already in the hand
  // Returns { joints: [4 fingers][3 angles], thumb: [across, bend, bend, bend] }.
  //   o.thumbAt: where the pad of the thumb is to lie (a point in the world), if the thing has a place for it
  //   o.hook: a small thing held in the hook of the fingers. They do not close on it all at once: the knuckle
  //   folds until the finger's first bone meets it (or as far as a knuckle goes), then the middle joint lays the
  //   second bone down on it, then the last joint the fingertip.
  //   o.press: how far into its own thickness a finger gives before it is stopped (default 0.6)
  grasp(pts, o = {}) {
    const thumbAt = o.thumbAt;
    // (a finger is soft: its bone may come to within PRESS of its own thickness of the thing before it is stopped)
    const R = [0.0092, 0.0095, 0.009, 0.008], RT = 0.0108, PRESS = o.press || 0.6;
    const LIM = [1.48, 1.83, 1.13], RATIO = [0.8, 1, 0.62], STEPS = 60, n = pts.length / 3;
    const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], v = new THREE.Vector3();
    const hand = this.hand;
    hand.updateWorldMatrix(true, true);
    const hw = hand.getWorldPosition(new THREE.Vector3()), near = [];
    for (let i = 0; i < n; i++) { const x = pts[i * 3] - hw.x, y = pts[i * 3 + 1] - hw.y, z = pts[i * 3 + 2] - hw.z; if (x * x + y * y + z * z < 0.26 * 0.26) near.push(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]); }
    const m = near.length / 3;
    const touch = (a, b, r, from = 0.35) => {          // does the bone from a to b reach the thing (its root end, by the joint, does not count)
      const rr = r * PRESS * r * PRESS;
      for (let sI = 0; sI <= 4; sI++) {
        v.copy(a).lerp(b, from + (1 - from) * sI / 4);
        for (let i = 0; i < m; i++) { const x = near[i * 3] - v.x, y = near[i * 3 + 1] - v.y, z = near[i * 3 + 2] - v.z; if (x * x + y * y + z * z < rr) return true; }
      }
      return false;
    };
    const out = { joints: [], thumb: [0, 0, 0, 0] };
    const state = { j: [0, 1, 2, 3].map(() => [0, 0, 0]), th: [0, 0, 0, 0, 0] };
    const pose = () => { this.curlFingers(state); hand.updateWorldMatrix(false, true); };
    const bones = (joints, fi) => { for (let i = 0; i < 3; i++) joints[i].b.getWorldPosition(P[i]); joints[2].b.localToWorld(P[3].copy(this.tips[fi])); };
    // The fingers close together, every joint at once in the proportion a closing hand keeps. When a bone of a
    // finger meets the thing, the joints behind that bone stop; the ones beyond it go on closing round it.
    this.fingers.forEach((joints, fi) => {
      const a = state.j[fi], r = R[fi], stop = [false, false, false]; let met = false;
      if (o.hook) {
        for (let i = 0; i < 3; i++) {
          const d = LIM[i] / 90;
          while (a[i] < LIM[i]) {
            a[i] += d; pose(); bones(joints, fi);
            let hit = false; for (let b = i; b < 3 && !hit; b++) hit = touch(P[b], P[b + 1], r, b === i ? 0.4 : 0);
            if (hit) { a[i] -= d; met = true; break; }
          }
          if (i === 2 && a[2] >= LIM[2]) a[2] = 0.55;                    // a fingertip that found nothing to press on is not clenched: it lies as the finger's curve carries it
        }
        out.joints.push(met ? a.slice() : null);
        return;
      }
      for (let st = 1; st <= STEPS; st++) {
        const prev = a.slice();
        for (let i = 0; i < 3; i++) if (!stop[i]) a[i] = Math.min(LIM[i], LIM[i] * RATIO[i] / 0.8 * st / STEPS);
        pose(); bones(joints, fi);
        let hit = -1;
        for (let b = 0; b < 3; b++) if (!stop[b] && touch(P[b], P[b + 1], r)) { hit = b; break; }
        if (hit >= 0) { met = true; for (let i = 0; i <= hit; i++) { if (!stop[i]) a[i] = prev[i]; stop[i] = true; } }
        if (stop[2]) break;
      }
      out.joints.push(met ? a.slice() : null);
    });
    // A finger that found nothing under it does not stand open: it folds in with the nearest finger that did, a
    // little further (the little fingers of a hand holding a small thing are curled in under it). With nothing
    // found by any finger, the hand is at rest.
    out.joints = out.joints.map((f, fi) => {
      if (f) return f;
      let best = null; for (let d = 1; d < 4 && !best; d++) best = out.joints[fi - d] || out.joints[fi + d] || null;
      if (best && o.hook) return [best[0], Math.max(best[1], 1.2), 0.7];            // (under a small thing's foot they are tucked right in)
      return best ? best.map((x, i) => Math.min(LIM[i], x * 1.06 + 0.04)) : [0.5, 0.7, 0.4];
    });
    // Fingers close as a hand, not one by one: none is left standing open beside the others (a little finger that
    // found nothing under it still folds with its neighbours).
    { const med = i => { const v2 = out.joints.map(f => f[i]).sort((x, y) => x - y); return (v2[1] + v2[2]) / 2; };
      for (let i = 0; i < 3; i++) { const mI = med(i); out.joints.forEach(f => { f[i] = Math.max(f[i], mI * 0.88); }); } }
    out.joints.forEach((f, fi) => { state.j[fi] = f.slice(); });
    // The thumb comes across the palm to stand against the fingers, then bends onto the thing.
    { const T = this.thumb.map(j => j.b), tp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const tb = () => { for (let i = 0; i < 3; i++) T[i].getWorldPosition(tp[i]); T[2].localToWorld(tp[3].copy(this.thumbTip)); };
      const th = state.th = [0, 0, 0, 0, 0], OPP = 1.0, tl = [0.5, 0.95, 1.15]; let met = false;
      for (let st = 1; st <= STEPS && !met; st++) {
        const prev = th.slice();
        th[0] = OPP * Math.min(1, st / (STEPS * 0.5));
        const k = Math.max(0, (st - STEPS * 0.3) / (STEPS * 0.7));
        th[1] = tl[0] * k; th[2] = tl[1] * k; th[3] = tl[2] * k;
        pose(); tb();
        if (st > STEPS * 0.55 && touch(tp[2], tp[3], RT, 0.5)) { met = true; for (let i = 0; i < 5; i++) th[i] = prev[i]; }   // (its last bone: the ball of the thumb lies against a held thing from the start)
      }
      if (!met) { th[0] = 0.95; th[1] = 0.3; th[2] = 0.5; th[3] = 0.55; }      // round it and onto the fingers
      out.thumb = th.slice();
    }
    if (thumbAt) out.thumb = this.thumbTo(thumbAt, o.thumbFrom, state, o.thumbFace);
    if (this.cur) this.curlFingers(this.cur);            // the hand back as it was
    return out;
  }

  // The thumb sent to a place: how far across and how bent at each joint it must be for the pad of it to lie at p
  // (a point in the world). Found by trying: each of its four turns in its turn, a little either way, keeping
  // what brings the pad nearer, the steps halving. from: where to start. state: the fingers as they are to be.
  thumbTo(p, from, state, face) {
    const T = this.thumb.map(j => j.b), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const LO = [0, -0.25, -0.1, -0.1, -0.5, 0], HI = [1.25, 0.6, 1.0, 1.2, 0.7, 1.5], EASY = [0.5, 0.1, 0.4, 0.5, 0.1, 0.8];
    const st = state || { j: this.cur ? this.cur.j : [0, 1, 2, 3].map(() => [0, 0, 0]), th: [0, 0, 0, 0, 0, 0], sp: 0 };
    const th = (from || EASY).slice(), keep = st.th; while (th.length < 6) th.push(0);
    const pad = out => { st.th = th; this.curlFingers(st); this.hand.updateWorldMatrix(false, true); return T[2].localToWorld(out.copy(this.thumbTip).multiplyScalar(0.62)); };
    const cost = () => {
      pad(a);
      let e = a.distanceToSquared(p);
      if (face) {                                                       // the pad is to face the thing: which way it faces is the way the tip goes when the last joint folds
        th[3] += 0.15; pad(b); th[3] -= 0.15; T[2].getWorldPosition(c);
        b.sub(a); c.subVectors(a, c).normalize(); b.addScaledVector(c, -b.dot(c)).normalize();
        e += 0.00012 * (1 - b.dot(face));
      }
      for (let i = 0; i < 6; i++) e += 0.000012 * (th[i] - EASY[i]) * (th[i] - EASY[i]);     // (and no joint turned further than it need be)
      return e;
    };
    let best = cost();
    for (let step = 0.3; step > 0.004; step *= 0.6) for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 6; i++) for (const d of [step, -step]) {
      const was = th[i]; th[i] = Math.max(LO[i], Math.min(HI[i], was + d));
      const c2 = cost(); if (c2 < best) best = c2; else th[i] = was;
    }
    this.reach = pad(a).distanceTo(p);
    st.th = keep;
    if (this.cur) this.curlFingers(this.cur);
    return th;
  }

  // put a thing in the hand. at: [along the knuckles, out of the palm, to the thumb's side]; x and y: which way the
  // thing's own x and y axes go, in the same terms
  hold(obj, at, x, y) {
    const cv = a => new THREE.Vector3(a[0], a[1], a[2] * this.sg);
    const X = cv(x).normalize(), Y = cv(y); Y.addScaledVector(X, -Y.dot(X)).normalize();
    obj.position.copy(cv(at));
    obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y)));
    this.holder.add(obj);
  }
}

// --- the cigarette and its pack are Meshy's shapes with their surfaces painted here, from the owner's pictures:
// a long white cigarette with a speckled cork filter and a gold band, and the pale green WINNSBORO FEINT pack. The paint is laid on by where each point of the shape
// is (along the cigarette and round it; the pack face by face), since Meshy's own unwrapping is not ours to draw on.
function cigTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d');
  const paper = g.createLinearGradient(0, 0, 0, 64); paper.addColorStop(0, '#ffffff'); paper.addColorStop(1, '#e4e2dc');
  g.fillStyle = paper; g.fillRect(0, 0, 512, 64);
  g.fillStyle = 'rgba(150,150,145,0.16)'; for (let x = 160; x < 512; x += 7) g.fillRect(x, 0, 1, 64);
  const cork = g.createLinearGradient(0, 0, 0, 64); cork.addColorStop(0, '#f0a64a'); cork.addColorStop(1, '#d68a2e');
  g.fillStyle = cork; g.fillRect(0, 0, 152, 64);
  for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(255,${200 + Math.random() * 40 | 0},${130 + Math.random() * 50 | 0},${0.5 + Math.random() * 0.4})`; g.fillRect(Math.random() * 148, Math.random() * 64, 1 + Math.random() * 3, 1 + Math.random() * 2); }
  g.fillStyle = '#c9a23e'; g.fillRect(152, 0, 4, 64); g.fillStyle = '#f3e3a0'; g.fillRect(153, 0, 1, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function packTexture() {
  // the owner's pack: pale green, WINNSBORO FEINT in a blue serif, a garden trowel, "garden bold", a blue stamp over
  // a red tear line at the top, and the white boxed notice across the foot
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
  const GREEN = '#cfe5c6', INK = '#4b6190';
  g.fillStyle = '#bdd6b4'; g.fillRect(0, 0, 512, 512);
  // the face (left half)
  const face = g.createLinearGradient(0, 0, 256, 0); face.addColorStop(0, '#c6ddbd'); face.addColorStop(0.5, GREEN); face.addColorStop(1, '#c9e0c0');
  g.fillStyle = face; g.fillRect(0, 0, 256, 512);
  g.fillStyle = '#c2332e'; g.fillRect(0, 62, 256, 2);                                        // the tear line
  g.fillStyle = '#3f67a8'; g.fillRect(118, 14, 78, 58); g.fillStyle = '#6f93c9'; g.fillRect(124, 20, 66, 46);   // the stamp
  g.strokeStyle = '#dfe9f6'; g.lineWidth = 1.5; g.strokeRect(128, 24, 58, 38); g.fillStyle = '#dfe9f6'; for (let i = 0; i < 4; i++) g.fillRect(134, 31 + i * 7, 46 - (i % 2) * 12, 2);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK;
  g.font = '30px Georgia, "Times New Roman", serif'; g.fillText('WINNSBORO', 128, 168); g.fillText('FEINT', 128, 204);
  // the trowel: a pale blade, a brown handle, a ferrule between
  g.save(); g.translate(128, 284); g.rotate(0.16);
  g.fillStyle = '#a9aeb0'; g.beginPath(); g.moveTo(0, -46); g.quadraticCurveTo(15, -30, 12, -6); g.lineTo(-12, -6); g.quadraticCurveTo(-15, -30, 0, -46); g.fill();
  g.fillStyle = '#8d9294'; g.fillRect(-2, -6, 4, 12);
  g.fillStyle = '#8a4b2c'; g.beginPath(); g.moveTo(-5, 6); g.lineTo(5, 6); g.lineTo(4, 44); g.quadraticCurveTo(0, 49, -4, 44); g.closePath(); g.fill();
  g.restore();
  g.fillStyle = INK; g.font = 'bold 15px Georgia, "Times New Roman", serif'; g.fillText('garden bold', 128, 372);
  // the notice: black rule, white ground, heavy black words
  g.fillStyle = '#111'; g.fillRect(56, 396, 200, 112); g.fillStyle = '#fff'; g.fillRect(61, 401, 190, 102);
  g.fillStyle = '#111'; g.font = 'bold 19px Arial, Helvetica, sans-serif';
  ['Frail pyramids adrift', 'in void purple suns', 'imperious static god', 'governs rainclouds'].forEach((l, i) => g.fillText(l, 156, 417 + i * 23, 182));
  // the little boxed mark at the foot
  g.fillStyle = '#111'; g.fillRect(10, 440, 36, 60); g.fillStyle = '#fff'; g.fillRect(13, 443, 30, 54); g.strokeStyle = '#111'; g.lineWidth = 1.5; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(20 + i * 8, 471, 3, 0, 6.3); g.stroke(); }
  // the side (next quarter): the same green in shade, the notice's end wrapping round
  g.fillStyle = '#b4cfab'; g.fillRect(256, 0, 128, 512);
  g.fillStyle = '#c2332e'; g.fillRect(256, 62, 128, 2);
  g.fillStyle = '#111'; g.fillRect(256, 396, 128, 112); g.fillStyle = '#f2f2f2'; g.fillRect(256, 401, 123, 102);
  // the top (upper right): foil under the stamp
  const foil = g.createLinearGradient(384, 0, 512, 256); foil.addColorStop(0, '#d9dcdc'); foil.addColorStop(0.5, '#f6f7f7'); foil.addColorStop(1, '#b9bdbe');
  g.fillStyle = foil; g.fillRect(384, 0, 128, 256);
  g.strokeStyle = 'rgba(120,125,128,0.6)'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(384 + Math.random() * 128, 0); g.lineTo(384 + Math.random() * 128, 256); g.stroke(); }
  g.fillStyle = '#3f67a8'; g.fillRect(442, 60, 40, 140); g.fillStyle = '#6f93c9'; g.fillRect(446, 66, 32, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// lay a painted skin on a shape by where its points are. uvOf(place in the shape's box 0..1, face normal) -> [u, v]
function repaint(root, tex, uvOf, rough) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), span = box.getSize(new THREE.Vector3()), inv = new THREE.Matrix4();
  root.traverse(m => {
    if (!m.isMesh) return;
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geo.applyMatrix4(m.matrixWorld);
    // drawn where it was, but measured in the root's own space from now on
    m.matrixAutoUpdate = false; m.matrix.copy(inv.copy(m.parent.matrixWorld).invert()); m.matrixWorldNeedsUpdate = true;
    geo.computeVertexNormals();
    const p = geo.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      n.copy(b).sub(a).cross(q.copy(c).sub(a)).normalize();
      [a, b, c].forEach((v, k) => { const [u, w] = uvOf(q.copy(v).sub(box.min).divide(span), n); uv[(i + k) * 2] = u; uv[(i + k) * 2 + 1] = w; });
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    m.geometry = geo;
    m.material = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0 });
  });
}
const cigUV = r => [r.x, Math.abs(Math.atan2(r.z - 0.5, r.y - 0.5)) / Math.PI];
const packUV = (r, n) => {
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  if (az >= ax && az >= ay) return [0.5 * (n.z > 0 ? r.x : 1 - r.x), r.y];
  if (ax >= ay) return [0.5 + 0.25 * r.z, r.y];
  return n.y > 0 ? [0.75 + 0.25 * r.x, 0.5 + 0.5 * r.z] : [0.6, 0.02];
};

// A flip-top lighter, made here so that its lid can turn on its hinge: the case, the insert standing out of it (the
// chimney with its holes, the wick, the flint wheel), and the lid on a pin at the case's top corner. Brushed steel.
// Its middle is the middle of the whole thing with the lid shut. Returns { group, lid, flameAt }.
const LID_OPEN = 2.05;      // how far the lid swings back, radians
// Where the thumb's pad goes on the lighter as it is worked (in the lighter's own space; its top edge is y = 0.009,
// the lid's hinge at x = -0.0185, the wheel at x = 0.0105): lying on the shut lid; under the lid's free edge, to
// push it up; thrown clear as the lid goes; on top of the wheel; and where it ends, having rolled the wheel down
const ZK = { wheelA: [0.0095, 0.0218, 0], wheelB: [0.0172, 0.0152, 0], up: [0.024, 0.026, 0], cock: [0.0205, 0.0125, 0], rest: [0.007, 0.0295, 0] };
// what the thumb does and when (seconds, then which of ZK): the lighter flipped by itself, and a cigarette lit
const Z_FLICK = [[0, 'rest'], [0.5, 'rest'], [0.6, 'cock'], [0.66, 'up'], [0.8, 'up'], [0.93, 'wheelA'], [0.97, 'wheelA'], [1.02, 'wheelB'], [1.12, 'wheelB'], [1.26, 'wheelA'], [1.3, 'wheelA'], [1.35, 'wheelB'], [3.5, 'wheelB'], [3.62, 'up'], [3.82, 'up'], [4.0, 'rest']];
const Z_LIGHT = [[0, 'rest'], [0.5, 'rest'], [0.57, 'cock'], [0.63, 'up'], [0.74, 'up'], [0.9, 'wheelA'], [0.95, 'wheelA'], [1.0, 'wheelB'], [2.12, 'wheelB'], [2.22, 'up'], [2.36, 'up'], [2.5, 'rest']];
const zThumb = (keys, track, T, out) => {
  let i = 0; while (i < track.length - 2 && T > track[i + 1][0]) i++;
  const a = track[i], b = track[i + 1], x = Math.max(0, Math.min(1, (T - a[0]) / (b[0] - a[0]))), k = x * x * (3 - 2 * x), A = keys[a[1]], B = keys[b[1]];
  for (let j = 0; j < 6; j++) out[j] = A[j] + (B[j] - A[j]) * k;
  return out;
};
// the sounds of the hands that asmr.js does not make: a(mbience) lends its noise and its place for a hand's sound
export function handFoley(a, name) {
  if (!a || !a.started || !a.nz) return;
  const now = a.ctx.currentTime, d = a.hand(name !== 'wheel');
  if (name === 'wheel') { for (let i = 0; i < 3; i++) a.nz(d, now + i * 0.016, 0.024, 0.05 - i * 0.012, 'bandpass', 4300 + Math.random() * 1800, 3600, 1.2, 1.9, 0.003); a.nz(d, now + 0.045, 0.007, 0.035, 'highpass', 7000, 7000, 0.7, 2.6, 0.001); }
  else if (name === 'pack') { a.nz(d, now, 0.16, 0.1, 'bandpass', 2100, 1300, 0.5, 1.2, 0.04); a.nz(d, now + 0.08, 0.05, 0.075, 'lowpass', 700, 300, 0.8, 0.8, 0.006); }             // out of the coat: cloth, and the box in the hand
  else if (name === 'packOpen') { a.nz(d, now, 0.03, 0.12, 'bandpass', 1500, 900, 1.2, 1.2, 0.003); a.nz(d, now + 0.02, 0.08, 0.055, 'highpass', 3600, 3000, 0.7, 2, 0.01); }       // the card lid thumbed back, the foil
  else if (name === 'take') { a.nz(d, now, 0.05, 0.07, 'bandpass', 3000, 2200, 0.8, 1.8, 0.012); a.nz(d, now + 0.22, 0.5, 0.06, 'bandpass', 2400, 3600, 0.7, 1.6, 0.14); }     // the fingers shut on it; then paper drawn out against paper and foil, as long as the drawing takes
  else if (name === 'packShut') { a.nz(d, now, 0.035, 0.13, 'lowpass', 800, 320, 0.8, 0.9, 0.003); a.nz(d, now + 0.004, 0.012, 0.045, 'bandpass', 1900, 1500, 2, 1.6, 0.002); }
}
function buildZippo() {
  const W = 0.037, D = 0.012, HC = 0.037, HL = 0.019, R = 0.0028, y0 = -(HC + HL) / 2, top = y0 + HC;
  // brushed steel: fine streaks across it, dark enough that daylight does not wash it white
  const bc = document.createElement('canvas'); bc.width = 128; bc.height = 128; const bg = bc.getContext('2d');
  bg.fillStyle = '#8c9097'; bg.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) { const y = Math.random() * 128, l = 20 + Math.random() * 90, x = Math.random() * 128 - 20; bg.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.09)'; bg.fillRect(x, y, l, 1); }
  const brushed = new THREE.CanvasTexture(bc); brushed.colorSpace = THREE.SRGBColorSpace; brushed.wrapS = brushed.wrapT = THREE.RepeatWrapping; brushed.repeat.set(40, 40);
  const steel = new THREE.MeshStandardMaterial({ color: 0xb4b8be, map: brushed, roughness: 0.36, metalness: 0.72, envMapIntensity: 1.2 });
  // the flint wheel's cut teeth
  const wc = document.createElement('canvas'); wc.width = 64; wc.height = 8; const wg = wc.getContext('2d');
  for (let i = 0; i < 32; i++) { wg.fillStyle = i % 2 ? '#1b1c1e' : '#55585d'; wg.fillRect(i * 2, 0, 2, 8); }
  const teeth = new THREE.CanvasTexture(wc); teeth.colorSpace = THREE.SRGBColorSpace;
  const wheelM = new THREE.MeshStandardMaterial({ map: teeth, roughness: 0.7, metalness: 0.5 });
  const inner = new THREE.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.5, metalness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x26272a, roughness: 0.75, metalness: 0.4 });
  const wickM = new THREE.MeshStandardMaterial({ color: 0xd9cfb4, roughness: 1 });
  // the chimney's wall: steel with two rows of round holes
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const g2 = cv.getContext('2d');
  g2.fillStyle = '#8f9297'; g2.fillRect(0, 0, 64, 64); g2.fillStyle = '#141416';
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { g2.beginPath(); g2.arc(8 + i * 16, 22 + r * 22, 5, 0, Math.PI * 2); g2.fill(); }
  const holes = new THREE.CanvasTexture(cv); holes.colorSpace = THREE.SRGBColorSpace;
  const chimM = new THREE.MeshStandardMaterial({ map: holes, roughness: 0.5, metalness: 0.45 });
  // a box with its upright corners rounded, standing on y = 0, h tall
  const shell = h => {
    const s = new THREE.Shape(), x = W / 2, z = D / 2;
    s.moveTo(-x + R, -z); s.lineTo(x - R, -z); s.quadraticCurveTo(x, -z, x, -z + R); s.lineTo(x, z - R); s.quadraticCurveTo(x, z, x - R, z);
    s.lineTo(-x + R, z); s.quadraticCurveTo(-x, z, -x, z - R); s.lineTo(-x, -z + R); s.quadraticCurveTo(-x, -z, -x + R, -z);
    const geo = new THREE.ExtrudeGeometry(s, { depth: h - 0.001, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 2, curveSegments: 5 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, 0.0005, 0); return geo;
  };
  const group = new THREE.Group(), add = (geo, mat, x, y, z = 0, to = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };
  add(shell(HC), steel, 0, y0);
  // (the case again, unseen, as a close mesh of points: the fingers find their grip on a thing by its points, and a plain box has only its corners)
  add(new THREE.BoxGeometry(W, HC, D, 12, 14, 5), steel, 0, y0 + HC / 2).visible = false;
  add(new THREE.BoxGeometry(W - 0.003, 0.0012, D - 0.003), inner, 0, top + 0.0006);                       // the insert's top
  add(new THREE.BoxGeometry(0.015, 0.014, D - 0.004), chimM, -0.003, top + 0.007);                        // the chimney
  add(new THREE.CylinderGeometry(0.0012, 0.0012, 0.006, 6), wickM, -0.003, top + 0.011);                  // the wick
  const wheel = add(new THREE.CylinderGeometry(0.0043, 0.0043, 0.0052, 16), wheelM, 0.0105, top + 0.0072); wheel.rotation.x = Math.PI / 2;   // the flint wheel
  add(new THREE.BoxGeometry(0.0016, 0.0085, D - 0.005), inner, 0.0052, top + 0.0042);                      // its bracket
  add(new THREE.BoxGeometry(0.005, 0.0035, 0.003), inner, -0.0135, top + 0.0018);                         // the cam the lid snaps over
  const lid = new THREE.Group(); lid.position.set(-W / 2, top + 0.0002, 0); group.add(lid);
  add(shell(HL), steel, W / 2, 0, 0, lid);
  const pin = add(new THREE.CylinderGeometry(0.0013, 0.0013, 0.0062, 8), inner, -W / 2 - 0.0004, top, 0); pin.rotation.x = Math.PI / 2;   // the hinge
  return { group, lid, wheel, flameAt: new THREE.Vector3(-0.003, top + 0.0135, 0) };
}

// A flip-top pack of twenty, made here so that its lid can open: the box, the lid on its hinge along the back, and
// inside it the tops of the cigarettes standing above the box's cut front. Painted with the owner's pack
// (packTexture), laid on as it is on the pack that lies in the maze. Its middle is the middle of the shut pack;
// its face is +z, its top +y. Returns { group, lid, top: how high the cigarettes' ends stand, slot: where the one
// that is taken stands (x, z) }
const PACK = { w: 0.055, h: 0.086, d: 0.022, lid: 0.024, open: 1.95 };
function buildPack() {
  const { w, h, d, lid: hl } = PACK, yCut = h / 2 - hl;
  const group = new THREE.Group(), shell = new THREE.Group(); group.add(shell);
  const card = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h - hl, d), card); body.position.y = -hl / 2; shell.add(body);
  const lid = new THREE.Group(); lid.position.set(0, yCut, -d / 2); shell.add(lid);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w, hl, d), card); cap.position.set(0, hl / 2, d / 2); lid.add(cap);
  repaint(shell, packTexture(), packUV, 0.55);
  // inside: the foil-lined collar standing a little above the cut, and the filters' ends in three rows
  const inner = new THREE.Mesh(new THREE.BoxGeometry(w - 0.0016, 0.012, d - 0.0016), new THREE.MeshStandardMaterial({ color: 0xe8ece6, roughness: 0.5, metalness: 0.2 }));
  inner.position.y = yCut + 0.0045; group.add(inner);
  const cork = new THREE.MeshStandardMaterial({ color: 0xc9944f, roughness: 0.85 }), end = new THREE.MeshStandardMaterial({ color: 0xe9dfc8, roughness: 0.95 });
  const geo = new THREE.CylinderGeometry(0.0036, 0.0036, hl - 0.003, 10), capGeo = new THREE.CylinderGeometry(0.0033, 0.0033, 0.0004, 10), slot = [0.0115, 0.0055];
  for (let r = 0; r < 3; r++) { const n = r === 1 ? 6 : 7; for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.0076, z = (1 - r) * 0.0066;
    if (r === 0 && i === 5) { slot[0] = x; slot[1] = z; continue; }                    // (the one that is taken is a whole cigarette, put there by Hands)
    const c = new THREE.Mesh(geo, cork); c.position.set(x, yCut + (hl - 0.003) / 2, z); group.add(c);
    const e = new THREE.Mesh(capGeo, end); e.position.set(x, yCut + hl - 0.003, z); group.add(e);
  } }
  return { group, lid, top: h / 2 - 0.003, slot };
}

// a lighter's flame: a teardrop, blue at the wick, white-yellow in the body, orange at the tip
function flameTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  const body = g.createLinearGradient(0, 128, 0, 0);
  body.addColorStop(0, 'rgba(60,110,255,0.9)'); body.addColorStop(0.16, 'rgba(255,240,190,1)'); body.addColorStop(0.55, 'rgba(255,205,90,1)'); body.addColorStop(0.9, 'rgba(255,120,30,0.7)'); body.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = body; g.beginPath(); g.moveTo(32, 126); g.bezierCurveTo(4, 110, 10, 60, 32, 2); g.bezierCurveTo(54, 60, 60, 110, 32, 126); g.fill();
  const core = g.createRadialGradient(32, 96, 0, 32, 96, 22); core.addColorStop(0, 'rgba(255,255,255,0.9)'); core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core; g.fillRect(0, 60, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// a soft round puff, for smoke
function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.4, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// smoke as soft sprites that swell, drift and thin out: a pool, in whichever scene it is given
class Smoke {
  constructor(scene, n, tex) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.age = new Float32Array(n).fill(9); this.life = new Float32Array(n).fill(1); this.size = new Float32Array(n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(n), 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { map: { value: tex }, uColor: { value: new THREE.Color(0.8, 0.8, 0.8) }, uScale: { value: 600 }, uOpacity: { value: 0.3 } },
      vertexShader: /* glsl */`attribute float aAge, aSize; varying float vA; uniform float uScale;
        void main(){ vA = aAge; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aAge >= 1.0 ? 0.0 : uScale * aSize * (0.35 + 1.6 * sqrt(aAge)) / max(0.05, -mv.z); }`,
      fragmentShader: /* glsl */`uniform sampler2D map; uniform vec3 uColor; uniform float uOpacity; varying float vA;
        void main(){ float a = texture2D(map, gl_PointCoord).a * uOpacity * smoothstep(0.0, 0.12, vA) * (1.0 - vA) * (1.0 - vA); if (a < 0.003) discard; gl_FragColor = vec4(uColor, a); }`,
    });
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(p, v, life, size) {
    const i = this.i; this.i = (i + 1) % this.n;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([v.x, v.y, v.z], i * 3); this.age[i] = 0; this.life[i] = life; this.size[i] = size;
  }
  // turb: how much each puff is jostled about as it goes (a breath breaks up; a spark does not)
  update(dt, rise, drag, turb = 0) {
    const a = this.points.geometry.attributes.aAge.array; let live = false;
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] >= 1) { a[i] = 1; continue; }
      live = true;
      this.age[i] = Math.min(1, this.age[i] + dt / this.life[i]); a[i] = this.age[i];
      const k = Math.exp(-dt * drag), j = i * 3;
      this.vel[j] *= k; this.vel[j + 1] = this.vel[j + 1] * k + rise * dt; this.vel[j + 2] *= k;
      if (turb) { this.vel[j] += (Math.random() - 0.5) * turb * dt; this.vel[j + 1] += (Math.random() - 0.5) * turb * dt; this.vel[j + 2] += (Math.random() - 0.5) * turb * dt; }
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
    }
    this.points.visible = live;
    const g = this.points.geometry; g.attributes.position.needsUpdate = true; g.attributes.aAge.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
  }
}

// The thread of smoke off a cigarette, as it is always drawn: one thin unbroken line climbing from the ember,
// straight for a hand's breadth, then wavering, then curling wide and thinning away to nothing. It is a ribbon
// through the air of the place itself, so it trails behind when he walks or turns his hand, a millimetre or two
// wide at the ember and a few centimetres where it fades. Each point of it remembers when it left the ember; the
// wave that bends the line travels up it from there.
class Wisp {
  constructor(scene, n = 84) {
    this.n = n; this.pts = []; this.acc = 0; this.T = 0; this.life = 3.6;
    this.pos = new Float32Array(n * 6); this.aT = new Float32Array(n * 2);
    const side = new Float32Array(n * 2), idx = [];
    for (let i = 0; i < n; i++) { side[i * 2] = -1; side[i * 2 + 1] = 1; if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); geo.setAttribute('aT', new THREE.BufferAttribute(this.aT, 1)); geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1)); geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uColor: { value: new THREE.Color(0.85, 0.88, 0.95) }, uOpacity: { value: 0.32 } },
      vertexShader: /* glsl */`attribute float aT, aSide; varying float vT, vS; void main(){ vT = aT; vS = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`uniform vec3 uColor; uniform float uOpacity; varying float vT, vS;
        void main(){ float a = uOpacity * pow(max(0.0, 1.0 - vS * vS), 1.6) * smoothstep(0.0, 0.04, vT) * pow(clamp(1.0 - vT, 0.0, 1.0), 2.2); if (a < 0.004) discard; gl_FragColor = vec4(uColor, a); }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false;
    scene.add(this.mesh);
    this._c = new THREE.Vector3(); this._p = new THREE.Vector3(); this._tan = new THREE.Vector3(); this._side = new THREE.Vector3();
  }
  // where a point of the line is now: risen from where it left the ember, and bent by the wave
  at(i, out) {
    const q = this.pts[i], a = q.age, k = a / this.life, amp = 0.0015 + 0.085 * Math.pow(k, 1.5), ph = q.s * 1.7;
    return out.set(q.x + amp * (Math.sin(a * 2.6 + ph) + 0.35 * Math.sin(a * 5.9 + ph * 1.7)), q.y, q.z + amp * (Math.cos(a * 2.1 + ph * 1.3) + 0.3 * Math.sin(a * 4.7 + ph)));
  }
  // from: the ember's place in the world while it smokes, or null (the line then drifts off and fades)
  update(dt, from, camPos) {
    this.T += dt;
    for (const q of this.pts) { q.age += dt; q.y += (0.085 + 0.07 * q.age) * dt; q.x += wind.vec.x * 0.12 * q.age * dt; q.z += wind.vec.z * 0.12 * q.age * dt; }
    while (this.pts.length && this.pts[this.pts.length - 1].age > this.life) this.pts.pop();
    // smoke has no corners: where the hand moved sharply the line it left is eased out, each point drawn toward
    // the middle of its neighbours, a little every frame (twice over, so a kink is gone in a few frames)
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < this.pts.length - 1; i++) {
      const a = this.pts[i - 1], q = this.pts[i], b = this.pts[i + 1], k = Math.min(0.45, 14 * dt);
      q.x += ((a.x + b.x) / 2 - q.x) * k; q.z += ((a.z + b.z) / 2 - q.z) * k; q.y += ((a.y + b.y) / 2 - q.y) * k * 0.5;
    }
    if (from) {
      this.acc += dt;
      if (!this.pts.length || this.acc > 0.03) { this.acc = 0; this.pts.unshift({ x: from.x, y: from.y, z: from.z, age: 0, s: this.T }); if (this.pts.length > this.n) this.pts.pop(); }
      else { const q = this.pts[0]; q.x = from.x; q.y = from.y; q.z = from.z; q.age = 0; }   // the line's foot stays on the ember
    }
    const m = this.pts.length; this.mesh.visible = m > 2;
    if (m < 3) return;
    for (let i = 0; i < this.n; i++) {
      const j = Math.min(i, m - 1), q = this.pts[j];
      this.at(j, this._c);
      this.at(Math.min(j + 1, m - 1), this._p); this._tan.copy(this._p); this.at(Math.max(j - 1, 0), this._p); this._tan.sub(this._p);
      this._side.copy(this._c).sub(camPos).cross(this._tan); const l = this._side.length(); if (l > 1e-6) this._side.multiplyScalar(1 / l); else this._side.set(1, 0, 0);
      const k = q.age / this.life, w = 0.0009 + 0.02 * Math.pow(k, 1.15);
      this.pos.set([this._c.x - this._side.x * w, this._c.y - this._side.y * w, this._c.z - this._side.z * w, this._c.x + this._side.x * w, this._c.y + this._side.y * w, this._c.z + this._side.z * w], i * 6);
      this.aT[i * 2] = this.aT[i * 2 + 1] = i < m ? k : 1;
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.attributes.aT.needsUpdate = true;
  }
}

export class Hands {
  // world: the game's own scene (the breathed-out smoke hangs in the air there, not on the lens)
  constructor(world, camera) {
    this.world = world; this.camera = camera;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(VIEW_FOV, camera.aspect, 0.01, 6);
    this.setSize(camera.aspect);
    // a key light of the viewmodel's own, from above and over the left shoulder, that throws shadows: finger on
    // palm, the thing held on the hand. It is what gives a first-person hand its shape whatever the weather is.
    this.key = new THREE.DirectionalLight(0xffffff, 1); this.key.position.set(-0.55, 1.25, 0.75); this.key.target.position.set(0.05, -0.2, -0.45);
    this.key.castShadow = true; this.key.shadow.mapSize.set(1024, 1024); this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.006;
    { const c = this.key.shadow.camera; c.left = -0.75; c.right = 0.75; c.top = 0.75; c.bottom = -0.75; c.near = 0.2; c.far = 3.5; c.updateProjectionMatrix(); }
    this.scene.add(this.key); this.scene.add(this.key.target);
    this.rim = new THREE.DirectionalLight(0xffffff, 0.3); this.rim.position.set(0.5, 0.5, -1); this.scene.add(this.rim);   // the sky behind, on their edges
    this.rig = new THREE.Group(); this.scene.add(this.rig);
    this.trail = new THREE.Vector2(); this.lastStride = 0; this.push = 0;
    this.knife = new Razor(); this._qz = new THREE.Quaternion(); this._z = new THREE.Vector3(0, 0, 1);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.lamp = new THREE.PointLight(0xfff0d2, 0, 1.2, 1.5); this.lamp.position.set(0.06, 0.0, -0.18); this.scene.add(this.lamp);   // the torch's spill on the hand that holds it
    this.glow = new THREE.PointLight(0xff7a30, 0, 0.5, 2); this.scene.add(this.glow);                                              // the ember
    this.screenGlow = new THREE.PointLight(0x9fe8ff, 0, 0.6, 2); this.scene.add(this.screenGlow);
    this.ready = false; this.visible = false;
    this.right = null; this.left = null;         // what each hand holds: null | 'torch' | 'cig' | 'device'
    this.deviceUp = false;
    this.cig = { phase: 'rest', t: 0, next: 5, drags: 0, burn: 0, ash: 0.002 };
    this.onSound = null;                         // (name) => a hand sound: 'lid' 'lidShut' 'draw' 'firstDraw' 'exhale' 'ash'
    this.onStub = null;                          // () => the cigarette is finished
    this.amount = { Right: 0, Left: 0 };         // 0 down and away, 1 up
    this.lastYaw = 0; this.lastPitch = 0; this.lag = new THREE.Vector2();
    this.tex = puffTexture();
    this.wisp = new Wisp(world);
    this.sparks = new Smoke(this.scene, 16, this.tex); this.sparks.mat.uniforms.uOpacity.value = 1; this.sparks.mat.uniforms.uColor.value.setRGB(1.6, 0.7, 0.18);
    this.breath = new Smoke(world, 140, this.tex); this.breath.mat.uniforms.uOpacity.value = 0.1;
    this.props = {};
    this._v = new THREE.Vector3(); this._w = new THREE.Vector3(); this._add = new THREE.Vector3();
    this.load();
  }

  async load() {
    const loader = new GLTFLoader(), get = f => new Promise((res, rej) => loader.load('models/hands/' + f + '.glb', res, undefined, rej));
    let arms, torch, cigarette, pack, razor;
    try { [arms, torch, cigarette, pack, razor] = await Promise.all(['arms_fp', 'torch', 'cigarette', 'pack', 'razor'].map(get)); }
    catch (e) { console.warn('the hands did not load', e); return; }
    const model = arms.scene;
    // mark every surface of the hands in the picture's alpha, so the camera pass keeps them in focus
    const mark = o => o.traverse(m => {
      if (!m.isMesh) return;
      m.frustumCulled = false; m.material = m.material.clone(); m.castShadow = true; m.receiveShadow = true;
      m.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = 0.0;'); };
      m.material.customProgramCacheKey = () => 'held';
    });
    mark(model);
    // his size, and turned to face the way the camera looks; his shoulders a little below and behind the eye
    const bone = n => { let b = null; model.traverse(o => { if (!b && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) b = o; }); return b; };
    const P = o => o.getWorldPosition(new THREE.Vector3());
    const inner = new THREE.Group(); inner.add(model); this.rig.add(inner);
    // gloves and cloth are matt: Meshy's own gloss map makes them read as wet rubber, so the surface keeps its
    // colour and its relief (the normal map) and takes one plain roughness
    model.traverse(m => { if (m.isMesh && m.material) { m.material.metalnessMap = null; m.material.roughnessMap = null; m.material.metalness = 0; m.material.roughness = 0.78; if (m.material.normalScale) m.material.normalScale.set(1.3, 1.3); m.material.needsUpdate = true; } });
    model.updateMatrixWorld(true);
    // (build/fp_arm.py writes the arms in metres, a grown hand's size, facing the way the camera looks)
    const s = 1;
    inner.scale.setScalar(s * VM);
    inner.updateMatrixWorld(true);
    inner.updateMatrixWorld(true);
    const mid = P(bone('LeftArm')).add(P(bone('RightArm'))).multiplyScalar(0.5);
    inner.position.set(SHOULDERS[0] - mid.x, SHOULDERS[1] - mid.y, SHOULDERS[2] - mid.z);
    inner.updateMatrixWorld(true);
    this.arms = { Right: new Arm(model, 'Right', VM), Left: new Arm(model, 'Left', VM) };
    // the gloves can be changed for another pair (gloves.js): each arm's surface is told where its hand is and how
    // it lies (knuckles from the wrist, the thumb's side, the palm's face), in the mesh's own space, as it was made
    this.gloveU = [];
    for (const side of ['Right', 'Left']) {
      let mesh = null; model.traverse(m => { if (!mesh && m.isSkinnedMesh && m.name.startsWith(side)) mesh = m; });
      if (!mesh) continue;
      const arm = this.arms[side], e = arm.local.elements, inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
      const ax = k => new THREE.Vector3(e[k], e[k + 1], e[k + 2]).applyQuaternion(arm.restH).transformDirection(inv);
      const f = ax(0), t = ax(4), n = ax(8), o = mesh.worldToLocal(arm.hand.getWorldPosition(new THREE.Vector3()));
      const basis = new THREE.Matrix3().set(f.x, f.y, f.z, t.x, t.y, t.z, n.x, n.y, n.z);
      const anat = handAnatomy(mesh, [arm.thumb.map(j => j.b), ...arm.fingers.map(j => j.map(q => q.b))], w => mesh.worldToLocal(w).sub(o).applyMatrix3(basis));
      this.gloveU.push(gloveMaterial(mesh.material, basis, o, anat, arm.sg));
    }
    this.setGlove(this.glove);

    // the things, each brought to its true size (Meshy's come about two units long)
    const size = (g, len, axis, held = true) => { const o = g.scene; const box = new THREE.Box3().setFromObject(o); const c = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3()); o.position.sub(c); const w = new THREE.Group(); w.add(o); w.scale.setScalar(len / d[axis]); const out = new THREE.Group(); out.add(w); if (held) mark(out); return out; };
    const P_ = this.props;
    // a French Army anglehead torch (Meshy, from the surplus shop's photograph: build/meshy_torch.mjs), at a size his
    // small hands can close round. Which way its lens faces is read off the shape (the head overhangs that side)
    // and it is turned so that is its +x
    { let sx = 0; torch.scene.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(torch.scene), v = new THREE.Vector3();
      torch.scene.traverse(m => { if (!m.isMesh) return; const q = m.geometry.attributes.position; for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i).applyMatrix4(m.matrixWorld); if (v.y > bb.min.y + (bb.max.y - bb.min.y) * 0.72) sx += v.x - (bb.min.x + bb.max.x) / 2; } });
      P_.torch = size(torch, 0.2, 'y'); if (sx < 0) P_.torch.children[0].rotation.y = Math.PI;
      // army olive, and never quite lost in the dark: Meshy's came out near black
      P_.torch.traverse(m => { if (m.isMesh && m.material.emissive) { m.material.color.setRGB(1.5, 1.6, 1.2); m.material.emissive.setHex(0x161c0e); m.material.emissiveIntensity = 1; } }); }
    this.lens = new THREE.Mesh(new THREE.CircleGeometry(0.0105, 20), new THREE.MeshBasicMaterial({ color: 0xfff1cf }));
    this.lens.rotation.y = Math.PI / 2; this.lens.position.set(0.0296, 0.044, 0); P_.torch.add(this.lens); mark(this.lens);
    // the handheld is the MQ-01 off the site's front page (mq01.js), not a Meshy model
    const mq = buildMQ01(); P_.device = mq.group; this.screen = mq.screen; mark(P_.device);
    repaint(cigarette.scene, cigTexture(), cigUV, 0.85);
    const spare = cigarette.scene.clone(true);
    P_.cig = size(cigarette, 0.084, 'x'); P_.cig.children[0].scale.multiply(new THREE.Vector3(1, 0.75, 0.75));   // a real cigarette's slimness: 84 mm by 8
    // the pack he takes one from (buildPack), and that one: a second cigarette, standing in the pack filter up
    { const pk = buildPack(); mark(pk.group); P_.pack = pk.group; this.packLid = pk.lid; this.packA = 0;
      const one = size({ scene: spare }, 0.084, 'x'); one.children[0].scale.multiply(new THREE.Vector3(1, 0.75, 0.75));
      one.rotation.z = -Math.PI / 2; one.position.set(pk.slot[0], pk.top - 0.042, pk.slot[1]); pk.group.add(one);
      this.proud = one; this.proudY = pk.top - 0.042; }
    // it burns: the paper past the ember is not drawn, and the ember and its ash sit where the burning has got to
    this.burn = { value: 0.039 };
    const cb = new THREE.Box3().setFromObject(cigarette.scene), along = { value: new THREE.Vector2(cb.getCenter(new THREE.Vector3()).x, 0.084 / (cb.max.x - cb.min.x)) };
    P_.cig.traverse(m => {
      if (!m.isMesh) return;
      m.material.onBeforeCompile = sh => {
        sh.uniforms.uBurn = this.burn; sh.uniforms.uAlong = along;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlong; uniform vec2 uAlong;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vAlong = (position.x - uAlong.x) * uAlong.y;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlong; uniform float uBurn;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (vAlong > uBurn) discard;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = 0.0;');
      };
      m.material.customProgramCacheKey = () => 'held-cig';
    });
    repaint(pack.scene, packTexture(), packUV, 0.55);
    this.pack = size(pack, 0.086, 'y', false);          // lies in the maze until it is found (whimsy.js)
    this.pack.children[0].scale.multiply(new THREE.Vector3(1.5, 1, 0.82));   // Meshy's is too narrow for a pack of twenty
    // the ember, and the ash beyond it
    this.tip = new THREE.Group(); P_.cig.add(this.tip);
    this.ember = new THREE.Mesh(new THREE.CylinderGeometry(0.0041, 0.0041, 0.0024, 12), new THREE.MeshBasicMaterial({ color: 0xff5a1e }));
    this.ember.rotation.z = Math.PI / 2; this.tip.add(this.ember);
    const ashGeo = new THREE.CylinderGeometry(0.0033, 0.004, 0.006, 9, 3);
    { const q = ashGeo.attributes.position; for (let i = 0; i < q.count; i++) q.setXYZ(i, q.getX(i) * (0.82 + Math.random() * 0.3), q.getY(i), q.getZ(i) * (0.82 + Math.random() * 0.3)); ashGeo.computeVertexNormals(); }
    this.ash = new THREE.Mesh(ashGeo, new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: 1 }));
    this.ash.rotation.z = -Math.PI / 2; this.ash.position.x = 0.004; this.tip.add(this.ash);
    mark(this.tip);
    // the ember's bloom: a soft orange glow that swells when he draws
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, color: 0xff7a2a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 }));
    this.halo.scale.setScalar(0.012); this.tip.add(this.halo);
    // the ash that drops when he taps it off
    this.ashBit = new THREE.Mesh(ashGeo, this.ash.material); this.ashBit.visible = false; this.ashVel = new THREE.Vector3(); this.scene.add(this.ashBit); mark(this.ashBit);
    // the lighter (Meshy): a flip-top, its lid open. One lies beside the pack in the maze; one is his, in the hand,
    // with a flame that is there only while he is lighting up
    // (made here since 2026-12-02, so the lid can be flipped: buildZippo. Meshy's had its lid fixed open.)
    const zp = buildZippo();
    P_.lighter = zp.group; this.lid = zp.lid; this.zWheel = zp.wheel; this.zTh = [0, 0, 0, 0, 0, 0]; this._zq = new THREE.Quaternion(); this.lidA = 0; this.lidV = 0; this.lidTarget = 0;
    this.lighterWorld = buildZippo().group;
    mark(P_.lighter);
    this.flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flame.center.set(0.5, 0.06); this.flame.position.copy(zp.flameAt); this.flame.visible = false; P_.lighter.add(this.flame);
    this.flameLight = new THREE.PointLight(0xffb45a, 0, 0.7, 1.6); this.scene.add(this.flameLight);
    // the razor (Meshy, split at its pin by build/fp_razor.py): already its true size, the pin at its centre, the
    // handle along +x, the blade open along -x and folding about z
    // (and one more of it, as it was made, to lie in a maze until it is found: whimsy.js)
    { const w = razor.scene.clone(true); w.scale.setScalar(1.2); w.position.x = -0.072; this.razorWorld = new THREE.Group(); this.razorWorld.add(w); }
    mark(razor.scene);
    razor.scene.traverse(m => { if (m.isMesh) { m.material.metalness = Math.min(m.material.metalness, 0.55); m.material.envMapIntensity = 1.1; } });
    razor.scene.scale.setScalar(1.2); razor.scene.position.x = -0.072;   // the handle's middle at the centre                         // (a barber's razor is a small thing; a little over life size reads better in the hand)
    P_.razor = new THREE.Group(); P_.razor.add(razor.scene);
    this.blade = razor.scene.getObjectByName('blade');
    for (const k in P_) P_[k].visible = false;
    this.ready = true;
    this.attach();
  }

  // which pair of gloves he wears (gloves.js GLOVES, by id)
  setGlove(id) { this.glove = gloveOf(id).id; for (const U of this.gloveU || []) wearGlove(U, gloveOf(id)); }

  setScreen(texture) { this.screenTex = texture; if (this.screen) { this.screen.material.map = texture; this.screen.material.needsUpdate = true; } }

  // which hand holds what: the torch in the right; the handheld in the left; a cigarette in whichever is free
  attach() {
    if (!this.ready) return;
    if (this.screenTex && !this.screen.material.map) this.setScreen(this.screenTex);
    const A = this.arms, P_ = this.props;
    for (const k in P_) { P_[k].visible = false; P_[k].removeFromParent(); }
    for (const side of ['Right', 'Left']) {
      const what = this.shown(side), arm = A[side];
      if (what) { const h = HOLD[what]; if (h.between) { arm.holder.add(P_[what]); this.placeCig(arm); } else arm.hold(P_[what], h.at, h.x, h.y); }
      if (what) P_[what === 'cig' ? 'cig' : what].visible = true;
      if (what === 'pack' && arm.sg > 0) P_.pack.rotateY(Math.PI);
    }
    if (this.take && !this.take.taken) P_.cig.visible = false;
    this.razorBase = P_.razor && P_.razor.parent ? P_.razor.quaternion.clone() : null;
    this.razorAt = this.razorBase ? P_.razor.position.clone() : null;
    // the grip on each thing held, found on the thing itself (Arm.grasp), once for each hand and thing
    this.grips = this.grips || {}; this.grip = { Right: null, Left: null };
    for (const side of ['Right', 'Left']) {
      const what = this.shown(side), h = what && HOLD[what]; if (!h) continue;
      if (h.fixed) { this.grip[side] = h.fixed; continue; }
      if (!h.grasp) continue;
      const key = side + what;
      if (!this.grips[key]) {
        if (what === 'razor' && this.blade) this.blade.rotation.z = 0;
        if (what === 'lighter' && this.lid) this.lid.rotation.z = LID_OPEN;      // gripped as it is used: open, the thumb on the wheel
        if (what === 'pack') { this.packLid.rotation.x = 0; this.proud.visible = false; }
        this.scene.updateMatrixWorld(true);
        const pts = [], v = new THREE.Vector3();
        if (h.grasp === 'box') {
          // (a thing made of a few flat boxes has points only at its corners: the fingers are given its whole box, as a close mesh of points)
          const inv = new THREE.Matrix4().copy(P_[what].matrixWorld).invert(), bb = new THREE.Box3();
          P_[what].traverse(m => { if (!m.isMesh) return; const q = m.geometry.attributes.position; for (let i = 0; i < q.count; i++) bb.expandByPoint(v.fromBufferAttribute(q, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv)); });
          const n = ['x', 'y', 'z'].map(k => Math.max(1, Math.round((bb.max[k] - bb.min[k]) / 0.003)));
          for (let i = 0; i <= n[0]; i++) for (let j = 0; j <= n[1]; j++) for (let k = 0; k <= n[2]; k++) {
            if (i && j && k && i < n[0] && j < n[1] && k < n[2]) continue;
            v.set(bb.min.x + (bb.max.x - bb.min.x) * i / n[0], bb.min.y + (bb.max.y - bb.min.y) * j / n[1], bb.min.z + (bb.max.z - bb.min.z) * k / n[2]).applyMatrix4(P_[what].matrixWorld); pts.push(v.x, v.y, v.z);
          }
        }
        else P_[what].traverse(m => {
          if (!m.isMesh || (typeof h.grasp === 'string' && m.name !== h.grasp && !(m.parent && m.parent.name === h.grasp))) return;
          const q = m.geometry.attributes.position, step = Math.max(1, Math.floor(q.count / 6000));
          for (let i = 0; i < q.count; i += step) { v.fromBufferAttribute(q, i).applyMatrix4(m.matrixWorld); pts.push(v.x, v.y, v.z); }
        });
        const turned = what === 'pack' && A[side].sg > 0 ? -1 : 1;
        const pad = h.thumb ? P_[what].localToWorld(new THREE.Vector3(h.thumb[0] * turned, h.thumb[1], h.thumb[2] * turned)) : null;
        const face = h.thumbFace ? new THREE.Vector3(h.thumbFace[0], h.thumbFace[1], h.thumbFace[2]).transformDirection(P_[what].matrixWorld) : null;
        this.grips[key] = pts.length ? A[side].grasp(new Float32Array(pts), { thumbAt: pad, thumbFace: face, hook: h.hook, press: h.press }) : null;
        if (what === 'pack') this.proud.visible = true;
        if (what === 'lighter' && this.grips[key]) {
          const g = this.grips[key], st = { j: g.joints, th: g.thumb.slice(), sp: 0 }, zk = {}; let from = g.thumb;
          for (const n in ZK) { from = A[side].thumbTo(P_.lighter.localToWorld(v.set(ZK[n][0], ZK[n][1], ZK[n][2])), from, st); zk[n] = from; zk[n].reach = A[side].reach; }
          g.zk = zk;
        }
      }
      this.grip[side] = this.grips[key];
    }
  }
  // the cigarette, laid between the first two fingers of the hand that has it, as those fingers are this instant
  placeCig(arm) {
    const h = HOLD.cig, f = arm.fingers, cig = this.props.cig, V = this._pc || (this._pc = [0, 1, 2, 3, 4, 5, 6].map(() => new THREE.Vector3()));
    arm.hand.updateWorldMatrix(true, true);
    const at = (fi, i, v) => arm.holder.worldToLocal(f[fi][i].b.getWorldPosition(v));
    const i1 = at(0, 1, V[0]), i2 = at(0, 2, V[1]), m1 = at(1, 1, V[2]), m2 = at(1, 2, V[3]);
    const a = V[4].addVectors(i1, m1).multiplyScalar(0.5), b = V[5].addVectors(i2, m2).multiplyScalar(0.5);
    const u = b.clone().sub(a).normalize(), across = i1.clone().add(i2).sub(m1).sub(m2); across.addScaledVector(u, -across.dot(u)).normalize();
    const back = u.clone().cross(across).multiplyScalar(arm.sg).normalize();           // out of the backs of the fingers
    const lean = arm.cur && arm.cur.lean !== undefined ? arm.cur.lean : h.lean;
    const d = V[6].copy(back).multiplyScalar(Math.cos(lean)).addScaledVector(u, Math.sin(lean)).normalize();
    cig.position.copy(a).lerp(b, h.along).addScaledVector(d, 0.042 - h.out);
    cig.quaternion.setFromRotationMatrix(this._pm || (this._pm = new THREE.Matrix4()));
    this._pm.makeBasis(d, across, d.clone().cross(across)); cig.quaternion.setFromRotationMatrix(this._pm);
  }
  holding(what) { return this.right === what || this.left === what; }
  // what a hand shows: what it holds, or for a moment the lighter, while the other hand's cigarette is lit
  shown(side) { const K = this.take, L = this.lightUp || this.fidget; return K && K.swap && K.side === side ? 'pack' : L && L.swap && L.side === side ? 'lighter' : side === 'Right' ? this.right : this.left; }
  // take a thing out or put it away; false when there is no hand for it
  set(what, on) {
    this.fidget = null;      // whatever he was doing with the lighter, he stops
    this.look = null;
    if (this.take && what !== 'cig') { this.take = null; if (this.holding('cig')) { this.cig.phase = 'rest'; this.cig.lit = 0; } }   // (interrupted with the pack out: he keeps the one he has, unlit, if he had taken it)
    if (what === 'razor') {
      // the razor is the right hand's; putting it away takes a moment (update() lets go of it when the move is done)
      if (on) { if (this.right === 'cig' && !this.left) this.left = 'cig'; else if (this.right === 'cig') this.stub(true); this.right = 'razor'; }
      this.knife.set(on);
    }
    else if (what === 'torch') { if (on && this.right === 'cig' && !this.left) this.left = 'cig'; else if (on && this.right === 'cig') this.stub(true); this.right = on ? 'torch' : this.right === 'torch' ? null : this.right; }
    else if (what === 'device') { if (on && this.left === 'cig' && !this.right) this.right = 'cig'; else if (on && this.left === 'cig') this.stub(true); this.left = on ? 'device' : this.left === 'device' ? null : this.left; if (!on) this.deviceUp = false; }
    else if (what === 'cig') {
      if (!on) { if (this.right === 'cig') this.right = null; if (this.left === 'cig') this.left = null; this.lightUp = null; this.take = null; }
      else if (!this.holding('cig')) { if (!this.right) this.right = 'cig'; else if (!this.left) this.left = 'cig'; else return false; this.cig = { phase: 'light', t: 0, next: 5, drags: 0, burn: 0, ash: 0.002, lit: 0 }; if (this.burn) this.burn.value = 0.039;
        // every cigarette is taken from the pack and starts unlit: the other hand brings the pack up (putting down what
        // it had, for the moment), this one takes a cigarette from it, and the other then finds the lighter (update())
        const other = this.right === 'cig' ? 'Left' : 'Right';
        this.lightUp = null; this.take = { t: 0, side: other, had: !!(other === 'Right' ? this.right : this.left), swap: false }; }
    }
    this.attach();
    return true;
  }
  // The lighter by itself, a thing to do with the hands: brought up, the lid flicked open (it rings), the wheel
  // struck, the flame held a while, the lid snapped shut over it, put away. False when there is no free hand.
  flick() {
    if (!this.ready || this.lightUp || this.fidget || this.take) return false;
    const side = !this.right ? 'Right' : !this.left ? 'Left' : null; if (!side) return false;
    this.fidget = { t: 0, side, swap: false };
    return true;
  }
  // Looking at his gloves (LOOK): both hands, so only with both empty. False when they are not.
  inspect() {
    if (!this.ready || this.look || this.lightUp || this.fidget || this.take || this.right || this.left) return false;
    this.look = { t: 0 };
    return true;
  }
  stub(silent) { this.set('cig', false); if (!silent && this.onStub) this.onStub(); }

  // a phone held upright has a narrow picture: the hands' own view opens up there, so a hand is not half the screen
  // wide and does not sit under the left thumb
  setSize(aspect) {
    this.cam.aspect = aspect;
    this.wide = aspect < 1 ? Math.min(1.5, 1 / Math.sqrt(aspect)) : 1;
    this.cam.fov = 2 * Math.atan(Math.tan(VIEW_FOV * Math.PI / 360) * this.wide) * 180 / Math.PI;
    this.cam.updateProjectionMatrix();
  }

  // the light on the hands is the light of the place: the sky's fill, the sun from where it stands, the torch's spill
  light(hemi, sun, night, torchLevel) {
    this.hemi.color.copy(hemi.color); this.hemi.groundColor.copy(hemi.groundColor); this.hemi.intensity = hemi.intensity * LIGHT.fill;
    this.sun.color.copy(sun.color); this.sun.intensity = sun.intensity * LIGHT.sun;
    // the key takes its strength and colour from the place: the sky's, warmed by whatever sun there is
    this.key.color.copy(hemi.color).lerp(sun.color, 0.4); this.key.intensity = hemi.intensity * LIGHT.key + sun.intensity * LIGHT.keySun;
    this.rim.color.copy(hemi.color); this.rim.intensity = hemi.intensity * LIGHT.rim;
    this._v.copy(sun.position).sub(sun.target.position).normalize().transformDirection(this.camera.matrixWorldInverse);
    this.sun.position.copy(this._v); this.sun.target.position.set(0, 0, 0);
    this.lamp.intensity = 0.1 * torchLevel;
    if (this.lens) { this.lens.material.color.setRGB(0.12 + 2.2 * torchLevel, 0.12 + 2.0 * torchLevel, 0.1 + 1.6 * torchLevel); }
  }

  // the torch in his hand, in the world: where its lens is and which way it faces. Returns how far it is up (0..1).
  // The hands are drawn with a narrower lens than the world is, so the place is moved out to where the world's
  // camera sees the lens at the same spot on the screen: the beam then leaves the torch you see.
  torchRay(pos, dir) {
    if (!this.ready || this.shown('Right') !== 'torch' || !this.lens) return 0;
    this.scene.updateMatrixWorld(true);
    this.lens.getWorldPosition(pos);
    const k = Math.tan(this.camera.fov * Math.PI / 360) / Math.tan(this.cam.fov * Math.PI / 360);
    pos.x *= k; pos.y *= k;
    dir.set(1, 0, 0).transformDirection(this.props.torch.matrixWorld);
    pos.applyMatrix4(this.camera.matrixWorld); dir.transformDirection(this.camera.matrixWorld);
    return this.amount.Right;
  }

  // one frame. show: are the hands to be seen at all (walking about, not lying down or in a menu)
  update(dt, player, show, fogColor, ambient) {
    if (!this.ready) return;
    const A = this.arms, xs = Math.max(0.42, Math.min(1, this.cam.aspect * this.wide / 1.55));
    // the head's turning, for the lag; the walk, for the bob
    let dy = player.yaw - this.lastYaw; const dp = player.pitch - this.lastPitch; this.lastYaw = player.yaw; this.lastPitch = player.pitch;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const ph = (player.stepPhase || 0) * Math.PI * 2, st = player.stride || 0, tm = performance.now() / 1000;
    // The viewmodel moves as ONE piece, as Source's does (CalcViewModelLag, AddViewModelBob):
    //  - it trails the view: how far the head has turned ahead of it is kept, and caught up at 5 a second (faster
    //    the further behind it is), and it is turned and shifted back by that much;
    //  - looking down brings it in toward the eye and up, looking up lets it drop away (Source: 0.035, 0.03 and 0.02
    //    of an inch a degree);
    //  - the walk lowers it, swings it side to side once a stride and up and down once a step, and rolls it a little;
    //  - starting and stopping push it back and forward; breathing lifts it, about fifteen breaths a minute.
    if (dt > 0) {
      const M = MOTION, tr = this.trail;
      tr.x += dy; tr.y += dp;
      const far = Math.hypot(tr.x, tr.y), fol = 1 - Math.exp(-dt * M.follow * (1 + far * 3));
      tr.x -= tr.x * fol; tr.y -= tr.y * fol;
      tr.x = Math.max(-M.max, Math.min(M.max, tr.x)); tr.y = Math.max(-M.max, Math.min(M.max, tr.y));
      const still = this.deviceUp && this.holding('device') ? 0.22 : 1;                // held up to be read, it is held still
      const dst = (st - this.lastStride) / dt; this.lastStride = st;
      this.push += (Math.max(-1, Math.min(1, dst * 0.25)) - this.push) * (1 - Math.exp(-dt * 6));
      const pd = -(player.pitch || 0) * 180 / Math.PI, inch = 0.0254 * M.pitch;       // degrees looked down
      const br = Math.sin(tm * 1.57), g = this.rig;
      g.position.set(
        (tr.x * M.shift + Math.sin(ph) * M.side * st - pd * 0.03 * inch) * still,
        (-tr.y * M.shift + Math.sin(ph * 2 + 0.5) * M.up * st - M.lower * st + pd * 0.02 * inch + br * M.breath) * still,
        (M.back * st + this.push * M.shove + pd * 0.035 * inch) * still);
      g.rotation.set(
        (-tr.y * M.turn + Math.sin(tm * 1.57 + 0.9) * M.breath * 1.6 - this.push * 0.012) * still,
        (-tr.x * M.turn) * still,
        (tr.x * M.roll + Math.sin(ph) * M.tilt * st) * still);
    }
    this.visible = false;
    const knifePose = this.knife.update(dt);
    if (this.right === 'razor' && !this.knife.out && this.knife.state === 'away') { this.right = null; this.attach(); }
    let cigPose = POSES.cig, drawing = 0;
    if (this.holding('cig') && dt > 0) drawing = this.smoke(dt, player);
    if (this.cig.phase === 'up' || this.cig.phase === 'draw') cigPose = POSES.cigMouth;
    const smoking = this.holding('cig');
    // Lighting up: the free hand goes down for the lighter (putting away what it held), comes up with it in front of
    // the mouth as the cigarette comes up too; the wheel is struck, sparks, the flame stands; he draws and the end
    // catches; the flame goes out, the lighter goes back, the hand takes up what it had; the first smoke is breathed out
    // Taking one out: the other hand brings the pack up and its lid is thumbed open; one cigarette is pushed up out
    // of the rest; this hand comes over and takes it between the first two fingers, and lifts it away to the mouth;
    // the lid is shut and the pack goes back where it came from; then the lighting, below
    const K = this.take;
    if (K && smoking && dt > 0) {
      K.t += dt * TAKE.speed;
      const t0 = K.had ? 0.45 : 0, T = K.t - t0;
      if (!K.swap && !K.done && K.t >= t0) { K.swap = true; this.attach(); if (this.onSound) this.onSound('pack'); }
      cigPose = !K.taken ? (T < 0.45 ? POSES.down : POSES.cigTake) : K.lips ? POSES.cigMouth : T < K.at + TAKE.draw ? POSES.cigTake : POSES.cigLips;
      const open = T > 0.42 && !(K.taken && T > K.at + TAKE.shut);
      if (open && !K.opened) { K.opened = true; if (this.onSound) this.onSound('packOpen'); }
      if (!open && K.opened && !K.shut) { K.shut = true; if (this.onSound) this.onSound('packShut'); }
      this.packA += ((open ? 1 : 0) - this.packA) * (1 - Math.exp(-dt * 16));
      this.proud.visible = !K.taken; this.proud.position.y = this.proudY + TAKE.rise * ease((T - 0.6) / 0.16);
      if (K.re && T > K.re + TAKE.end) {
        K.swap = false; this.take = null; this.packA = 0; this.attach();
        this.lightUp = { t: 0, side: K.side, had: false, swap: false, kept: true };
      }
    } else if (!K && this.packLid) this.packA = 0;
    if (this.packLid) this.packLid.rotation.x = -PACK.open * this.packA;
    const L = this.lightUp;
    if (L && smoking && dt > 0) {
      L.t += dt;
      const t0 = L.had ? 0.45 : 0;                       // the hand had something to put down first
      if (!L.swap && !L.done && L.t >= t0) { L.swap = true; this.attach(); }
      const T = L.t - t0;                                // the lighter is in the hand from T = 0
      if ((T > 0.3 || L.kept) && T < 2.5) cigPose = POSES.cigMouth;
      const lit = T > 1.05 && T < 2.2;
      if (T > 0.61 && !L.opened) { L.opened = true; if (this.onSound) this.onSound('lid'); }
      if (this.zWheel) this.zWheel.rotation.y = -1.9 * ease((T - 0.95) / 0.05);
      if (T > 0.95 && T < 1.08 && !L.struck) { L.struck = true; if (this.onStrike) this.onStrike(); }
      if (T > 1.4 && !L.drew) { L.drew = true; if (this.onSound) this.onSound('firstDraw'); }
      if (T > 2.25 && !L.shut) { L.shut = true; if (this.onSound) this.onSound('lidShut'); }
      if (T > 0.95 && T < 1.12) { this.flame.getWorldPosition(this._v); this.sparks.emit(this._v, this._w.set((Math.random() - 0.5) * 0.15, 0.03 + Math.random() * 0.1, (Math.random() - 0.5) * 0.1), 0.25 + Math.random() * 0.25, 0.0016); }
      this.flame.visible = lit;
      if (lit) { const fl = 0.85 + 0.15 * Math.sin(tm * 31) * Math.sin(tm * 13); this.flame.scale.set(0.011 * (0.9 + 0.1 * fl), 0.03 * fl * Math.min(1, (T - 1.05) / 0.08), 1); this.flame.getWorldPosition(this.flameLight.position); this.flameLight.position.y += 0.012; }
      this.flameLight.intensity = lit ? 0.04 * (0.85 + 0.15 * Math.sin(tm * 29)) : 0;
      this.cig.lit = Math.max(this.cig.lit || 0, Math.min(1, (T - 1.45) / 0.5));       // the end catching
      drawing = Math.max(0, Math.sin(Math.min(1, Math.max(0, (T - 1.4) / 0.9)) * Math.PI)) * 0.9;
      if (L.swap && T > 2.75) { L.swap = false; L.done = true; this.attach(); }
      if (T > (L.had ? 3.0 : 2.9)) { this.lightUp = null; this.cig.lit = 1; this.cig.phase = 'out'; this.cig.t = 0; if (this.onSound) this.onSound('exhale'); }
    } else if (!L && !this.fidget) { if (this.flame) this.flame.visible = false; if (this.flameLight) this.flameLight.intensity = 0; if (smoking && this.cig.lit === undefined) this.cig.lit = 1; }
    // The lighter by itself (flick), as a man plays with one. Up by 0.5 s with its lid shut and the thumb lying on
    // it. The thumb drops under the lid's edge and throws it open (0.63: it rings on its stop). The thumb comes
    // down on the wheel and rolls it: sparks, and nothing (0.97). Again (1.3), and the flame stands. Held and
    // looked at. Then a flick of the wrist throws the lid shut over the flame (ZC), the thumb lies on it again, down.
    const Fd = this.fidget, ZC = 3.55;
    if (Fd && dt > 0) {
      Fd.t += dt; const T = Fd.t;
      if (!Fd.swap && !Fd.done) { Fd.swap = true; this.attach(); }
      if (T > 0.63 && !Fd.opened) { Fd.opened = true; this.lidTarget = 1; if (this.onSound) this.onSound('lid'); }
      if (T > 0.97 && !Fd.dry) { Fd.dry = true; if (this.onSound) this.onSound('wheel'); }
      if (T > 1.3 && !Fd.struck) { Fd.struck = true; if (this.onStrike) this.onStrike(); }
      this.zWheel.rotation.y = -1.9 * (ease((T - 0.97) / 0.05) + ease((T - 1.3) / 0.05));
      for (const [t0, t1, n] of [[0.97, 1.06, 1], [1.3, 1.44, 2]]) if (T > t0 && T < t1) for (let i = 0; i < n; i++) {
        this.zWheel.getWorldPosition(this._v); this._v.y += 0.004;
        this.sparks.emit(this._v, this._w.set((Math.random() - 0.5) * 0.22, 0.02 + Math.random() * 0.14, (Math.random() - 0.5) * 0.14), 0.18 + Math.random() * 0.3, 0.0015);
      }
      if (T > ZC + 0.1 && !Fd.shut) { Fd.shut = true; this.lidTarget = 0; }
      if (Fd.shut && !Fd.snapped && this.lidA < 0.12) { Fd.snapped = true; if (this.onSound) this.onSound('lidShut'); }
      const lit = T > 1.37 && !(Fd.shut && this.lidA < 1.1);
      this.flame.visible = lit;
      if (lit) {
        // a soft yellow flame, taller than the one that lights a cigarette, leaning as the hand moves and never quite still
        const fl = 0.86 + 0.14 * Math.sin(tm * 27) * Math.sin(tm * 11), grow = Math.min(1, (T - 1.37) / 0.14), blown = T > ZC ? Math.max(0.3, 1 - (T - ZC) * 4) : 1;
        this.flame.scale.set(0.012 * (0.9 + 0.1 * fl), 0.04 * fl * (0.25 + 0.75 * grow) * blown, 1);
        this.flame.material.rotation = Math.max(-0.7, Math.min(0.7, this.trail.x * 2.2 + (T > ZC ? (T - ZC) * 5 : 0))) + Math.sin(tm * 6.3) * 0.035 + Math.sin(tm * 2.1) * 0.05;
        this.flame.getWorldPosition(this.flameLight.position); this.flameLight.position.y += 0.014;
      }
      this.flameLight.intensity = lit ? 0.032 * (0.85 + 0.15 * Math.sin(tm * 29)) : 0;
      if (Fd.swap && T > ZC + 0.75) { Fd.swap = false; Fd.done = true; this.flame.material.rotation = 0; this.attach(); }
      if (T > ZC + 1.1) this.fidget = null;
    }
    // the lid on its hinge: it snaps to where it is wanted and rings a little against its stop
    if (this.lid && dt > 0) {
      if (L) this.lidTarget = L.opened && !L.shut ? 1 : 0; else if (!Fd) this.lidTarget = 0;
      const tgt = this.lidTarget * LID_OPEN, n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
      for (let i = 0; i < n; i++) {
        this.lidV += ((tgt - this.lidA) * (tgt ? 1500 : 2600) - this.lidV * 30) * h; this.lidA += this.lidV * h;
        if (this.lidA < 0) { this.lidA = 0; this.lidV = Math.abs(this.lidV) * 0.18; }
        if (this.lidA > LID_OPEN + 0.1) { this.lidA = LID_OPEN + 0.1; this.lidV = -Math.abs(this.lidV) * 0.3; }
      }
      this.lid.rotation.z = this.lidA;
    }
    const Lk = this.look;
    if (Lk && dt > 0) { Lk.t = Lk.freeze ?? Lk.t + dt; if (Lk.t > LOOK[LOOK.length - 1].t) this.look = null; }
    for (const side of ['Right', 'Left']) {
      const arm = A[side], what = this.shown(side), looking = this.look && !what;
      const want = show && (what || looking) ? 1 : 0;
      this.amount[side] += (want - this.amount[side]) * (1 - Math.exp(-dt * (want ? 7 : 9)));
      const am = this.amount[side];
      if (am > 0.01) this.visible = true;
      let pose = what === 'razor' ? knifePose : what === 'torch' ? POSES.torch : what === 'cig' ? cigPose : what === 'device' ? (this.deviceUp ? POSES.deviceUp : POSES.device) : what === 'lighter' ? POSES.lighter : what === 'pack' ? POSES.pack : POSES.down;
      let steer = false;
      const KT = K ? K.t - (K.had ? 0.45 : 0) : 0;
      // the pack is tipped toward him to have one taken out of it, and stood up again once it is out
      if (K && what === 'pack' && KT > 0.3 && !(K.taken && KT > K.at + TAKE.shut - 0.1)) pose = POSES.packOffer;
      if (K && K.side === side && K.taken && KT > K.at + TAKE.away) pose = POSES.down;       // the pack goes back
      const taking = K && what === 'cig' && pose === POSES.cigTake, pinching = K && what === 'cig' && !K.lips && (taking || pose === POSES.cigLips);
      if (looking) pose = lookPose(this.look.t, side);
      // the lighter by itself is held out in front, a little lower than the mouth, to be looked at
      if (Fd && Fd.side === side && what === 'lighter') { this.fidPose = this.fidPose || { ...POSES.lighter, pos: [0.03, -0.115, -0.32] }; this.fidPoseOut = this.fidPoseOut || { ...POSES.lighter, pos: [0.15, -0.12, -0.34] };
        // (with a cigarette in the other hand it is held out to its own side, clear of that hand)
        pose = Fd.t > ZC + 0.55 ? POSES.down : this.holding('cig') ? this.fidPoseOut : this.fidPose; }
      if (L && L.side === side) { const T = L.t - (L.had ? 0.45 : 0); if (T < 0 || T > 2.35) pose = POSES.down; else steer = T > 0.35; }   // down for the lighter, and down again to put it back
      const tgt = arm.target(pose, xs);
      // the fingers are where the thing itself put them; a pose may ease them (a flip) by its own first curl
      { const gr = this.grip && this.grip[side]; if (gr && what !== 'cig') { tgt.joints = gr.joints; tgt.thumb = gr.thumb;
        // the lighter's thumb is not still: it is where the flick or the lighting has it this instant
        const zt = what === 'lighter' && gr.zk ? (Fd && Fd.side === side ? [Z_FLICK, Fd.t] : L && L.side === side ? [Z_LIGHT, L.t - (L.had ? 0.45 : 0)] : null) : null;
        if (zt) { tgt.thumb = zThumb(gr.zk, zt[0], zt[1], this.zTh); tgt.thumbK = 1 - Math.exp(-dt * 70); }
        // the razor rolled round the forefinger: that finger put out straight, the other three shut into the palm
        if (what === 'razor' && this.knife.roll > 0.001) { const ro = this.knife.roll, rj = this._rj || (this._rj = [0, 1, 2, 3].map(() => [0, 0, 0])); for (let f = 0; f < 4; f++) for (let i = 0; i < 3; i++) rj[f][i] = gr.joints[f][i] + (ROLLJ[f][i] - gr.joints[f][i]) * ro; tgt.joints = rj; }
        if (what === 'razor') {
          // the blade folds through where the fingers lie: while it is on its way round they are opened off the handle
          // (the thumb and the heel of the hand keep it), and shut on it again when it is home or open
          const th = this.knife.blade, ro = this.knife.roll, way = Math.max(0, Math.min(1, (th - 12) / 25)) * Math.max(0, Math.min(1, (158 - th) / 25)) * (1 - ro);
          tgt.loose = [pose.curl[2] / 1.3, pose.curl[3] / 1.34, pose.curl[4] / 1.36, pose.curl[5] / 1.36].map(x => Math.min(1, x) * (1 - 0.62 * way));
          // rolled round the forefinger, the thumb is what sends it: thrown out straight as the razor goes, and back
          // down on it as it comes home
          if (ro > 0.001) { const rt = this._rt || (this._rt = [0, 0, 0, 0, 0, 0]); for (let i = 0; i < 6; i++) rt[i] = (gr.thumb[i] || 0) * (i < 4 ? 1 - 0.8 * ro : 1); tgt.thumb = rt; tgt.thumbK = 1 - Math.exp(-dt * 45); }
        } } }
      // on an upright phone the picture is narrow: the handheld is held far enough off that its whole width is in it
      if (what === 'device' && this.deviceUp && this.cam.aspect < 1) { const need = 0.074 / (Math.tan(this.cam.fov * Math.PI / 360) * this.cam.aspect * 0.88); if (-tgt.pos.z < need) { const k = need / -tgt.pos.z; tgt.pos.multiplyScalar(k); } }
      if (what === 'device' && this.deviceUp && this.cam.aspect < 1) tgt.pos.y += 0.075 * (1 - this.cam.aspect);   // a phone held upright: the handheld a little higher, its screen in the middle of the tall picture
      // and at rest it is held nearer by as much as the view opened up, so its screen stays big enough to read
      if (what === 'device' && !this.deviceUp && this.wide > 1) { tgt.pos.multiplyScalar(1 / this.wide); tgt.pos.y += 0.05; }
      // a phone's buttons stand in a column up the right edge: the handheld is held clear of them
      if (what === 'device' && this.rightInset) tgt.pos.x -= this.rightInset * -tgt.pos.z * Math.tan(this.cam.fov * Math.PI / 360) * this.cam.aspect;
      // coming up from below and going back down
      if (am < 0.999 && what !== 'razor') { const d = arm.target(POSES.down, xs); tgt.pos.lerp(d.pos, 1 - ease(am)); tgt.quat.slerp(d.quat, 1 - ease(am)); }
      const still = what === 'device' && this.deviceUp ? 0.25 : 1, sg = arm.sg;
      this._add.set(
        // (each hand has only its own small unsteadiness; the walk and the turn move the whole viewmodel, above)
        Math.sin(tm * 0.9 + sg) * 0.0016 * still + Math.sin(ph + (sg > 0 ? 0 : 1.2)) * 0.0015 * st * still,
        Math.sin(tm * 1.3 + sg * 2) * 0.002 * still - (1 - Math.min(1, am * 1.2)) * 0.03,
        Math.sin(tm * 0.7 + sg * 3) * 0.0012 * still);
      // the flick that opens the lid and the snap that shuts it go through the whole hand
      let quick = 0;
      if (Fd && Fd.side === side && what === 'lighter') {
        const T = Fd.t, j = (t0, a) => { const x = (T - t0) / 0.07; return x > -1 && x < 3 ? a * Math.exp(-x * x) * Math.cos(x * 2.2) : 0; };
        this._add.y += j(0.65, 0.007) + j(ZC + 0.12, -0.008) + j(1.0, -0.0025) + j(1.33, -0.0035); this._add.x += j(0.65, -0.003);
        // the wrist: a small kick back as the lid is thrown open, the wheel's push each time it is rolled, and the
        // flick that shuts it: the lighter's head swung over toward its open side and stopped dead, so the lid goes on
        const x = (T - ZC) / 0.11, shut = x <= 0 ? 0 : x < 1 ? -0.62 * x * x : -0.62 * Math.exp(-(x - 1) * 1.5) * Math.cos((x - 1) * 1.1);
        const ang = shut + 0.16 * Math.exp(-Math.pow((T - 0.68) / 0.07, 2)) - 0.07 * Math.exp(-Math.pow((T - 1.0) / 0.06, 2)) - 0.09 * Math.exp(-Math.pow((T - 1.33) / 0.06, 2));
        if (ang && T > 0.45) {
          this.scene.updateMatrixWorld(true);
          const ax = this._w.set(0, 0, 1).transformDirection(this.props.lighter.matrixWorld).applyQuaternion(this.rig.getWorldQuaternion(this._zq).invert());
          tgt.quat.premultiply(this._zq.setFromAxisAngle(ax, ang));
        }
        if (T > 0.45 && T < ZC + 0.55) quick = 30;
      }
      if (what === 'cig' && this.cig.phase === 'tap' && this.cig.t < 0.44) this._add.y -= 0.011 * Math.max(0, Math.sin(this.cig.t / 0.22 * Math.PI * 2));
      // the flame is brought to the cigarette's end, wherever the other hand has it: the lighter hand is nudged each
      // frame by how far its flame still is from just under that end
      if (steer) { L.fix = L.fix || new THREE.Vector3(); tgt.pos.add(L.fix); }
      // the cigarette's filter is brought to his lips: the hand is moved by how far the filter's end still is from them
      const atMouth = what === 'cig' && pose === POSES.cigMouth, mf = this.mouthFix || (this.mouthFix = { Right: new THREE.Vector3(), Left: new THREE.Vector3() });
      if (atMouth) tgt.pos.add(mf[side]);
      if (taking) { K.fix = K.fix || new THREE.Vector3(); tgt.pos.add(K.fix);
        // (once the thumb and forefinger have it, it is drawn out the way it lies)
        if (K.taken) tgt.pos.addScaledVector(K.out, TAKE.pull * ease((KT - K.at - 0.22) / 0.55)); }
      // the thumb and forefinger: apart as they come down either side of the filter, shut on it, and apart again
      // when his lips have it
      if (pinching || (K && what === 'cig' && K.lips && KT < K.lips + 0.22)) {
        const o = K.lips ? 1 : K.taken ? 1 - ease((KT - K.at) / 0.13) : 1;
        const pj = this._pj || (this._pj = [0, 1, 2, 3].map(() => [0, 0, 0])), pt = this._pt || (this._pt = [0, 0, 0, 0, 0, 0]);
        for (let f = 0; f < 4; f++) for (let i = 0; i < 3; i++) pj[f][i] = PINCHED.j[f][i] * (f === 0 ? 1 - PINCHED.open * o : 1);
        for (let i = 0; i < 6; i++) pt[i] = PINCHED.t[i]; pt[0] -= PINCHED.topen * o;
        tgt.joints = pj; tgt.thumb = pt; tgt.thumbK = 1 - Math.exp(-dt * 25);
      }
      // to his lips: the hand is turned by as much as brings the filter round to face him, and no more
      if (K && what === 'cig' && pose === POSES.cigLips) {
        if (!K.hq) { this.scene.updateMatrixWorld(true);
          const x = this.props.cig.getWorldQuaternion(new THREE.Quaternion()).premultiply(this.rig.getWorldQuaternion(this._zq).invert());
          const now = new THREE.Vector3(1, 0, 0).applyQuaternion(x), to = new THREE.Vector3(LIPS[0] * arm.sg, LIPS[1], LIPS[2]).normalize();
          K.hq = new THREE.Quaternion().setFromUnitVectors(now, to).multiply(arm.cur.quat); K.lfix = new THREE.Vector3(); }
        tgt.quat.copy(K.hq); tgt.pos.add(K.lfix);
      }
      // (the pack is given a small shake, and one of them stands up out of the rest)
      if (K && what === 'pack') this._add.y += 0.01 * Math.exp(-Math.pow((KT - 0.6) / 0.05, 2)) - 0.004 * Math.exp(-Math.pow((KT - 0.72) / 0.06, 2));
      // the hand's own life: breathing in the fingers, and now and then something it does with what it holds
      tgt.dt = dt;
      const free = !K && !(L && L.side === side) && !(Fd && Fd.side === side) && !looking && !quick && !steer;
      const calm = free && (what === 'torch' || what === 'device' || (what === 'cig' && this.cig.phase === 'rest'));
      tgt.smooth = LIFE.on && free && what !== 'razor' && !(what === 'cig' && this.cig.phase === 'tap') && !(atMouth && !LIFE.mouthSmooth);
      tgt.settle = LIFE.on && free && what !== 'razor' && what !== 'cig';
      if (LIFE.on && dt > 0 && what && what !== 'razor') this.life(side, what, dt, tm, calm, tgt, arm);
      arm.update(tgt, 1 - Math.exp(-dt * (K ? TAKE.speed : 1) * (quick ? quick : what === 'razor' ? 60 : looking ? 13 : what === 'cig' ? (this.cig.phase === 'tap' ? 22 : taking ? 9 : pose === POSES.cigLips ? 7 : 5) : 9)), this._add);
      if (what === 'cig') this.placeCig(arm);
      // the hand that takes one is brought to the cigarette standing out of the pack, until the place between its
      // two fingers is where that cigarette is; then it is in the fingers, and no longer in the pack
      if (pinching && dt > 0) {
        this.scene.updateMatrixWorld(true);
        const cig = this.props.cig, x = this._tx || (this._tx = new THREE.Vector3()), pp = this._pp || (this._pp = new THREE.Vector3());
        // (the place between the pads of the thumb and the forefinger)
        arm.fingers[0][2].b.localToWorld(pp.copy(arm.tips[0])); pp.add(arm.thumb[2].b.localToWorld(x.copy(arm.thumbTip))).multiplyScalar(0.5);
        if (!K.taken) {
          // the hand is brought over the one that stands out, until that place is on its filter
          const up = x.set(0, 1, 0).transformDirection(this.props.pack.matrixWorld);
          const gap = this.proud.getWorldPosition(this._w).addScaledVector(up, (0.042 - TAKE.at) * this.proud.getWorldScale(this._v).x).sub(pp);
          if (KT > 0.6) K.fix.addScaledVector(this._v.copy(gap).applyQuaternion(this.rig.getWorldQuaternion(this._zq).invert()), 0.1).clampLength(0, 0.3);
          if (KT > 1.0 && (gap.length() < 0.004 || KT > 1.9)) { K.taken = true; K.at = KT; this.proud.visible = false; cig.visible = true; if (this.onSound) this.onSound('take');
            // (which way out of the pack is, as he sees it; and how it lies in the hand that now has it)
            K.out = new THREE.Vector3(0, 1, 0).transformDirection(this.props.pack.matrixWorld).applyQuaternion(this.rig.getWorldQuaternion(this._zq).invert());
            K.rel = this.proud.getWorldQuaternion(new THREE.Quaternion()).premultiply(cig.parent.getWorldQuaternion(this._zq).invert()); }
        }
        if (K.taken) {
          cig.quaternion.copy(K.rel);
          cig.position.copy(cig.parent.worldToLocal(pp)).addScaledVector(x.set(1, 0, 0).applyQuaternion(K.rel), 0.042 - TAKE.at);
          if (pose === POSES.cigLips) {
            // its filter is brought to his lips, and they take it
            cig.updateMatrixWorld(true);
            const d = this._w.set(MOUTH[0], MOUTH[1], MOUTH[2]).sub(this.rig.worldToLocal(cig.localToWorld(this._v.set(-0.042, 0, 0))));
            K.lfix.addScaledVector(d, 0.12).clampLength(0, 0.3);
            if (KT > K.at + TAKE.draw + 0.5 && (d.length() < 0.005 || KT > K.at + TAKE.draw + 1.5)) { K.lips = KT;
              K.lp = this.rig.worldToLocal(cig.getWorldPosition(new THREE.Vector3()));
              K.lq = cig.getWorldQuaternion(new THREE.Quaternion()).premultiply(this.rig.getWorldQuaternion(this._zq).invert()); }
          }
        }
      }
      if (atMouth && dt > 0 && am > 0.9 && arm.cur.spd < 0.15) {
        this.scene.updateMatrixWorld(true);
        const end = this.rig.worldToLocal(this.props.cig.localToWorld(this._v.set(-0.042, 0, 0)));
        mf[side].addScaledVector(this._w.set(MOUTH[0], MOUTH[1], MOUTH[2]).sub(end), 0.12).clampLength(0, 0.2);
      }
      // in his lips it stays where they have it, while the hand lets go and comes back to it with the first two
      // fingers, the way it is held to be smoked
      if (K && what === 'cig' && K.lips && dt > 0) {
        const cig = this.props.cig, q = this._tq || (this._tq = new THREE.Quaternion());
        this.scene.updateMatrixWorld(true);
        const lp = cig.parent.worldToLocal(this.rig.localToWorld(this._w.copy(K.lp)));
        q.copy(K.lq).premultiply(this.rig.getWorldQuaternion(this._zq)).premultiply(cig.parent.getWorldQuaternion(this._zq).invert());
        if (!K.re && KT > K.lips + TAKE.back) K.re = KT;
        const s = K.re ? ease((KT - K.re) / 0.25) : 0;
        cig.position.copy(lp.lerp(cig.position, s)); cig.quaternion.copy(q.slerp(cig.quaternion, s));
      }
      // the razor's blade on its pin, and the razor turned in the fingers
      if (what === 'razor' && this.blade && this.razorBase) {
        this.blade.rotation.z = (180 - this.knife.blade) * Math.PI / 180;
        const pv = this.knife.pivot, ro = this.knife.roll, R_ = this.props.razor, sp = this.knife.spin * Math.PI / 180;
        if (ro < 0.001) {
          R_.quaternion.copy(this.razorBase).multiply(this._qz.setFromAxisAngle(this._z, sp));
          // (turned about a place on its handle: that place stays where it was in the hand)
          R_.position.copy(this.razorAt).add(this._v.set(pv, 0, 0).applyQuaternion(this.razorBase)).sub(this._w.set(pv, 0, 0).applyQuaternion(R_.quaternion));
        } else {
          // out on the forefinger: it lies across the finger's middle bone, flat against it, and goes round the finger
          // as round an axle (the finger's own line is the axis, the handle stands off it by the finger's thickness)
          const t = this._rk || (this._rk = { a: new THREE.Vector3(), b: new THREE.Vector3(), d: new THREE.Vector3(), x: new THREE.Vector3(), z: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), y: new THREE.Vector3(0, 1, 0) });
          this.scene.updateMatrixWorld(true);
          const F = arm.fingers[0], par = R_.parent;
          par.worldToLocal(F[1].b.getWorldPosition(t.a)); par.worldToLocal(F[2].b.getWorldPosition(t.b));
          t.d.copy(t.b).sub(t.a).normalize(); t.a.lerp(t.b, 0.45);
          if (t.p.set(0, 1, 0).applyQuaternion(this.razorBase).dot(t.d) < 0) t.d.negate();
          t.x.set(1, 0, 0).applyQuaternion(this.razorBase); t.x.addScaledVector(t.d, -t.x.dot(t.d)).normalize();
          t.z.crossVectors(t.x, t.d);
          const s = t.p.copy(this.razorAt).sub(t.a).dot(t.z) >= 0 ? 1 : -1;
          t.q.setFromRotationMatrix(t.m.makeBasis(t.x, t.d, t.z)).multiply(this._qz.setFromAxisAngle(t.y, sp));
          t.b.copy(t.a).sub(t.p.set(pv, 0, -s * ROLL_OFF).applyQuaternion(t.q));
          R_.position.copy(this.razorAt).lerp(t.b, ro); R_.quaternion.copy(this.razorBase).slerp(t.q, ro);
        }
      }
      if (steer && dt > 0) { this.scene.updateMatrixWorld(true); this.tip.getWorldPosition(this._v); this.flame.getWorldPosition(this._w); L.fix.addScaledVector(this._v.sub(this._w).add(new THREE.Vector3(0, -0.014 * VM, -0.004 * VM)), 0.2); L.fix.clampLength(0, 0.12 * VM); }
    }
    // the ember and its ash, the way a drawn cigarette burns: the ember a dull red point that breathes and flickers,
    // flaring to bright orange with a bloom round it on the draw; the paper burning back all the while, faster on the
    // draw; the ash growing grey and long behind the ember until it is tapped off or falls of itself
    if (this.ember) {
      const c = this.cig;
      this.burn.value += (0.039 - 0.042 * Math.min(1, c.burn || 0) - this.burn.value) * Math.min(1, dt * 6); this.tip.position.x = this.burn.value;
      const al = c.ash || 0.002;
      this.ash.scale.y = Math.max(0.2, al / 0.006); this.ash.position.x = 0.0012 + al / 2; this.ash.rotation.z = -Math.PI / 2 - Math.min(0.3, al * 16);
      const flick = Math.sin(tm * 9.1) * Math.sin(tm * 3.7) * 0.5 + Math.sin(tm * 23) * 0.2;
      const litK = smoking ? (c.lit ?? 1) : 0;
      const e = (0.32 + 0.12 * flick + 2.4 * drawing) * litK;
      this.ember.material.color.setRGB(1.0 * (0.5 + e), 0.3 * (0.2 + e), 0.08 * e);
      this.halo.visible = litK > 0.02; this.ember.visible = litK > 0.02; this.ash.visible = litK > 0.5; this.halo.scale.setScalar(0.011 + 0.006 * flick + 0.03 * drawing); this.halo.material.opacity = 0.35 + 0.5 * Math.min(1, drawing * 1.4);
      this.ember.updateWorldMatrix(true, false); this.ember.getWorldPosition(this.glow.position);
      this.glow.intensity = (0.012 + 0.1 * drawing) * litK;
      this.screenGlow.intensity = this.left === 'device' ? 0.02 : 0;
      if (this.left === 'device') this.props.device.getWorldPosition(this.screenGlow.position).add(this._v.set(0, 0.02, 0.06));
      // the tapped-off ash, falling: slowly, turning, as a flake does
      if (this.ashBit.visible) {
        this.ashFall += dt; this.ashVel.y -= 1.6 * dt; this.ashVel.x += Math.sin(this.ashFall * 11) * 0.25 * dt;
        this.ashBit.position.addScaledVector(this.ashVel, dt); this.ashBit.rotation.x += dt * 5; this.ashBit.rotation.z += dt * 3.1;
        if (this.ashFall > 1.4) this.ashBit.visible = false;
      }
      // the line of smoke, from the ember's place in the world (not while he draws on it: then it goes the other way)
      let from = null;
      if (smoking && litK >= 1 && c.phase !== 'draw' && this.amount.Right + this.amount.Left > 0.85) { this.ember.getWorldPosition(this._w); from = this.worldOf(this._w); }
      if (dt > 0) this.wisp.update(dt, from, this.camera.position);
    }
    const col = this.breath.mat.uniforms.uColor.value.copy(fogColor).lerp(this._c || (this._c = new THREE.Color(1, 1, 1)), 0.5).multiplyScalar(0.25 + 0.75 * ambient);
    this.wisp.mat.uniforms.uColor.value.copy(col).multiplyScalar(1.15);
    this.sparks.update(dt, 0.02, 1.2); this.breath.update(dt, 0.025, 0.8, 1.6);
    const hgt = this.scene.userData.h || 800; this.sparks.mat.uniforms.uScale.value = hgt * 0.9; this.breath.mat.uniforms.uScale.value = hgt * 0.75;
  }

  // A thumb pressed on the handheld's buttons: a page turned, a letter typed (strength 0..1)
  press(k = 1) { this.pressT = 0; this.pressK = k; }

  // THE HANDS' OWN LIFE. A hand holding a thing is never a statue: its fingers breathe a little, each in its own
  // time, and every few seconds it does something with the thing, the small idle play of a hand. What it does
  // depends on the thing:
  //   torch:   it takes a fresh hold (the fingers let go a little one after another, the wrist rolls, they shut
  //            on it again), or the thumb taps its body twice, or the beam is swept slowly over the walls and back
  //   handheld: the fingers behind it drum on its back, or the thumb rubs across its face
  //   cigarette, at rest between drags: the thumb comes over to the filter and the two fingers roll it
  // calm: nothing else is going on with this hand (no timeline, not on its way somewhere). Writes tgt.flex, tgt.tflex
  // and turns tgt.quat and moves this._add by what it does this instant.
  life(side, what, dt, tm, calm, tgt, arm) {
    const S = this.lifeS || (this.lifeS = { Right: { t: 0, next: 3, ev: null, et: 0, was: null }, Left: { t: 0, next: 4.5, ev: null, et: 0, was: null } });
    const s = S[side], sg = arm.sg, f = s.flex || (s.flex = [0, 0, 0, 0]), th = s.th || (s.th = [0, 0, 0, 0, 0, 0]);
    const bump = (x, w) => x > 0 && x < w ? Math.pow(Math.sin(Math.PI * x / w), 2) : 0;
    if (s.was !== what) { s.was = what; s.ev = null; s.t = 0; s.next = LIFE.every[0] * 0.6 + Math.random() * 2; }
    th.fill(0);
    // breathing: each finger in its own slow time, a little more in the ones that are not doing the holding
    const up = what === 'device' && this.deviceUp;
    for (let i = 0; i < 4; i++) f[i] = LIFE.breathe * (up ? 0.4 : 1) * (0.6 + 0.2 * i) * Math.sin(tm * (0.55 + 0.11 * i) + i * 1.9 + sg);
    th[1] = LIFE.breathe * 0.6 * Math.sin(tm * 0.47 + 2.3 + sg);
    // now and then, something of its own
    if (calm) { s.t += dt; if (!s.ev && s.t > s.next && arm.cur.spd < 0.05) {
      const pick = { torch: ['regrip', 'tap', 'sweep'], device: ['drum', 'rub'], cig: ['roll'] }[what];
      if (pick) { s.ev = pick[Math.floor(Math.random() * pick.length)]; s.et = 0; }
    } }
    if (s.ev && !calm) s.ev = null;                      // anything else that comes along takes the hand from it
    let roll = 0, yaw = 0;
    if (s.ev) {
      const t = s.et += dt;
      if (s.ev === 'regrip') {
        // the fingers let go a little, forefinger first, as the wrist rolls under the thing; then they shut on it
        // again, the little finger last and a touch tighter, and ease off to how they hold it
        for (let i = 0; i < 4; i++) f[i] += -0.32 * bump(t - 0.06 * i, 0.5) + 0.08 * bump(t - 0.45 - 0.05 * i, 0.35);
        th[0] -= 0.12 * bump(t - 0.05, 0.55); th[2] -= 0.3 * bump(t - 0.05, 0.55); roll = 0.16 * bump(t, 0.9);
        this._add.y += 0.004 * bump(t - 0.1, 0.7);
        if (t > 1.0) s.ev = null;
      } else if (s.ev === 'tap') {
        // the thumb (the part of a fist round the torch that he can see) lifted off the fingers and let fall on
        // the torch's body, twice, the fist answering each tap
        const u = bump(t, 0.26) + bump(t - 0.32, 0.26);
        th[0] -= 0.25 * u; th[2] -= 0.45 * u; th[3] -= 0.35 * u; f[0] += 0.05 * u;
        this._add.y -= 0.0018 * (bump(t - 0.2, 0.12) + bump(t - 0.52, 0.12));
        if (t > 0.7) s.ev = null;
      } else if (s.ev === 'sweep') {
        // the torch's head turned slowly one way and the other, the beam going over the walls, and back to the path
        yaw = 0.16 * Math.sin(Math.min(1, t / 2.2) * Math.PI * 2) * bump(t, 2.2) * 1.2; roll = 0.05 * bump(t, 2.2);
        for (let i = 0; i < 4; i++) f[i] += 0.04 * bump(t, 2.2);
        if (t > 2.2) s.ev = null;
      } else if (s.ev === 'drum') {
        // the fingers behind it drum on its back, the little finger first, twice over
        for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) f[3 - i] += -0.34 * bump(t - r * 0.42 - i * 0.075, 0.14);
        if (t > 1.0) s.ev = null;
      } else if (s.ev === 'rub') {
        // the thumb swept across its face and back, pressing as it goes
        th[4] += 0.16 * Math.sin(Math.min(1, t / 1.2) * Math.PI * 2) * bump(t, 1.2) * 2; th[3] += 0.12 * bump(t, 1.2);
        if (t > 1.2) s.ev = null;
      } else if (s.ev === 'roll') {
        // the thumb comes over onto the filter, the two fingers roll it a little back and forth, the others curl in
        const e = bump(t, 1.5), w = Math.sin(t * 9) * e;
        th[0] += 0.28 * e; th[2] += 0.2 * e; th[3] += 0.15 * e;
        f[0] += 0.09 * w; f[1] -= 0.09 * w; f[2] += 0.18 * e; f[3] += 0.2 * e;
        if (t > 1.5) s.ev = null;
      }
      if (!s.ev) { s.t = 0; s.next = LIFE.every[0] + Math.random() * (LIFE.every[1] - LIFE.every[0]); }
    }
    // a thumb on the handheld's buttons: pressed in and let up, the handheld giving a little under it
    if (what === 'device' && this.pressT !== undefined && this.pressT < 0.3) {
      this.pressT += dt; const p = bump(this.pressT, 0.17) * (this.pressK || 1);
      th[3] += 0.4 * p; th[2] += 0.22 * p; this._add.z -= 0.003 * p; this._add.y -= 0.0015 * p;
    }
    if (roll) {
      // (about the line the knuckles point along, in the camera's own space)
      const ax = this._w.set(1, 0, 0).applyMatrix4(arm._m.makeRotationFromQuaternion(tgt.quat).multiply(arm.local)).normalize();
      tgt.quat.premultiply(this._zq.setFromAxisAngle(ax, roll * sg));
    }
    if (yaw) tgt.quat.premultiply(this._zq.setFromAxisAngle(this._w.set(0, 1, 0), yaw * sg));      // (turned about the up of the view)
    tgt.flex = f; tgt.tflex = th;
  }

  // a place in the hands' own picture, as a place in the world that shows at the same spot on the screen
  worldOf(v) {
    const k = Math.tan(this.camera.fov * Math.PI / 360) / Math.tan(this.cam.fov * Math.PI / 360);
    v.x *= k; v.y *= k;
    return v.applyMatrix4(this.camera.matrixWorld);
  }
  // the ash lets go: what had gathered behind the ember falls away
  dropAsh() {
    const c = this.cig; if ((c.ash || 0) < 0.004) return;
    this.ash.updateWorldMatrix(true, false); this.ash.getWorldPosition(this.ashBit.position); this.ash.getWorldQuaternion(this.ashBit.quaternion);
    this.ashBit.scale.set(1, Math.max(0.3, c.ash / 0.006), 1); this.ashBit.visible = true; this.ashFall = 0;
    this.ashVel.set((Math.random() - 0.5) * 0.05, -0.02, (Math.random() - 0.5) * 0.03);
    c.ash = 0.0015;
  }

  // The smoking itself, paced as it is drawn: a long rest with the line of smoke climbing; the hand up, unhurried;
  // the draw, the ember flaring and a spark or two lifting off it; the hand away; a held breath; the long breath
  // out, a stream that goes forward and up and billows; the ash tapped off; rest again. Returns how hard he is
  // drawing (0..1)
  smoke(dt, player) {
    const c = this.cig;
    if (c.phase === 'light') return 0;                    // being lit: update() runs that
    c.t += dt;
    let drawing = 0;
    const before = c.burn;
    c.burn += dt / 190;                                   // it smoulders away on its own
    if (c.phase === 'rest') {
      if (c.ash > 0.015) this.dropAsh();                  // left too long, the ash falls of itself
      if (c.burn >= 1) { this.stub(); return 0; }
      if (c.t > c.next) { c.phase = 'up'; c.t = 0; }
    }
    else if (c.phase === 'up' && c.t > 0.95) { c.phase = 'draw'; c.t = 0; if (this.onSound) this.onSound('draw'); }
    else if (c.phase === 'draw') {
      drawing = Math.pow(Math.sin(Math.min(1, c.t / 2.0) * Math.PI), 0.7);
      c.burn += dt / 2.0 * 0.075;
      c.sp = (c.sp || 0) + dt;
      if (c.sp > 0.28 && drawing > 0.4) {
        c.sp = 0; this.ember.getWorldPosition(this._v);
        this.sparks.emit(this._v, this._w.set((Math.random() - 0.5) * 0.08, 0.05 + Math.random() * 0.07, (Math.random() - 0.5) * 0.05), 0.5 + Math.random() * 0.4, 0.0022);
      }
      if (c.t > 2.0) { c.phase = 'away'; c.t = 0; }
    }
    else if (c.phase === 'away' && c.t > 1.0) { c.phase = 'hold'; c.t = 0; }
    else if (c.phase === 'hold' && c.t > 0.55) { c.phase = 'out'; c.t = 0; if (this.onSound) this.onSound('exhale'); }
    else if (c.phase === 'out') {
      // breathed out in one long stream, forward and a little up, into the air of the place, where it billows and hangs
      c.e = (c.e || 0) + dt;
      const k = Math.pow(Math.sin(Math.min(1, c.t / 2.8) * Math.PI), 0.6);
      if (c.e > 0.028) {
        c.e = 0;
        const cam = this.camera, f = this._v.set(0, 0, -1).applyQuaternion(cam.quaternion), u = this._w.set(0, 1, 0).applyQuaternion(cam.quaternion);
        const p = new THREE.Vector3().copy(cam.position).addScaledVector(f, 0.2).addScaledVector(u, -0.085);
        const sp = (0.3 + 1.3 * Math.random() * Math.random()) * (0.35 + 0.65 * k);   // some of it shoots ahead, most hangs back: a stream, not a ball
        const v = new THREE.Vector3().copy(f).addScaledVector(u, 0.16).multiplyScalar(sp); v.x += (Math.random() - 0.5) * 0.22; v.y += (Math.random() - 0.5) * 0.16; v.z += (Math.random() - 0.5) * 0.22;
        v.x += player.vel.x * 0.6; v.z += player.vel.z * 0.6;
        this.breath.emit(p, v, 3.4 + Math.random() * 3.0, 0.06 + 0.1 * Math.random());
      }
      if (c.t > 2.8) { c.phase = 'tap'; c.t = 0; c.tapped = false; }
    }
    else if (c.phase === 'tap') {
      if (!c.tapped && c.t > 0.1) { c.tapped = true; this.dropAsh(); if (this.onSound) this.onSound('ash'); }
      if (c.t > 0.7) { c.phase = 'rest'; c.t = 0; c.next = 6 + Math.random() * 5; c.drags++; }
    }
    c.ash += (c.burn - before) * 0.042 * 0.9;             // what burns becomes ash behind the ember
    return drawing;
  }
}
