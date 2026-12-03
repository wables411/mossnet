// The magic mushroom, eaten. Nothing about the maze changes: what changes is how it is seen. It comes on slowly
// (about half a minute), holds for a minute and a half in slow waves, and wears off over a minute. The picture
// breathes and flows, colours deepen and drift, lights leave trails, a faint six-fold lattice hangs in the bright
// places (post.js does the picture); the view sways a little and the lens opens and closes (main.js); the sound
// gains an echo and a low hum (audio.js setTrip).
const UP = 30, PEAK = 90, DOWN = 60;
const smooth = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

export class Trip {
  constructor() { this.t = -1; this.k = 0; this.clock = 0; }
  get on() { return this.t >= 0; }
  get left() { return this.on ? Math.max(0, UP + PEAK + DOWN - this.t) : 0; }
  // eaten: it begins; another eaten while it is on takes it back to the start of the peak
  start() { if (this.t < 0) this.t = 0; else if (this.t > UP) this.t = UP; }
  stop() { this.t = -1; this.k = 0; }
  // one frame; returns how strong it is now, 0..1
  update(dt) {
    if (this.t < 0) { this.k = 0; return 0; }
    this.t += dt;
    const t = this.t;
    let k = t < UP ? smooth(t / UP) : t < UP + PEAK ? 1 : 1 - smooth((t - UP - PEAK) / DOWN);
    if (t >= UP + PEAK + DOWN) { this.stop(); return 0; }
    k *= 0.86 + 0.14 * Math.sin(t * 0.21);          // it comes in waves
    this.k = k;
    this.clock += dt * (0.55 + 0.65 * k);           // its own time runs faster the deeper in
    return k;
  }
}
