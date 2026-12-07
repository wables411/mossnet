// The second look (?ui=2, a prototype): almost nothing over the picture. What the HUD knows is one line of the
// SmertGlasses' green readout at the top left; what happens (a find, a pick-up, a moss named, a hint) is written
// into a message log at the bottom left, a line at a time, each fading on its own, the way old MMOs report
// the world to you. The usual HUD elements stay in the page and are still written by main.js; this only reads
// them, so switching back costs nothing.
import { setSatchelLook } from './satchel.js?v=3c50286c';

export function startUi2() {
  document.body.classList.add('ui2');
  setSatchelLook('lens');
  const $ = s => document.querySelector(s);
  const log = document.createElement('div'); log.id = 'log'; log.setAttribute('aria-live', 'polite');
  const readout = document.createElement('div'); readout.id = 'readout';
  $('#hud').append(readout); document.body.append(log);

  // one line of log: kind picks its colour (say: the world speaks, find: something found, moss: a moss named, tip: a hint)
  const MAX = 6, LIFE = 11000;
  function line(text, kind = 'say') {
    if (!text) return;
    const last = log.lastElementChild;
    if (last && last.dataset.text === text && Date.now() - +last.dataset.at < 4000) return;      // said twice at once
    const el = document.createElement('div'); el.className = 'log-line ' + kind; el.dataset.text = text; el.dataset.at = Date.now();
    if (kind === 'find') { const b = document.createElement('b'); b.textContent = text; el.append('You found: ', b); }
    else if (kind === 'moss') { const b = document.createElement('b'); b.textContent = text; el.append('You see ', b, '.'); }
    else el.textContent = text;
    log.append(el);
    while (log.childElementCount > MAX) log.firstElementChild.remove();
    setTimeout(() => el.classList.add('old'), LIFE);
    setTimeout(() => el.remove(), LIFE + 1600);
  }

  // the readout: the clock, the maze, the place and the weather in one line, rewritten whenever any of them changes
  const parts = ['#hud-time', '#hud-level', '#hud-place', '#hud-weather'].map(s => $(s));
  const compose = () => {
    const [t, lv, pl, wx] = parts.map(e => (e && e.textContent.trim()) || '');
    readout.replaceChildren();
    const dot = document.createElement('i'); readout.append(dot, 'REC ' + t);
    for (const p of [lv, pl, wx]) if (p) { const s = document.createElement('span'); s.textContent = p.toLowerCase(); readout.append(s); }
  };
  const watch = (el, fn) => el && new MutationObserver(fn).observe(el, { childList: true, characterData: true, subtree: true });
  parts.forEach(p => watch(p, compose)); compose();

  // what used to sit on the screen becomes a line of the log
  let lastMoss = '';
  watch($('#hud-moss'), () => { const m = $('#hud-moss').textContent.trim(); if (m && m !== lastMoss) line(m, 'moss'); lastMoss = m; });
  watch($('#hud-hint'), () => line($('#hud-hint').textContent.trim(), 'tip'));
  watch($('#toast'), () => line($('#toast').textContent.trim(), 'say'));
  // a find is held up as before (a smaller card, in the lens's colours), and written down too
  const fc = $('#find');
  new MutationObserver(() => { if (fc.classList.contains('show')) { const k = fc.querySelector('.find-kicker').textContent.trim(), t = fc.querySelector('.find-title').textContent.trim(); if (t) line(t, k === 'found' ? 'find' : 'say'); } })
    .observe(fc, { attributes: true, attributeFilter: ['class'] });
  // a phone's "drag to look" hint is said once in the log instead of sitting over the sky
  const hint = $('#look-hint');
  let hinted = false;
  if (hint) new MutationObserver(() => { if (!hinted && document.body.classList.contains('lookui') && document.body.dataset.mode === 'playing') { hinted = true; line(hint.textContent.trim(), 'tip'); } })
    .observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
  return { line };
}
