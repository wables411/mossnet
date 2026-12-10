// The signed-in player's RemiliaNET card at the head of the start screen: their pfp, their name and what RemiliaNET
// counts for them, laid over the window onto the place. Read from the public profile (GET /users/{handle}): it needs
// no token, so a save session that outlived the tab's sign-in still shows the card. Kept for the tab for ten
// minutes so the menu coming back into focus does not ask again.
const API = 'https://www.remilia.net/api/v1';
const KEEP = 10 * 60 * 1000;
const num = v => Number(v).toLocaleString();
const cacheKey = h => 'rn-profile.' + h.toLowerCase();

async function readProfile(handle) {
  try { const c = JSON.parse(sessionStorage.getItem(cacheKey(handle)) || 'null'); if (c && Date.now() - c.at < KEEP) return c.u; } catch { /* nothing kept */ }
  const res = await fetch(`${API}/users/${encodeURIComponent(handle)}`, { credentials: 'omit', headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('profile ' + res.status);
  const d = await res.json(), u = d.user || d.data || d;
  try { sessionStorage.setItem(cacheKey(handle), JSON.stringify({ at: Date.now(), u })); } catch { /* private mode */ }
  return u;
}

// what the card says under the name: the counts RemiliaNET keeps, those that are there
function statsOf(u) {
  const out = [];
  if (u.friendCount != null) out.push([num(u.friendCount), 'friends']);
  if (u.achievementsCount != null) out.push([num(u.achievementsCount), 'achievements']);
  if (u.beetles != null) out.push([num(u.beetles), 'beetles']);
  if (u.pokes != null) out.push([num(u.pokes), 'pokes']);
  if (u.socialCredit != null) out.push([num(u.socialCredit), 'social credit']);
  return out;
}

// RemiliaNET gives the picture as a path on its own site (/imgproxy/…), sometimes as a whole address: either way it
// is only ever asked of pfp.remilia.net, the one picture host the page's policy lets in
function pfpSrc(p) {
  if (!p || typeof p !== 'string') return '';
  try {
    const url = new URL(p, 'https://pfp.remilia.net');
    if (url.hostname === 'www.remilia.net' || url.hostname === 'remilia.net') url.hostname = 'pfp.remilia.net';
    return url.protocol === 'https:' && url.hostname === 'pfp.remilia.net' ? url.href : '';
  } catch { return ''; }
}

let shown = '';    // the handle the card was last drawn for
export async function showProfile(el, handle) {
  if (!el) return;
  if (!handle) { shown = ''; el.hidden = true; el.replaceChildren(); document.body.classList.remove('has-profile'); return; }
  if (shown === handle && !el.hidden) return;
  shown = handle;
  let u;
  try { u = await readProfile(handle); } catch { u = { username: handle }; }      // RemiliaNET did not answer: the handle alone
  if (shown !== handle) return;      // signed out or changed while it was asked
  const card = document.createElement('div'); card.className = 'rn-card';
  const pic = document.createElement('div'); pic.className = 'rn-pfp';
  const src = pfpSrc(u.pfpUrl);
  if (src) {
    const img = new Image(); img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
    img.onerror = () => img.remove();
    img.src = src; pic.append(img);
  }
  const text = document.createElement('div'); text.className = 'rn-text';
  const name = document.createElement('div'); name.className = 'rn-name'; name.textContent = u.displayName || u.username || handle;
  const at = document.createElement('div'); at.className = 'rn-at'; at.textContent = '@' + (u.username || handle);
  const stats = document.createElement('div'); stats.className = 'rn-stats';
  for (const [n, what] of statsOf(u)) { const s = document.createElement('span'); const b = document.createElement('b'); b.textContent = n; s.append(b, ' ' + what); stats.append(s); }
  text.append(name, at); if (stats.childElementCount) text.append(stats);
  card.append(pic, text);
  el.replaceChildren(card); el.hidden = false;
  document.body.classList.add('has-profile');
}
