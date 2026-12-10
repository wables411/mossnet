// The RemiVision: found on a stump in the Williamson Tunnels, worn on the face. While they are on, RemiliaNET's
// global chat scrolls up one side of the view as he walks, hands free: nothing is held, nothing has to be taken out.
// The feed itself is the handheld's (handheld.js reads the chat; `live` keeps it reading while the device is away);
// this is only the lens: a rim round the view and the lines rising in it.
//
// Lines come in one at a time, a breath apart, so a burst of chat still scrolls past at a pace that can be read
// while walking; the first time they are put on, the last twenty messages roll through, then it follows the chat.
const WHY = {
  signedout: ['no feed', 'sign in to RemiliaNET to see the chat'],
  noscope: ['no feed', 'this app has not been granted RemiliaNET chat'],
  barred: ['no feed', 'RemiliaNET says this account may not read chat'],
  down: ['no signal', 'trying again'],
  connecting: ['connecting', ''],
};
const MAX_LINES = 9;

export class Specs {
  // root: the #specs element. feed: the Handheld whose chat it shows
  constructor(root, feed) {
    this.root = root; this.feed = feed;
    this.on = false; this.seen = new Set(); this.queue = []; this.wait = 0; this.status = null;
    this.lines = root.querySelector('.specs-lines'); this.head = root.querySelector('.specs-head'); this.note = root.querySelector('.specs-note');
    feed.onFeed = (messages, status) => this.take(messages, status);
  }
  wear(on) {
    if (on === this.on) return;
    this.on = on; this.feed.live = on;
    document.body.classList.toggle('specs', on);
    if (on) {
      // put on: the rim comes down over the view, the lens wakes, and the chat is asked for at once
      this.root.classList.remove('wake'); void this.root.offsetWidth; this.root.classList.add('wake');
      this.lines.innerHTML = ''; this.seen.clear(); this.queue = []; this.wait = 0.9;
      this.say('connecting');
      this.feed.refresh();
    }
  }
  say(status) {
    if (status === this.status) return;
    this.status = status;
    const w = WHY[status];
    this.head.textContent = w ? `REMIVISION · ${w[0].toUpperCase()}` : 'REMIVISION · GLOBAL CHAT';
    this.note.textContent = w ? w[1] : '';
  }
  // the chat as it stands now (oldest first): what has not been shown yet joins the line
  take(messages, status) {
    if (!this.on) return;
    if (status && !messages.length) { this.say(status); return; }
    this.say(status === 'down' ? 'down' : '');
    for (const m of messages) { const k = m.id ?? `${m.who}:${m.text}`; if (this.seen.has(k)) continue; this.seen.add(k); this.queue.push(m); }
    if (this.queue.length > 30) this.queue.splice(0, this.queue.length - 30);
  }
  tick(dt) {
    if (!this.on || !this.queue.length) return;
    this.wait -= dt; if (this.wait > 0) return;
    // a long line waits longer before the next comes up; a backlog moves along a little quicker
    const m = this.queue.shift();
    this.wait = Math.min(3.2, 1.1 + m.text.length * 0.022) * (this.queue.length > 8 ? 0.6 : 1);
    const row = document.createElement('div'); row.className = 'specs-line';
    const who = document.createElement('b'); who.textContent = m.who;
    row.appendChild(who); row.appendChild(document.createTextNode(' ' + (m.text.length > 220 ? m.text.slice(0, 217) + '…' : m.text)));
    this.lines.appendChild(row);
    while (this.lines.children.length > MAX_LINES) this.lines.firstChild.remove();
  }
}
