// Where progress is kept, and for whom.
//
// Anyone may play. Progress and a name are only KEPT for a player signed in to RemiliaNET: theirs lives in this
// browser's localStorage and, through cloud.js, with their account. A guest's walk lives in the tab's sessionStorage:
// it lasts while the tab does (so it survives the trip to the front page to sign in, and is folded into the account
// on the way back: cloud.js adoptGuest), and is gone when the tab closes.
//
// A copy run on this machine (the launcher, a test server) has no sign-in to make, so there progress is kept on the
// device as it always was; ?gate=1 makes such a copy behave as the live site does.
const params = new URLSearchParams(location.search);
export const gated = params.get('gate') === '1' || !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

const from = (box, k) => { try { return box().getItem(k); } catch { return null; } };
// the site's save session for a RemiliaNET account (script.js and cloud.js make it; it lasts sixty days)
export function rnSession() {
  try { const t = JSON.parse(from(() => localStorage, 'moss-save-token-remilia') || 'null'); return t && t.token && t.expires > Date.now() && String(t.address).startsWith('rn:') ? t : null; }
  catch { return null; }
}
// signed in, as far as this browser can tell without asking anyone: that session, or the sign-in itself in this tab
export const signedIn = () => !!rnSession() || !!from(() => sessionStorage, 'remilia-access');
// decided once, as the page loads: signing in or out always goes by way of the front page, so it cannot change under a walk
export const guest = gated && !signedIn();

const box = () => (guest ? sessionStorage : localStorage);
// the same three calls as localStorage, on whichever of the two this visitor's progress lives in
export const kept = {
  getItem: k => from(box, k),
  setItem: (k, v) => box().setItem(k, v),          // (may throw where storage is blocked, as localStorage does: callers catch)
  removeItem: k => { try { box().removeItem(k); } catch { /* storage blocked */ } },
};
