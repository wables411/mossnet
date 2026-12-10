// Ambience true to the location: field recordings where they exist, synthesis where they do not.
// A wind bed, leaf gusts, rain when it rains, drips through a reverb that
// is long in tunnels and short under trees (with their echo there), a stream
// that gets louder as you near it and still water that laps as you wade it,
// footsteps for wet earth, dry earth, stone, mud and water in several
// variants each (never the same one twice running, deeper water louder), the
// animals that live in that place (never the same call twice running), and a
// gentle limiter on the master so stacked calls and splashes never clip.

// The close layer over all this (sound placed in space round the head, the hands, touch, stillness, the one
// scale of each place) is asmr.js, which adds its methods to the class below.
import { installAsmr } from './asmr.js?v=371513c5';

// field recordings (CC0 / public domain, see README): beds that loop, and calls
const CLIPS = {
  stream: 'audio/stream.mp3', trickle: 'audio/trickle.mp3', rain: 'audio/rain.mp3',
  raven: ['audio/raven1.mp3', 'audio/raven2.mp3'], elk: ['audio/elk.mp3'], frog: ['audio/frog1.mp3', 'audio/frog2.mp3'],
  pigeon: ['audio/pigeon.mp3'], chaffinch: ['audio/chaffinch.mp3'], sheep: ['audio/sheep1.mp3', 'audio/sheep2.mp3'],
};

// footfalls and small sounds of the forest floor, recorded (Forest Floor Foley Vol. 1 by Benjamin Kirk, see README):
// a handful of takes of each, laid over the synthesis below
const FOLEY = { leaf: 8, path: 6, gravel: 8, grass: 5, wood: 4, twig: 6, root: 4, rustle: 4, cone: 2 };

// footsteps: how loud the recorded take of each ground is (a take is evened first: see loadFoley), the splash of
// water, the small synthesised detail, and one number over all of it
const STEP = { vol: 0.35, wet: 0.55, dry: 0.5, rock: 0.45, mud: 9, water: 2.6, detail: 0.5 };

// what to multiply a recorded take by so it is as loud as any other take: by the loudest quarter of a second in
// its first 0.4 s (the part of it a step plays)
function evenGain(b) {
  const d = b.getChannelData(0).subarray(0, Math.floor(b.sampleRate * 0.4)), w = Math.floor(b.sampleRate * 0.25), hop = Math.floor(w / 4);
  let best = 0;
  for (let i = 0; i + w <= d.length || i === 0; i += hop) { let e = 0; const end = Math.min(d.length, i + w); for (let j = i; j < end; j++) e += d[j] * d[j]; best = Math.max(best, e / w); }
  const rms = Math.sqrt(best);
  return rms > 1e-4 ? Math.max(0.3, Math.min(3, 0.07 / rms)) : 1;
}

// --- the last thing before the speakers. Three parts, in this order:
//   1. a fixed gain (what the old pair of compressors added to everything quiet: the levels through this file were
//      set by ear with that in place, and are kept);
//   2. one limiter that only wakes for a real pile-up (an owl on a splash on the stream). The pair it replaces sat
//      on the sound all the time: their knee began so low that every footstep pulled the whole forest down for a
//      quarter of a second and let it up again, twice a second, as far as the walk went;
//   3. a soft ceiling: a curve that is a straight line up to three quarters of full scale and bends over to just
//      under full above it. Whatever arrives, however stacked, nothing leaves louder than the speakers can carry,
//      and nothing is ever cut off square (which is the crackle).
// A compressor adds a gain of its own to make up for what it takes off; how much is not something the browser
// says, so it is measured once, on a compressor like ours with nothing loud going through it, and taken back out.
const LIMITER = { threshold: -6, knee: 6, ratio: 12, attack: 0.002, release: 0.1 };
const TRIM = 1.81, CEIL_IN = 4;      // (CEIL_IN: the ceiling's curve covers this many times full scale coming in)
let makeUp = 0;
(async () => {
  try {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return;
    const oc = new OC(1, 24000, 48000), o = oc.createOscillator(), g = oc.createGain(), c = oc.createDynamicsCompressor();
    o.frequency.value = 440; g.gain.value = 0.01; Object.entries(LIMITER).forEach(([k, v]) => { c[k].value = v; });
    o.connect(g).connect(c).connect(oc.destination); o.start();
    const d = (await oc.startRendering()).getChannelData(0); let pk = 0; for (let i = 12000; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
    if (pk > 0.002 && pk < 0.2) makeUp = pk / 0.01;
  } catch { /* no offline context: the guess below stands */ }
})();
function softCeiling() {
  const n = 8193, c = new Float32Array(n), K = 0.75, R = 0.22;
  for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * CEIL_IN, a = Math.abs(x); c[i] = a <= K ? x : Math.sign(x) * (K + R * Math.tanh((a - K) / R)); }
  return c;
}

export class Ambience {
  constructor() { this.ctx = null; this.master = null; this.started = false; this.muted = false; this.profile = null; this.ground = 'wet'; this.clips = new Map(); this.beds = {}; }

  // fetch and decode one recording, once
  clip(url) {
    if (this.clips.has(url)) return this.clips.get(url);
    const p = fetch(url).then(r => r.arrayBuffer()).then(b => this.ctx.decodeAudioData(b)).catch(() => null);
    this.clips.set(url, p);
    return p;
  }
  // the recorded takes, fetched once the sound is on; until one has come the synthesis stands alone
  loadFoley() {
    this.foley = {};
    for (const [name, n] of Object.entries(FOLEY)) { this.foley[name] = []; for (let i = 1; i <= n; i++) this.clip(`audio/foley/${name}${i}.mp3`).then(b => { if (b) { b.even = evenGain(b); this.foley[name].push(b); } }); }
  }
  // one take of a kind, never the same one twice running; returns false if none has come yet
  // o.even: the takes of a kind are brought to one loudness (they were recorded 10 dB apart); o.len: no longer than
  // this, faded out (some takes are two movements); o.lowpass: duller
  foleyPlay(name, dest, gain = 0.5, rate = 1, when = 0, o = {}) {
    const list = this.foley && this.foley[name]; if (!this.started || !list || !list.length) return false;
    this.foleyLast = this.foleyLast || {};
    let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === this.foleyLast[name]) i = (i + 1) % list.length;
    this.foleyLast[name] = i;
    const s = this.ctx.createBufferSource(); s.buffer = list[i]; s.playbackRate.value = rate;
    const t = this.ctx.currentTime + when, g = this.ctx.createGain(), lvl = gain * (o.even ? list[i].even || 1 : 1); g.gain.value = lvl;
    if (o.len && list[i].duration / rate > o.len) { g.gain.setValueAtTime(lvl, t + o.len * 0.6); g.gain.linearRampToValueAtTime(0, t + o.len); }
    let head = s;
    if (o.lowpass) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lowpass; f.Q.value = 0.5; s.connect(f); head = f; }
    head.connect(g).connect(dest || this.master); s.start(t);
    if (o.len) s.stop(t + o.len + 0.02);
    return true;
  }
  // the mushroom (trip.js): an echo on everything and a low hum under it, by how strong it is. way (-1..1, main.js
  // wayShown): turned toward the way out a warm open chord swells and shimmers; turned from it, a low rough grind
  setTrip(k, way = 0) {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    if (!this.tripFx) {
      if (k <= 0.001) return;
      const send = ctx.createGain(); send.gain.value = 0;
      const dl = ctx.createDelay(1.5); dl.delayTime.value = 0.41;
      const fb = ctx.createGain(); fb.gain.value = 0.52;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      this.masterFilter.connect(send); send.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(this.limiter);
      const hum = ctx.createGain(); hum.gain.value = 0; hum.connect(this.limiter);
      const oscs = [55, 82.6, 110.4].map(f => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(hum); o.start(); return o; });
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13; const lg = ctx.createGain(); lg.gain.value = 0.1; lfo.connect(lg); lg.connect(fb.gain); lfo.start();      // the echo swells and thins
      // the light: an open major chord, each voice a pair a little apart so it beats slowly, through a soft top
      const glory = ctx.createGain(); glory.gain.value = 0;
      const gf = ctx.createBiquadFilter(); gf.type = 'lowpass'; gf.frequency.value = 2400; gf.Q.value = 0.3;
      glory.connect(gf); gf.connect(this.limiter); gf.connect(send);
      for (const f of [220, 277.18, 329.63, 440, 554.37, 659.25]) for (const d of [-1.2, 1.2]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f + d * (f / 440); const g = ctx.createGain(); g.gain.value = f > 400 ? 0.11 : 0.16; o.connect(g); g.connect(glory); o.start(); oscs.push(o); }
      // the way down: two low saws grinding against each other, a rumble of filtered noise, a slow throb
      const pit = ctx.createGain(); pit.gain.value = 0;
      const pf = ctx.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 220; pf.Q.value = 2.5;
      pit.connect(pf); pf.connect(this.limiter);
      for (const f of [36.7, 38.1, 55.2]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = ctx.createGain(); g.gain.value = f > 50 ? 0.25 : 0.5; o.connect(g); g.connect(pit); o.start(); oscs.push(o); }
      const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0); let br = 0;
      for (let i = 0; i < nd.length; i++) { br = (br + 0.02 * (Math.random() * 2 - 1)) / 1.02; nd[i] = br * 3.5; }
      const rumble = ctx.createBufferSource(); rumble.buffer = nb; rumble.loop = true; const rg = ctx.createGain(); rg.gain.value = 0.9; rumble.connect(rg); rg.connect(pit); rumble.start(); oscs.push(rumble);
      const throb = ctx.createOscillator(); throb.frequency.value = 0.95; const tg = ctx.createGain(); tg.gain.value = 140; throb.connect(tg); tg.connect(pf.frequency); throb.start(); oscs.push(throb);
      this.tripFx = { send, dl, hum, oscs, lfo, glory, pit };
    }
    const f = this.tripFx;
    f.send.gain.setTargetAtTime(0.55 * k, now, 0.4);
    f.hum.gain.setTargetAtTime(this.muted ? 0 : 0.035 * k, now, 0.6);
    const up = Math.max(0, Math.min(1, (way - 0.1) / 0.8)), down = Math.max(0, Math.min(1, (-way + 0.2) / 0.9));
    f.glory.gain.setTargetAtTime(this.muted ? 0 : 0.022 * k * up * up, now, 0.5);
    f.pit.gain.setTargetAtTime(this.muted ? 0 : 0.05 * k * down, now, 0.5);
    f.dl.delayTime.setTargetAtTime(0.41 + 0.12 * k * Math.sin(now * 0.17), now, 0.8);
    if (k <= 0.001 && f.send.gain.value < 0.002) { f.oscs.forEach(o => o.stop()); f.lfo.stop(); f.send.disconnect(); f.hum.disconnect(); f.glory.disconnect(); f.pit.disconnect(); this.tripFx = null; }
  }

  // a looping bed through a gain, started silent
  async bed(name, url, dest) {
    const buf = await this.clip(url);
    if (!buf || this.beds[name]) return;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = this.ctx.createGain(); g.gain.value = 0;
    src.connect(g).connect(dest); src.start(0, Math.random() * buf.duration);
    this.beds[name] = g;
    // (the rain's level is only set when a place is entered, and the first place is entered before this has come:
    // the recorded rain was silent all through the first maze and there in the second)
    if (name === 'rain' && this.profile) g.gain.setTargetAtTime(0.5 * this.profile.rain, this.ctx.currentTime, 2);
  }

  start() {
    if (this.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // (a little more buffer than the least the machine offers: the least is the first thing to run dry, as a crackle,
    // when the same machine is drawing the forest; forty-odd milliseconds is still far inside what a footstep needs)
    const LAT = +new URLSearchParams(location.search).get('lat') || 0.09;
    let ctx; try { ctx = new AC({ latencyHint: LAT }); } catch { ctx = new AC(); }
    this.ctx = ctx;
    this.started = true;
    const master = this.master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.7;
    const mf = this.masterFilter = ctx.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 20000;
    // the way out to the speakers (see LIMITER, above): gain, limiter, soft ceiling
    const trim = this.limiter = ctx.createGain(); trim.gain.value = TRIM;      // (this.limiter: where anything that skips the master comes in)
    const comp = this.comp = ctx.createDynamicsCompressor(); Object.entries(LIMITER).forEach(([k, v]) => { comp[k].value = v; });
    const unmake = ctx.createGain(); unmake.gain.value = 1 / (makeUp || 1.35) / CEIL_IN;
    const ceil = this.ceiling = ctx.createWaveShaper(); ceil.curve = softCeiling(); ceil.oversample = '2x';
    const out = this.out = ctx.createGain(); out.gain.value = 1;
    master.connect(mf).connect(trim).connect(comp).connect(unmake).connect(ceil).connect(out).connect(ctx.destination);
    this.loadFoley();

    // two reverbs: a short one for the open woods, a long one for stone rooms
    // (tried and taken back, 2026-12-05: a cheaper room made of a short burst and delay loops. Measured against
    // these it rang: narrow peaks 17 to 24 dB over its own tail where these have 8, and a step in the dying-away.
    // These are the sound of the place. They are only too dear for the sound thread when every core of the machine
    // is taken by something else.)
    const makeIR = (sec, tail) => {
      const len = Math.floor(ctx.sampleRate * sec);
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, tail) * 0.5;
      }
      return ir;
    };
    this.verbShort = ctx.createConvolver(); this.verbShort.buffer = makeIR(1.4, 2.8);
    this.verbLong = ctx.createConvolver(); this.verbLong.buffer = makeIR(3.6, 2.0);
    // the drips of a stone room go to the long reverb on their own send, however the rest of the place is mixed
    this.dripVerbSend = ctx.createGain(); this.dripVerbSend.gain.value = 0; this.dripVerbSend.connect(this.verbLong);
    this.verbIn = ctx.createGain();
    this.verbShortGain = ctx.createGain(); this.verbLongGain = ctx.createGain();
    this.verbIn.connect(this.verbShort).connect(this.verbShortGain).connect(master);
    this.verbIn.connect(this.verbLong).connect(this.verbLongGain).connect(master);
    this.verbShortGain.gain.value = 0.35; this.verbLongGain.gain.value = 0;
    this.verb = this.verbIn;

    // noise buffer (shared)
    // (it goes round: the end runs on into the beginning with no step. Made half a second longer than it is kept,
    // and that half second is faded in under the start. A step there is a soft thump in the wind every twelve seconds.)
    const nlen = Math.floor(ctx.sampleRate * 12), nx = Math.floor(ctx.sampleRate * 0.5);
    const nb = this.noise = ctx.createBuffer(1, nlen, ctx.sampleRate);
    const nd = nb.getChannelData(0), nraw = new Float32Array(nlen + nx);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < nlen + nx; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
      nraw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.08;
    }
    for (let i = 0; i < nlen; i++) { if (i < nx) { const t = i / nx; nd[i] = nraw[i] * Math.sqrt(t) + nraw[nlen + i] * Math.sqrt(1 - t); } else nd[i] = nraw[i]; }
    const loopNoise = (rate = 1) => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };

    // wind bed
    const wlp = ctx.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 240; wlp.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0.0;
    loopNoise(1).connect(wlp).connect(wg).connect(master);
    this.windGain = wg; this.windFilter = wlp;

    // leaf rustle layer (highpassed, gated by gusts)
    const lbp = ctx.createBiquadFilter(); lbp.type = 'bandpass'; lbp.frequency.value = 2600; lbp.Q.value = 0.5;
    const lg = ctx.createGain(); lg.gain.value = 0.0;
    loopNoise(1.3).connect(lbp).connect(lg).connect(master);
    this.leafGain = lg;

    // rain: a steady hiss on leaves plus a lower patter
    const rbp = ctx.createBiquadFilter(); rbp.type = 'bandpass'; rbp.frequency.value = 3200; rbp.Q.value = 0.35;
    const rg = ctx.createGain(); rg.gain.value = 0;
    loopNoise(1.7).connect(rbp).connect(rg).connect(master);
    const rlp = ctx.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 900;
    const rg2 = ctx.createGain(); rg2.gain.value = 0;
    loopNoise(0.8).connect(rlp).connect(rg2).connect(master);
    this.rainGain = rg; this.rainGain2 = rg2;

    // stream: a faint broadband trickle underneath, and the water itself as bubbles and gurgles (scheduled in update)
    const shp = ctx.createBiquadFilter(); shp.type = 'highpass'; shp.frequency.value = 1800;
    const sg = ctx.createGain(); sg.gain.value = 0;
    loopNoise(1.3).connect(shp).connect(sg); sg.connect(master);
    const spn = this.streamPan = ctx.createStereoPanner(); spn.connect(master); spn.connect(this.verbIn);
    this.streamGain = sg; this.streamLevel = 0; this.streamPanValue = 0;

    this.t = 0; this.nextGust = 3; this.nextDrip = 2; this.nextAnimal = 8; this.lastAnimal = null; this.lastStep = {}; this.wade = { depth: 0, moving: 0 };
    // the recorded beds: stream and trickle (positional, by distance), rain
    // (the stream is to one side or the other of you: main.js says where, streamAz)
    const streamBus = ctx.createGain(); streamBus.gain.value = 1;
    const sside = this.streamSide = ctx.createStereoPanner(); streamBus.connect(sside); sside.connect(master); sside.connect(this.verbIn);
    this.bed('stream', CLIPS.stream, streamBus); this.bed('trickle', CLIPS.trickle, streamBus); this.bed('rain', CLIPS.rain, master);
    this.asmrStart();
    this.voices();
    if (this.profile) this.applyProfile();
  }

  setProfile(sound, ground, weather) {
    const night = weather ? weather.night || 0 : 0;
    // who calls: the day list by day, the night list after dark, and at dusk both (the day birds' last songs, the first frogs)
    const animals = night > 0.8 ? (sound.night || sound.animals) : night > 0 ? [...(sound.animals || []), ...(sound.night || []), ...(sound.night || [])] : sound.animals;
    this.profile = { ...sound, animals, night, rain: weather ? weather.rain : 0, wind: Math.min(1, sound.wind * 0.4 + (weather ? weather.wind : 0.2) * 0.9), snow: weather ? weather.snow : 0 };
    this.ground = ground;
    this.asmrProfile(sound);
    if (this.started) this.applyProfile();
  }
  applyProfile() {
    const now = this.ctx.currentTime, p = this.profile;
    this.verbShortGain.gain.setTargetAtTime(0.25 * (1 - p.reverb * 0.5), now, 0.5);
    this.verbLongGain.gain.setTargetAtTime(0.3 * p.reverb, now, 0.5);
    if (this.dripVerbSend) this.dripVerbSend.gain.setTargetAtTime(0.9 * Math.max(0, p.reverb - 0.3), now, 0.5);
    this.lastAnimal = null;
    this.rainGain.gain.setTargetAtTime(0.012 * p.rain, now, 1.5);
    this.rainGain2.gain.setTargetAtTime(0.02 * p.rain, now, 1.5);
    if (this.beds.rain) this.beds.rain.gain.setTargetAtTime(0.5 * p.rain, now, 2);
    this.nextAnimal = this.t + 4 + Math.random() * 8;
    // snow muffles the place
    if (this.masterFilter) this.masterFilter.frequency.setTargetAtTime(p.snow > 0 ? 4500 - 2500 * p.snow : 20000, now, 1);
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.1); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  // streamDist: metres to the stream, or Infinity; wadeDepth: how deep the still water is under the player (0 on land);
  // moving: 0..1 how fast they are going through it
  update(dt, fogAmount = 0, streamDist = Infinity, wadeDepth = 0, moving = 0) {
    if (!this.started || !this.profile) return;
    const ctx = this.ctx, now = ctx.currentTime, p = this.profile;
    this.t += dt;
    this.wade.depth = wadeDepth; this.wade.moving = moving;
    this.asmrUpdate(dt);
    const swell = 0.35 + 0.25 * Math.sin(this.t * 0.11) + 0.15 * Math.sin(this.t * 0.37 + 1);
    this.windGain.gain.setTargetAtTime(swell * p.wind * 0.7 * (1 - 0.4 * fogAmount) * (1 - 0.35 * this.close), now, 0.5);
    this.windFilter.frequency.setTargetAtTime(180 + 120 * swell, now, 0.5);
    if (p.wind > 0.1 && this.t > this.nextGust) {
      this.nextGust = this.t + 6 + Math.random() * 12 / Math.max(0.3, p.wind);
      const g = this.leafGain.gain;
      g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime((0.05 + Math.random() * 0.04) * p.wind, now + 1.5 + Math.random());
      g.linearRampToValueAtTime(0.0, now + 4 + Math.random() * 2);
    }
    if (this.t > this.nextDrip) { this.nextDrip = this.t + (1.5 + Math.random() * 6) / Math.max(0.2, p.drips); this.drip(); }
    // rain is drops, not hiss: many tiny ticks per second on leaves and stone
    if (p.rain > 0) {
      const perSec = 6 + 30 * p.rain;
      let k = perSec * dt; while (k > 0) { if (Math.random() < k) this.raindrop(); k -= 1; }
    }
    if (this.t > this.nextAnimal) { this.nextAnimal = this.t + (8 + Math.random() * 22) * (1 + 2 * p.snow + p.rain) * (1 - 0.35 * (p.night || 0)); this.animal(); }
    // the stream: by distance, and a step up when you are in the channel itself (the water is round your ankles)
    const inStream = streamDist < 0.6;
    const level = p.stream ? p.stream / (1 + (streamDist * streamDist) / 6) * (inStream ? 1.25 : 1) : 0;
    this.streamLevel = level;
    if (this.streamSide) this.streamSide.pan.setTargetAtTime(inStream ? 0 : Math.max(-1, Math.min(1, Math.sin((this.streamAz || 0) + this.lyaw) * Math.min(1, streamDist / 1.2) * 0.85)), now, 0.15);
    // rain falling on that water is not rain falling on leaves: each drop is a small round note
    if (p.rain > 0 && level > 0.1) { let k = 16 * p.rain * Math.min(1, level * 1.6) * dt; while (k > 0) { if (Math.random() < k) this.plip(streamDist); k -= 1; } }
    this.streamGain.gain.setTargetAtTime(level * 0.015, now, 0.3);
    // the recording: the full stream close by, the trickle variant further off; still water laps as you wade, by depth and pace
    const wading = Math.min(1, wadeDepth / 0.12) * (0.25 + 0.75 * moving);
    if (this.beds.stream) this.beds.stream.gain.setTargetAtTime(Math.min(1, level * 1.3) * 0.75, now, 0.4);
    if (this.beds.trickle) this.beds.trickle.gain.setTargetAtTime(Math.max(Math.min(1, level * 0.6) * 0.35, wading * 0.4), now, 0.6);
    if (wading > 0.05 && moving > 0.2) { let k = (2 + 10 * wading) * dt; while (k > 0) { if (Math.random() < k) this.bubble(0.5 + wading); k -= 1; } }
    // keep the recording's drips when the rain bed is absent; a few bubbles close to the water, as garnish
    if (this.beds.rain) { if (this.beds.rain.gain.value > 0.01 && p.rain === 0) this.beds.rain.gain.setTargetAtTime(0, now, 1); }
    if (level > 0.5 && !this.beds.stream) {
      const perSec = 6 + 30 * level;
      let k = perSec * dt; while (k > 0) { if (Math.random() < k) this.bubble(level); k -= 1; }
    }
  }

  // --- one-shots

  tone(type, f0, f1, t0, dur, gain, dest, slide = 'exp') {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) { if (slide === 'exp') o.frequency.exponentialRampToValueAtTime(f1, t0 + dur); else o.frequency.linearRampToValueAtTime(f1, t0 + dur); }
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.01, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    o.connect(g).connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
    return g;
  }
  far(pan = null) {
    // distant: lowpassed, panned, more reverb
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800 + Math.random() * 1500;
    const p = this.spot(-this.lyaw + (pan ?? (Math.random() * 1.6 - 0.8)) * 1.4, 9 + Math.random() * 8, 0.05, { flat: true, life: 12 });
    lp.connect(p);
    return lp;
  }

  // The small sounds that come many to a second (a raindrop on a leaf, a drop into the stream, a bubble). Each used
  // to be built new, four or five parts wired up and thrown away: in heavy rain by the water that was some two
  // hundred and fifty parts made every second, and the sound running dry while they were. Now a few voices stand
  // ready from the start, and a drop only tells a free one what to play: its pitch, its place, how loud, how long.
  voices() {
    const ctx = this.ctx;
    this.dropV = []; this.blipV = [];
    for (let i = 0; i < 5; i++) {
      const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass';
      const g = ctx.createGain(); g.gain.value = 0;
      const p = ctx.createStereoPanner();
      s.connect(f).connect(g).connect(p).connect(this.master); s.start(0, Math.random() * 3);
      this.dropV.push({ s, f, g, p, until: 0 });
    }
    for (let i = 0; i < 5; i++) {
      const o = ctx.createOscillator(); o.type = 'sine';
      const g = ctx.createGain(); g.gain.value = 0;
      const p = ctx.createStereoPanner(), v = ctx.createGain(); v.gain.value = 0;
      o.connect(g).connect(p); p.connect(this.master); p.connect(v).connect(this.verbIn); o.start();
      this.blipV.push({ o, g, p, v, until: 0 });
    }
  }
  // one short sine note on a free voice (none free: it is not missed among so many)
  blip(f0, f1, slide, peak, attack, dur, pan, verb = 0) {
    if (!this.blipV) return;
    const now = this.ctx.currentTime; let v = null;
    for (const c of this.blipV) if (c.until <= now) { v = c; break; }
    if (!v) return;
    v.until = now + dur + 0.03;
    const fr = v.o.frequency, g = v.g.gain;
    fr.cancelScheduledValues(now); fr.setValueAtTime(f0, now); fr.exponentialRampToValueAtTime(f1, now + slide);
    g.cancelScheduledValues(now); g.setValueAtTime(0, now); g.linearRampToValueAtTime(peak, now + attack); g.exponentialRampToValueAtTime(0.0004, now + dur); g.setValueAtTime(0, now + dur + 0.004);
    v.p.pan.value = Math.max(-1, Math.min(1, pan)); v.v.gain.value = verb;
  }

  bubble(level) {
    const f = 220 + Math.pow(Math.random(), 2) * 1400;
    this.blip(f, f * (1.25 + Math.random() * 0.4), 0.04 + Math.random() * 0.05, (0.012 + Math.random() * 0.03) * Math.min(1, level * 1.5), 0.006, 0.07 + Math.random() * 0.12, Math.random() * 1.2 - 0.6, Math.random() < 0.3 ? 1 : 0);
  }
  gurgle(level) {
    const ctx = this.ctx, now = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.6 + Math.random() * 0.6;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(300 + Math.random() * 500, now); f.frequency.exponentialRampToValueAtTime(150 + Math.random() * 200, now + 0.2); f.Q.value = 2.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.08 * Math.min(1, level * 1.5), now + 0.03); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.2 + Math.random() * 0.25);
    const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.0 - 0.5;
    s.connect(f).connect(g).connect(p).connect(this.master); s.start(now, Math.random() * 10); s.stop(now + 0.6);
  }

  plip(dist = 1) {
    // (sixteen a second in heavy rain: placed left and right of where the stream is, quieter and more of the room with distance)
    const f = 1300 + Math.random() * 1700, d = Math.max(0.6, dist + Math.random() * 1.6), far = Math.max(0, Math.min(1, (d - 1) / 12));
    const rel = (this.streamAz || 0) + (Math.random() - 0.5) * 1.3 + this.lyaw, dur = 0.03 + Math.random() * 0.035;
    this.blip(f, f * 1.6, dur, (0.016 + Math.random() * 0.02) / (1 + far * 1.4), Math.min(0.01, dur * 0.2), dur, Math.sin(rel) * Math.cos(0.5), 0.4 * (0.5 + 0.8 * far));
  }
  raindrop() {
    if (!this.dropV) return;
    const now = this.ctx.currentTime; let v = null;
    for (const c of this.dropV) if (c.until <= now) { v = c; break; }
    if (!v) return;
    const dur = 0.02 + Math.random() * 0.04, g = v.g.gain;
    v.until = now + dur + 0.03;
    v.s.playbackRate.value = 1.5 + Math.random() * 1.5;
    v.f.frequency.value = 1800 + Math.random() * 4000; v.f.Q.value = 3 + Math.random() * 4;
    v.p.pan.value = Math.random() * 1.8 - 0.9;
    g.cancelScheduledValues(now); g.setValueAtTime(0, now); g.linearRampToValueAtTime(0.03 + Math.random() * 0.05, now + 0.003); g.exponentialRampToValueAtTime(0.0005, now + dur); g.setValueAtTime(0, now + dur + 0.004);
  }

  drip(echo = true) {
    const ctx = this.ctx, now = ctx.currentTime;
    const f = this.tune(1400 + Math.random() * 2200);
    const az = Math.random() * Math.PI * 2, far = 1.5 + Math.random() * 5;
    const p = this.spot(az, far, 0.2 + Math.random() * 0.7, { life: 1.2 });
    if (this.dripVerbSend) p.out.connect(this.dripVerbSend);
    const g = 0.05 + Math.random() * 0.05;
    this.tone('sine', f * 1.4, f, now, 0.14 + Math.random() * 0.1, g, p);
    // a tiny splash under the note where the floor is wet stone or standing water
    if (this.profile && (this.profile.reverb > 0.5 || this.wade.depth > 0)) {
      const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 2 + Math.random();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000 + Math.random() * 2000; bp.Q.value = 2;
      const sg = ctx.createGain(); sg.gain.setValueAtTime(0, now + 0.01); sg.gain.linearRampToValueAtTime(g * 0.5, now + 0.014); sg.gain.exponentialRampToValueAtTime(0.0005, now + 0.05);
      s.connect(bp).connect(sg).connect(p); s.start(now + 0.01, Math.random() * 3); s.stop(now + 0.1);
    }
    // in a stone room the drip comes back off the far wall, once or twice, quieter and further off
    if (echo && this.profile && this.profile.reverb > 0.6) {
      const n = 1 + (Math.random() < 0.4 ? 1 : 0);
      for (let i = 1; i <= n; i++) {
        const t0 = now + i * (0.22 + Math.random() * 0.2);
        const pe = this.spot(az + Math.PI, far + 6 * i, 0.1, { verb: 0, life: 1.6 }); pe.out.connect(this.verbLong);   // off the far wall: from behind where it fell
        this.tone('sine', f * 1.3, f * 0.98, t0, 0.12, g * 0.22 / i, pe);
      }
    }
  }

  animal() {
    const list = this.profile.animals; if (!list || !list.length) return;
    // never the same animal twice running, where the place has more than one
    const choices = list.filter(n => n !== this.lastAnimal);
    const name = (choices.length ? choices : list)[Math.floor(Math.random() * (choices.length ? choices : list).length)];
    this.lastAnimal = name;
    const rec = CLIPS[name];
    if (rec) { this.playCall(rec[Math.floor(Math.random() * rec.length)]); return; }
    const fn = this.calls[name]; if (fn) fn.call(this);
  }
  // a recorded call, somewhere off in the trees: panned, softened with distance, a little reverb
  async playCall(url) {
    const buf = await this.clip(url); if (!buf || !this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const dist = 0.3 + Math.random() * 0.7;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6000 - 4200 * dist;
    const g = ctx.createGain(); g.gain.value = 0.35 * (1 - dist * 0.7);
    const p = this.spot(Math.random() * Math.PI * 2, 4 + dist * 14, 0.1 + Math.random() * 0.5, { flat: true, life: buf.duration + 3 });   // anywhere round, a little up: it is in the trees
    src.connect(lp).connect(g).connect(p);
    src.start(now);
  }

  get calls() {
    const ctx = this.ctx;
    return {
      // Japanese bush warbler: a long rising note then "kekyo"
      warbler() {
        const now = ctx.currentTime, d = this.far();
        this.tone('sine', 2400, 2900, now, 0.55, 0.012, d, 'lin');
        this.tone('sine', 3400, 2600, now + 0.65, 0.09, 0.014, d);
        this.tone('sine', 3000, 3600, now + 0.76, 0.1, 0.014, d);
        this.tone('sine', 2900, 2500, now + 0.88, 0.14, 0.012, d);
      },
      // wren: a fast loud trill
      wren() {
        const now = ctx.currentTime, d = this.far();
        const n = 8 + Math.floor(Math.random() * 8), base = 4200 + Math.random() * 1200;
        for (let i = 0; i < n; i++) this.tone('sine', base * (1 + (i % 2) * 0.12), base * 0.9, now + i * 0.055, 0.045, 0.012, d);
        for (let i = 0; i < 5; i++) this.tone('sine', 5200 - i * 300, 4200 - i * 300, now + n * 0.055 + i * 0.09, 0.07, 0.011, d);
      },
      // chaffinch: a descending run and a flourish
      chaffinch() {
        const now = ctx.currentTime, d = this.far();
        for (let i = 0; i < 7; i++) this.tone('sine', 4200 - i * 250, 3900 - i * 250, now + i * 0.08, 0.06, 0.012, d);
        this.tone('sine', 2600, 3800, now + 0.62, 0.12, 0.014, d);
        this.tone('sine', 3800, 2400, now + 0.76, 0.16, 0.014, d);
      },
      // crow: two or three caws, rough
      crow() {
        const now = ctx.currentTime, d = this.far();
        const n = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < n; i++) {
          const t0 = now + i * 0.45;
          this.tone('sawtooth', 720, 560, t0, 0.22, 0.006, d);
          this.tone('square', 360, 280, t0, 0.22, 0.004, d);
        }
      },
      // raven: deeper, croaking pulses
      raven() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 1800;
        const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const t0 = now + i * 0.55;
          for (let k = 0; k < 7; k++) this.tone('sawtooth', 240 + Math.random() * 40, 200, t0 + k * 0.03, 0.028, 0.007, d);
        }
      },
      // owl: two soft hoots
      owl() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 900;
        this.tone('sine', 400, 380, now, 0.4, 0.02, d);
        this.tone('sine', 380, 360, now + 0.5, 0.6, 0.018, d);
      },
      // pigeon: cooing pulses
      pigeon() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 1200;
        for (let i = 0; i < 5; i++) this.tone('sine', 390 + (i === 1 ? 60 : 0), 370, now + i * 0.22, i === 1 ? 0.35 : 0.16, 0.012, d);
      },
      // deer: a single sharp bark
      deer() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 2200;
        const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 1.2;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 950; f.Q.value = 2.5;
        const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.25, now + 0.015); g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        s.connect(f).connect(g).connect(d); s.start(now, Math.random() * 3); s.stop(now + 0.3);
      },
      // elk: a far bugle rising over a second
      elk() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 2400;
        this.tone('sawtooth', 700, 2100, now, 1.3, 0.004, d);
        this.tone('sine', 700, 2100, now, 1.3, 0.008, d);
        this.tone('sine', 2100, 1500, now + 1.3, 0.4, 0.006, d);
      },
      // frog: a pulsed croak
      frog() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 1500;
        const n = 6 + Math.floor(Math.random() * 6);
        for (let i = 0; i < n; i++) this.tone('square', 420 + Math.random() * 60, 380, now + i * 0.045, 0.03, 0.006, d);
      },
      // sheep: a bleat with vibrato, far off
      sheep() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 1600;
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 520 + Math.random() * 120;
        const v = ctx.createOscillator(); v.frequency.value = 24; const vg = ctx.createGain(); vg.gain.value = 30; v.connect(vg).connect(o.frequency);
        const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.007, now + 0.08); g.gain.linearRampToValueAtTime(0.0, now + 0.7);
        o.connect(g).connect(d); o.start(now); v.start(now); o.stop(now + 0.8); v.stop(now + 0.8);
      },
      // cowbell: two inharmonic partials, far off
      cowbell() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 3000;
        const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const t0 = now + i * (0.3 + Math.random() * 0.4);
          this.tone('square', 1180, 1180, t0, 0.5, 0.004, d);
          this.tone('square', 1760, 1760, t0, 0.35, 0.003, d);
        }
      },
      // barred owl: "who cooks for you, who cooks for you-all": eight hoots, the last one falling away
      barredowl() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 1100;
        const pat = [[0, 0.22, 520], [0.3, 0.2, 560], [0.58, 0.2, 540], [0.86, 0.42, 500], [1.5, 0.22, 520], [1.8, 0.2, 560], [2.08, 0.2, 540], [2.36, 0.75, 480]];
        pat.forEach(([t0, dur, f], i) => {
          this.tone('sine', f, i === pat.length - 1 ? f * 0.72 : f * 0.96, now + t0, dur, 0.022, d);
          this.tone('triangle', f * 2.01, f * 1.9, now + t0, dur * 0.8, 0.005, d);
        });
      },
      // cicadas: a shrill pulsing buzz, somewhere high up, rising and falling over a few seconds
      cicada() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 7000;
        const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 2.4; s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 4300 + Math.random() * 1200; f.Q.value = 9;
        const am = ctx.createOscillator(); am.type = 'square'; am.frequency.value = 55 + Math.random() * 40;
        const amg = ctx.createGain(); amg.gain.value = 0.5; const dc = ctx.createConstantSource(); dc.offset.value = 0.5;
        const ring = ctx.createGain(); ring.gain.value = 0; am.connect(amg).connect(ring.gain); dc.connect(ring.gain);
        const g = ctx.createGain(); g.gain.setValueAtTime(0, now);
        const len = 3 + Math.random() * 4;
        g.gain.linearRampToValueAtTime(0.03, now + len * 0.35); g.gain.linearRampToValueAtTime(0.03, now + len * 0.7); g.gain.linearRampToValueAtTime(0, now + len);
        s.connect(f).connect(ring).connect(g).connect(d);
        s.start(now, Math.random() * 5); am.start(now); dc.start(now); s.stop(now + len + 0.1); am.stop(now + len + 0.1); dc.stop(now + len + 0.1);
      },
      // pileated woodpecker: a loud rising-falling laugh, then drumming on a trunk
      woodpecker() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 2600;
        for (let i = 0; i < 7; i++) this.tone('sawtooth', 900 + Math.sin(i * 0.8) * 150, 820, now + i * 0.11, 0.07, 0.006, d);
        const n = 10 + Math.floor(Math.random() * 6), t0 = now + 1.4;
        for (let i = 0; i < n; i++) {
          const t = t0 + i * (0.06 + i * 0.004);
          const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.9;
          const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 2;
          const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
          s.connect(f).connect(g).connect(d); s.start(t, Math.random() * 3); s.stop(t + 0.1);
        }
      },
      // crickets: a soft, fast, slightly irregular chirp train, high and far off, for the warm nights
      cricket() {
        const now = ctx.currentTime, d = this.far(); d.frequency.value = 6500;
        const f = 3900 + Math.random() * 900, n = 5 + Math.floor(Math.random() * 7), gap = 0.11 + Math.random() * 0.05;
        for (let i = 0; i < n; i++) {
          const t0 = now + i * gap + (Math.random() - 0.5) * 0.01;
          for (let k = 0; k < 3; k++) this.tone('sine', f, f * 0.985, t0 + k * 0.018, 0.012, 0.008, d, 'lin');
        }
      },
      // a run of drips with their echo, for the tunnels
      drip() { this.drip(); setTimeout(() => this.drip(false), 180 + Math.random() * 300); if (Math.random() < 0.5) setTimeout(() => this.drip(false), 700 + Math.random() * 500); },
    };
  }

  // footsteps: ground is 'wet' | 'dry' | 'rock' | 'mud' | 'water'; depth is the water under the foot in metres.
  // Each ground has several variants (a flat tread, a scuff, a crunch or a suck or a gravel skitter); the same
  // variant never plays twice running, and every burst is jittered in pitch and level besides.
  step(brisk = 0, ground = this.ground, depth = 0) {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const r = Math.random;
    const lvl = (0.92 + r() * 0.16) * (1 + 0.25 * Math.min(1, brisk));   // a step a little louder or softer than the last; firmer at a hurry
    this.foot = -this.foot;
    const under = this.asmr ? this.by(this.foot * 22, -64, 1.5, { near: false, verb: 0.25, life: 0.8 }) : this.master;
    const burst = (rate, type, f0, f1, q, t0, dur, gain, dest = under) => {
      const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t0); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur); f.Q.value = q;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain * lvl, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      s.connect(f).connect(g).connect(dest); s.start(t0, Math.random() * 3); s.stop(t0 + dur + 0.1);
      return g;
    };
    const last = this.lastStep[ground] ?? -1;
    const nVar = 3;
    let v = Math.floor(r() * nVar); if (v === last) v = (v + 1 + Math.floor(r() * (nVar - 1))) % nVar;
    this.lastStep[ground] = v;
    // the weight coming down: a short dull press, much the same every step (a band of noise wide enough that one
    // step's is as loud as the next's), under whatever the ground itself says
    const press = (f, dur, gain) => burst(1, 'bandpass', f * (0.93 + r() * 0.14), f * 0.6, 0.8, now, dur, gain);
    // the small detail over it (a give, a tick, a scrape), quiet
    const D = STEP.detail;
    const rate = 0.95 + r() * 0.1;
    const take = (name, gain, len, lowpass) => this.foleyPlay(name, under, gain * lvl * STEP.vol, rate, 0, { even: true, len, lowpass });
    switch (ground) {
      case 'dry':
        // a real foot on real leaves or path where the recording has come; now and then a twig goes under it
        if (take(r() < 0.6 ? 'leaf' : 'path', STEP.dry, 0.4, 7000)) { press(250, 0.09, 0.05 * STEP.vol); if (r() < 0.05) this.foleyPlay(r() < 0.8 ? 'twig' : 'cone', under, 0.5 * STEP.dry * lvl * STEP.vol, rate, 0.03, { even: true, len: 0.4 }); return; }
        press(260, 0.1, 0.16 * STEP.vol);
        if (v === 0) { burst(1.8 + r(), 'highpass', 1800 + r() * 800, 1800, 0.5, now + 0.005, 0.07 + r() * 0.04, 0.09 * D); burst(2.2 + r(), 'highpass', 3000, 3000, 0.5, now + 0.04, 0.05, 0.05 * D); }   // the crunch of leaf litter
        else if (v === 1) { for (let i = 0; i < 4; i++) burst(2 + r(), 'highpass', 2200 + r() * 1500, 2000, 0.8, now + 0.01 + i * 0.022, 0.025, 0.05 * D); }   // twigs and dry leaves breaking
        else { burst(1.2 + r(), 'bandpass', 1200 + r() * 600, 700, 1.0, now + 0.03, 0.14, 0.05 * D); }   // a scuff
        break;
      case 'rock':
        if (take('gravel', STEP.rock, 0.36, 8000)) { press(300, 0.07, 0.05 * STEP.vol); return; }
        press(300, 0.08, 0.14 * STEP.vol);
        if (v === 0) { burst(2.5 + r(), 'bandpass', 2600 + r() * 2000, 2200, 2.5, now, 0.03, 0.14 * D); burst(1.5, 'bandpass', 900, 700, 1.5, now + 0.012, 0.05, 0.05 * D); }   // the click of a boot on stone
        else if (v === 1) { for (let i = 0; i < 5 + Math.floor(r() * 4); i++) burst(2 + r() * 1.5, 'bandpass', 2000 + r() * 2500, 1800, 3, now + 0.02 + i * (0.018 + r() * 0.02), 0.03, 0.07 * D); }   // gravel skittering
        else { burst(1.8 + r(), 'bandpass', 1500 + r() * 800, 900, 1.2, now + 0.01, 0.12, 0.06 * D); }   // a grit scrape
        break;
      case 'mud': {
        const M = STEP.vol * STEP.mud;
        press(210, 0.15, 0.2 * STEP.vol * STEP.mud);
        if (v === 0) { burst(1.2 + r() * 0.8, 'bandpass', 900 + r() * 600, 400, 1.2, now + 0.02, 0.16 + r() * 0.08, 0.12 * D * M); burst(1.6 + r(), 'bandpass', 2200 + r() * 1200, 1800, 1.0, now + 0.1, 0.08, 0.05 * D * M); }   // the slow suck
        else if (v === 1) { burst(0.9 + r() * 0.5, 'bandpass', 500 + r() * 300, 1400, 1.4, now + 0.04, 0.2 + r() * 0.1, 0.11 * D * M); burst(2 + r(), 'bandpass', 2600 + r() * 1200, 2000, 1.5, now + 0.2, 0.05, 0.05 * D * M); }   // a boot pulled out, rising, and the release
        else { burst(1.0 + r() * 0.6, 'bandpass', 700 + r() * 400, 500, 1.0, now + 0.02, 0.1, 0.08 * D * M); for (let i = 0; i < 2; i++) this.bubble(0.3); }   // a squelch with bubbles
        break;
      }
      case 'water': {
        // the splash grows with depth: a flick at the surface, a wade ankle-deep, a slosh at the shin
        const d = Math.min(1, depth / 0.16), big = (0.6 + 1.2 * d) * STEP.water * STEP.vol;
        burst(1.4 + r(), 'bandpass', (1400 - 600 * d) + r() * 900, 700 - 300 * d, 0.8, now, 0.18 + 0.12 * d + r() * 0.08, (0.2 + 0.2 * brisk) * big);
        burst(1, 'bandpass', 260, 150, 0.8, now, 0.1 + 0.1 * d, 0.2 * big);
        if (v === 0 || d > 0.5) this.tone('sine', 2200 + r() * 1500, 1600, now + 0.05 + r() * 0.05, 0.08, 0.03 * big, this.verbIn);
        if (v === 1) for (let i = 0; i < 2 + Math.round(4 * d); i++) setTimeout(() => this.bubble(0.6 + d), 40 + i * 50 + r() * 60);   // droplets falling back
        if (v === 2 || d > 0.6) burst(0.8 + r() * 0.4, 'bandpass', 500 + r() * 300, 900, 1.2, now + 0.1, 0.25 + 0.2 * d, 0.07 * big);   // the slosh after
        return;
      }
      default: // wet earth and moss: it gives and makes little sound, a soft press with grass and stems laid over by it
        if (take('grass', STEP.wet, 0.34, 4500)) { press(230, 0.12, 0.1 * STEP.vol); return; }
        press(230, 0.12, 0.2 * STEP.vol);
        if (v === 0) burst(1.6 + r(), 'bandpass', 1800 + r() * 1500, 1500, 1.2, now + 0.01, 0.09 + r() * 0.06, 0.08 * D);   // the soft give of the moss
        else if (v === 1) burst(1.0 + r() * 0.5, 'bandpass', 700 + r() * 400, 400, 1.2, now + 0.03, 0.14, 0.07 * D);   // a wet press
        else burst(1.3 + r(), 'bandpass', 1300 + r() * 800, 900, 1.0, now + 0.02, 0.11, 0.06 * D);   // the stems lying over
    }
    // the ball of the foot comes down after the heel, later at a stroll than at a hurry: the second, softer half
    // (where the step is synthesis; a recording has both halves in it)
    burst(1, 'bandpass', ground === 'rock' ? 420 : 300, 200, 0.8, now + 0.08 + 0.05 * (1 - Math.min(1, brisk)), 0.07, 0.07 * STEP.vol);
  }

  // --- the small things: a frog leaving the path (a leaf-litter flick, a plop if it lands in water), spores puffed off a cushion
  frogHop(inWater = false) {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 1.6 + Math.random() * 0.6;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = inWater ? 900 + Math.random() * 500 : 2400 + Math.random() * 1500; f.Q.value = 1.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(inWater ? 0.12 : 0.05, now + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, now + (inWater ? 0.16 : 0.06));
    const p = this.spot(-this.lyaw + (Math.random() * 1.6 - 0.8), 2 + Math.random() * 3, -0.4);
    s.connect(f).connect(g).connect(p); s.start(now, Math.random() * 3); s.stop(now + 0.3);
    if (inWater) this.tone('sine', 900 + Math.random() * 400, 300, now + 0.02, 0.12, 0.03, p);
  }
  puff() {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 1.1;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, now); f.frequency.exponentialRampToValueAtTime(400, now + 0.25);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.06, now + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.3);
    s.connect(f).connect(g).connect(this.master); s.start(now, Math.random() * 3); s.stop(now + 0.4);
  }
  call(name) { const fn = this.calls[name]; if (this.started && fn) fn.call(this); }
  // the book: picked up off the floor (two quick rising pops, the way an item is taken), a page turned (a short
  // dry swish of paper), signed (the pops again, lower), opened and closed (the soft thump of the covers)
  // a lighter struck: the rasp of the wheel, the small thump of the flame taking
  lighter() {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 1.6;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3800; f.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.07, now + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.09);
    s.connect(f).connect(g).connect(this.master); s.start(now, Math.random() * 3); s.stop(now + 0.12);
    this.tone('sine', 150, 70, now + 0.07, 0.16, 0.05, this.master);
  }
  pickup() {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    this.tone('square', this.note(5), this.note(10), now, 0.07, 0.045, this.master);
    this.tone('square', this.note(7), this.note(12), now + 0.08, 0.08, 0.045, this.master);
  }
  pageTurn() {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 1.6;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7; f.frequency.setValueAtTime(2600, now); f.frequency.exponentialRampToValueAtTime(900, now + 0.16);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.05, now + 0.03); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.2);
    s.connect(f).connect(g).connect(this.master); s.start(now, Math.random() * 3); s.stop(now + 0.25);
  }
  bookSign() {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    this.tone('square', this.note(5), this.note(7), now, 0.08, 0.045, this.master);
    this.tone('square', this.note(7), this.note(10), now + 0.1, 0.1, 0.045, this.master);
  }
  bookThump(open = true) {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.5;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(open ? 700 : 420, now); f.frequency.exponentialRampToValueAtTime(140, now + 0.12);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.07, now + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
    s.connect(f).connect(g).connect(this.master); s.start(now, Math.random() * 3); s.stop(now + 0.2);
  }

  // an animal bolting, from a side and a distance: a run of hoof-falls (or the soft pads of a fox) that quicken
  // and fade as it goes, and the brush it crashes through
  bolt(kind = 'hooves', pan = 0, dist = 12, heavy = false) {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const far = Math.max(0, Math.min(1, (dist - 8) / 14));
    const out = this.far(pan); out.frequency.value = 2600 - 1400 * far;
    const level = (1 - far * 0.6) * (this.profile && this.profile.snow ? 0.6 : 1);
    const falls = kind === 'pads' ? 10 : heavy ? 8 : 12;
    let t = now + 0.05;
    for (let i = 0; i < falls; i++) {
      const k = i / falls, gap = (heavy ? 0.34 : kind === 'pads' ? 0.16 : 0.2) * (1.15 - 0.3 * k);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
      const amp = (kind === 'pads' ? 0.05 : heavy ? 0.16 : 0.12) * level * (1 - k * 0.8) * (0.8 + Math.random() * 0.4);
      g.gain.linearRampToValueAtTime(amp, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + (kind === 'pads' ? 0.05 : 0.09));
      const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.35 + Math.random() * 0.2;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'pads' ? 600 : heavy ? 220 : 320;
      s.connect(lp).connect(g).connect(out); s.start(t, Math.random() * 8); s.stop(t + 0.2);
      if (kind !== 'pads') { const th = this.tone('sine', heavy ? 70 : 95, heavy ? 45 : 60, t, 0.08, amp * 0.5, out); }
      t += gap + Math.random() * 0.03;
    }
    // the brush: leaves and twigs, a swell and a tail
    const br = ctx.createBufferSource(); br.buffer = this.noise; br.playbackRate.value = 1.8 + Math.random();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500 + Math.random() * 1200; bp.Q.value = 0.8;
    const bg = ctx.createGain(); bg.gain.setValueAtTime(0, now);
    bg.gain.linearRampToValueAtTime((kind === 'brush' ? 0.09 : 0.05) * level, now + 0.25); bg.gain.linearRampToValueAtTime(0.03 * level, now + 1.0); bg.gain.exponentialRampToValueAtTime(0.0005, now + 2.2 + far);
    br.connect(bp).connect(bg).connect(out); br.start(now, Math.random() * 6); br.stop(now + 3.5);
  }

  exitChime() {
    if (!this.started) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const g = this.leafGain.gain; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.22, now + 1.2); g.linearRampToValueAtTime(0.0, now + 5);
    this.animal(); setTimeout(() => this.animal(), 900);
  }
}

installAsmr(Ambience);
