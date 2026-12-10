// RadMoss: Lost in The Moss (the 3D moss maze): boot, the level flow, the landing page and the HUD.
import * as THREE from '../lib/three.module.js?v=88cddb5c';
import { generateMaze, mulberry32, difficulty, WALL } from './maze.js?v=371513c5';
import { Player, EYE } from './player.js?v=371513c5';
import { Canopy, Body } from './shadow.js?v=371513c5';
import { World } from './world.js?v=371513c5';
import { makeSky } from './sky.js?v=371513c5';
import { Post } from './post.js?v=371513c5';
import { Particles } from './particles.js?v=371513c5';
import { Ambience } from './audio.js?v=371513c5';
import { records, fmtTime } from './score.js?v=371513c5';
import { scentOf } from './scent.js?v=371513c5';
import { Textures, makeStrandTexture } from './materials.js?v=371513c5';
import { locationFor, rollWeather, neededTextures, LOCATIONS } from './locations.js?v=371513c5';
import { wind } from './wind.js?v=371513c5';
import { Shoots } from './shoots.js?v=371513c5';
import { Governor } from './governor.js?v=371513c5';
import { Models } from './models.js?v=371513c5';
import { updateWhimsy } from './whimsy.js?v=371513c5';
import { Book, drawBookIcon } from './book.js?v=371513c5';
import { Finds, FINDS, FIND_ORDER } from './finds.js?v=371513c5';
import { Satchel } from './satchel.js?v=371513c5';
import { Flashlight, TORCH_ANGLE } from './torch.js?v=371513c5';
import { Hands, POSES, HOLD, LIGHT, MOTION, SETTLE, LIFE, handFoley } from './hands.js?v=371513c5';
import { Handheld, remiliaToken } from './handheld.js?v=371513c5';
import { showProfile } from './profile.js?v=371513c5';
import { startUi2 } from './ui2.js?v=371513c5';
import { pictures, fileName } from './pictures.js?v=371513c5';
import { mountReport } from '../report.js?v=4934f950';
import { Beetles, SurfaceGrid, beetleOf, beetlePic, beetleGirl, RARITY } from './beetles.js?v=371513c5';
import { Cloud } from './cloud.js?v=371513c5';
import { gated, guest, kept, rnSession } from './store.js?v=371513c5';
import { Specs } from './specs.js?v=371513c5';
import { PERKS, readPerks } from './perks.js?v=371513c5';
import { Trip } from './trip.js?v=371513c5';
import { Marks } from './marks.js?v=371513c5';
import { GLOVES, gloveOf, glovesHeld, GLOVE_HOLDS } from './gloves.js?v=371513c5';
import { Intro } from './intro.js?v=371513c5';
import { Gallery, galleryWallets, galleryList, galleryRoom, seedOf, shortWallet, GALLERY_MAX } from './gallery.js?v=371513c5';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer: coarse)').matches;
const ui2 = params.get('ui') === '2' ? startUi2() : null;      // the second look, a prototype (ui2.js)
const quality = { high: params.get('q') ? params.get('q') === 'high' : !(coarse || innerWidth < 900 || (navigator.hardwareConcurrency || 8) <= 4) };
const FOG = new THREE.Color(0x8b9083);
const SUN = new THREE.Vector3(0.35, 0.8, 0.45);
// where the light comes from by the hour: the sun high through the trees, the dusk sun low, the moon lower and colder
const SUN_DAY = new THREE.Vector3(0.35, 0.8, 0.45), SUN_DUSK = new THREE.Vector3(0.6, 0.3, 0.55), SUN_NIGHT = new THREE.Vector3(0.5, 0.42, 0.62);
const sunOffset = SUN.clone().normalize().multiplyScalar(30);
const forcedTime = params.get('t');   // ?t=night | dusk | day, for looking at a place at a given hour
const startLevel = Math.max(1, parseInt(params.get('level'), 10) || 1);   // ?level=N: start in maze N, for looking at a place
const forcedSun = params.get('sun');  // ?sun=0..1: overcast to full sun, for looking at a place in a given light
// ?gen=1: the places that have an original set (grown in build/gen_*, no scans) use it instead of the Poly Haven scans
const original = params.get('gen') === '1';
const forcedSeed = params.get('seed');   // ?seed=N: the same maze and weather every load, for comparing a change
const wakes = params.get('wake') !== '0';   // ?wake=0: straight into the maze, without the waking-up
const tiltShift = params.get('tilt') !== '0';   // ?tilt=0: the camera without its tilt-shift, to compare
const modelsFor = l => (original && l.genModels) || l.models || [];

const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
const basePixelRatio = Math.min(devicePixelRatio, quality.high ? 1.5 : 1.0);
renderer.setPixelRatio(basePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping; // the post pass tone maps
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(FOG.getHex(), 0.08);
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 120);

// light: an overcast forest, sun low through the trees
const hemi = new THREE.HemisphereLight(0x9aa39a, 0x332a1c, 1.05);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d2, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(quality.high ? 2048 : 1024, quality.high ? 2048 : 1024);
sun.shadow.camera.near = 1; sun.shadow.camera.far = 60;
sun.shadow.camera.left = sun.shadow.camera.bottom = -16; sun.shadow.camera.right = sun.shadow.camera.top = 16;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3;
scene.add(sun); scene.add(sun.target);

// what only the sun sees: the leaves overhead and the walker herself (shadow.js)
const canopy = new Canopy(scene);
const body = new Body(scene, EYE);

const sky = makeSky(scene, renderer, FOG, SUN);
const post = new Post(renderer, quality);
if (!tiltShift) { post.mat.uniforms.uTilt.value = 0; post.tiltBase = 0; }
const player = new Player(camera, canvas);
const particles = new Particles(scene, quality);
// the hand torch: a camera-held spotlight after dark, once it has been found; it lights the rain and spores too
const torch = new Flashlight(scene, camera);
particles.setTorch(torch.uniforms);
const torchDirV = new THREE.Vector3(), torchPosV = new THREE.Vector3(), torchSrc = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), w: 0 };
// Radbro's own hands in front of the camera, and what they hold: the torch, a cigarette, the handheld (hands.js)
const hands = new Hands(scene, camera);
hands.scene.userData.h = innerHeight;
// the handheld's screen is RemiliaNET's global chat (handheld.js); ?chat=demo: a made-up feed, to try the device
const handheld = new Handheld({ demo: params.get('chat') === 'demo', input: $('#chat-in') });
hands.setScreen(handheld.texture);
const shoots = new Shoots(scene, quality);
const models = new Models(quality);

const ambience = new Ambience();

// the photo sets load per place: the ones this place needs before it builds, the next place's in the background
const textures = new Textures(new THREE.TextureLoader(), 'tex');
const strand = makeStrandTexture();
const world = new World(scene, textures, strand, quality, FOG, SUN);
// the governor: measured frame time decides how much detail this device gets
let shadowEvery = 1, shadowFrame = 0;
const probePixel = new Uint8Array(4);
// How big the world is drawn (post.js setScale). At the top level it is the screen's own size up to a count of
// pixels that a lens-blurred, grained picture gains nothing beyond (a 1440p window is drawn at about 1060 lines, a
// 4K one at the same); below the top it comes down in steps. The screen itself is never resized by this.
const PIXELS = quality.high ? 2.0e6 : 1.1e6;
const renderScale = q => Math.min(1, Math.sqrt(PIXELS / Math.max(1, innerWidth * innerHeight * basePixelRatio * basePixelRatio))) * (0.55 + 0.45 * q);
const governor = new Governor(q => {
  post.setScale(renderScale(q));
  shoots.setQuality(q);
  world.setFuzzQuality(q);
  shadowEvery = q > 0.6 ? 1 : q > 0.3 ? 2 : 4;
  particles.setRain(state.weather ? state.weather.rain * (0.4 + 0.6 * q) : 0);
  state.qualityLevel = q;
});
renderer.shadowMap.autoUpdate = false;


// --- state
// --- settings, kept in the browser
const SETTINGS_KEY = 'moss-maze-settings-v1';
const settings = Object.assign({ sens: 1, controls: true, bob: 1, asmr: true }, (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch { return {}; } })());
function applySettings() {
  player.sens = settings.sens; player.bobAmount = settings.bob;
  if (settings.look === undefined) settings.look = !!settings.controls;   // an older save hid both with the one switch
  document.body.classList.toggle('controls', !!settings.controls);
  document.body.classList.toggle('lookui', !!settings.look);
  $('#set-sens').value = settings.sens; $('#set-sens-out').textContent = settings.sens.toFixed(1);
  $('#set-bob').value = settings.bob; $('#set-bob-out').textContent = settings.bob.toFixed(1);
  $('#set-controls').checked = !!settings.controls; $('#set-look').checked = !!settings.look;
  $('#set-asmr').checked = settings.asmr !== false; ambience.setAsmr(settings.asmr !== false);
  $('#set-clean').checked = !!settings.clean; document.body.classList.toggle('nohud', !!settings.clean);
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* storage blocked */ }
}
$('#set-sens').addEventListener('input', e => { settings.sens = +e.target.value; applySettings(); });
$('#set-bob').addEventListener('input', e => { settings.bob = +e.target.value; applySettings(); });
$('#set-controls').addEventListener('change', e => { settings.controls = e.target.checked; applySettings(); });
$('#set-look').addEventListener('change', e => { settings.look = e.target.checked; applySettings(); });
$('#set-asmr').addEventListener('change', e => { settings.asmr = e.target.checked; applySettings(); });
$('#set-clean').addEventListener('change', e => { settings.clean = e.target.checked; applySettings(); });
// where a computer puts the pictures: Downloads, or a folder chosen here (only where the browser can write to a folder)
function showPicFolder() { $('#set-picdir').textContent = pictures.folder ? pictures.folder.name : 'downloads'; $('#set-picdir-reset').hidden = !pictures.folder; }
if (pictures.canPickFolder) {
  $('#set-picdir-row').hidden = false;
  pictures.loadFolder().then(showPicFolder);
  $('#set-picdir').addEventListener('click', () => pictures.pickFolder().then(showPicFolder, () => {}));
  $('#set-picdir-reset').addEventListener('click', () => pictures.clearFolder().then(showPicFolder));
}
// --- gloves (gloves.js). Which pair he wears is a setting of this device; which pairs there are to choose from is
// earned: the first, and one for each maze got out of. A pair not earned (a guest, a new device before its account
// has been read) is not worn, but the choice is kept for when it is.
let nftHeld = {};      // what the connected wallets hold, by collection (set by checkPerks)
const myGloves = () => glovesHeld(records.get(), nftHeld);
function showGloves() { $('#gloves-row').textContent = `gloves \u00b7 ${gloveOf(hands.glove).name.toLowerCase()} \u00b7 ${myGloves().length} of ${GLOVES.length}`; satchel.render(); }
function wearGloves(id) {
  const g = myGloves().find(x => x.id === id); if (!g) return;
  settings.glove = g.id; hands.setGlove(g.id); applySettings(); showGloves();
  toast(`gloves \u00b7 ${g.name.toLowerCase()}`);
}
function syncGloves() { const g = myGloves().find(x => x.id === settings.glove) || GLOVES[0]; if (hands.glove !== g.id) hands.setGlove(g.id); showGloves(); }
function nextGloves() {
  const l = myGloves(), g = l[(Math.max(0, l.findIndex(x => x.id === hands.glove)) + 1) % l.length];
  settings.glove = g.id; hands.setGlove(g.id); applySettings(); showGloves();
  toast(l.length > 1 ? `gloves \u00b7 ${g.name.toLowerCase()}` : 'one pair so far \u00b7 each maze you get out of gives another');
}
$('#gloves-row').addEventListener('click', nextGloves);
$('#settings-open').addEventListener('click', () => setMode('settings'));
$('#settings-done').addEventListener('click', () => setMode('paused'));
// the dev notes: the board of comments, suggestions, requests and ideas (notes.js, the same board as on its own page),
// laid over the start screen or the pause screen, which is still there underneath when it closes.
// From here a note can carry what the camera sees: the frame is drawn again and read off the canvas in the same breath
let board = null;
function cameraShot(type = 'image/jpeg') {
  post.render(scene, camera, performance.now() / 1000, hands.visible ? hands : null);
  return new Promise(done => canvas.toBlob(done, type, 0.85));
}
// P: the picture as the camera has it this instant (the scene and the hands, none of the display over it), with the
// game left running: no menu comes up, nothing is paused. It is always put in the journal (pictures.js); a computer
// also gets it as a file, in Downloads or the folder chosen in settings. A phone does not: no phone browser can be
// counted on to put it in the photos, so it is kept in the journal, which hands it to the share sheet ("Save Image")
let shooting = false;
function snap() {
  if (shooting) return; shooting = true;
  post.render(scene, camera, performance.now() / 1000, hands.visible ? hands : null);
  // both read off the one frame, in the same breath as it was drawn
  const jpg = new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.92));
  const png = coarse ? null : new Promise(done => canvas.toBlob(done, 'image/png'));
  // it is seen and heard to have been taken, clean screen or not: a blink of the picture and the shutter
  const fl = $('#shutter'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); ambience.shutter();
  const where = `maze ${state.level}` + (state.loc ? `, ${state.loc.name.toLowerCase()}` : '');
  const at = Date.now(), name = fileName(at).replace(/\.jpg$/, '.png');
  const toFile = png && png.then(b => pictures.toComputer(b, name));
  const toBook = jpg.then(b => pictures.add(b, where));
  Promise.allSettled([toBook, toFile]).then(([b, f]) => {
    shooting = false;
    const kept = b.status === 'fulfilled', file = f && f.status === 'fulfilled' ? f.value : null;
    const inBook = book.found ? 'in your journal' : 'for your journal (find the book to see it)';
    if (file) toast(file === 'downloads' ? `picture saved to your downloads${kept ? ' and ' + inBook : ''}` : `picture saved to ${file}${kept ? ' and ' + inBook : ''}`);
    else if (kept) { ambience.pickup(); toast(`picture kept ${inBook}`); }
    else toast('the picture could not be kept on this device');
  });
}
function showNotes(on) {
  document.body.classList.toggle('notes', on);
  if (!on) return;
  if (board) board.refresh(); else board = mountReport($('.report-box'), { capture: () => cameraShot('image/jpeg'), onClose: () => showNotes(false) });
}
$('#notes-open').addEventListener('click', () => showNotes(true));
$('#notes-open-paused').addEventListener('click', () => showNotes(true));

// --- tap or click to focus: the ray through that point says how far, the lock holds until you move on
const focusLock = { dist: 0, until: 0, pos: new THREE.Vector3(), yaw: 0 };
const reticle = $('#reticle');
const focusRay = new THREE.Raycaster();
focusRay.far = 14;
function focusHit(nx, ny) {
  // everything that is drawn, except the moss shoots and fuzz layers (too many, and they sit on surfaces that are hit anyway)
  focusRay.setFromCamera(new THREE.Vector2(nx, ny), camera);
  const targets = [];
  world.group.traverse(o => { if ((o.isMesh || o.isInstancedMesh) && o.visible && !(o.material && o.material.customProgramCacheKey && String(o.material.customProgramCacheKey()).startsWith('moss-fuzz'))) targets.push(o); });
  const hits = focusRay.intersectObjects(targets, false);
  return hits.length ? hits[0] : null;
}
player.onTap = (nx, ny, sx, sy) => {
  if (state.mode !== 'playing') return;
  if (hands.knife.out) { hands.knife.ask('slash'); return; }        // with the razor out a click is a cut
  const hit = focusHit(nx, ny);
  const bug = beetles.tap(focusRay.ray);
  focusLock.dist = hit !== null ? hit.distance : player.focusDistance(12, nx, ny);
  const frame = !bug && state.gallery ? gallery.tap(focusRay, hit ? hit.distance : 99) : null;
  if (bug) caughtBug(bug); else if (frame) showPicture(frame); else if (hit) { tapped(hit); touched(hit, nx, sx, sy); }
  focusLock.until = performance.now() / 1000 + 9;
  post.rack = 1;                       // the lens racks over: a moment's blur, then the tapped thing comes up sharp
  focusLock.pos.copy(player.pos); focusLock.yaw = player.yaw;
  reticle.style.left = sx + 'px'; reticle.style.top = sy + 'px';
  reticle.classList.remove('show'); void reticle.offsetWidth; reticle.classList.add('show');
};
function focusTarget(now) {
  if (focusLock.until > now && player.pos.distanceTo(focusLock.pos) < 0.9 && Math.abs(player.yaw - focusLock.yaw) < 1.0) return focusLock.dist;
  focusLock.until = 0;
  return player.focusDistance();
}

const menus = {};      // the start, pause and settings screens' cursors (lcdMenu, below)
const state = { mode: 'loading', level: 1, mazeTime: 0, runTime: 0, maze: null, diff: null, loc: null, flash: 0, hud: true, lastT: performance.now() / 1000 };
governor.apply(1);

// --- the small things: what a tap does, what the frogs and the bolting animal sound like, the finds, the journal
const finds = new Finds($);
// the journal: a Book and Quill, found on the floor of the first maze (J; the pause screen; a button on phones)
const book = new Book($, {
  author: playerName,
  sound: { page: () => ambience.pageTurn(), sign: () => ambience.bookSign(), open: () => ambience.bookThump(true), close: () => ambience.bookThump(false) },
  onClose: from => { satchel.sync(book); returnTo(from); },
  onSaved: r => toast(r === 'shared' ? 'picture sent' : 'picture saved to your downloads'),
});
// the satchel: what the player carries, in the old inventory's panel (I; the pause screen; the bag button on phones)
const satchel = new Satchel($, {
  book,
  sound: { open: () => ambience.satchelSound(true), close: () => ambience.satchelSound(false), use: () => ambience.cloth(true), tab: () => ambience.pageTurn() },
  // what is in his hands now; choosing one puts it away
  held: () => [
    hands.holding('device') && { kind: 'device', name: 'Handheld', where: 'left hand', verb: 'Put away' },
    hands.holding('torch') && { kind: 'torch', name: 'Hand torch', where: 'right hand, lit', verb: 'Switch off' },
    hands.holding('cig') && { kind: 'cigs', name: 'Cigawrette', where: 'lit', verb: 'Put out' },
    hands.knife.out && { kind: 'razor', name: 'Barber\'s razor', where: 'right hand, open', verb: 'Put away' },
    specs.on && { kind: 'glasses', name: 'RemiVision', where: 'on your face', verb: 'Take off' },
  ].filter(Boolean),
  stats: () => {
    const r = records.get(), fast = r.fastest && r.fastest[state.level];
    return [
      ['This run'], ['Maze', state.level], ['Place', state.loc ? state.loc.name : '-'], ['Time in this maze', fmtTime(state.mazeTime)], ['Total time', fmtTime(state.runTime)],
      ['Finds', `${[...finds.seen].length}`], ['Items', `${satchel.count()}`],
      ['Save'], [cloud.status.text || 'saved on this device', ''],
      ['All time'], ['Runs started', r.runs || 0], ['Deepest maze', r.bestMazes || 0], ['Longest run', fmtTime(r.bestTime || 0)], [`Best time, maze ${state.level}`, fast ? fmtTime(fast) : '-'],
      ['Finds', `${new Set([...Object.keys(finds.ever), ...finds.seen]).size}`], ['Bugs caught', `${beetles.book.count()}/${beetles.book.total()}`],
    ];
  },
  // one small true thing hidden in each place, and the Radbros grown into the walls: red until found, green after
  finds: () => {
    const places = FIND_ORDER.map(id => { const L = LOCATIONS.find(l => l.id === id), got = finds.wasFound(id); return { id, found: got, name: got ? FINDS[id].title : (L ? L.name : id) }; });
    const bros = [...new Set([...Object.keys(finds.ever), ...finds.seen])].filter(id => String(id).startsWith('radbro')).map(id => ({ id, found: true, name: `Radbro, maze ${String(id).split(':')[1]}` }));
    return [...places, ...bros];
  },
  onFind: id => { satchel.close(); finds.show(id, 'from the satchel'); },
  bugs: () => beetles.book.list(),
  onBug: id => { satchel.close(); showBug(id, 'from the bug book'); },
  options: () => [
    { label: 'Sound', value: ambience.muted ? 'Off' : 'On', run: () => { ambience.setMuted(!ambience.muted); $('#mute').textContent = ambience.muted ? 'sound off' : 'sound on'; } },
    { label: '3D sound', value: settings.asmr !== false ? 'On' : 'Off', run: () => { settings.asmr = settings.asmr === false; applySettings(); } },
    { label: 'Clean screen', value: settings.clean ? 'On' : 'Off', run: () => { settings.clean = !settings.clean; applySettings(); } },
    { label: 'Gloves', value: gloveOf(hands.glove).name, run: () => nextGloves() },
    { label: 'Journal', value: 'Open', run: () => { if (!book.found) { satchel.say('You have not found the book yet.'); return; } const f = satchel.from; satchel.close(true); openBook(f, true); } },
    { label: 'All settings', value: 'Open', run: () => { satchel.close(true); setMode('settings'); } },
    { label: 'Report a bug or an idea', value: 'Open', run: () => { satchel.close(true); showNotes(true); } },
  ],
  // every pair of gloves there is: the ones he has can be put on, the rest say which maze gives them
  gloves: () => { const mine = myGloves(); return GLOVES.map(g => ({ id: g.id, name: g.name, main: g.main, panel: g.panel, trim: g.trim, held: mine.includes(g), worn: hands.glove === g.id, how: g.need > 0 ? `Get out of maze ${g.need} to unlock${GLOVE_HOLDS[g.mark] ? `, or hold ${GLOVE_HOLDS[g.mark].what} in a connected wallet` : ''}.` : GLOVE_HOLDS[g.mark] ? `Hold ${GLOVE_HOLDS[g.mark].what} in a connected wallet to unlock.` : '' })); },
  onGlove: id => wearGloves(id),
  perkName: set =>(PERKS.find(p => p.set === set) || {}).name || set,
  // how a thing not yet his is come by: the collection that gives it, and whether it lies somewhere in the mazes
  lockHow: kind => {
    const P = PERKS.find(p => (kind === 'book' ? p.book : p.items.some(i => i.kind === kind))), wild = kind !== 'razor';
    return P ? `Hold 1x ${P.name.toLowerCase()} to unlock${wild ? ', or discover in the wild' : ''}.` : 'Discover in the wild.';
  },
  verb: it => (it.kind === 'glasses' ? (specs.on ? 'Take off' : 'Put on') : it.kind === 'razor' ? (hands.knife.out ? 'Put away' : 'Draw') : it.kind === 'torch' ? (state.torchOn ? 'Switch off' : 'Switch on') : it.kind === 'written' ? 'Read' : it.kind === 'shroom' ? 'Eat' : it.kind === 'lighter' ? 'Flick' : it.kind === 'cigs' ? (hands.holding('cig') ? 'Put out' : 'Smoke') : it.kind === 'device' ? (!hands.holding('device') ? 'Take out' : 'Put away') : 'Write in'),
  onClose: from => returnTo(from),
  onUse: (it, i, from) => {
    if (it.kind === 'book') { satchel.close(true); book.view = { kind: 'quill', page: book.state.quill.page }; openBook(from, true); }
    else if (it.kind === 'written') { satchel.close(true); book.view = { kind: 'read', book: it.book, page: -1 }; openBook(from, true); }
    else if (it.kind === 'torch') { toggleTorch(); if (satchel.isOpen) satchel.drawPage(); }
    else if (it.kind === 'cigs') { toggleSmoke(); satchel.close(); }
    else if (it.kind === 'lighter') { satchel.close(); flickLighter(); }
    else if (it.kind === 'shroom') { satchel.close(); eatShroom(i); }
    else if (it.kind === 'device') { toggleDevice(); satchel.close(); }
    else if (it.kind === 'razor') { toggleRazor(); satchel.close(); }
    else if (it.kind === 'glasses') { satchel.close(); toggleSpecs(); }
  },
});
function returnTo(from) { if (from === 'landing') setMode('landing'); else if (from === 'paused') setMode('paused'); else begin(); }
function openSatchel(from) {
  if (state.mode === 'satchel') return;
  learnt.bag = true;
  const f = from || (state.mode === 'paused' ? 'paused' : state.mode === 'landing' ? 'landing' : 'playing');
  if (!['playing', 'paused', 'landing'].includes(f)) return;
  setMode('satchel');
  if (player.locked) document.exitPointerLock();
  satchel.open(f);
}
$('#satchel-open-paused').addEventListener('click', () => openSatchel('paused'));
$('#bag-btn').addEventListener('click', () => openSatchel('playing'));
$('#satchel-open-landing').addEventListener('click', () => openSatchel('landing'));
$('#sat-done').addEventListener('click', () => satchel.close());
$('#bq-x').addEventListener('click', () => book.close());
$('#paused-x').addEventListener('click', () => $('#resume').click());
$('#settings-x').addEventListener('click', () => setMode('paused'));
function toggleTorch() { if (!torch.on && hands.knife.out) toggleRazor(); if (!torch.usable) { toast(torch.owned ? 'too bright for the torch' : 'no torch'); return; } torch.toggle(); state.torchOn = torch.on; ambience.torchClick(torch.on); toast(torch.on ? 'torch on' : 'torch off'); }
// the razor: R draws it and puts it away; a click cuts, the right button is the heavy cut, G looks it over. It is
// the right hand's, as the torch is, so the one puts the other away.
function toggleRazor() {
  if (!satchel.has('razor')) { toast('no razor'); return; }
  const on = !hands.knife.out;
  if (on && torch.on) toggleTorch();
  hands.set('razor', on);
}
player.onAlt = () => { if (state.mode === 'playing' && hands.knife.out) hands.knife.ask('heavy'); };
addEventListener('contextmenu', e => { if (state.mode === 'playing') e.preventDefault(); });
// what a cut meets: whatever is within arm's reach straight ahead answers as a touch does
hands.knife.onEvent = (name, move) => {
  if (name === 'cloth') { ambience.cloth(); return; }
  if (name !== 'hit') { ambience.razor(name); return; }
  const hit = focusHit(0, -0.05);
  if (hit && hit.distance < (move === 'heavy' ? 1.5 : 1.25)) { tapped(hit); touched(hit, 0, innerWidth / 2, innerHeight / 2);
    // it has met something: the blade stands still in it for a moment (hitstop), and the picture is hard for a frame
    hands.knife.stop = move === 'heavy' ? HIT.stopHeavy : HIT.stop; state.impact = Math.max(state.impact || 0, move === 'heavy' ? HIT.frameHeavy : HIT.frame);
    carve(hit, move === 'heavy'); }
};
// a cut that meets moss strips it away (marks.js): a mark that stays, to know the place again by
const _carveN = new THREE.Vector3(), _carveM = new THREE.Matrix4(), _carveR = new THREE.Vector3();
function carve(hit, heavy) {
  if (state.gallery || !state.maze || !hit.face) return false;
  const mat = Array.isArray(hit.object.material) ? hit.object.material[0] : hit.object.material;
  if (!mat || !mat.userData || !mat.userData.uniforms || !mat.userData.uniforms.uCutA) return false;      // (only the moss gives way)
  _carveN.copy(hit.face.normal);
  if (hit.object.isInstancedMesh && hit.instanceId !== undefined) { hit.object.getMatrixAt(hit.instanceId, _carveM); _carveN.transformDirection(_carveM); }
  _carveN.transformDirection(hit.object.matrixWorld);
  _carveR.set(1, 0, 0).applyQuaternion(camera.quaternion);
  marks.cut(hit.point, _carveN, _carveR, heavy);
  particles.puff(hit.point.x, hit.point.y, hit.point.z, _carveN.x, _carveN.y, _carveN.z, heavy ? 26 : 16);
  if (!learnt.carved) { learnt.carved = true; toast('cut into the moss \u00b7 it stays'); }
  saveWalk();
  return true;
}
// what a blow does to the moment: how long the razor stands still in what it met (seconds), how hard the picture is
// for that frame (0..1), and how fast that goes (1/seconds). strike: the lighter's wheel after dark
const HIT = { stop: 0.045, stopHeavy: 0.085, frame: 0.5, frameHeavy: 1, strike: 0.4, fade: 22 };
// A thing asked for a moment too soon (the hands still busy with the last thing) is kept and done as soon as it can
// be, for `secs` at most; only then is he told it cannot be. One of each kind is kept.
const asked = new Map();
function soon(kind, tryIt, no, secs = 0.45) { if (tryIt()) { asked.delete(kind); return; } asked.set(kind, { tryIt, no, t: secs }); }
function askedTick(dt) { for (const [k, a] of asked) { if (state.mode !== 'playing') { asked.delete(k); continue; } if (a.tryIt()) asked.delete(k); else if ((a.t -= dt) <= 0) { asked.delete(k); if (a.no) a.no(); } } }
// Walking up to a thing picks it up within its reach; so does having just walked past it a little wide (within
// GRACE more, and now going away from it)
const GRACE = 0.3;
function reached(t) {
  const d = Math.hypot(player.pos.x - t.pos.x, player.pos.z - t.pos.z), r = t.reach || 0.6;
  if (d <= r) return true;
  if (d > r + GRACE) { t.nearest = undefined; return false; }
  if (t.nearest === undefined || d < t.nearest) { t.nearest = d; return false; }
  return d > t.nearest + 0.04;
}
// (For testing the hands the razor was in the satchel from the start, 2026-11-18. Taken out for the live game
// 2026-11-19: nothing in the mazes gives one yet, so it is only in satchels that already hold it.)
// the handheld is his from the start
if (!satchel.has('device')) satchel.add({ kind: 'device' });
// (For testing, cigarettes and a lighter were given from the start, 2026-11-16. Taken out for the live game
// 2026-11-19: they are found on a stump from maze 3 on.)
function toggleDevice() {
  const on = !hands.holding('device');
  hands.set('device', on); handheld.show(on);
  hands.deviceUp = hands.holding('device');   // taken out is held up to be read: there is no half-way
  ambience.deviceOut(on);
}
handheld.onType = on => { hands.deviceUp = hands.holding('device'); if (on) player.keys.clear(); };
handheld.onTab = dir => { handheld.nextPage(dir); ambience.pageTurn(); };
// a page turned or a letter typed is the thumb pressing the handheld's buttons
{ const np = handheld.nextPage.bind(handheld); handheld.nextPage = dir => { hands.press(1); return np(dir); }; }
$('#chat-in').addEventListener('input', () => hands.press(0.6));
handheld.onSay = () => ambience.sendChime();
handheld.onEmpty = () => { if (coarse && hands.holding('device')) toggleDevice(); };   // on a phone an empty message puts it away
// a cigarette out of the pack and lit, or the one in hand put out
function toggleSmoke() {
  if (hands.holding('cig')) { hands.set('cig', false); ambience.cloth(); toast('put out'); return; }
  const i = satchel.slots.findIndex(s => s && s.kind === 'cigs');
  if (i < 0) { toast('nothing to smoke'); return; }
  if (!satchel.has('lighter')) { toast('nothing to light it with'); return; }
  soon('smoke', () => {
    const i = satchel.slots.findIndex(s => s && s.kind === 'cigs');
    if (i < 0 || hands.holding('cig')) return true;
    if (!hands.set('cig', true)) return false;
    ambience.cloth();
    const it = satchel.slots[i]; it.n = (it.n ?? 20) - 1;
    if (it.n <= 0) { satchel.remove(i); toast('the last one'); } else { satchel.save(); satchel.render(); toast(`${it.n} left in the pack`); }
    return true;
  }, () => toast('hands full'));
}
hands.onStub = () => toast('smoked down to the filter');
// however a cigarette leaves his hand (smoked down, put out, or put out to free the hand for something else) it is
// dropped a step ahead and ground into the ground there (marks.js): a scorch in the moss and a butt with its ember
{ const set0 = hands.set.bind(hands);
  hands.set = (what, on) => {
    const had = hands.holding('cig'), lit = had && hands.cig && hands.cig.phase !== 'light';
    const r = set0(what, on);
    if (had && !hands.holding('cig')) dropButt(lit);
    return r;
  }; }
function dropButt(lit) {
  if (!state.maze || state.gallery || !['playing', 'satchel', 'paused', 'book'].includes(state.mode)) return;
  const c = state.diff.cell, m = state.maze, fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  let x = player.pos.x + fx * 0.45, z = player.pos.z + fz * 0.45;
  const gx = Math.floor(x / c), gz = Math.floor(z / c);
  if (!(gx >= 0 && gz >= 0 && gx < m.W && gz < m.H && m.grid[gz * m.W + gx] !== WALL)) { x = player.pos.x; z = player.pos.z; }
  const depth = waterDepthAt(x, z), wet = depth > 0, y = world.floorY(x, z) + (wet ? depth : 0);      // (in water it floats)
  marks.butt(x, y, z, player.yaw + 1.2 + Math.random() * 0.8, state.mazeTime, wet, lit);
  if (lit) ambience.ashTap();
  if (!learnt.butt) { learnt.butt = true; setTimeout(() => toast(wet ? 'dropped in the water' : 'ground out \u00b7 the butt marks the spot'), 900); }
  saveWalk();
}
// --- the RemiVision (specs.js): V puts them on and takes them off. On, RemiliaNET's chat scrolls up the side of the
// view while he walks. They need a RemiliaNET sign-in to have anything to show: put on without one, he is asked.
const specs = new Specs($('#specs'), handheld);
function toggleSpecs() {
  if (!satchel.has('glasses')) { toast('no glasses'); return; }
  const on = !specs.on;
  specs.wear(on); ambience.cloth(on); toast(on ? 'glasses on' : 'glasses off');
  if (on && state.mode === 'playing' && !handheld.demo) remiliaToken().catch(() => null).then(t => { if (!t && specs.on && state.mode === 'playing') askSignIn(); });
}
function askSignIn() { $('#ask-note').textContent = ''; setMode('ask'); if (player.locked) document.exitPointerLock(); }
$('#ask-signin').addEventListener('click', () => {
  if (!gated) { $('#ask-note').textContent = 'this copy has no sign-in \u00b7 play at mossmossmoss.quest/maze'; return; }
  // the walk is kept for the way back (a guest's too: it rides in this tab), and the glasses go back on
  saveWalk(true); try { sessionStorage.setItem('maze-specs', '1'); } catch { /* private mode */ }
  $('#ask-note').textContent = 'to RemiliaNET to sign in'; toFrontPage('signin=remilia');
});
$('#ask-later').addEventListener('click', () => begin());
$('#ask-x').addEventListener('click', () => begin());
// A thing picked up is no longer drawn, but it stays in the place with its lamp turned down to nothing: taking a
// light out of the scene makes every material in the maze compile again (a third of a second with the picture stopped)
function putAway(t) { t.group.traverse(o => { if (o.isLight) o.intensity = 0; else if (o.isMesh || o.isSprite || o.isPoints) o.visible = false; }); }
// walking up to the glasses on their stump picks them up
function checkSpecs() {
  const t = world.whimsy && world.whimsy.specs;
  if (!t || satchel.has('glasses')) return;
  if (!reached(t)) return;
  if (satchel.add({ kind: 'glasses' }) < 0) return;
  putAway(t); world.whimsy.specs = null;
  ambience.pickup(); cloud.touch(true);
  toast(coarse ? 'RemiVision' : 'RemiVision \u00b7 V to put them on');
}
// walking up to the razor on its stump picks it up
function checkRazor() {
  const t = world.whimsy && world.whimsy.razor;
  if (!t || satchel.has('razor')) return;
  if (!reached(t)) return;
  if (satchel.add({ kind: 'razor' }) < 0) return;
  putAway(t); world.whimsy.razor = null;
  ambience.pickup(); cloud.touch(true);
  toast(coarse ? 'Barber\'s razor' : 'Barber\'s razor \u00b7 R to draw it');
}
// --- What he works out as he goes. He wakes knowing nothing, so nothing is explained up front: one quiet line
// comes when a thing first matters and stays until he has done it (or 40 s), then never again on this machine.
// Someone who has already got out of a maze is not told anything.
const TAUGHT = 'moss-maze-taught-v1';
const taught = (() => { try { return JSON.parse(localStorage.getItem(TAUGHT) || '{}'); } catch { return {}; } })();
const learnt = { walked: 0, touched: false, bag: false, hurried: false, carved: false, butt: false };
const LESSONS = [
  { id: 'walk', text: coarse ? 'left thumb walks \u00b7 drag to look' : 'W A S D to walk \u00b7 mouse to look', when: () => true, done: () => learnt.walked > 3 },
  { id: 'goal', text: 'find the way out', when: () => learnt.walked > 3, done: () => lessonT > 6 },
  { id: 'touch', text: coarse ? 'tap the moss to touch it' : 'click the moss to touch it', when: () => learnt.walked > 9, done: () => learnt.touched },
  { id: 'bag', text: coarse ? 'what you find goes in the satchel' : 'I opens the satchel', when: () => satchel.slots.some(s => s && s.kind !== 'device'), done: () => learnt.bag || (coarse && lessonT > 6) },
  { id: 'hurry', text: 'hold shift to hurry', when: () => !coarse && learnt.walked > 45, done: () => learnt.hurried },
  { id: 'device', text: 'T takes out the handheld', when: () => !coarse && state.runTime > 90, done: () => hands.holding('device') },
];
let lesson = null, lessonT = 0;
const keepTaught = () => { try { localStorage.setItem(TAUGHT, JSON.stringify(taught)); } catch { /* storage blocked */ } };
function teach(dt) {
  const el = $('#teach');
  if (!teach.asked) { teach.asked = true; if (Object.keys(records.get().fastest || {}).length) { for (const l of LESSONS) taught[l.id] = 1; keepTaught(); } }
  document.body.classList.toggle('fresh', !taught.goal);      // (until he has been told it in its turn, the display's own "find the way out" waits)
  if (state.mode !== 'playing' || state.gallery || state.replay) { el.classList.remove('show'); return; }
  const sp = Math.hypot(player.vel.x, player.vel.z);
  learnt.walked += sp * dt; if (sp > player.walk * 1.25) learnt.hurried = true;
  lessonT += dt;
  if (lesson) {
    if (lesson.done() || lessonT > 40) { taught[lesson.id] = 1; keepTaught(); lesson = null; lessonT = 0; el.classList.remove('show'); }
    else el.classList.add('show');
    return;
  }
  if (lessonT < 2) return;      // a breath between one and the next
  const next = LESSONS.find(l => !taught[l.id] && l.when());
  if (!next) return;
  lessonT = 0;
  if (next.id !== 'goal' && next.done()) { taught[next.id] = 1; keepTaught(); return; }      // he has found it out for himself
  lesson = next; el.textContent = next.text;
}
// the phone's buttons for what the keys do: each shows only when it has something to do
const acts = { specs: $('#act-specs'), razor: $('#act-razor'), heavy: $('#act-heavy'), inspect: $('#act-inspect'), torch: $('#act-torch'), smoke: $('#act-smoke'), device: $('#act-device'), page: $('#act-page'), write: $('#act-write'), snap: $('#act-snap') };
acts.torch.addEventListener('click', () => { if (state.mode === 'playing') toggleTorch(); });
acts.smoke.addEventListener('click', () => { if (state.mode === 'playing') toggleSmoke(); });
acts.device.addEventListener('click', () => { if (state.mode === 'playing') toggleDevice(); });
acts.page.addEventListener('click', () => { if (state.mode === 'playing' && hands.holding('device')) { handheld.nextPage(); hands.deviceUp = true; ambience.pageTurn(); } });
acts.write.addEventListener('click', () => { if (state.mode === 'playing' && hands.holding('device')) handheld.type(true); });
acts.snap.addEventListener('click', () => snap());
acts.specs.addEventListener('click', () => { if (state.mode === 'playing') toggleSpecs(); });
acts.razor.addEventListener('click', () => { if (state.mode === 'playing') toggleRazor(); });
acts.heavy.addEventListener('click', () => { if (state.mode === 'playing') hands.knife.ask('heavy'); });
acts.inspect.addEventListener('click', () => { if (state.mode === 'playing') hands.knife.ask('inspect'); });
function showActs() {
  acts.razor.classList.toggle('on', satchel.has('razor')); acts.razor.classList.toggle('lit', hands.knife.out);
  const out = hands.holding('device');
  acts.heavy.classList.toggle('on', hands.knife.out && !out); acts.inspect.classList.toggle('on', hands.knife.out && !out);   // not while the handheld is up: its own buttons need the room
  acts.torch.classList.toggle('on', torch.usable); acts.torch.classList.toggle('lit', torch.lit);
  acts.smoke.classList.toggle('on', satchel.has('cigs') && satchel.has('lighter') || hands.holding('cig')); acts.smoke.classList.toggle('lit', hands.holding('cig'));
  acts.device.classList.toggle('on', true); acts.device.classList.toggle('lit', out);
  acts.page.classList.toggle('on', out); acts.write.classList.toggle('on', out && handheld.page === 'chat');
  acts.snap.classList.toggle('on', true);
  acts.specs.classList.toggle('on', satchel.has('glasses')); acts.specs.classList.toggle('lit', specs.on);
}
hands.onStrike = () => { ambience.lighter(); state.impact = Math.max(state.impact || 0, HIT.strike * (state.night || 0)); };
// the lighter by itself: flipped open, struck, held alight, snapped shut (hands.js flick). Z, or the lighter in the satchel
function flickLighter() {
  if (!satchel.has('lighter')) { toast('no lighter'); return; }
  if (hands.fidget || hands.lightUp) return;
  soon('flick', () => hands.flick(), () => toast('hands full'));
}
// --- the magic mushroom (trip.js): one grows somewhere in each maze from the second on; walking up to it picks it,
// and it stays in the satchel until it is eaten
const trip = new Trip(), FOV0 = camera.fov;
const marks = new Marks(scene);
function checkShroom() {
  const t = world.whimsy && world.whimsy.shroom;
  if (!t) return;
  if (!reached(t)) return;
  const i = satchel.slots.findIndex(s => s && s.kind === 'shroom');
  if (i >= 0) { satchel.slots[i].n = (satchel.slots[i].n ?? 1) + 1; satchel.save(); satchel.render(); }
  else if (satchel.add({ kind: 'shroom', n: 1 }) < 0) return;
  putAway(t); world.whimsy.shroom = null;
  ambience.pickup(); ambience.foleyPlay('root', null, 0.5);
  toast('Magic mushroom \u00b7 eat it from the satchel');
}
function eatShroom(i) {
  const it = satchel.slots[i]; if (!it || it.kind !== 'shroom') return;
  it.n = (it.n ?? 1) - 1;
  if (it.n <= 0) satchel.remove(i); else { satchel.save(); satchel.render(); }
  ambience.foleyPlay('rustle', null, 0.35, 1.5); ambience.foleyPlay('rustle', null, 0.3, 1.7, 0.45);
  const again = trip.on;
  trip.start();
  setTimeout(() => toast(again ? 'another one' : 'eaten \u00b7 it comes on slowly'), 300);
}
hands.onSound = name => {
  if (name === 'lid') ambience.lighterOpen(); else if (name === 'lidShut') ambience.lighterClose();
  else if (name === 'firstDraw') ambience.crackle(0.9, 0.8); else if (name === 'draw') ambience.crackle(2.0, 1);
  else if (name === 'exhale') ambience.exhale(2.8); else if (name === 'ash') ambience.ashTap();
  else handFoley(ambience, name);
};
handheld.onKey = () => ambience.keyBlip();
// walking up to a pack of cigarettes picks it up
function checkCigs() {
  const t = world.whimsy && world.whimsy.cigs;
  if (!t || satchel.has('cigs')) return;
  if (!reached(t)) return;
  if (satchel.add({ kind: 'cigs', n: 20 }) < 0) return;
  if (!satchel.has('lighter')) satchel.add({ kind: 'lighter' });   // the lighter lies with the pack
  putAway(t); world.whimsy.cigs = null;
  ambience.pickup();
  toast(coarse ? 'Cigawrettes and a lighter' : 'Cigawrettes and a lighter · C to smoke');
}
function playerName() {
  // a name is kept with a RemiliaNET sign-in, and is that account's handle; a guest has none
  try { const h = doors.handle || (cloud.tokens.find(t => t.handle) || {}).handle; if (h) return String(h); } catch { /* asked before the doors are up */ }
  if (gated) return '';
  try { const n = localStorage.getItem('moss-maze-name'); if (n) return n; } catch { /* storage blocked */ }
  try { const s = JSON.parse(localStorage.getItem('mossquest.save') || 'null'); if (s && s.name) return String(s.name); } catch { /* no game save */ }
  return '';
}
function openBook(from, fromSatchel = false) {
  if (!book.found || state.mode === 'book') return;
  const f = from || (state.mode === 'paused' ? 'paused' : state.mode === 'landing' ? 'landing' : 'playing');
  if (!['playing', 'paused', 'landing'].includes(f)) return;
  if (!fromSatchel && state.mode === 'satchel') return;
  setMode('book');
  if (player.locked) document.exitPointerLock();
  book.open(f);
}
document.body.classList.toggle('hasbook', book.found);
satchel.sync(book);
drawBookIcon($('#book-btn-art'));
$('#book-btn').addEventListener('click', () => openBook('playing'));
function toast(text) { if (satchel.isOpen) { satchel.say(text); return; }      // the satchel is over the view: it says it itself, on its own line
  const t = $('#toast'); t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); }
// walking over the book on the floor picks it up
// walking up to the torch on its stump in the second maze picks it up: it goes in the satchel, and after dark it is lit
function checkTorch() {
  const t = world.whimsy && world.whimsy.torch;
  if (!t || satchel.has('torch')) return;
  if (!reached(t)) return;
  satchel.add({ kind: 'torch' });
  putAway(t); world.whimsy.torch = null;
  torch.setLevel(true, state.night); state.torchOn = torch.on;
  ambience.pickup();
  toast(coarse ? 'Hand torch' : 'Hand torch \u00b7 F switches it');
}
function checkBook() {
  const b = world.whimsy && world.whimsy.book;
  if (!b || book.found) return;
  if (!reached(b)) return;
  book.find();
  putAway(b); world.whimsy.book = null;
  document.body.classList.add('hasbook');
  satchel.sync(book);
  ambience.pickup();
  toast(coarse ? 'Book and Quill' : 'Book and Quill \u00b7 J opens it');
}
const whimsyHooks = {
  // the one who leads the way is off down the hallway in a streak of light: the picture catches it for a frame, and
  // there is the small sound of it going
  warp: pos => {
    const d = Math.hypot(pos.x - player.pos.x, pos.z - player.pos.z); if (d > 16) return;
    state.impact = Math.max(state.impact || 0, 0.55 * (1 - d / 16));
    if (ambience.started && !ambience.muted) { const t = ambience.ctx.currentTime, g = 0.022 * (1 - d / 16); ambience.tone('sine', 380, 2400, t, 0.2, g, ambience.master); ambience.tone('sine', 2400, 1100, t + 0.18, 0.35, g * 0.5, ambience.verbIn || ambience.master); }
  },
  frogHop: (x, z) => { if (player.pos.distanceTo(new THREE.Vector3(x, player.pos.y, z)) < 6) ambience.frogHop(false); },
  frogLand: (x, z) => { if (world.inWater(x, z)) ambience.frogHop(true); },
  // the animal bolts: hooves or pads and the brush it goes through, from its side; a sika barks first now and then
  animalBolt: (spec, pos) => {
    const dx = pos.x - player.pos.x, dz = pos.z - player.pos.z;
    const pan = Math.max(-0.8, Math.min(0.8, -Math.sin(Math.atan2(dx, dz) - player.yaw))) ;
    const d = Math.hypot(dx, dz);
    if (spec.bark && Math.random() < 0.5) ambience.call(spec.bark);
    ambience.bolt(spec.sound, pan, d, spec.heavy);
  },
  mazeTime: 0,
};
// --- the bugs of Beetleboy (beetles.js)
// the solid things only: walls, floor, banks. No leaves or hanging moss (cut-out cards), no fuzz layers, nothing instanced or walking
function solidMeshes() {
  const out = [];
  world.group.traverse(o => { const m = o.material; if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.visible && m && !Array.isArray(m) && !m.transparent && !(m.alphaTest > 0) && !(m.customProgramCacheKey && String(m.customProgramCacheKey()).startsWith('moss-fuzz')) && o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count > 600) { o.updateWorldMatrix(true, false); out.push(o); } });
  return out;
}
// is something else (a moss cushion, a fern, a boulder) between the eye and that spot? One ray against everything the grid does not hold, about a millisecond
const bugRay = new THREE.Raycaster();
function bugBlocked(eye, point) {
  if (!world._bugOthers) { const solid = new Set(solidMeshes()); const o = world._bugOthers = []; world.group.traverse(m => { if ((m.isMesh || m.isInstancedMesh) && m.visible && !solid.has(m) && !m.isSkinnedMesh && !(m.material && m.material.customProgramCacheKey && String(m.material.customProgramCacheKey()).startsWith('moss-fuzz'))) o.push(m); }); }
  const d = point.clone().sub(eye), L = d.length();
  bugRay.set(eye, d.normalize()); bugRay.far = L - 0.03;
  return bugRay.intersectObjects(world._bugOthers, false).length > 0;
}
// the depth of the picture just drawn, at a handful of spots, read back in one go: so a beetle can sit on what is seen
const bugProbe = (() => {
  const N = 40, rtp = new THREE.WebGLRenderTarget(N, 1, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const uvs = Array.from({ length: N }, () => new THREE.Vector2(-1, -1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDepth: { value: null }, uUv: { value: uvs } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tDepth; uniform vec2 uUv[${N}];
      void main() {
        int i = int(gl_FragCoord.x); vec2 uv = uUv[0];
        for (int k = 0; k < ${N}; k++) { if (k == i) uv = uUv[k]; }
        float d = clamp(texture2D(tDepth, uv).x, 0.0, 0.99999994);
        vec4 e = fract(d * vec4(1.0, 255.0, 65025.0, 16581375.0)); e -= e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
        gl_FragColor = e;
      }`,
  });
  const sc = new THREE.Scene(), cm = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; sc.add(quad);
  const px = new Uint8Array(N * 4), out = new Float32Array(N);
  return {
    N,
    // Asked now, answered a frame or two later (a promise of the depths, or null if it cannot be asked just now).
    // Waiting here for the answer stopped the game until the card had finished everything it had been handed: a
    // stutter five times a second for as long as any beetle was out.
    read(uv) {
      if (post.stale || this.busy) return null;      // resized and not drawn since: there is no depth to read yet (and reading it now is what blacked the picture out)
      const n = Math.min(N, uv.length >> 1);
      for (let i = 0; i < N; i++) uvs[i].set(i < n ? uv[i * 2] : -1, i < n ? uv[i * 2 + 1] : -1);
      mat.uniforms.tDepth.value = post.rt.depthTexture;
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(rtp); renderer.render(sc, cm); renderer.setRenderTarget(was);
      this.busy = true;
      return renderer.readRenderTargetPixelsAsync(rtp, 0, 0, N, 1, px).then(() => {
        this.busy = false;
        for (let i = 0; i < n; i++) out[i] = px[i * 4] / 255 + px[i * 4 + 1] / 65025 + px[i * 4 + 2] / 16581375 + px[i * 4 + 3] / 4228250625;
        return out;
      }, () => { this.busy = false; return null; });
    },
  };
})();
const beetles = new Beetles({ scene, camera, meshes: solidMeshes, blocked: bugBlocked, probe: bugProbe, max: quality.high ? 5 : 3, water: (x, z) => waterDepthAt(x, z), puff: (x, y, z, nx, ny, nz, n) => particles.puff(x, y, z, nx, ny, nz, n) });
// hold a bug's page up: its picture, its name, what the wiki says of it
const bugImgs = {}, girlImgs = {};
function showBug(id, sub) {
  const sp = beetleOf(id); if (!sp) return;
  const R = RARITY[sp.rarity];
  const img = bugImgs[id] || (bugImgs[id] = Object.assign(new Image(), { src: beetlePic(id) }));
  // her portrait beside it, where the wiki has one: she stands at the left, the beetle at her feet to the right
  const gsrc = beetleGirl(id), girl = gsrc ? (girlImgs[id] || (girlImgs[id] = Object.assign(new Image(), { src: gsrc }))) : null;
  finds.card({
    kicker: `${R.name.toLowerCase()} · bug`, title: sp.name, sub: sub || `bug book ${beetles.book.count()}/${beetles.book.total()}`, note: sp.desc, latin: sp.latin, color: R.color, dark: !girl, h: girl ? 212 : 160,
    draw: (ctx, w, h) => {
      const ok = im => im && im.complete && im.naturalWidth;
      const put = () => {
        ctx.clearRect(0, 0, w, h);
        if (ok(girl)) {
          const gh = h - 4, gw = gh * girl.naturalWidth / girl.naturalHeight;
          ctx.drawImage(girl, 2, 2, gw, gh);
          if (ok(img)) { const s = Math.min(w - gw - 8, 84); ctx.drawImage(img, w - s - 1, h - s - 4, s, s); }
        } else if (ok(img)) { const s = Math.min(w, h) - 14; ctx.drawImage(img, (w - s) / 2, (h - s) / 2, s, s); }
      };
      put();
      for (const im of [img, girl]) if (im && !ok(im)) im.addEventListener('load', put, { once: true });
    },
  });
}
function caughtBug(sp) {
  const first = beetles.book.add(sp.id);
  ambience.pickup();
  cloud.touch();
  if (first) showBug(sp.id); else toast(`${sp.name.toLowerCase()} · already in the bug book`);
}
function caption(m) { $('#hud-moss').textContent = `${m.name.toLowerCase()} · ${(m.common || m.form).toLowerCase()}`; state.speciesT = -6; }
function foundFind(f) {
  if (!f || finds.isFound(f.id)) return;
  if (finds.found(f.id, state.level, state.loc.name)) ambience.call('wren');
}
// Anything within arm's reach answers a tap with its own small sound, from where it was touched (asmr.js touch):
// moss gives, stone knocks, bark is hollow, water plips. What it is, is read from what was hit: the still water and
// the ground by the place's own ground, a bank by the moss or bare rock at that spot, brick in the tunnels, wood
// for a wall of logs, bark for a trunk or anything else standing.
// Is it moss there? Asked of the picture itself: the frame is drawn once more without the hands and the colour
// under the finger is read. Green is moss (or a leaf); anything else is the bare thing.
// Whether the spot under a point of the screen is moss green. Read from the picture as it was last drawn (the world
// before the lens and the grade, kept by post.js), which costs nothing; it used to draw the whole picture a second
// time for this, a frame's worth of standing still on every touch and every cut that landed. The hands are in that
// picture too, marked by an alpha of nothing: those pixels are passed over, and if the hands cover the whole spot
// the picture is drawn once more without them, as before.
const greenPx = new Uint16Array(4 * 49);
function greenSums(sx, sy) {
  if (post.stale) return null;
  const rt = post.rt, r = renderer.domElement.getBoundingClientRect();
  const x = Math.round((sx - r.left) / r.width * rt.width), y = Math.round((1 - (sy - r.top) / r.height) * rt.height);
  if (x < 3 || y < 3 || x > rt.width - 4 || y > rt.height - 4) return null;
  renderer.readRenderTargetPixels(rt, x - 3, y - 3, 7, 7, greenPx);
  let R = 0, G = 0, B = 0, n = 0;
  for (let i = 0; i < greenPx.length; i += 4) { if (greenPx[i + 3] === 0) continue; R += THREE.DataUtils.fromHalfFloat(greenPx[i]); G += THREE.DataUtils.fromHalfFloat(greenPx[i + 1]); B += THREE.DataUtils.fromHalfFloat(greenPx[i + 2]); n++; }
  return n >= 6 ? [R, G, B, n] : null;
}
function looksGreenDrawn(sx, sy) {
  renderer.setRenderTarget(null);
  post.render(scene, camera, performance.now() / 1000, null);
  const gl = renderer.getContext(), r = renderer.domElement.getBoundingClientRect();
  const x = Math.round((sx - r.left) / r.width * gl.drawingBufferWidth), y = Math.round((1 - (sy - r.top) / r.height) * gl.drawingBufferHeight);
  const px = new Uint8Array(4 * 49); gl.readPixels(Math.max(0, x - 3), Math.max(0, y - 3), 7, 7, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let R = 0, G = 0, B = 0; for (let i = 0; i < px.length; i += 4) { R += px[i]; G += px[i + 1]; B += px[i + 2]; }
  return [R, G, B];
}
const GREEN = { r: 1.3, b: 1.55, lr: 1.45, lb: 2.8 };      // drawn picture: green over red, over blue (measured: moss about 1.4-1.6 and 1.7-2.1, rock under this green light 1.2 and 1.3); lr, lb: the same for the undrawn one
function looksGreen(sx, sy) {
  try {
    const q = greenSums(sx, sy);
    if (q) return q[1] > q[0] * GREEN.lr && q[1] > q[2] * GREEN.lb;
    const d = looksGreenDrawn(sx, sy);
    return d[1] > d[0] * GREEN.r && d[1] > d[2] * GREEN.b;
  } catch { return false; }
}
function touched(hit, nx = 0, sx = innerWidth / 2, sy = innerHeight / 2) {
  if (hit.distance > 2.6) return;   // (the ground at the walker's own feet is 1.7 m from the eye)
  learnt.touched = true;
  const w = world, pt = hit.point, mat = hit.object.material;
  const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
  const green = looksGreen(sx, sy), up = n.y > 0.75;
  let kind;
  if (w.cushions && hit.object === w.cushions.mesh) kind = 'moss';
  else if (up && waterDepthAt(pt.x, pt.z) > 0) kind = 'water';
  else if (mat && (mat.alphaTest > 0 || mat.transparent)) kind = 'leaf';                       // a fern, a plant, hanging moss: a card with a cut-out
  else if (up) kind = green ? 'moss' : ({ wet: 'mud', dry: 'leaf', rock: 'stone', mud: 'mud' }[state.loc.ground] || 'mud');
  else if (w.wallGeos && w.wallGeos.includes(hit.object.geometry)) kind = green ? 'moss' : state.loc.ceiling === 'tunnel' ? 'brick' : 'stone';
  else kind = green ? 'moss' : state.loc.wall && state.loc.wall.kind === 'logs' ? 'wood' : 'bark';
  ambience.touch(kind, nx * 34, hit.distance);
}
// a tap on a moss cushion puffs its spores and names it; a tap on the place's find holds its drawing up
function tapped(hit) {
  const w = world;
  if (w.cushions && hit.object === w.cushions.mesh && hit.instanceId !== undefined && hit.distance < 3.5) {
    const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    particles.puff(hit.point.x, hit.point.y, hit.point.z, n.x, n.y, n.z, 22 + Math.round(22 * (1 - hit.distance / 3.5)));
    ambience.puff();
    const sp = w.cushions.species[hit.instanceId];
    if (sp) caption(sp);
  }
  const f = w.whimsy && w.whimsy.find;
  if (f && hit.object === f.mesh && hit.distance < 4) foundFind(f);
  // a hidden Radbro, found and tapped: his drawing is held up and kept, as the place's find is
  (w.faceMarks || []).forEach((m, k) => {
    if (hit.distance < 4.5 && Math.hypot(hit.point.x - m.pos[0], hit.point.y - m.pos[1], hit.point.z - m.pos[2]) < m.size * 1.15 && finds.found(`radbro:${state.level}:${k}`, state.level, state.loc.name)) ambience.call('wren');
  });
}
// walking up to the find and looking at it finds it too
function checkFind() {
  const f = world.whimsy && world.whimsy.find;
  if (!f || finds.isFound(f.id)) return;
  const d = Math.hypot(player.pos.x - f.pos.x, player.pos.z - f.pos.z);
  if (d > f.radius + 1.0) return;
  const to = f.pos.clone().sub(camera.position).normalize();
  const fwd = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
  if (to.dot(fwd) > 0.9) foundFind(f);
}

// --- the way out, as the mushroom shows it. The spores' own map of the maze (scent.js) is followed a few tiles on
// from where he stands, and that point is the way: turned toward it the trip is euphoric, light pouring from
// where it leads; turned away it is the way down, red and dark with fire coming up from below. state.way: how
// nearly he faces it (-1 his back to it, 1 straight at it), eased; state.wayX: where it lies across the picture
// (-1 the left edge, 1 the right, past them when it is off to the side or behind)
const _way = [0, 0, 0];
function wayShown(dt) {
  const sc = state.scent; if (!sc || !state.maze) { state.way = 0; state.wayX = 0; return; }
  const c = state.diff.cell;
  let x = (Math.floor(player.pos.x / c) + 0.5) * c, z = (Math.floor(player.pos.z / c) + 0.5) * c;
  for (let i = 0; i < 4; i++) { sc.at(x, z, _way); if (!_way[2]) break; x += _way[0] * c; z += _way[1] * c; }
  let dx = x - player.pos.x, dz = z - player.pos.z, dl = Math.hypot(dx, dz);
  if (dl < 0.3) { sc.at(player.pos.x, player.pos.z, _way); dx = _way[0]; dz = _way[1]; dl = Math.hypot(dx, dz) || 1; }
  dx /= dl; dz /= dl;
  const yaw = player.cyaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const ahead = fx * dx + fz * dz, side = rx * dx + rz * dz;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect;
  const sx = ahead > 0.05 ? Math.max(-3, Math.min(3, side / ahead / half)) : Math.sign(side || 1) * 3;
  const k = 1 - Math.exp(-dt * 2.5);
  state.way = (state.way || 0) + (ahead - (state.way || 0)) * k;
  state.wayX = (state.wayX || 0) + (sx - (state.wayX || 0)) * Math.min(1, k * 2);
}

async function newLevel(level, o = {}) {
  state.level = level; state.mazeTime = 0;
  marks.clear();
  beetles.clear(); world._bugOthers = null;
  const G = state.gallery;      // (null in the maze)
  const loc = state.loc = G ? G.loc : locationFor(level);
  const d = state.diff = difficulty(level, 0, loc);
  if (G) { d.curtains = 0; d.zones = 1; }      // nothing hung across a room whose walls are for looking at
  // the maze and its weather grow from one number, so a walk left off can be found again as it was (saveWalk)
  const seed = state.seed = G ? G.seed : o.seed ?? (((forcedSeed ? parseInt(forcedSeed, 10) : Date.now()) ^ (level * 2654435761)) >>> 0);
  const rng = mulberry32(seed);
  state.maze = G ? galleryRoom(G.items.length, d.cell) : generateMaze(d.rooms, d.rooms, rng, { braid: d.braid, zones: d.zones, straight: d.straight, room: d.room, gap: d.gap });
  const weather = state.weather = rollWeather(loc, rng);
  if (forcedTime && ['day', 'dusk', 'night'].includes(forcedTime)) Object.assign(weather, { time: forcedTime, night: forcedTime === 'night' ? 1 : forcedTime === 'dusk' ? 0.55 : 0, dusk: forcedTime === 'dusk' ? 1 : 0 });
  if (forcedSun !== null && forcedSun !== '') {
    weather.sun = Math.max(0, Math.min(1, +forcedSun || 0));
    if (weather.sun > 0.9) Object.assign(weather, { rain: 0, snow: 0, fog: 0 });   // full sun is a dry, clear day
  }
  state.night = weather.night; state.dusk = weather.dusk;
  // the light's direction is baked into every material's dapple when it is built, so it is set before the build
  SUN.copy(weather.time === 'night' ? SUN_NIGHT : weather.time === 'dusk' ? SUN_DUSK : SUN_DAY).normalize();
  // by day the sun stands somewhere new each visit: a long-shadowed morning to near midday, from any side
  if (weather.time === 'day') { const az = rng() * Math.PI * 2, el = 0.62 + rng() * 0.4; SUN.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); }
  sunOffset.copy(SUN).multiplyScalar(30);
  sky.setSun(SUN);
  wind.strength = weather.wind;
  wind.dir.set(Math.cos(level * 1.7), 0, Math.sin(level * 1.7)).normalize();
  const next = locationFor(level + 1);
  // the book waits on a stump in the first maze until it has been found; the stump scan comes with it
  const wantBook = !G && level === 1 && !book.found, wantTorch = !G && level === 2 && !satchel.has('torch');
  const wantCigs = !G && level >= 3 && !satchel.has('cigs') && !!hands.pack;
  const wantSpecs = !G && loc.id === 'williamson' && !satchel.has('glasses');
  const wantRazor = !G && level >= 4 && !satchel.has('razor') && !!hands.razorWorld;      // the barber's razor, from the fourth maze on until it is his
  const wantShroom = !G && level >= 2;      // a magic mushroom grows somewhere in every maze after the first      // the RemiVision wait in the tunnels
  const [scans, pedestal] = await Promise.all([models.loadAll(modelsFor(loc)), wantBook || wantTorch || wantCigs || wantSpecs || wantRazor ? models.load('tree_stump_01') : null, textures.ensure(neededTextures(loc))]);
  world.build(state.maze, state.diff, rng, loc, weather, scans, { wantBook, wantTorch, wantCigs, wantSpecs, wantRazor, wantShroom, cigPack: hands.pack, cigLighter: hands.lighterWorld, razor: hands.razorWorld, pedestal });
  // the pile of the moss is drawn after everything solid, so a layer of it that is behind a nearer wall costs nothing
  world.group.traverse(o => { const m = o.material; if (m && m.customProgramCacheKey && String(m.customProgramCacheKey()).startsWith('moss-fuzz')) o.renderOrder = 1; });
  state.scent = G ? null : scentOf(state.maze, state.diff.cell);
  particles.setFlow(state.scent);      // the spores drift toward the way out
  beetles.clear(); world._bugOthers = null;      // (again: nothing from the old place's walls)
  // the leaves overhead cast the flecks now, so the materials stop painting them; under cloud the shadows go soft
  canopy.setPlace(loc);
  world.dapple = canopy.active ? 0 : 1;
  sun.shadow.radius = 1.2 + 2.6 * (1 - weather.sun);
  finds.reset();
  // the next place, in the background; sets no coming place uses are let go
  textures.retain([...neededTextures(loc), ...neededTextures(next)]);
  models.loadAll(modelsFor(next));
  textures.ensure(neededTextures(next)).catch(() => {});
  player.setMaze(state.maze, state.diff.cell, state.diff.wallHeight);
  player.floorY = world.floorY;
  // the pictures, each set against the moss that is really there (the walls' triangles, sorted once, answer the rays)
  if (G) {
    const walls = new SurfaceGrid(solidMeshes()); walls.work(1e9);
    G.hung = gallery.hang(G.items, { maze: state.maze, cell: state.diff.cell, floorY: (x, z) => world.floorY(x, z), cast: (o, dir, far) => walls.cast(o, dir, far) });
  } else gallery.clear();
  player.obstacles = world.obstacles;
  shoots.setWorld(world.shootWorld);
  world.setFuzzQuality(state.qualityLevel ?? 1);
  governor.settle(60);
  particles.wallHeight = state.diff.wallHeight;
  particles.setRain(weather.rain * (0.4 + 0.6 * (state.qualityLevel ?? 1)));
  particles.setSnow(weather.snow);
  // light and air of the place
  scene.fog.color.copy(FOG); sky.setPalette(FOG, loc.sky ? loc.sky.zenith : 0x2a352a, loc.sky ? loc.sky.canopy : 1, weather.night, weather.dusk, weather.sun); sky.setFogAmount(Math.min(0.9, weather.fog * 0.8 + weather.rain * 0.25 + weather.snow * 0.5));
  // the moon is the sun, reused: cold and dim, with a dim blue hemisphere under it; dusk is the sun gone orange and low
  sun.color.setHex(loc.light.sun);
  if (weather.time === 'night') sun.color.lerp(new THREE.Color(0xaabdf0), 0.9);
  else if (weather.time === 'dusk') sun.color.lerp(new THREE.Color(0xffa460), 0.75);
  hemi.color.setHex(loc.light.sky).lerp(new THREE.Color(weather.time === 'dusk' ? 0x5a4e62 : 0x1c2740), weather.night * 0.9);
  hemi.groundColor.setHex(loc.light.ground).lerp(new THREE.Color(0x030303), weather.night * 0.85);
  post.setHour(weather.night, weather.dusk);
  // the torch is for dusk and night visits, on by default once it is owned
  torch.setLevel(satchel.has('torch'), weather.night); state.torchOn = torch.on;
  particles.setFireflies(weather.night > 0.4 && loc.fireflies ? loc.fireflies * (weather.night > 0.8 ? 1 : 0.5) : 0, world);
  ambience.setProfile(loc.sound, loc.ground, weather);
  $('#hud-level').textContent = G ? 'GALLERY' : `MAZE ${String(level).padStart(2, '0')}${state.replay ? ' \u00b7 REPLAY' : ''}`;
  $('#hud-hint').textContent = G ? `${G.hung.hung} picture${G.hung.hung === 1 ? '' : 's'} \u00b7 ${G.owners.map(shortWallet).join(' \u00b7 ')}` : 'find the way out';
  $('#quit').textContent = G ? 'leave the gallery' : 'leave the maze';
  $('#hud-place').textContent = loc.name;
  $('#hud-place').title = loc.place;
  const wx = [weather.time !== 'day' ? weather.time : '', weather.snow ? 'snow' : weather.rain ? 'rain' : '', weather.fog ? 'fog' : '', weather.wind > 0.5 ? 'wind' : weather.wind > 0.2 ? 'breeze' : ''].filter(Boolean).join(' · ');
  $('#hud-weather').textContent = wx;
  state.speciesIdx = 0; state.speciesT = 0;
  $('#hud-moss').textContent = '';
  await prewarm();
}
// Everything in the place is made ready to draw now, while it is still loading. Left alone, each kind of surface is
// only made ready the first time it comes into view, and making one ready (the card compiling its shader) stops the
// game for anything from a third of a second to several: a walk through a new place froze at every new thing seen,
// worst at night. (Into the picture the game really draws to, since what is compiled depends on where it is drawn.)
async function prewarm() {
  const was = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(post.rt);
    const jobs = [renderer.compileAsync(scene, camera)];
    if (hands.scene && hands.cam) jobs.push(renderer.compileAsync(hands.scene, hands.cam));
    renderer.setRenderTarget(was);      // (both are begun, in the right place; the waiting is for the card to finish them)
    await Promise.all(jobs);
  } catch (err) { console.warn('prewarm', err); renderer.setRenderTarget(was); }
}

function setMode(m) {
  const was = state.mode;
  state.mode = m;
  document.body.dataset.mode = m;
  // (again at the start screen and as the walk begins: the hands and a few things of the place only finish being
  // put together after the place has loaded. When nothing is new this is a glance over a hundred objects.)
  if (m === 'landing' || (m === 'playing' && was !== 'playing') || m === 'waking') prewarm();
  player.enabled = m === 'playing';
  if (m === 'paused') {
    if (was === 'playing') saveWalk(true);      // a pause is a good moment to keep where he is
    showGloves();
    // where you are, at the head of the pause screen
    const G = state.gallery;
    $('#paused-where').textContent = G ? `the gallery \u00b7 ${G.hung ? G.hung.hung : G.items.length} pictures \u00b7 ${state.loc.name.toLowerCase()}` : `maze ${state.level} \u00b7 ${state.loc ? state.loc.name.toLowerCase() : ''} \u00b7 ${fmtTime(state.mazeTime)} in this maze`;
    if (was !== 'settings' && menus.paused) menus.paused.reset();      // (back from the settings, the cursor stays on "settings")
  }
  if (m === 'settings' && menus.settings) menus.settings.reset();
  if ((m === 'ask' || m === 'replay') && menus[m]) menus[m].reset();
  if (m === 'landing') showMenu();
}

// --- landing / pause UI
(async () => {
  // (a bare count read as a stray number: say what it is a count of, and out of how many)
  textures.onProgress = () => {
    const all = [...textures.sets.values()], got = all.filter(e => e.ready).length;
    $('#load').textContent = `loading the first place · ${got} of ${all.length}`;
  };
  $('#load').textContent = 'loading the first place';
  // (a file that did not come, a moment with no network: it is tried again by itself, and after that at a click)
  let tries = 0;
  for (;;) {
    try { await newLevel(startLevel); break; }
    catch (err) {
      console.error(err);
      if (++tries < 3) { $('#load').textContent = 'the first place would not load \u00b7 trying again'; await new Promise(r => setTimeout(r, 1500 * tries)); continue; }
      $('#load').textContent = 'the first place would not load \u00b7 click here to try again'; $('#load').style.cursor = 'pointer';
      await new Promise(r => $('#load').addEventListener('click', r, { once: true }));
      $('#load').style.cursor = ''; $('#load').textContent = 'loading the first place'; tries = 0;
    }
  }
  textures.onProgress = null;   // later places load quietly: the count is only for the first
  $('#load').textContent = '';
  $('#enter').disabled = false; $('#gallery-open').disabled = false;
  setMode('landing');
  applySettings();
})();
// --- account saves (cloud.js): the same account the site's Moss Quest saves to
const cloud = new Cloud({
  onApply: () => { satchel.reload(); book.reload(); satchel.sync(book); document.body.classList.toggle('hasbook', book.found); beetles.book.reload(); finds.reload(); showMenu(); },
  onStatus: (text, kind) => { for (const el of document.querySelectorAll('.save-line')) { el.textContent = text; el.dataset.kind = kind; } },
  onDoors: () => showDoors(),
});
// --- where the walk has got to: which maze, the number it grew from, where he stands in it. Kept as the rest is
// (store.js: with the account for a signed-in player, in the tab for a guest), so the start screen can offer to
// go on from there. A replay and the gallery are not the walk and do not move it.
const WALK_KEY = 'moss-maze-walk-v1';
function readWalk() { try { const w = JSON.parse(kept.getItem(WALK_KEY) || 'null'); return w && w.level >= 1 && Number.isFinite(w.seed) ? w : null; } catch { return null; } }
function saveWalk(now) {
  if (!state.walking || state.gallery || state.replay || !state.maze) return;
  const w = { t: Date.now(), level: state.level, seed: state.seed, x: +player.pos.x.toFixed(2), z: +player.pos.z.toFixed(2), yaw: +player.yaw.toFixed(3), mazeTime: Math.round(state.mazeTime), runTime: Math.round(state.runTime), marks: marks.toJSON() };
  try { kept.setItem(WALK_KEY, JSON.stringify(w)); } catch { /* storage blocked */ }
  if (now) cloud.touch(true);
}
addEventListener('pagehide', () => saveWalk());      // (before the account's own parting send, which cloud.start() sets up next)
// go on from where the walk was left: the same maze grown again from its number, and the spot he stood on if that
// is still open ground
async function continueWalk() {
  const w = readWalk(); if (!w || state.busy || state.mode !== 'landing') return;
  state.busy = true; menuSay(`back to maze ${w.level}`);
  try {
    ambience.start(); ambience.resume();
    state.replay = null; state.gallery = null;
    await newLevel(w.level, { seed: w.seed });
    const c = state.diff.cell, m = state.maze, gx = Math.floor(w.x / c), gz = Math.floor(w.z / c);
    const open = Number.isFinite(w.x) && Number.isFinite(w.z) && gx >= 0 && gz >= 0 && gx < m.W && gz < m.H && m.grid[gz * m.W + gx] !== WALL && !(gx === m.exit.x && gz === m.exit.y);
    if (open && !player.obstacles.some(([ox, oz, r]) => Math.hypot(w.x - ox, w.z - oz) < r + 0.25)) { player.pos.x = w.x; player.pos.z = w.z; if (Number.isFinite(w.yaw)) player.yaw = player.cyaw = w.yaw; }
    state.mazeTime = w.mazeTime || 0; state.runTime = w.runTime || 0; state.walking = true;
    marks.restore(w.marks);
    menuSay('');
    begin();
    try { if (sessionStorage.getItem('maze-specs')) { sessionStorage.removeItem('maze-specs'); if (satchel.has('glasses') && !specs.on) toggleSpecs(); } } catch { /* private mode */ }
  } catch (err) { console.error(err); menuSay('that walk could not be opened'); }
  finally { state.busy = false; }
}
// walk a maze already got out of, again: that one maze, against the best time; the walk left off stays where it is
async function replay(level) {
  if (state.busy) return;
  state.busy = true; $('#replay-note').textContent = `to maze ${level}`;
  try {
    ambience.start(); ambience.resume();
    state.gallery = null; state.walking = false; state.replay = level;
    await newLevel(level);
    state.runTime = 0; $('#replay-note').textContent = '';
    begin();
  } catch (err) { console.error(err); state.replay = null; $('#replay-note').textContent = 'that maze could not be opened'; }
  finally { state.busy = false; }
}
function openReplay() {
  const r = records.get(), list = $('#replay-list');
  list.innerHTML = '';
  for (const n of Object.keys(r.fastest || {}).map(Number).filter(n => n > 0).sort((a, b) => a - b)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'row';
    b.textContent = `maze ${n} \u00b7 ${locationFor(n).name.toLowerCase()} \u00b7 ${fmtTime(r.fastest[n])}`;
    b.addEventListener('click', () => replay(n));
    list.appendChild(b);
  }
  $('#replay-note').textContent = '';
  setMode('replay');
}
$('#continue').addEventListener('click', continueWalk);
$('#replay-open').addEventListener('click', openReplay);
$('#replay-done').addEventListener('click', () => setMode('landing'));
$('#replay-x').addEventListener('click', () => setMode('landing'));

// --- perks (perks.js): a gift in the satchel for each of the site's moss collections the connected wallet holds one
// of. Asked of the chains on each visit: a gift is given while the collection is held and taken back when it is not
// (never on a day the chain could not be read).
const perks = { owners: [], held: {}, unread: [], state: 'none', at: 0 };      // state: none (no wallet) | ok | down
function givePerk(P) {
  let n = 0;
  for (const it of P.items) if (!satchel.has(it.kind) && satchel.add({ ...it, perk: P.set }) >= 0) n++;
  if (P.book && !book.found) {
    book.state.found = true; book.state.perk = P.set; book.save(); satchel.sync(book); n++;
    document.body.classList.add('hasbook');
    const b = world.whimsy && world.whimsy.book; if (b) { putAway(b); world.whimsy.book = null; }      // the one on the stump is not needed now
  }
  if (n && P.items.some(i => i.kind === 'torch')) { torch.setLevel(true, state.night || 0); state.torchOn = torch.on; }
  return n;
}
function takePerk(P) {
  let n = satchel.dropPerk(P.set);
  if (P.book && book.state.perk === P.set) {
    book.state.found = false; book.state.perk = null; book.save(); n++;
    document.body.classList.remove('hasbook');
    const i = satchel.slots.findIndex(x => x && x.kind === 'book'); if (i >= 0) satchel.remove(i);
  }
  if (!n) return 0;
  // what is no longer his is not left in his hands
  if (!satchel.has('torch')) { torch.setLevel(false, state.night || 0); state.torchOn = torch.on; }
  if (!satchel.has('razor') && hands.knife.out) hands.set('razor', false);
  if (!satchel.has('cigs') && hands.holding('cig')) hands.set('cig', false);
  return n;
}
async function checkPerks() {
  const owners = galleryWallets(params, !gated);
  perks.owners = owners; perks.at = Date.now();
  if (!owners.length) { perks.held = {}; perks.unread = []; perks.state = 'none'; }
  else {
    try { const r = await readPerks(owners); perks.held = r.held; perks.unread = r.unread; perks.state = 'ok'; }
    catch { perks.state = 'down'; return; }      // the site could not be asked: everything stays as it is
  }
  const gave = [];
  for (const P of PERKS) {
    if ((perks.held[P.set] || 0) > 0) { if (givePerk(P)) gave.push(P); }
    else if (!perks.unread.includes(P.set)) takePerk(P);
  }
  // the pairs of gloves a held collection gives (a collection whose chain did not answer stays as it was)
  const before = myGloves().length, now = {};
  for (const k of Object.keys(GLOVE_HOLDS)) { const set = GLOVE_HOLDS[k].set; now[set] = perks.unread.includes(set) ? nftHeld[set] || 0 : perks.held[set] || 0; }
  nftHeld = now; syncGloves();
  if (myGloves().length > before && state.mode === 'landing' && !gave.length) menuSay(`gloves unlocked by what your wallet holds \u00b7 ${myGloves().length} of ${GLOVES.length} pairs`);
  if (gave.length && state.mode === 'landing') menuSay(`in your satchel \u00b7 ${gave.map(P => P.gives).join(' \u00b7 ')}`);
}
function showRecords() {
  const r = records.get();
  $('#who').textContent = playerName() ? `@${playerName()}` : '';
  let rnHandle = ''; try { rnHandle = doors.handle || (cloud.tokens.find(t => t.handle) || {}).handle || ''; } catch { /* before the doors are up */ }
  showProfile($('#rn-profile'), rnHandle);
  $('#records').textContent = (r.bestMazes ? `deepest maze ${r.bestMazes} \u00b7 longest time inside ${fmtTime(r.bestTime)}` : 'no walks yet') + ` \u00b7 bugs ${beetles.book.count()}/${beetles.book.total()}`;
}
// --- the gallery (gallery.js): the visitor's own pictures on the walls of one closed room
const gallery = new Gallery({ scene, renderer, high: quality.high });
const GALLERY_PLACES = ['yakushima', 'aokigahara', 'williamson', 'wistmans', 'puzzlewood'];      // the places with walls a picture can hang on
function showPicture(f) {
  finds.card({
    kicker: f.item.moss ? 'moss' : 'remilia', dark: true, title: f.label, sub: 'in your gallery', note: f.failed ? 'its picture could not be fetched from where it is kept.' : '', color: '',
    draw: (ctx, w, h) => { if (!f.thumb) return; const k = Math.min(w / f.thumb.width, h / f.thumb.height), dw = f.thumb.width * k, dh = f.thumb.height * k; ctx.drawImage(f.thumb, (w - dw) / 2, (h - dh) / 2, dw, dh); },
  });
}
const menuSay = t => { $('#load').textContent = t; };
// --- the two doors. Play is for a RemiliaNET sign-in; the gallery is for a connected wallet. Both are made on the
// site's front page (the only address RemiliaNET sends a sign-in back to, and where the wallet connector lives): the
// visitor is sent there with a note to come straight back (script.js: "maze-after"). A copy run on this machine
// (the launcher, a test server) has no front page to go to, so there the doors stand open; ?gate=1 closes them to try.
const doors = { rn: false, handle: '' };
const toFrontPage = ask => { try { sessionStorage.setItem('maze-after', '1'); } catch { /* private mode */ } location.href = `/?${ask}`; };
async function showDoors() {
  const token = await remiliaToken().catch(() => null);
  const kept60 = rnSession();      // the site's save session for the account: it outlasts the tab's own sign-in
  doors.rn = !!token || !!kept60;
  try { doors.handle = (token && sessionStorage.getItem('remilia-handle')) || (kept60 && kept60.handle) || (cloud.tokens.find(t => t.handle) || {}).handle || ''; } catch { doors.handle = ''; }
  showMenu();
  if (Date.now() - perks.at > 60000 && cloud.status.kind !== 'off') checkPerks();      // back from the front page with a wallet, perhaps
}
// the start screen's rows, by what there is to offer: anyone may play; a walk left off can be gone on with; a maze
// got out of can be walked again; signing in is offered to whoever has not (it is what keeps the walk and the name)
function showMenu() {
  const w = readWalk(), r = records.get(), cont = $('#continue');
  const had = !cont.hidden;
  cont.hidden = !(w && (w.level > 1 || (w.mazeTime || 0) > 20));
  if (!cont.hidden) cont.textContent = `continue \u00b7 ${locationFor(w.level).name.toLowerCase()}`;
  $('#enter').textContent = cont.hidden ? 'play' : 'start over';
  $('#replay-open').hidden = !Object.keys(r.fastest || {}).length;
  $('#signin').hidden = doors.rn || !gated;
  const wl = galleryWallets(params, !gated);
  $('#gallery-open').textContent = wl.length ? `gallery \u00b7 ${wl.map(shortWallet).join(' \u00b7 ')}` : 'gallery \u00b7 connect a wallet';
  showRecords(); syncGloves();
  if (menus.landing) { if (!had && !cont.hidden) menus.landing.reset(); else menus.landing.fix(); }      // a walk to go on with: the cursor starts on it
}
$('#signin').addEventListener('click', () => { menuSay('to RemiliaNET to sign in'); toFrontPage('signin=remilia'); });
addEventListener('pageshow', showDoors); addEventListener('focus', showDoors);
async function enterGallery() {
  if (state.busy) return;
  const owners = galleryWallets(params, !gated);
  if (!owners.length) { if (gated) { menuSay('to the front page to connect a wallet'); toFrontPage('connect=wallet'); } else menuSay('no wallet \u00b7 this copy has no connector: add ?wallet=0x\u2026 to the address'); return; }
  state.busy = true; $('#enter').disabled = $('#gallery-open').disabled = true;
  try {
    menuSay(`reading the chains for ${owners.map(shortWallet).join(' and ')}`);
    const items = await galleryList(owners, !!settings.galleryMoss, pending => menuSay(`reading the chains \u00b7 ${pending.length} collection${pending.length === 1 ? '' : 's'} to go`));
    if (!items.length) { menuSay(`nothing to hang \u00b7 ${owners.map(shortWallet).join(' and ')} holds none of these collections`); return; }
    menuSay(`hanging ${Math.min(items.length, GALLERY_MAX)} picture${items.length === 1 ? '' : 's'}`);
    const seed = seedOf(owners), place = GALLERY_PLACES[seed % GALLERY_PLACES.length];
    state.gallery = { owners, items, seed, loc: LOCATIONS.find(l => l.id === place) || locationFor(1) };
    ambience.start(); ambience.resume();
    await newLevel(1);
    menuSay(''); state.runTime = 0;
    begin();
    if (items.unread && items.unread.length) toast(`could not read ${items.unread.join(', ')} just now · try again later`);
  } catch (err) { console.error(err); state.gallery = null; menuSay(String((err && err.message) || 'the gallery could not be opened')); }
  finally { state.busy = false; $('#enter').disabled = $('#gallery-open').disabled = false; }
}
$('#gallery-open').addEventListener('click', enterGallery);
function showMossSwitch() { $('#gallery-moss').textContent = `moss nfts in the gallery \u00b7 ${settings.galleryMoss ? 'on' : 'off'}`; }
$('#gallery-moss').addEventListener('click', () => { settings.galleryMoss = !settings.galleryMoss; applySettings(); showMossSwitch(); });
showMossSwitch(); showDoors(); hands.setGlove(settings.glove);
// The three screens (start, pause, settings) are worked like the handheld's: up and down move the cursor, enter presses
// the row; on a setting left and right change it. A mouse or a thumb can do all of it too.
let menuAc = null;
// a soft note from one five-note scale for each move, as RemiliaNET's own screens do
function menuBlip(n) {
  if (ambience.muted) return;
  try {
    menuAc = menuAc || new (window.AudioContext || window.webkitAudioContext)();
    const ac = menuAc, o = ac.createOscillator(), g = ac.createGain(), f = 392 * Math.pow(2, [0, 2, 4, 7, 9, 12][n % 6] / 12);
    o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.05, ac.currentTime + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.16);
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.18);
  } catch { /* no sound here */ }
}
function lcdMenu(mode, root, back) {
  const all = () => [...root.querySelectorAll('.menu .row')];      // (asked each time: a screen's rows may be made as it opens)
  const rows = () => all().filter(r => r.getClientRects().length);      // (a phone-only row is not there on a desk, nor one with nothing to offer)
  let cur = null;
  const put = (r, quiet) => { cur = r; all().forEach(x => x.classList.toggle('on', x === r)); if (!quiet && r) menuBlip(rows().indexOf(r)); };
  const step = d => { const l = rows(); if (!l.length) return; put(l[(Math.max(0, l.indexOf(cur)) + d + l.length) % l.length]); };
  root.addEventListener('pointerover', e => { const r = e.target.closest && e.target.closest('.menu .row'); if (r && r !== cur && root.contains(r)) put(r); });
  root.addEventListener('click', e => { if (e.target.closest && e.target.closest('.menu .row')) menuBlip(5); });
  // reset: the cursor to the first row. fix: only if the row it was on is no longer there
  menus[mode] = { reset: () => put(rows()[0] || null, true), fix: () => { if (!cur || !rows().includes(cur)) put(rows()[0] || null, true); } };
  menus[mode].reset();
  addEventListener('keydown', e => {
    if (state.mode !== mode || document.body.classList.contains('notes') || (e.target && e.target.closest && e.target.closest('textarea, input[type=text]'))) return;
    const input = cur && cur.querySelector('input');
    if (e.code === 'ArrowDown' || e.code === 'KeyS') { step(1); e.preventDefault(); }
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') { step(-1); e.preventDefault(); }
    else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') && input) {
      e.preventDefault();
      const d = e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : -1;
      if (input.type === 'range') { const st = +input.step || 1; input.value = Math.min(+input.max, Math.max(+input.min, +input.value + d * st)).toFixed(2); input.dispatchEvent(new Event('input', { bubbles: true })); menuBlip(d > 0 ? 3 : 1); }
      else { input.click(); menuBlip(2); }
    }
    else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (!cur || cur.disabled) return;
      if (input && input.type === 'range') return;
      cur.click();      // (a row holding a checkbox is its label: the click ticks it)
    }
    else if (e.code === 'Escape' && back) { e.preventDefault(); back(); }
  });
}
lcdMenu('landing', $('#landing'));
lcdMenu('paused', $('#paused'));
lcdMenu('settings', $('#settings'), () => setMode('paused'));
lcdMenu('replay', $('#replay'), () => setMode('landing'));
lcdMenu('ask', $('#ask'), () => begin());
$('#enter').addEventListener('click', () => {
  if (state.busy) return;
  ambience.start(); ambience.resume();
  records.runStarted();
  state.runTime = 0; state.replay = null; state.walking = true;
  const go = () => { saveWalk(true); if (!wakes) begin(); else if (wantsIntro()) playIntro(wakeUp); else wakeUp(); };
  if (state.mode !== 'landing') newLevel(1).then(go); else go();
});
// Before the first waking-up: how he came to be on the floor (intro.js). Once per browser; ?intro=1 shows it
// again, ?intro=0 never. The forest is not heard until he is in it.
const INTRO_SEEN = 'moss-maze-intro-v1';
let intro = null;
function wantsIntro() {
  const p = params.get('intro'); if (p === '0') return false; if (p === '1') return true;
  try { return !localStorage.getItem(INTRO_SEEN); } catch { return false; }
}
function playIntro(then) {
  if (!intro) intro = new Intro(renderer);
  setMode('intro');
  if (!coarse) player.requestLock();
  const quiet = v => { if (ambience.master && !ambience.muted) ambience.master.gain.setTargetAtTime(v, ambience.ctx.currentTime, v ? 2.2 : 0.05); };
  quiet(0);
  intro.load().then(() => intro.start(ambience, () => {
    try { localStorage.setItem(INTRO_SEEN, '1'); } catch { /* storage blocked */ }
    quiet(0.7);
    const it = intro; intro = null; setTimeout(() => it.dispose(), 0);
    state.lastT = performance.now() / 1000;
    then();
  })).catch(err => { console.error(err); intro = null; quiet(0.7); then(); });
}
$('#resume').addEventListener('click', begin);
$('#quit').addEventListener('click', async () => {
  // out of the gallery: straight back to the start screen, with the first place behind it again
  if (state.gallery) { state.gallery = null; setMode('loading'); menuSay('leaving the gallery'); await newLevel(1); menuSay(''); showRecords(); setMode('landing'); return; }
  if (state.replay) state.replay = null; else { saveWalk(true); records.runEnded(state.runTime); }
  state.walking = false; showRecords();
  // leaving: lie down in the moss and look up through the canopy for a few seconds, then the first place again
  setMode('leaving'); state.lieT = 0;
  await new Promise(r => setTimeout(r, 5600));
  if (state.mode !== 'leaving') return;
  await newLevel(1); player.lie = 0; setMode('landing');
});
function begin() {
  // whatever was last clicked in a menu lets go of the keyboard
  if (document.activeElement && document.activeElement !== document.body && !handheld.typing) document.activeElement.blur();
  setMode('playing');
  if (!coarse) player.requestLock();
}
// How a run starts: you come round lying in the moss, on your back, the canopy swimming overhead. A few slow blinks,
// the picture clears, you get up, look about you, and only then are your legs your own. While that happens the
// game finds the level of detail this machine can hold (see Governor.calibrate), so the walk itself starts smooth.
const WAKE = 7.5;   // seconds
const lids = document.createElement('div');
lids.style.cssText = 'position:fixed;inset:0;background:#000;pointer-events:none;opacity:0;display:none;z-index:3';
document.body.appendChild(lids);
const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
// the eyelids: shut, a crack, shut, half, a blink, open (time in seconds, how dark)
const LIDS = [[0, 1], [0.6, 1], [1.3, 0.4], [1.6, 1], [1.9, 1], [2.7, 0.15], [2.95, 0.85], [3.2, 0.1], [4.0, 0]];
function lidsAt(t) {
  for (let i = 1; i < LIDS.length; i++) if (t < LIDS[i][0]) { const [t0, a] = LIDS[i - 1], [t1, b] = LIDS[i]; return a + (b - a) * ease((t - t0) / (t1 - t0)); }
  return 0;
}
function wakeUp() {
  state.wakeT = 0; state.wakeYaw = player.yaw; player.pitch = 0; player.lie = 1;
  lids.style.display = 'block'; lids.style.opacity = 1;
  governor.beginCalibrate();
  setMode('waking');
  if (!coarse) player.requestLock();
}
function waking(dt) {
  const T = (state.wakeT += dt);
  const rise = ease((T - 2.9) / 2.7);               // getting up
  const daze = 1 - ease((T - 5.2) / (WAKE - 5.2));  // the head's wandering, gone by the end
  player.lie = 1 - rise;
  player.yaw = state.wakeYaw + (Math.sin(T * 0.95) * 0.5 + Math.sin(T * 2.3) * 0.1) * daze * ease(T / 2);
  player.pitch = (Math.sin(T * 1.3 + 1) * 0.1 - 0.12 * rise) * daze;
  lids.style.opacity = lidsAt(T);
  state.wakeBlur = 0.011 * (1 - ease((T - 1.5) / 3.5));
  if (T >= WAKE) {
    player.lie = 0; player.yaw = state.wakeYaw; player.pitch = 0; state.wakeBlur = 0;
    lids.style.display = 'none';
    governor.endCalibrate();
    setMode('playing');
    if (!coarse && !player.locked) player.requestLock();
  }
}
// Escape always lets the mouse go (the browser's rule). While a message is being written that only stops the
// writing: the game does not pause, and a click on the picture takes the mouse back.
player.onLockChange = locked => {
  if (locked || state.mode !== 'playing' || coarse) return;
  if (handheld.typing) { handheld.type(false); toast('click to look around again'); return; }
  setMode('paused');
};
renderer.domElement.addEventListener('mousedown', () => { if (state.mode === 'playing' && !coarse && !player.locked && !handheld.typing) player.requestLock(); });
// the mouse wheel scrolls the handheld's page while it is out
window.addEventListener('wheel', e => { if (state.mode === 'playing' && hands.holding('device') && e.deltaY) handheld.scrollBy(e.deltaY < 0 ? 2 : -2); }, { passive: true });
$('#pause').addEventListener('click', () => { if (state.mode === 'playing') setMode('paused'); });
window.addEventListener('keydown', e => {
  // nothing here while typing in the book
  if (e.target && (e.target.tagName === 'TEXTAREA' || (e.target.tagName === 'INPUT' && !['checkbox', 'range', 'button'].includes(e.target.type)))) return;   // (a settings box or slider left in focus must not swallow the keys)
  // nor while the dev notes are up: escape puts them away
  if (document.body.classList.contains('notes')) { if (e.code === 'Escape') showNotes(false); return; }
  const panels = ['playing', 'paused', 'landing', 'book', 'satchel'].includes(state.mode);      // (not from the settings or any other screen: closing would drop him into the maze)
  if (e.code === 'KeyJ' && panels) { if (state.mode === 'book') book.close(); else openBook(); }
  if (e.code === 'KeyI' && panels) { if (state.mode === 'satchel') satchel.close(); else openSatchel(); }
  if (e.code === 'KeyP' && !e.repeat && (state.mode === 'playing' || state.mode === 'paused' || state.mode === 'found')) { e.preventDefault(); snap(); }
  if (e.code === 'KeyF' && state.mode === 'playing' && torch.owned) toggleTorch();
  if (e.code === 'KeyT' && state.mode === 'playing') toggleDevice();
  if (e.code === 'KeyC' && state.mode === 'playing') toggleSmoke();
  if (e.code === 'KeyZ' && !e.repeat && state.mode === 'playing') flickLighter();
  if (e.code === 'KeyV' && !e.repeat && state.mode === 'playing') toggleSpecs();
  if (e.code === 'KeyR' && !e.repeat && state.mode === 'playing') toggleRazor();
  if (e.code === 'KeyG' && !e.repeat && state.mode === 'playing') { if (hands.knife.out) hands.knife.ask('inspect'); else if (!hands.look) soon('look', () => hands.inspect(), () => toast('hands full')); }   // G: look at the razor, or with empty hands at his gloves
  if (e.code === 'Enter' && state.mode === 'playing' && hands.holding('device')) { e.preventDefault(); handheld.type(true); }
  if (state.mode === 'playing' && hands.holding('device')) {
    // with the handheld out the arrows are its own: left and right turn the page (tab too), up and down scroll. W A S D still walk
    // (and for a keyboard with no arrows: Q and E turn the page, the mouse wheel scrolls)
    const turn = e.code === 'Tab' ? (e.shiftKey ? -1 : 1) : e.code === 'ArrowRight' || e.code === 'KeyE' ? 1 : e.code === 'ArrowLeft' || e.code === 'KeyQ' ? -1 : 0;
    if (turn) { e.preventDefault(); player.keys.delete(e.code); handheld.nextPage(turn); ambience.pageTurn(); }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { e.preventDefault(); player.keys.delete(e.code); handheld.scrollBy(e.code === 'ArrowUp' ? 2 : -2); }
  }
  if (state.mode === 'book' || state.mode === 'satchel') return;   // the other keys mean nothing with a panel open, wherever the focus went
  if (e.code === 'KeyH') { settings.clean = !settings.clean; applySettings(); }   // the clean screen: the same switch as in settings, and it is remembered
  if (e.code === 'KeyM') { ambience.setMuted(!ambience.muted); $('#mute').textContent = ambience.muted ? 'sound off' : 'sound on'; }
});
$('#mute').addEventListener('click', () => { ambience.setMuted(!ambience.muted); $('#mute').textContent = ambience.muted ? 'sound off' : 'sound on'; });
// how deep the water is under the player: the still level over the ground, or the stream's channel
function waterDepthAt(x, z) {
  if (!world.group) return 0;
  if (world.waterLevel !== null) { const d = world.waterLevel - world.floorY(x, z); if (d > 0.01) return d; }
  if (world.stream) { const q = world.stream.dist(x, z); if (q && q.d < q.hw + 0.1) return Math.max(0.02, world.stream.depth * (1 + 0.7 * q.pool) - 0.05); }
  return 0;
}
player.stepTrigger = brisk => {
  const depth = waterDepthAt(player.pos.x, player.pos.z);
  ambience.step(brisk, depth > 0 ? 'water' : state.loc.ground, depth);
  // where ferns and leafy plants grow, one brushes the leg now and then
  const green = state.loc.props ? Math.min(1, (state.loc.props.ferns || 0) + (state.loc.props.plants || 0)) : 0;
  if (depth <= 0 && Math.random() < 0.09 * green) ambience.brushPast();
};
addEventListener('pagehide', () => { if (state.runTime > 5 && !state.gallery && !state.replay) records.runEnded(state.runTime); });

// --- the picture lost: a graphics driver that restarts, a laptop that changes card, a phone that takes the memory
// back. The browser hands the picture back if it is asked to; until then the walk is paused where it stands, and
// when it is back everything is drawn again as it was.
renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  state.lostPicture = true;
  if (state.mode === 'playing') { if (player.locked) document.exitPointerLock(); setMode('paused'); }
  toast('the picture was lost \u00b7 bringing it back');
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  state.lostPicture = false;
  post.stale = true; sun.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true;
  toast('the picture is back');
});
// --- resize
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  post.scale = Math.max(0.25, Math.min(1, renderScale(state.qualityLevel ?? 1)));
  post.setSize(innerWidth, innerHeight);
  hands.setSize(camera.aspect); hands.scene.userData.h = innerHeight;
  hands.rightInset = coarse && camera.aspect < 1 ? 104 / innerWidth : 0;   // the phone's column of buttons, upright
}
hands.rightInset = coarse && camera.aspect < 1 ? 104 / innerWidth : 0;
addEventListener('resize', resize);

// --- the exit found
function foundExit() {
  setMode('found');
  const first = !records.get().fastest[state.level], pair = first && GLOVES.find(g => g.need === state.level);
  records.mazeFound(state.level, state.mazeTime); cloud.touch(true);
  ambience.exitChime();
  $('#found-text').textContent = `${state.loc.name.toLowerCase()} · maze ${state.level} · ${fmtTime(state.mazeTime)}` + (state.replay ? ` · best ${fmtTime(records.get().fastest[state.level])}` : '');
  if (pair) setTimeout(() => toast(`new gloves \u00b7 ${pair.name.toLowerCase()} \u00b7 wear them from the pause screen`), 2600);
  state.flashTarget = 1;
  // a replay was that one maze: from its way out, back to the start screen
  if (state.replay) {
    setTimeout(async () => {
      state.replay = null;
      await newLevel(1);
      state.flashTarget = 0;
      setTimeout(() => { if (state.mode === 'found') { if (player.locked) document.exitPointerLock(); player.lie = 0; setMode('landing'); } }, 900);
    }, 2200);
    return;
  }
  setTimeout(async () => {
    await newLevel(state.level + 1);
    saveWalk(true);
    state.flashTarget = 0;
    setTimeout(() => { if (state.mode === 'found') { setMode('playing'); if (!coarse && !player.locked) player.requestLock(); } }, 900);
  }, 1500);
}

// --- loop
let landingYaw = 0;
// ?tick=timer drives the loop from a timer instead of requestAnimationFrame: for testing in a hidden pane,
// where the browser never schedules an animation frame (it is slower and uneven; never for play)
const schedule = params.get('tick') === 'timer' ? f => setTimeout(f, 16) : f => requestAnimationFrame(f);
function frame() {
  schedule(frame);
  if (state.lostPicture) return;      // (nothing can be drawn until the browser hands the picture back)
  const now = performance.now() / 1000;
  const rawDt = now - state.lastT;
  let dt = Math.min(0.05, rawDt); state.lastT = now;
  if (state.mode === 'loading') return;
  if (state.mode === 'intro') { if (intro && intro.on) { intro.update(Math.min(0.25, rawDt)); if (window.MM && MM.afterFrame) MM.afterFrame(); } return; }
  if (state.mode === 'playing') governor.tick(rawDt * 1000);
  const playing = state.mode === 'playing';
  if (playing) { state.mazeTime += dt; state.runTime += dt; }
  if (state.mode === 'paused' || state.mode === 'settings' || state.mode === 'book' || state.mode === 'satchel' || state.mode === 'ask') dt = 0;

  // difficulty creep while the player lingers
  if (state.diff) {
    const d = difficulty(state.level, state.mazeTime / 60, state.loc);
    scene.fog.density = d.fog;
    const stay = Math.min(1, Math.max(0, state.mazeTime / 60 - 1) / 3);
    const L = state.loc.light;
    // in sun the air clears a little, the sky's fill drops and the sun is several times it: hard flecks, deep shade
    const sk = state.weather && state.weather.sun !== undefined ? state.weather.sun : 0.5;
    scene.fog.density = d.fog * state.loc.fog.mul * (1 + 0.8 * (state.weather ? state.weather.fog : 0)) * (1 - 0.25 * sk);
    // after dark: a dim hemisphere and the moon at a fraction of the sun (never nothing: the dapple has to read)
    const n = state.night || 0;
    hemi.intensity = L.hemiI * (1 - 0.25 * stay) * (1 - 0.62 * n) * (1.2 - 0.42 * sk);
    sun.intensity = L.sunI * (1 - 0.3 * stay) * (1 - 0.78 * n) * (0.55 + 1.6 * sk);
  }

  if (state.mode === 'waking') waking(dt);
  if (state.mode === 'landing') {
    // the camera idles at the start, slowly looking around
    landingYaw += dt * 0.06;
    player.yaw = player.yaw + Math.sin(now * 0.15) * 0.0008;
    player.update(dt);
  } else {
    player.update(dt);
  }

  // sun follows the player; snap to shadow texels
  const ts = 32 / sun.shadow.mapSize.x;
  const px = Math.round(player.pos.x / ts) * ts, pz = Math.round(player.pos.z / ts) * ts;
  sun.position.set(px + sunOffset.x, sunOffset.y, pz + sunOffset.z);
  sun.target.position.set(px, 0, pz);
  const ground = world.floorY ? world.floorY(player.pos.x, player.pos.z) : 0;
  canopy.update(player, ground, SUN, now);
  body.update(player, ground, dt, hands, camera);

  wind.update(dt);
  shoots.tick(now); shoots.update(player.pos, player.yaw);
  sky.update(now, camera);
  world.update(now); world.cullFuzz(player.pos);
  whimsyHooks.mazeTime = state.mazeTime;
  updateWhimsy(world.whimsy, dt, player, now, whimsyHooks);
  beetles.update(dt, now, player, playing && player.lie < 0.02);
  if (playing && (shadowFrame & 7) === 0) checkFind();
  if (playing) { checkBook(); checkTorch(); checkCigs(); checkSpecs(); checkRazor(); checkShroom(); }
  teach(dt);
  if (playing && (state.walkT = (state.walkT || 0) + dt) > 5) { state.walkT = 0; saveWalk(); }      // where he is, every few seconds (to this browser only)
  if (coarse && (shadowFrame & 15) === 0) showActs();
  if (state.mode === 'leaving') { state.lieT = Math.min(1, (state.lieT || 0) + dt / 2.6); player.lie = state.lieT; }
  // the mosses of this place, one at a time, like a caption in the footage
  if (playing && state.loc.mosses) {
    state.speciesT += dt;
    if (state.speciesT > 9) {
      state.speciesT = 0; const m = state.loc.mosses[state.speciesIdx % state.loc.mosses.length]; state.speciesIdx++;
      $('#hud-moss').textContent = `${m.name.toLowerCase()} · ${(m.common || m.form).toLowerCase()}`;
    }
  }
  particles.update(dt, player.pos);
  // the hands: the torch is in the right one whenever it is lit; the rest is the player's doing
  if (hands.right !== 'razor' && torch.lit !== hands.holding('torch')) hands.set('torch', torch.lit);
  camera.updateMatrixWorld();
  hands.light(hemi, sun, state.night || 0, torch.level);
  askedTick(dt);
  hands.update(dt, player, (playing || state.mode === 'found' || state.mode === 'paused' || state.mode === 'settings' || state.mode === 'ask') && player.lie < 0.02, scene.fog.color, Math.min(1, 0.25 + hemi.intensity * 0.6));
  handheld.tick(dt); specs.tick(playing ? dt : 0);
  // the light is the torch's own: out of its lens, the way it points (the eye's own way while the hand is coming up)
  torchSrc.w = hands.torchRay(torchSrc.pos, torchSrc.dir);
  torch.update(dt, player, player.stepPhase, player.stride, torchSrc);
  post.setTorch(torch.uniforms.uTorchOn.value, torch.inScene ? torch.viewDir(torchDirV) : torchDirV, Math.cos(TORCH_ANGLE), camera, scene.fog.density, torchPosV.copy(torch.light.position).applyMatrix4(camera.matrixWorldInverse));
  // the water you hear: the stream by distance, or the still water of the place when you are standing in it
  let streamDist = world.waterLevel !== null ? (world.inWater(player.pos.x, player.pos.z) ? 0 : 1.6) : Infinity;
  if (world.stream) { const nr = world.stream.near(player.pos.x, player.pos.z); streamDist = nr.d; ambience.streamAz = Math.atan2(nr.x - player.pos.x, -(nr.z - player.pos.z)); }
  ambience.listen(player.yaw, Math.min(1, Math.hypot(player.vel.x, player.vel.z) / player.walk));
  ambience.update(dt, state.diff ? Math.min(1, (state.diff.fog - 0.07) / 0.1) : 0, streamDist, waterDepthAt(player.pos.x, player.pos.z), Math.min(1, Math.hypot(player.vel.x, player.vel.z) / player.walk));

  // autofocus on what is ahead; on the landing page keep it close and dreamy
  post.autofocus(state.mode === 'landing' ? 1.4 : state.mode === 'leaving' ? 0.6 + 6 * (state.lieT || 0) : focusTarget(now), dt || 0.016);
  const racking = post.focusPull(state.mode === 'playing' && focusLock.until > now, dt || 0.016);
  post.mat.uniforms.uBlur.value = racking + (state.mode === 'waking' ? (state.wakeBlur || 0) : state.mode === 'landing' ? 0.004 : state.mode === 'paused' || state.mode === 'book' || state.mode === 'satchel' || state.mode === 'ask' ? 0.006 : 0);
  state.flash += ((state.flashTarget || 0) - state.flash) * (1 - Math.exp(-dt * 3));
  post.mat.uniforms.uFlash.value = state.flash;
  post.mat.uniforms.uImpact.value = state.impact || 0;      // (whole in the frame it lands in, then gone quickly)
  state.impact = (state.impact || 0) * Math.exp(-dt * HIT.fade); if (state.impact < 0.01) state.impact = 0;
  // the mushroom: its strength to the picture and the sound; the lens opens and closes and the head sways a little
  if (trip.on && state.mode === 'landing') trip.stop();
  { const tk = trip.update(playing || state.mode === 'found' ? dt : 0); post.trip = tk; post.tripT = trip.clock;
    if (tk > 0) wayShown(dt); else { state.way = 0; state.wayX = 0; }
    post.way = state.way || 0; post.wayX = state.wayX || 0;
    ambience.setTrip(tk, state.way || 0);
    const fov = FOV0 + tk * 5 * Math.sin(trip.clock * 0.47); if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    if (tk > 0 || camera.rotation.z) camera.rotation.z = tk > 0 && playing ? tk * 0.04 * Math.sin(trip.clock * 0.37) : 0; }

  marks.update(state.mazeTime);

  // the on-screen stick: only the knob, under the thumb while it is down, fading away when it lifts
  if (playing && settings.controls && coarse) {
    const t = player.touch;
    const knob = $('#stick-knob'), stick = $('#stick');
    stick.classList.toggle('held', t.stickId !== null);
    if (t.stickId !== null) { stick.style.left = (t.stickOrigin.x - 60) + 'px'; stick.style.top = (t.stickOrigin.y - 60) + 'px'; stick.style.bottom = 'auto'; knob.style.transform = `translate(${t.move.x * 36}px, ${t.move.y * 36}px)`; }
  }
  if (playing) {
    const c = player.cellOf();
    if (c.x === state.maze.exit.x && c.y === state.maze.exit.y) foundExit();
    $('#hud-time').textContent = fmtTime(state.mazeTime);
  }
  // the shadow map refreshes less often when the budget is tight; the sun barely moves between frames
  if (++shadowFrame % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
  post.render(scene, camera, now, hands.visible ? hands : null);
  if (window.MM && MM.afterFrame) MM.afterFrame();      // (a test's hook: the picture just drawn, before the browser takes it)
  beetles.rendered();
  // now and then the governor asks what a frame really costs: reading one pixel back waits for the GPU to finish
  // while waking, every frame is timed, once the blur has cleared enough for the cost to be the true one
  if (state.mode === 'waking' && state.wakeT > 4.6) { renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, probePixel); governor.calibrate(performance.now() - now * 1000); }
  if (governor.probe) { governor.probe = false; renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, probePixel); governor.work = performance.now() - now * 1000; }
}
// the account is read last, when everything it may change is standing (a guest's walk is folded in at once)
cloud.start().finally(() => checkPerks());
frame();

// debug handle
window.MM = { get intro() { return intro; }, playIntro, wakeUp, lids, Intro, looksGreen, trip, eatShroom, marks, carve, dropButt, wayShown, flickLighter, checkShroom, frame, state, player, world, scene, renderer, newLevel, setMode, post, quality, particles, sun, hemi, shoots, governor, textures, models, book, finds, ambience, tapped, foundFind, openBook, satchel, openSatchel, torch, toggleTorch, canopy, body, hands, handheld, toggleSmoke, toggleDevice, toggleRazor, POSES, HOLD, LIGHT, MOTION, SETTLE, LIFE, snap, cameraShot, cloud, gallery, enterGallery, beetles, showBug, caughtBug, specs, toggleSpecs, perks, checkPerks, continueWalk, replay, saveWalk, readWalk, nextGloves, GLOVES, settings, doors, guest };
