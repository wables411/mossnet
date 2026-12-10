// Account saves. Progress is kept for a player signed in to RemiliaNET, and only for them (store.js): it lives in
// this browser's localStorage and a copy is kept on the site under that account, so the same walk opens on another
// device. The site's /save function holds it in a slot of its own (/save/maze) beside the Moss Quest save.
// A guest plays without any of this; what a guest did in this tab is folded in when they sign in (adoptGuest).
//
// What is kept: the records, the bug book, the finds, the satchel, the journal, and where the walk has got to.
// How two copies become one (this device's and the account's):
//   - records, bugs, finds only ever grow: the larger or better of each is kept, nothing found is lost;
//   - the satchel: the copy changed most recently is the one kept (its layout, how many cigarettes are left), and
//     anything the other copy holds that it lacks is put in with it, so a thing found is never lost. A device that
//     has never been joined to this account starts from the account's copy;
//   - the page being written changes both ways (a line is rubbed out), so the copy changed most recently wins,
//     with the same exception for a new device;
//   - signed books are added together; of two walks the later one is where "continue" goes.
// Nothing is sent up until the account's copy has been read and folded in. Every step may fail; the game never
// waits on any of it.
// Two devices at once: every write says which copy of the account's save it was made from (the time the site gave
// with it). If another device has written since, the site refuses the write and hands back what it holds; that is
// folded in here and the two go up together. So a write is never laid over one it has not seen.
import { remiliaToken } from './handheld.js?v=371513c5';
import { kept, guest } from './store.js?v=371513c5';

const KEYS = { records: 'moss-maze-records-v1', bugs: 'moss-maze-bugs-v1', finds: 'moss-maze-finds-v1', satchel: 'moss-maze-satchel-v1', book: 'moss-maze-book-v1', walk: 'moss-maze-walk-v1' };
const META = 'moss-maze-cloud-v1';
const DOORS = { remilia: 'moss-save-token-remilia' };   // the site's own session for /save (script.js): the RemiliaNET one is the only door to a kept walk

// progress is read and written where store.js keeps it; the sessions and this file's own notes are the device's
const read = k => { try { return JSON.parse(kept.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => { try { kept.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };
const readDev = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const writeDev = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };
const hash = v => { const s = JSON.stringify(v ?? null); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h + ':' + s.length; };
const quillOf = b => (b && b.quill) || { pages: [''], page: 0 };
const emptyQuill = q => !q || !(q.pages || []).some(p => String(p || '').trim());
const emptySatchel = s => !s || !(s.slots || []).some(Boolean);
// One satchel out of two: `base` is kept as it is, and what `other` holds that it lacks is put in the free slots.
// Not taken from the other copy: the journal's books (the satchel shows what the journal holds: Satchel.sync), a
// collection's gift (main.js gives and takes those by the wallet), and, unless `all`, cigarettes (the newer copy
// knows how many are left; an older one would hand back a pack already smoked).
function joinSatchel(base, other, all) {
  if (!other || emptySatchel(other.state)) return base;
  if (!base || emptySatchel(base.state)) return { t: (base && base.t) || other.t || 0, state: { ...other.state, slots: (other.state.slots || []).map(s => (s && s.perk ? null : s)) } };
  const slots = (base.state.slots || []).slice();
  for (const it of other.state.slots || []) {
    if (!it || it.perk || it.kind === 'book' || it.kind === 'written' || (it.kind === 'cigs' && !all)) continue;
    if (slots.some(s => s && s.kind === it.kind)) continue;
    const free = slots.indexOf(null); if (free < 0) break;
    slots[free] = it;
  }
  return { t: base.t || 0, state: { ...base.state, slots } };
}
// the signature of what is worth a write to the account: everything, but of the walk only which maze it is in (where
// he stands in it changes every second; that goes up when something else does, or when the page is left)
const worth = snap => JSON.stringify({ ...snap, walk: snap.walk ? { level: snap.walk.level, seed: snap.walk.seed } : null });

async function call(path, { method = 'GET', body, token, base } = {}) {
  const res = await fetch(`/save${path}`, { method, headers: Object.assign({ 'content-type': 'application/json' }, token ? { authorization: `Bearer ${token}` } : {}, base === undefined || base === null ? {} : { 'x-save-base': String(base) }), body: body === undefined ? undefined : JSON.stringify(body) });
  let data = {}; try { data = await res.json(); } catch { /* not ours: a plain file server answers with a page */ }
  return { status: res.status, ok: res.ok, data };
}

export class Cloud {
  // o: { onApply() -> the game reads its localStorage again, onStatus(text, kind) }
  constructor(o = {}) { this.o = o; this.tokens = []; this.ready = false; this.pushed = ''; this.status = { kind: 'off', text: '' }; }

  meta() { return Object.assign({ owners: [], satchel: { h: '', t: 0 }, quill: { h: '', t: 0 } }, readDev(META) || {}); }
  // when did the satchel and the written page last change on this device? Their text is compared with what it was
  // the last time anyone looked: different means changed since, and the change is dated now
  stamp() {
    const m = this.meta(), now = Date.now();
    const hs = hash(read(KEYS.satchel)), hq = hash(quillOf(read(KEYS.book)));
    if (hs !== m.satchel.h) m.satchel = { h: hs, t: emptySatchel(read(KEYS.satchel)) && !m.satchel.h ? 0 : now };
    if (hq !== m.quill.h) m.quill = { h: hq, t: emptyQuill(quillOf(read(KEYS.book))) && !m.quill.h ? 0 : now };
    writeDev(META, m); return m;
  }
  local() {
    const m = this.stamp(), book = read(KEYS.book) || {};
    return {
      v: 1, records: read(KEYS.records) || {}, bugs: read(KEYS.bugs) || {}, finds: read(KEYS.finds) || {},
      satchel: { t: m.satchel.t, state: read(KEYS.satchel) },
      // (a journal that is a collection's gift is not the account's: it is there while the wallet holds the collection)
      book: { found: !!book.found && !book.perk, signed: book.signed || [], quill: quillOf(book), t: m.quill.t },
      walk: read(KEYS.walk),
    };
  }
  merge(a, b, adopt) {
    const out = { v: 1 };
    const ra = a.records || {}, rb = b.records || {}, fast = Object.assign({}, ra.fastest);
    for (const [k, v] of Object.entries(rb.fastest || {})) if (v > 0 && (!fast[k] || v < fast[k])) fast[k] = v;
    out.records = { bestMazes: Math.max(ra.bestMazes || 0, rb.bestMazes || 0), bestTime: Math.max(ra.bestTime || 0, rb.bestTime || 0), runs: Math.max(ra.runs || 0, rb.runs || 0), fastest: fast };
    out.bugs = Object.assign({}, a.bugs); for (const [k, v] of Object.entries(b.bugs || {})) out.bugs[k] = Math.max(out.bugs[k] || 0, +v || 0);
    out.finds = Object.assign({}, b.finds, a.finds);
    const sa = a.satchel || {}, sb = b.satchel || {};
    const theirBag = sb.state && ((adopt && !emptySatchel(sb.state)) || (sb.t || 0) > (sa.t || 0));
    out.satchel = theirBag ? joinSatchel(sb, sa, adopt) : joinSatchel(sa, sb, false);
    const ba = a.book || {}, bb = b.book || {};
    const signed = [...(ba.signed || [])], have = new Set(signed.map(x => JSON.stringify(x)));
    for (const x of bb.signed || []) if (!have.has(JSON.stringify(x))) signed.push(x);
    const theirs = bb.quill && ((adopt && !emptyQuill(bb.quill)) || (bb.t || 0) > (ba.t || 0));
    out.book = { found: !!(ba.found || bb.found), signed, quill: theirs ? bb.quill : (ba.quill || quillOf(null)), t: theirs ? (bb.t || 0) : (ba.t || 0) };
    const wa = a.walk, wb = b.walk;
    out.walk = wa && wb ? ((wb.t || 0) > (wa.t || 0) ? wb : wa) : (wa || wb || null);
    return out;
  }
  // put a merged copy on this device, and say so to the game
  keep(s) {
    write(KEYS.records, s.records); write(KEYS.bugs, s.bugs); write(KEYS.finds, s.finds);
    if (s.satchel && s.satchel.state) write(KEYS.satchel, s.satchel.state);
    const book = read(KEYS.book) || {};
    write(KEYS.book, Object.assign(book, { found: s.book.found || !!book.perk, perk: s.book.found ? null : book.perk || null, signed: s.book.signed, quill: s.book.quill }));
    if (s.walk) write(KEYS.walk, s.walk);
    const m = this.meta();
    m.satchel = { h: hash(read(KEYS.satchel)), t: (s.satchel && s.satchel.t) || 0 }; m.quill = { h: hash(s.book.quill), t: s.book.t || 0 };
    writeDev(META, m);
    if (this.o.onApply) this.o.onApply();
  }
  say(kind, text) { this.status = { kind, text }; if (this.o.onStatus) this.o.onStatus(text, kind); }

  live(kind) { const t = readDev(DOORS[kind]); return t && t.token && t.expires > Date.now() ? t : null; }
  // every door there is a key for; the RemiliaNET one is made here if this tab holds the site's sign-in
  async doors() {
    let rn = this.live('remilia');
    if (!rn) {
      const access = await remiliaToken().catch(() => null);
      if (access) { const r = await call('/remilia', { method: 'POST', body: { access_token: access } }); if (r.ok && r.data.token) { writeDev(DOORS.remilia, r.data); rn = r.data; } }
    }
    return [rn].filter(Boolean);
  }
  label(t) { return String(t.address).startsWith('rn:') ? '@' + (t.handle || t.address.slice(3)) : `${t.address.slice(0, 6)}…${t.address.slice(-4)}`; }

  // read the account's copy, fold it into this device's, write the result back
  async sync() {
    if (this.busy) return; this.busy = true;
    try {
      const tokens = await this.doors();
      if (!tokens.length) { this.ready = false; this.tokens = []; this.say('device', guest ? 'not signed in \u00b7 progress is not saved' : 'saved on this device only'); return; }
      let merged = this.local(), theirs = null; const m = this.meta(), open = [];
      for (const t of tokens) {
        const got = await call('/maze', { token: t.token });
        if (got.status === 401) { try { localStorage.removeItem(DOORS.remilia); } catch { /* storage blocked */ } continue; }
        if (got.status !== 200 && !(got.status === 404 && got.data && got.data.error === 'nothing saved yet')) { this.say('device', 'saves could not be reached · progress is kept on this device'); return; }
        if (got.status === 200 && got.data.save) { theirs = got.data.save; merged = this.merge(merged, theirs, !m.owners.includes(t.address)); }
        this.rev = got.status === 200 ? (got.data.updated || 0) : 0;      // which copy this device has seen (0: none yet)
        open.push(t);
      }
      if (!open.length) { this.ready = false; this.say('device', 'that sign-in has lapsed · progress is kept on this device only'); return; }
      this.keep(merged); this.base = merged;
      const mm = this.meta(); for (const t of open) if (!mm.owners.includes(t.address)) mm.owners.push(t.address); writeDev(META, mm);
      this.tokens = open; this.ready = true; if (this.o.onDoors) this.o.onDoors();
      // nothing here the account does not already hold: no write (a visit that only looks costs the store nothing)
      const snap = this.snapshot();
      if (theirs && worth(snap) === worth(theirs)) { this.pushed = JSON.stringify(snap); this.pushedSig = worth(snap); this.say('saved', `progress saved to ${this.tokens.map(t => this.label(t)).join(' and ')}`); }
      else await this.push(true);
    } catch { this.say('device', 'saves could not be reached · progress is kept on this device'); }
    finally { this.busy = false; }
  }
  // Is this device still joined to the account it read from? If its storage was emptied since (site data cleared,
  // another tab signed out), what it holds is no longer that account's walk, and sending it up would put an empty
  // device over a good save. Then nothing is sent until the next read.
  joined() { const o = this.meta().owners; return this.ready && this.tokens.length > 0 && this.tokens.every(t => o.includes(t.address)); }
  // what goes up: this device's copy, with everything that only grows folded in from what the account was last known
  // to hold, so no send can ever take a record, a bug or a find away
  snapshot() { const l = this.local(); return this.base ? this.merge(l, Object.assign({}, this.base, { satchel: { t: -1 }, book: Object.assign({}, this.base.book, { quill: null, t: -1 }), walk: null }), false) : l; }
  async push(force) {
    if (!this.joined()) return false;
    let snap = this.snapshot(), sig = worth(snap);
    if (!force && !this.dirty && sig === this.pushedSig) return true;
    this.dirty = false;
    let ok = true;
    for (const t of this.tokens) {
      let r = { ok: false };
      for (let go = 0; go < 3; go++) {
        r = await call('/maze', { method: 'PUT', token: t.token, body: snap, base: this.rev }).catch(() => ({ ok: false }));
        if (r.status !== 409) break;
        // another device has written since this one read: what it wrote is folded in, and the two go up together
        if (r.data && r.data.save) { const both = this.merge(this.local(), r.data.save, false); this.keep(both); this.base = both; }
        this.rev = (r.data && r.data.updated) || 0;
        snap = this.snapshot(); sig = worth(snap);
      }
      if (r.ok && r.data && r.data.updated) this.rev = r.data.updated;
      ok = ok && !!r.ok;
    }
    const body = JSON.stringify(snap);
    if (ok) { this.pushed = body; this.pushedSig = sig; this.base = snap; this.say('saved', `progress saved to ${this.tokens.map(t => this.label(t)).join(' and ')}`); }
    else this.say('saved', 'the last save did not go through · it will be tried again');
    return ok;
  }
  // something worth keeping just happened: send it up in a moment. now: send it whatever it is (a pause, a way out)
  touch(now) { if (now) this.dirty = true; clearTimeout(this.soon); this.soon = setTimeout(() => this.push(false), 2500); }

  // What a guest did in this tab before signing in is theirs now: it is folded into this device's copy (which the
  // account's is then folded into, as on any visit) and the guest's own copy is let go.
  adoptGuest() {
    if (guest) return false;
    const g = k => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { return null; } };
    if (!Object.values(KEYS).some(k => g(k))) return false;
    const book = g(KEYS.book) || {}, quill = quillOf(book), now = Date.now();
    const theirs = {
      v: 1, records: g(KEYS.records) || {}, bugs: g(KEYS.bugs) || {}, finds: g(KEYS.finds) || {},
      satchel: { t: now, state: g(KEYS.satchel) },
      book: { found: !!book.found && !book.perk, signed: book.signed || [], quill, t: emptyQuill(quill) ? 0 : now },
      walk: g(KEYS.walk),
    };
    this.keep(this.merge(this.local(), theirs, false));
    try { for (const k of Object.values(KEYS)) sessionStorage.removeItem(k); } catch { /* private mode */ }
    return true;
  }

  start() {
    this.adoptGuest();
    const first = this.sync();
    addEventListener('moss-maze-kept', () => this.touch());      // the satchel or the journal was just written to this device
    setInterval(() => { if (!document.hidden) this.push(false); }, 45000);
    // the network came back: what could not be sent goes now, or the account is read if it never was
    addEventListener('online', () => { if (this.ready) this.push(true); else this.sync(); });
    addEventListener('offline', () => { if (this.ready) this.say('saved', 'no network \u00b7 progress is kept on this device and sent when it is back'); });
    addEventListener('pagehide', () => {
      if (!this.joined()) return;
      const body = JSON.stringify(this.snapshot()); if (body === this.pushed) return;
      // a closing page cannot set a header, so the session rides in the address (the site's /save takes it either way)
      for (const t of this.tokens) if (navigator.sendBeacon) navigator.sendBeacon(`/save/maze?t=${encodeURIComponent(t.token)}${this.rev === undefined ? '' : `&base=${this.rev}`}`, new Blob([body], { type: 'application/json' }));
    });
    return first;
  }
}
