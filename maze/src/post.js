// One full-screen pass over an HDR render: depth of field driven by an
// autofocus that hunts for what is in the centre of frame, a camera-like
// sharpen, a mild grade, chromatic aberration at the edges, grain and a
// vignette, then ACES tone mapping. Everything that makes it feel filmed.
import * as THREE from '../lib/three.module.js?v=88cddb5c';

export class Post {
  constructor(renderer, quality) {
    this.renderer = renderer; this.q = quality;
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    // The world is drawn into a picture of its own size (scale: a fraction of the screen's, each way) and the lens
    // pass below enlarges it onto the screen. So the cost of the world is set by a number that can be changed in a
    // moment, without the screen itself ever being resized (which stops the picture for a beat each time), and a
    // very large window does not have to draw four times the pixels the lens then blurs and grains anyway.
    this.scale = 1; this.w = size.x; this.h = size.y;
    this.rt = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, {
      type: THREE.HalfFloatType, samples: quality.high ? 4 : 0, depthBuffer: true,
    });
    this.rt.depthTexture = new THREE.DepthTexture(size.x * pr, size.y * pr, THREE.UnsignedIntType);
    this.rt.texture.minFilter = THREE.LinearFilter; this.rt.texture.magFilter = THREE.LinearFilter;

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.rt.texture },
        tDepth: { value: this.rt.depthTexture },
        uNear: { value: 0.05 }, uFar: { value: 200 },
        uFocus: { value: 2.5 }, uAperture: { value: 0.0022 }, uMaxBlur: { value: quality.high ? 0.009 : 0.005 },
        uRes: { value: new THREE.Vector2(size.x * pr, size.y * pr) }, uOut: { value: new THREE.Vector2(size.x * pr, size.y * pr) },
        uTime: { value: 0 }, uFlash: { value: 0 }, uImpact: { value: 0 }, uBlur: { value: 0 },
        // tilt-shift: the lens's plane of focus is tipped, so a band across the middle of the frame is sharp and the
        // picture goes soft toward its top and bottom edges, whatever is there
        uTilt: { value: quality.high ? 0.0085 : 0.005 },
        uGrain: { value: 0.028 }, uVignette: { value: 0.32 },
        uExposure: { value: 1.45 }, uNight: { value: 0 },
        // the hand torch's beam through the fog: strength, its direction in view space, the cone's cosine, the view's tangents, the fog
        // the mushroom (trip.js): how strong, its own clock, and the picture before this one for the trails
        uTrip: { value: 0 }, uTripT: { value: 0 }, uTrail: { value: 0 }, tPrev: { value: null },
        // the way out, as the mushroom shows it (main.js wayShown): how nearly he faces it, -1..1, and where it lies across the picture
        uWay: { value: 0 }, uWayX: { value: 0 },
        uTorch: { value: 0 }, uTorchPos: { value: new THREE.Vector3() }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) }, uTorchCos: { value: 0.9 }, uTan: { value: new THREE.Vector2(1, 1) }, uFogDensity: { value: 0.08 },
      },
      vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv;
        uniform sampler2D tDiffuse, tDepth;
        uniform float uNear, uFar, uFocus, uAperture, uMaxBlur, uTime, uFlash, uImpact, uBlur, uGrain, uVignette, uExposure, uNight, uTilt;
        uniform vec2 uRes, uOut;
        uniform float uTrip, uTripT, uTrail; uniform sampler2D tPrev;
        uniform float uWay, uWayX;
        uniform float uTorch, uTorchCos, uFogDensity; uniform vec3 uTorchDir, uTorchPos; uniform vec2 uTan;
        #define TAPS ${quality.high ? 16 : 8}
        #define BEAM ${quality.high ? 12 : 6}
        float linDepth(vec2 uv) {
          float z = texture2D(tDepth, uv).x;
          float ndc = z * 2.0 - 1.0;
          return (2.0 * uNear * uFar) / (uFar + uNear - ndc * (uFar - uNear));
        }
        // a small-sensor camera (a phone, an action cam): the blur on the sensor goes with the difference of the inverse
        // distances and nothing else, so focused down a corridor the wall at arm's length stays sharp, and only a thing
        // held right up to the lens, or the far ground behind a close-up, goes soft
        float coc(float d) { return clamp(abs(1.0 / max(d, 0.05) - 1.0 / uFocus) * uAperture, 0.0, uMaxBlur); }
        // the tilt-shift band: sharp across the middle (a little below centre, where the path is), soft above and below
        float tilt(vec2 uv) { float y = abs(uv.y - 0.47); return uTilt * smoothstep(0.13, 0.5, y); }
        float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        float vn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
        vec3 fetch(vec2 uv) { return texture2D(tDiffuse, uv).rgb; }
        // the hands and what they hold mark themselves in the picture's alpha (hands.js): they are the one thing
        // the lens never throws out of focus, as a first-person game shows them
        float held(vec2 uv) { return 1.0 - clamp(texture2D(tDiffuse, uv).a, 0.0, 1.0); }
        vec3 dof(vec2 uv, float ca) {
          float d = linDepth(uv);
          float hm = held(uv);
          float c = (coc(d) + tilt(uv)) * (1.0 - hm) + uBlur;
          // where the picture is in focus (most of it) there is nothing to gather: one sample, with the lens's
          // colour fringing, and done. The blur's many samples are only paid for where there is blur.
          vec3 sharp = vec3(fetch(uv + vec2(ca, 0.0)).r, fetch(uv).g, fetch(uv - vec2(ca, 0.0)).b);
          if (c < 0.0006) return sharp;
          vec2 asp = vec2(uRes.y / uRes.x, 1.0);
          vec3 sum = vec3(0.0); float wsum = 0.0;
          float rot = hash(uv * uRes) * 6.2831;
          for (int i = 0; i < TAPS; i++) {
            float fi = float(i) + 0.5;
            float r = sqrt(fi / float(TAPS));
            float a = fi * 2.399963 + rot;
            vec2 o = vec2(cos(a), sin(a)) * r * c * asp;
            vec2 suv = uv + o;
            // a sharp foreground tap should not bleed into a blurred background and vice versa
            float hs = held(suv);
            float cs = (coc(linDepth(suv)) + tilt(suv)) * (1.0 - hs) + uBlur;
            float w = (clamp(cs / max(c, 1e-5), 0.0, 1.0) * 0.8 + 0.2) * (1.0 - hs * (1.0 - hm));   // a blurred wall does not smear the hand in front of it into itself
            vec3 s = fetch(suv);
            sum += s * w; wsum += w;
          }
          return mix(sharp, sum / max(wsum, 1e-4), smoothstep(0.0006, 0.0018, c));
        }
        // a colour turned round the grey axis
        vec3 hueRot(vec3 c, float a) { vec3 k = vec3(0.57735); float cs = cos(a), sn = sin(a); return c * cs + cross(k, c) * sn + k * dot(k, c) * (1.0 - cs); }
        vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        void main() {
          vec2 uv = vUv;
          float tr = uTrip, tt = uTripT, trR = 0.0, trA = 0.0;
          // the way out: turned toward it, heaven; turned from it, hell. Whichever part of the picture lies toward
          // the way has more of the light in it, so a glance round shows which way it is even before turning
          float toward = 1.0 - smoothstep(0.0, 1.5, abs(vUv.x * 2.0 - 1.0 - uWayX));
          float good = clamp(0.5 + 0.5 * uWay, 0.0, 1.0);
          float heaven = tr * clamp(smoothstep(0.55, 0.95, good) * (0.6 + 0.4 * toward) + 0.4 * toward * (1.0 - smoothstep(1.0, 1.6, abs(uWayX))), 0.0, 1.0);
          float hell = tr * smoothstep(0.6, 0.1, good) * (1.0 - 0.7 * toward);
          if (hell > 0.001) {
            // heat: the air wavers upward, more toward the bottom of the picture where the fire is
            float hz = hell * (0.4 + 0.6 * smoothstep(0.7, 0.0, uv.y));
            uv += hz * vec2(0.004 * sin(uv.y * 47.0 - tt * 7.0 + 3.0 * vn2(uv * 9.0 + tt)), 0.006 * (vn2(vec2(uv.x * 14.0, uv.y * 6.0 - tt * 2.4)) - 0.5));
          }
          if (tr > 0.001) {
            // the mushroom: the view breathes in and out, rings pass outward through it, every surface flows a
            // little as if under water, the edges of sight turn slowly, and what is near swells more than what is far
            vec2 c0 = uv - 0.5; trR = length(c0); trA = atan(c0.y, c0.x);
            c0 *= 1.0 + tr * (0.03 * sin(tt * 0.9) + 0.014 * sin(trR * 11.0 - tt * 1.7));
            float sw = tr * 0.22 * smoothstep(0.18, 0.75, trR) * sin(tt * 0.31);
            c0 = mat2(cos(sw), -sin(sw), sin(sw), cos(sw)) * c0;
            uv = 0.5 + c0;
            uv += tr * 0.0055 * vec2(sin(uv.y * 13.0 + tt * 1.3) + 0.5 * sin(uv.y * 31.0 - tt * 0.7), cos(uv.x * 11.0 - tt * 1.1) + 0.5 * cos(uv.x * 27.0 + tt * 0.9));
            float dn = linDepth(1.0 - abs(1.0 - abs(uv)));
            uv += tr * 0.009 * sin(tt * 1.15 + dn * 2.6) / max(dn, 0.7) * normalize(c0 + 1e-4);
            uv = 1.0 - abs(1.0 - abs(uv));      // (past an edge the picture folds back, so nothing streaks there)
          }
          vec2 cen = uv - 0.5;
          float r2 = dot(cen, cen);
          float ca = r2 * 0.002 + tr * 0.0035 * (0.6 + 0.4 * sin(tt * 0.8));
          vec3 col = dof(uv, ca);
          // camera sharpening (unsharp mask), only where in focus
          float d = linDepth(uv); float c = (coc(d) + tilt(uv)) * (1.0 - held(uv));
          vec2 px = 1.0 / uRes;
          vec3 blur = (fetch(uv + vec2(px.x, 0.0)) + fetch(uv - vec2(px.x, 0.0)) + fetch(uv + vec2(0.0, px.y)) + fetch(uv - vec2(0.0, px.y))) * 0.25;
          col += (col - blur) * 0.5 * (1.0 - smoothstep(0.0, 0.004, c));
          // grade: lift the blacks a touch (haze in the lens), cool the shadows, keep greens honest
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(col, vec3(lum), -0.10 + 0.16 * uNight);   // the colour drains a little after dark
          col += vec3(0.010, 0.014, 0.016) * (1.0 + 0.5 * uNight);   // the lens haze reads bluer at night
          col *= mix(vec3(1.02, 1.0, 0.97), vec3(0.94, 0.98, 1.08), uNight);
          // the torch beam in the air: what the fog scatters back along this pixel's ray while it is inside the cone,
          // more the longer the ray runs through lit air (up to the thing it hits), soft at the cone's edge, brightest
          // along its axis, warm
          if (uTorch > 0.001) {
            // marched from the eye out to whatever this pixel shows: at each step, is that bit of air inside the cone
            // that starts at the torch's lens, and how far from the lens is it. The shaft is thin and bright at the
            // torch and widens and thins away from it, as a beam in mist does.
            vec3 rd = normalize(vec3((uv * 2.0 - 1.0) * uTan, -1.0));
            float smax = min(d / max(-rd.z, 0.05), 14.0);
            float jit = hash(uv * uRes + 17.0);
            float sum = 0.0;
            for (int i = 0; i < BEAM; i++) {
              float sT = (float(i) + jit) / float(BEAM); sT *= sT;                      // more steps near the eye, where the torch is
              vec3 v = rd * (sT * smax) - uTorchPos;
              float dist = length(v);
              float cc = dot(v / max(dist, 1e-3), uTorchDir);
              float cone = smoothstep(uTorchCos - 0.05, uTorchCos + 0.1, cc) * (0.45 + 0.55 * smoothstep(uTorchCos + 0.04, 1.0, cc));
              float fall = 1.0 / (1.0 + dist * dist / 12.25);
              sum += cone * fall * (2.0 * (float(i) + 0.5) / float(BEAM * BEAM)) * smax;       // the step's own length (they grow with i)
            }
            float air = clamp(uFogDensity * 6.0, 0.25, 1.0);
            col += vec3(1.0, 0.9, 0.72) * sum * 0.183 * air * uTorch * 0.32;
          }
          // the exit flash: the lens flooding with daylight
          col = mix(col, vec3(1.2, 1.15, 1.0), uFlash);
          // the impact frame: for a frame or two as a blow lands the picture is harder: less colour, more contrast
          if (uImpact > 0.001) {
            float li = dot(col, vec3(0.2126, 0.7152, 0.0722));
            col = mix(vec3(li), col, 1.0 - 0.3 * uImpact);
            col = max(0.04 + (col - 0.04) * (1.0 + 0.7 * uImpact), 0.0) * (1.0 + 0.2 * uImpact);      // (about a dark grey: the lit things jump, the shade holds)
          }
          // the camera's gain comes up after dark (and brings the grain with it)
          col = aces(col * uExposure * (1.0 + 0.16 * tr));      // (the pupils wide: everything a little brighter)
          if (tr > 0.001) {
            // colour: deeper, and drifting round the wheel by how bright a thing is and where it stands in the
            // view; over it a faint six-fold lattice of rings, in the bright places and toward the edges of sight
            float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
            float pat = sin(trA * 6.0 + 2.0 * sin(tt * 0.21)) * sin(11.0 * log(trR + 0.08) - tt * 0.9);
            col = hueRot(col, tr * (0.85 * sin(tt * 0.23 + l2 * 5.0 + trR * 5.0) + 0.45 * pat));
            col = max(mix(vec3(l2), col, 1.0 + 0.85 * tr), 0.0);
            vec3 irid = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + 0.5 * pat + tt * 0.05 + l2));
            col += irid * tr * 0.11 * smoothstep(0.12, 0.7, l2) * (0.35 + 0.65 * smoothstep(0.08, 0.6, trR)) * (0.6 + 0.4 * pat);
            // trails: what was bright a moment ago is still there, sliding outward and turning colour as it fades
            if (uTrail > 0.001) {
              vec3 prev = texture2D(tPrev, 0.5 + (vUv - 0.5) * (1.0 - 0.007 * tr)).rgb;
              col = max(col, hueRot(prev, 0.07) * (0.84 + 0.09 * tr) * uTrail * (1.0 - max(hell, heaven)));   // (none where the way is shown: its fire and its light would feed on themselves)
            }
          }
          // the way (main.js wayShown), laid over last so the trails do not carry it round the colour wheel
          if (tr > 0.001) {
              if (hell > 0.001) {
                // the way down: the colour bleeds into red and the dark goes black, fire licks up from the bottom of
                // the picture, embers rise through it, and the edges close in with a slow heartbeat
                float lh = dot(col, vec3(0.2126, 0.7152, 0.0722));
                vec3 hc = pow(vec3(lh * 1.45, lh * 0.24, lh * 0.08), vec3(1.55));
                float fn = vn2(vec2(vUv.x * 11.0, vUv.y * 7.0 - tt * 2.8)) * 0.6 + vn2(vec2(vUv.x * 26.0, vUv.y * 15.0 - tt * 4.4)) * 0.4;
                float tongue = fn * fn * 1.6;   // tongues: the noise squared, so the flame is mostly dark with bright licks
                float flame = smoothstep(0.34, 0.0, vUv.y + 0.5 * (0.55 - tongue) - 0.05 * sin(tt * 1.3 + vUv.x * 5.0));
                vec3 fire = mix(vec3(0.38, 0.01, 0.0), vec3(1.0, 0.14, 0.01), flame * flame) * flame * flame;
                vec2 eg = vec2(vUv.x * 30.0 + 0.6 * sin(vUv.y * 9.0 + tt), vUv.y * 17.0 - tt * 1.9);
                vec2 ec = floor(eg); float eh = hash(ec + 3.1);
                vec2 ef = fract(eg) - vec2(0.25 + 0.5 * eh, 0.25 + 0.5 * fract(eh * 13.7));
                float ember = smoothstep(0.09, 0.0, length(ef * vec2(1.0, 1.7))) * step(0.84, eh) * (0.6 + 0.4 * sin(tt * 6.0 + eh * 50.0));
                vec3 down = hc * (1.0 - 0.5 * flame) + fire * 0.85 + vec3(1.0, 0.45, 0.12) * ember * 1.4;
                col = mix(col, down, clamp(hell * 1.3, 0.0, 1.0));
                float beat = pow(abs(sin(tt * 1.9)), 14.0);
                col *= 1.0 - hell * (0.5 + 0.3 * beat) * smoothstep(0.08, 0.75, trR * trR * 2.2);
              }
              if (heaven > 0.001) {
                // the way out: warm golden light pours from where it leads, in slow turning rays through a soft glow;
                // the bright things spill over, and glitter drifts and twinkles in every colour
                vec2 src = vec2(0.5 + 0.5 * clamp(uWayX, -1.3, 1.3), 0.56);
                vec2 dv = vUv - src; dv.x *= uRes.x / uRes.y;
                float ra = atan(dv.y, dv.x), rr = length(dv);
                float rays = pow(0.5 + 0.5 * sin(ra * 13.0 + tt * 0.5 + 2.0 * sin(ra * 3.0 - tt * 0.27)), 3.0) * exp(-rr * 2.0);
                float halo = exp(-rr * rr * 6.0);
                vec3 gold = vec3(1.0, 0.85, 0.55);
                float lg = dot(col, vec3(0.2126, 0.7152, 0.0722));
                col = mix(col, max(mix(vec3(lg), col, 1.3), 0.0) * vec3(1.12, 1.04, 0.9) + 0.04, heaven);
                col += gold * (rays * 0.42 + halo * 0.3) * heaven;
                col += max(col - 0.55, 0.0) * 0.9 * heaven * gold;
                vec2 sg = vec2(vUv.x * 24.0, vUv.y * 15.0 + tt * 0.3); vec2 sc = floor(sg); float sh = hash(sc + 7.7);
                vec2 sf = fract(sg) - vec2(0.25 + 0.5 * sh, 0.25 + 0.5 * fract(sh * 9.3));
                float star = smoothstep(0.07, 0.0, length(sf)) * step(0.86, sh) * pow(0.5 + 0.5 * sin(tt * 2.4 + sh * 60.0), 2.0);
                star += smoothstep(0.012, 0.0, abs(sf.x) * abs(sf.y) * 40.0) * step(0.86, sh) * 0.4 * smoothstep(0.25, 0.0, length(sf));
                col += (0.55 + 0.45 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + sh * 3.0 + tt * 0.08))) * star * heaven;
              }
          }
          // vignette and grain after the curve
          col *= 1.0 - uVignette * (1.0 - 0.7 * heaven) * smoothstep(0.15, 0.85, r2 * 2.2);
          float g = hash(vUv * uOut + fract(uTime) * 1000.0) - 0.5;      // (the grain is the screen's own, a pixel of it to a pixel of the screen)
          col += g * uGrain * (1.1 - lum);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false,
    });
    this.mat.toneMapped = false;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.focus = 2.5;
    // a tap's focus pull: while it holds, the lens opens up (what was tapped stays sharp, what is nearer or farther
    // goes soft) and the tilt-shift's soft top and bottom are let go, so the tapped thing is sharp wherever it sits
    this.pull = 0; this.rack = 0;
    this.trip = 0; this.tripT = 0; this.way = 0; this.wayX = 0; this.fbA = null; this.fbB = null;
    this.copy = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: this.mat.vertexShader, fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0);
          #include <colorspace_fragment>
        }`, depthTest: false, depthWrite: false });
    this.copy.toneMapped = false;
    this.aperture = 0.0022; this.tiltBase = this.mat.uniforms.uTilt.value; this.maxBlur = this.mat.uniforms.uMaxBlur.value;
  }

  // the hour: more gain, more grain, a wider aperture and a heavier vignette after dark; dusk half way
  setHour(night = 0, dusk = 0) {
    const u = this.mat.uniforms;
    u.uNight.value = night;
    u.uExposure.value = 1.45 + 0.75 * night;
    u.uGrain.value = 0.028 + 0.034 * night;
    this.aperture = 0.0022 + 0.001 * night;
    u.uVignette.value = 0.32 + 0.1 * night + 0.03 * dusk;
  }

  // how big the world's own picture is, as a fraction of the screen's each way
  setScale(s) {
    s = Math.max(0.25, Math.min(1, s));
    if (Math.abs(s - this.scale) < 0.004) return;
    this.scale = s; this.setSize(this.w, this.h);
  }
  setSize(w, h) {
    this.w = w; this.h = h;
    const pr = this.renderer.getPixelRatio();
    const W = Math.max(16, Math.round(w * pr * this.scale)), H = Math.max(16, Math.round(h * pr * this.scale));
    this.mat.uniforms.uOut.value.set(w * pr, h * pr);
    if (W === this.rt.width && H === this.rt.height) return;
    this.rt.setSize(W, H);
    // The depth picture is resized with the target, HERE, and marked as not yet drawn. Three resizes it only when the
    // target is next drawn into; anything that reads it before then (the beetles do, to find the moss they stand on)
    // made the card allocate it at the OLD size, and it then stayed that size for good: a target whose parts differ in
    // size cannot be drawn into, and the whole picture went black the first time the game changed its resolution.
    const d = this.rt.depthTexture;
    d.image.width = this.rt.width; d.image.height = this.rt.height; d.dispose();
    this.stale = true;
    if (this.fbA) { this.fbA.dispose(); this.fbB.dispose(); this.fbA = this.fbB = null; }
    this.mat.uniforms.uRes.value.set(W, H);
  }

  // the hand torch's beam, for the glow in the air: strength 0..1, its direction in view space, the cone's cosine
  setTorch(strength, dirView, cosAngle, camera, fogDensity, posView) {
    const u = this.mat.uniforms;
    u.uTorch.value = strength;
    if (strength > 0) {
      u.uTorchDir.value.copy(dirView); if (posView) u.uTorchPos.value.copy(posView); u.uTorchCos.value = cosAngle; u.uFogDensity.value = fogDensity;
      const t = Math.tan(camera.fov * Math.PI / 360); u.uTan.value.set(t * camera.aspect, t);
    }
  }

  // autofocus: ease toward the target with a small lag, like a camera hunting
  autofocus(target, dt) {
    const k = 1 - Math.exp(-dt * 3.2);
    this.focus += (target - this.focus) * k;
    this.mat.uniforms.uFocus.value = Math.max(0.35, this.focus);
  }
  // held: a tapped thing is being held in focus. Returns the passing blur of the lens racking over, for the caller to add
  focusPull(held, dt) {
    const u = this.mat.uniforms;
    this.pull += ((held ? 1 : 0) - this.pull) * (1 - Math.exp(-dt * (held ? 5 : 2.2)));
    this.rack = Math.max(0, this.rack - dt / 0.38);
    u.uAperture.value = this.aperture * (1 + 4.5 * this.pull);
    u.uTilt.value = this.tiltBase * (1 - this.pull);
    u.uMaxBlur.value = this.maxBlur * (1 + 0.7 * this.pull);
    return 0.0045 * this.rack * this.rack;
  }

  // over: { scene, cam }, drawn on top of the world into the same picture (the hands), or nothing
  render(scene, camera, t, over) {
    this.stale = false;      // (see setSize: the depth picture is this size and about to be drawn)
    const u = this.mat.uniforms;
    u.uTime.value = t; u.uNear.value = camera.near; u.uFar.value = camera.far;
    this.renderer.setRenderTarget(this.rt);
    this.renderer.render(scene, camera);
    // the hands go into the nearest sliver of the depth range, so they always sit in front of the world WITHOUT wiping
    // the world's depth: the lens reads that depth to know what is in focus (wiped, every wall read as "far away"
    // and blurred whenever something was held, badly so after a click opened the lens up)
    if (over) {
      const r = this.renderer, e = over.cam.projectionMatrix.elements, keep = e.slice(), k = 0.02;
      for (let c = 0; c < 4; c++) e[c * 4 + 2] = k * e[c * 4 + 2] + (k - 1) * e[c * 4 + 3];   // depth squeezed to the front (this camera only, so the hands' own shadows are untouched)
      r.autoClear = false; const was = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = true; r.render(over.scene, over.cam); r.shadowMap.needsUpdate = was; r.autoClear = true;
      for (let i = 0; i < 16; i++) e[i] = keep[i];
    }
    u.uTrip.value = this.trip; u.uTripT.value = this.tripT; u.uWay.value = this.way; u.uWayX.value = this.wayX;
    if (this.trip > 0.001) {
      // the trails need the picture before this one: the finished picture is kept, and the next is drawn over it
      const fresh = !this.fbA;
      if (fresh) { const mk = () => { const t = new THREE.WebGLRenderTarget(this.rt.width, this.rt.height, { type: THREE.HalfFloatType, depthBuffer: false }); t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; return t; }; this.fbA = mk(); this.fbB = mk(); }
      u.tPrev.value = this.fbB.texture; u.uTrail.value = fresh ? 0 : 1;
      this.renderer.setRenderTarget(this.fbA);
      this.renderer.render(this.scene, this.cam);
      this.renderer.setRenderTarget(null);
      this.copy.uniforms.t.value = this.fbA.texture; this.quad.material = this.copy;
      this.renderer.render(this.scene, this.cam);
      this.quad.material = this.mat; u.tPrev.value = null;
      const s = this.fbA; this.fbA = this.fbB; this.fbB = s;
      return;
    }
    if (this.fbA) { this.fbA.dispose(); this.fbB.dispose(); this.fbA = this.fbB = null; }
    u.uTrail.value = 0;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.cam);
  }
}
