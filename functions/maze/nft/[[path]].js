// The gallery's eyes: which pictures hang in a visitor's gallery in Lost in the Moss, and the pictures themselves.
//
//   GET /maze/nft/list?owner=0x..[,0x..][&moss=1]  -> { items: [{ c, set, id, img }], pending: [set keys], owners }
//   GET /maze/nft/img?c=<set>&id=<token id>        -> the token's picture (raster only), cached hard
//   GET /maze/nft/perks?owner=0x..[,0x..]          -> { owners, held: { set: how many }, unread: [sets] }: the moss collections only
//
// Ownership is read from the chains themselves, with no indexer and no key: balanceOf says which sets a wallet
// holds anything in; Milady Maker lists a wallet's tokens itself; the others do not, so each of those sets has its
// owners read once (ownerOf for every token, 400 to a call through Multicall3) and kept for an hour. A Pages
// Function may make about fifty requests of its own, so at most one set is read per call: a list that is not
// whole yet says which sets are `pending`, and the game asks again.
//
// The pictures come through here so the game's content policy can stay closed (nothing fetched from anywhere but
// this site) and so they can be drawn into the 3D scene, which a picture from another site without permission
// headers cannot be. This is not an open relay: only a known set and a token number are taken, and the address the
// picture lives at is read from that token's own metadata.
//
// Needs the SAVES KV (shared with the saves and the notes board). Cloudflare Pages Function, behind /maze/'s door.

// free Ethereum RPCs that answer this site's Functions (asked from the live site, 2026-11-19: GET nft/health). A read
// that one refuses is tried on the next; big jobs start on a different one each time, so no one of them is leaned on.
const ETH_RPCS = ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://eth-mainnet.public.blastapi.io', 'https://rpc.mevblocker.io'];
const RH_RPC = 'https://rpc.mainnet.chain.robinhood.com';
const BASE_RPCS = ['https://base-rpc.publicnode.com', 'https://mainnet.base.org', 'https://base.drpc.org'];
// Collections that are not shown in the gallery but that give a pair of gloves in the maze when one is held (the
// game's gloves.js GLOVE_HOLDS): each a list of [chain, contract], any one of which will do. Read with balanceOf,
// so a token (the Cult coin) counts by any amount held. (Each checked on chain 2026-12-03: name() answers.)
const HOLDS = {
  cult: [['eth', '0x0000000000c5dc95539589fbd24be07c6c14eca4']],                  // Milady Cult Coin
  radbro2: [['eth', '0xabcdb5710b88f456fed1e99025379e2969f29610']],               // Radbro Webring V2
  gardenbold: [['eth', '0xeed41d06ae195ca8f5cacace4cd691ee75f0683f']],            // Cigawrettes
  lawb: [['eth', '0x0ef7ba09c38624b8e9cc4985790a2f5dbfc1dc42'],                   // lawbsters
    ['eth', '0xd7922cd333da5ab3758c95f774b092a7b13a5449'],                        // LAWBSTARZ
    ['base', '0x13c33121f8a73e22ac6aa4a135132f5ac7f221b2'],                       // ascii Lawbsters
    ['eth', '0x2d278e95b2fc67d4b27a276807e24e479d9707f6'],                        // Pixelawbsters
    ['eth', '0x16088508ddab9eb0a0ab8a16bda23994b186d720']],                       // Pixelawbsters (the other contract)
};
const MULTICALL = '0xcA11bde05977b3631167028862bE2a173976CA11';
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const IPFS = ['https://ipfs.filebase.io/ipfs/', 'https://gateway.pinata.cloud/ipfs/', 'https://ipfs.io/ipfs/'];      // tried in turn: gateways come and go, and some refuse some content

// Remilia's own collections and the ones grown around them (each checked on chain: name() and ownerOf answer)
const SETS = {
  milady: { name: 'Milady Maker', chain: 'eth', addr: '0x5Af0D9827E0c53E4799BB226655A1de152A425a5', enumerable: true },
  remilio: { name: 'Redacted Remilio Babies', chain: 'eth', addr: '0xD3D9ddd0CF0A5F0BFB8f7fcEAe075DF687eAEBaB', hi: 10000 },
  radbro: { name: 'Radbro Webring', chain: 'eth', addr: '0xE83C9F09B0992e4a34fAf125ed4FEdD3407c4a23', hi: 4399 },
  schizo: { name: 'SchizoPosters', chain: 'eth', addr: '0xBfE47D6D4090940D1c7a0066B63d23875E3e2Ac5', hi: 5599 },
  pixelady: { name: 'Pixelady Maker', chain: 'eth', addr: '0x8Fc0D90f2C45a5e7f94904075c952e0943CFCCfd', hi: 10000 },
  bonkler: { name: 'Bonkler', chain: 'eth', addr: '0xABFaE8A54e6817F57F9De7796044E9a60e61ad67', hi: 399 },
  yayo: { name: 'YAYO', chain: 'eth', addr: '0x09f66a094a0070EBDdeFA192a33fa5d75b59D46b', hi: 2799 },
  // the site's own: shown only when the visitor asks for their moss too. Their pictures are files on this site.
  mossnet: { name: 'Moss:Net', chain: 'rh', moss: true, addr: '0x15f499841Df89F34529Ca41eB30271cAdDEee573', lo: 1, hi: 100, local: '/assets/mossnet-large/{id}.webp' },
  sancigawa: { name: 'sancigawa', chain: 'rh', moss: true, addr: '0x2E557707df4a8b07457D69fA91EFc62DeB50CB59', lo: 1, hi: 100, local: '/assets/sancigawa-large/{id}.webp' },
  mossawrettes: { name: 'Mossawrettes', chain: 'eth', moss: true, small: true, addr: '0x71f7bedf8572b75e446766906079dcf05a386737', lo: 0, hi: 30, local: '/assets/mossawrettes-large/{id}.webp' },
  kudzuwrettes: { name: 'Kudzuwrettes', chain: 'eth', moss: true, small: true, addr: '0xbb14b3142bf04014c99c478b44581cd0fc1d5747', lo: 0, hi: 30, metaFile: '/assets/kudzuwrettes-meta.json' },
};

const json = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });
const pad = (h, n = 64) => String(h).replace(/^0x/, '').padStart(n, '0');
const SEL = { ownerOf: '6352211e', balanceOf: '70a08231', tokenOfOwnerByIndex: '2f745c59', tokenURI: 'c87b56dd', aggregate3: '82ad56cb' };

let RH_KEYED = '';      // env.ROBINHOOD_RPC_URL, set on each request: the same provider the site's /rpc/robinhood uses
async function rpc(chain, body, turn = 0) {
  const list = chain === 'base' ? BASE_RPCS : ETH_RPCS;
  const urls = chain === 'rh' ? [RH_KEYED, RH_RPC].filter(Boolean) : list.map((_, i) => list[(i + turn) % list.length]);
  let last = 'no answer';
  for (const url of urls) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; mossquest/1.0)' }, body: JSON.stringify(body), signal: AbortSignal.timeout(9000) });
      if (!res.ok) { last = `upstream ${res.status}`; continue; }
      const out = await res.json();
      if (Array.isArray(body) ? Array.isArray(out) : out && !out.error) return out;
      last = 'upstream refused';
    } catch (e) { last = String(e && e.message || e); }
  }
  throw new Error(last);
}
const call = (to, data, id = 0) => ({ jsonrpc: '2.0', id, method: 'eth_call', params: [{ to, data: '0x' + data }, 'latest'] });
// Many reads in one request; answers back in the order asked, null where one failed.
// On Ethereum they go as ONE eth_call to Multicall3 (aggregate3), not as a JSON-RPC batch: the free RPCs refuse
// batches from a server's address (they answered this site's Functions with nothing, though they answer a desk).
// Robinhood Chain keeps the plain batch its own RPC takes.
function aggCall(calls) {
  let head = '', tail = '', off = calls.length * 32;
  for (const c of calls) {
    head += pad(off.toString(16));
    const el = pad(c.to) + pad('1') + pad('60') + pad((c.data.length / 2).toString(16)) + c.data.padEnd(Math.ceil(c.data.length / 64) * 64, '0');
    tail += el; off += el.length / 2;
  }
  return SEL.aggregate3 + pad('20') + pad(calls.length.toString(16)) + head + tail;
}
function aggRead(hex, n) {
  const b = hex.slice(2), out = [], start = 128;
  for (let i = 0; i < n; i++) {
    const off = parseInt(b.slice(128 + i * 64, 192 + i * 64), 16) * 2 + start;
    const ok = parseInt(b.slice(off, off + 64), 16) === 1, d = parseInt(b.slice(off + 64, off + 128), 16) * 2 + off, len = parseInt(b.slice(d, d + 64), 16);
    out.push(ok && len > 0 ? '0x' + b.slice(d + 64, d + 64 + len * 2) : null);
  }
  return out;
}
async function batch(chain, calls) {
  if (!calls.length) return [];
  if (chain === 'eth' || chain === 'base') {      // (Multicall3 is at the same address on both)
    const out = [];
    for (let i = 0; i < calls.length; i += 300) {
      const part = calls.slice(i, i + 300);
      const r = await rpc(chain, call(MULTICALL, aggCall(part.map(c => ({ to: c.params[0].to, data: c.params[0].data.slice(2) })))));
      out.push(...aggRead(r.result, part.length));
    }
    return out;
  }
  const out = await rpc(chain, calls.map((c, i) => ({ ...c, id: i })));
  const res = new Array(calls.length).fill(null);
  for (const x of out) if (x && !x.error && typeof x.result === 'string' && x.result.length > 2) res[x.id] = x.result;
  return res;
}
const asAddress = hex => (hex && hex.length >= 66 ? '0x' + hex.slice(26, 66).toLowerCase() : null);
const asNumber = hex => { try { return Number(BigInt(hex)); } catch { return 0; } };
function asString(hex) {
  try {
    const b = hex.slice(2), len = parseInt(b.slice(64, 128), 16), bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = parseInt(b.slice(128 + i * 2, 130 + i * 2), 16);
    return new TextDecoder().decode(bytes);
  } catch { return ''; }
}

// every owner of a set that cannot list a wallet's tokens itself: { owner: [ids] }, kept an hour
async function ownersOf(env, key, allowBuild) {
  const S = SETS[key], kv = `nftowners:v1:${key}`;
  const kept = await env.SAVES.get(kv, 'json');
  if (kept) return { map: kept, fresh: false };
  if (!allowBuild) return null;
  const lo = S.lo || 0, hi = S.hi, map = {};
  if (S.chain === 'rh' || S.small) {
    // few enough to ask for one by one in a single request
    const ids = []; for (let id = lo; id <= hi; id++) ids.push(id);
    const res = await batch(S.chain, ids.map(id => call(S.addr, SEL.ownerOf + pad(id.toString(16)))));
    res.forEach((r, i) => { const o = asAddress(r); if (o) (map[o] = map[o] || []).push(ids[i]); });
  } else {
    const CH = 400, jobs = [];
    for (let s = lo; s <= hi; s += CH) { const ids = []; for (let id = s; id <= Math.min(hi, s + CH - 1); id++) ids.push(id); jobs.push(ids); }
    // four at a time, each starting on a different RPC: quick, and gentle on any one of them
    for (let i = 0; i < jobs.length; i += 4) {
      const part = await Promise.all(jobs.slice(i, i + 4).map(async (ids, k) => { const r = await rpc('eth', call(MULTICALL, aggCall(ids.map(id => ({ to: S.addr, data: SEL.ownerOf + pad(id.toString(16)) })))), i + k); return aggRead(r.result, ids.length).map(asAddress); }));
      part.forEach((owners, k) => owners.forEach((o, j) => { if (o) (map[o] = map[o] || []).push(jobs[i + k][j]); }));
    }
  }
  await env.SAVES.put(kv, JSON.stringify(map), { expirationTtl: 3600 });
  return { map, fresh: true };
}

async function list(env, url) {
  const owners = [...new Set((url.searchParams.get('owner') || '').split(',').map(s => s.trim().toLowerCase()).filter(s => ADDRESS.test(s)))].slice(0, 4);
  if (!owners.length) return json({ error: 'an address, please' }, 400);
  const moss = url.searchParams.get('moss') === '1';
  const ck = `nftlist:v1:${owners.join('+')}:${moss ? 1 : 0}`;
  const kept = await env.SAVES.get(ck, 'json');
  if (kept) return json(kept);

  const keys = Object.keys(SETS).filter(k => moss || !SETS[k].moss);
  const items = [], pending = [], unread = [];      // unread: sets whose chain did not answer (said, not hidden)
  // requests left for reading whole sets this call (a Function may make about fifty)
  let budget = 38;
  const cost = k => (SETS[k].chain === 'rh' || SETS[k].small ? 1 : Math.ceil(((SETS[k].hi || 0) - (SETS[k].lo || 0) + 1) / 400));
  for (const owner of owners) {
    // what does this wallet hold anything in? (one request per chain)
    const held = {};
    for (const chain of ['eth', 'rh']) {
      const ks = keys.filter(k => SETS[k].chain === chain); if (!ks.length) continue;
      const res = await batch(chain, ks.map(k => call(SETS[k].addr, SEL.balanceOf + pad(owner)))).catch(() => null);
      if (!res) { for (const k of ks) if (!unread.includes(SETS[k].name)) unread.push(SETS[k].name); continue; }
      ks.forEach((k, i) => { held[k] = res[i] ? asNumber(res[i]) : 0; });
    }
    for (const k of keys) {
      if (!held[k]) continue;
      const S = SETS[k];
      let ids = [];
      if (S.enumerable) {
        const n = Math.min(held[k], 300);
        const res = await batch('eth', Array.from({ length: n }, (_, i) => call(S.addr, SEL.tokenOfOwnerByIndex + pad(owner) + pad(i.toString(16)))));
        ids = res.filter(Boolean).map(asNumber);
      } else {
        const got = await ownersOf(env, k, budget >= cost(k)).catch(() => null);
        if (!got) { if (!pending.includes(k)) pending.push(k); continue; }
        if (got.fresh) budget -= cost(k);      // read from the chain this call: what does not fit waits for the next call
        ids = got.map[owner] || [];
      }
      for (const id of ids.sort((a, b) => a - b)) if (!items.some(x => x.c === k && x.id === id)) items.push({ c: k, set: S.name, id, moss: !!S.moss, img: S.local ? S.local.replace('{id}', id) : `nft/img?c=${k}&id=${id}` });
    }
  }
  const body = { owners, items, pending, unread };
  if (!pending.length && !unread.length) await env.SAVES.put(ck, JSON.stringify(body), { expirationTtl: 600 });
  return json(body);
}

// Perks: how many of each of the site's own moss collections these wallets hold. A balance for each, nothing more:
// one request to each chain. A collection whose chain did not answer is named in `unread` (the game then leaves
// that collection's gift as it is, rather than taking it away on a bad day). Kept two minutes at the edge.
async function perks(url, ctx) {
  const owners = [...new Set((url.searchParams.get('owner') || '').split(',').map(s => s.trim().toLowerCase()).filter(s => ADDRESS.test(s)))].slice(0, 4).sort();
  if (!owners.length) return json({ error: 'an address, please' }, 400);
  const cache = caches.default, ckey = new Request(new URL(`/maze/nft/perks?owner=${owners.join(',')}`, url).toString());
  const hit = await cache.match(ckey);
  if (hit) return hit;
  const keys = Object.keys(SETS).filter(k => SETS[k].moss), held = {}, unread = [];
  for (const chain of ['eth', 'rh']) {
    const ks = keys.filter(k => SETS[k].chain === chain); if (!ks.length) continue;
    const res = await batch(chain, owners.flatMap(o => ks.map(k => call(SETS[k].addr, SEL.balanceOf + pad(o))))).catch(() => null);
    ks.forEach((k, ki) => {
      const got = owners.map((_, oi) => (res ? res[oi * ks.length + ki] : null));
      if (got.some(r => !r)) { unread.push(k); return; }
      held[k] = got.reduce((n, r) => n + asNumber(r), 0);
    });
  }
  // the collections that give gloves: any one contract of a set will do; a contract that does not answer a
  // balance is passed over, a chain that does not answer at all leaves its sets unread
  for (const chain of ['eth', 'base']) {
    const pairs = Object.keys(HOLDS).flatMap(k => HOLDS[k].filter(h => h[0] === chain).map(h => [k, h[1]])); if (!pairs.length) continue;
    const res = await batch(chain, owners.flatMap(o => pairs.map(p => call(p[1], SEL.balanceOf + pad(o))))).catch(() => null);
    pairs.forEach(([k], pi) => {
      if (!res) { if (!unread.includes(k)) unread.push(k); return; }
      held[k] = (held[k] || 0) + owners.reduce((n, _, oi) => n + (res[oi * pairs.length + pi] ? Math.min(1, asNumber(res[oi * pairs.length + pi])) : 0), 0);
    });
  }
  const out = json({ owners, held, unread }, 200, unread.length ? 'no-store' : 'public, max-age=120');
  if (!unread.length) ctx.waitUntil(cache.put(ckey, out.clone()));
  return out;
}

// the web addresses a metadata address may be fetched from: itself if it is https, each gateway in turn if it is ipfs
const web = u => { u = String(u || ''); if (u.startsWith('ipfs://')) return IPFS.map(g => g + u.slice(7).replace(/^ipfs\//, '')); return /^https:\/\//.test(u) ? [u] : []; };
async function get(u, accept, ms) {
  let last = null;
  for (const at of web(u)) { try { const res = await fetch(at, { headers: { accept, 'user-agent': 'Mozilla/5.0 (compatible; mossquest/1.0)' }, signal: AbortSignal.timeout(ms) }); if (res.ok) return res; last = res; } catch { /* the next one */ } }
  return last;
}

async function picture(env, url, request, ctx) {
  const k = url.searchParams.get('c'), id = url.searchParams.get('id');
  const S = SETS[k];
  if (!S || !/^\d{1,6}$/.test(id || '') || S.local) return json({ error: 'no such picture' }, 404);
  const cache = caches.default, ckey = new Request(new URL(`/maze/nft/img?c=${k}&id=${id}`, url).toString());
  const hit = await cache.match(ckey);
  if (hit) return hit;

  // where the picture lives: the token's own metadata says
  const mk = `nftmeta:v1:${k}:${id}`;
  let meta = await env.SAVES.get(mk, 'json');
  if (!meta) {
    let image = '', name = '';
    if (S.metaFile) {
      const all = await (await env.ASSETS.fetch(new URL(S.metaFile, url))).json().catch(() => null);
      const m = all && (all[id] || (Array.isArray(all) ? all.find(x => String(x.tokenId ?? x.id) === id) : null));
      if (m) { image = m.image || m.image_url || ''; name = m.name || ''; }
    } else {
      const r = await rpc(S.chain, call(S.addr, SEL.tokenURI + pad(Number(id).toString(16))));
      const uri = asString(r.result);
      let m = null;
      if (uri.startsWith('data:application/json')) { const c = uri.slice(uri.indexOf(',') + 1); m = JSON.parse(uri.includes(';base64') ? atob(c) : decodeURIComponent(c)); }
      else { const res = await get(uri, 'application/json', 8000); if (res && res.ok) m = await res.json().catch(() => null); }
      if (m) { image = m.image || m.image_url || ''; name = m.name || ''; }
    }
    if (!web(image).length) return json({ error: 'that token has no picture this can show' }, 404);
    meta = { image, name };
    await env.SAVES.put(mk, JSON.stringify(meta), { expirationTtl: 60 * 60 * 24 * 30 });
  }
  const res = await get(meta.image, 'image/*', 15000);
  const type = ((res && res.headers.get('content-type')) || '').split(';')[0].trim().toLowerCase();
  if (!res || !res.ok || !/^image\/(png|jpeg|gif|webp|avif)$/.test(type)) return json({ error: 'the picture could not be fetched' }, 502);
  if (Number(res.headers.get('content-length') || 0) > 16 * 1024 * 1024) return json({ error: 'that picture is too large' }, 413);
  const out = new Response(res.body, { status: 200, headers: { 'content-type': type, 'cache-control': 'public, max-age=2592000, immutable', 'x-content-type-options': 'nosniff', 'x-nft-name': encodeURIComponent(meta.name || '').slice(0, 200) } });
  ctx.waitUntil(cache.put(ckey, out.clone()));
  return out;
}

// Which of the services this leans on answer from HERE (they treat a server's address differently from a desk's):
// each Ethereum RPC asked for ownerOf of 100 and of 400 tokens in one call, each IPFS gateway for one small file.
async function health(url) {
  const out = { rpc: {}, ipfs: {}, rh: {} };
  const S = SETS.remilio, tryRpc = async (at, n) => {
    const ids = Array.from({ length: n }, (_, i) => i + 1), t = Date.now();
    try {
      const res = await fetch(at, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; mossquest/1.0)' }, body: JSON.stringify(call(MULTICALL, aggCall(ids.map(id => ({ to: S.addr, data: SEL.ownerOf + pad(id.toString(16)) }))))), signal: AbortSignal.timeout(9000) });
      const text = await res.text(); let ok = 0;
      try { const j = JSON.parse(text); if (j.result) ok = aggRead(j.result, n).filter(Boolean).length; else return `${res.status} ${JSON.stringify(j.error || j).slice(0, 90)} ${Date.now() - t}ms`; } catch { return `${res.status} not json: ${text.slice(0, 60)} ${Date.now() - t}ms`; }
      return `ok ${ok}/${n} ${Date.now() - t}ms`;
    } catch (e) { return `threw ${String(e && e.message || e).slice(0, 60)} ${Date.now() - t}ms`; }
  };
  const rpcs = (url.searchParams.get('set') === '2' ? ['https://eth-mainnet.public.blastapi.io', 'https://rpc.flashbots.net', 'https://eth.merkle.io', 'https://rpc.mevblocker.io', 'https://ethereum.publicnode.com'] : ['https://ethereum-rpc.publicnode.com', 'https://1rpc.io/eth', 'https://eth.llamarpc.com', 'https://eth.drpc.org', 'https://cloudflare-eth.com']);
  if (url.searchParams.get('what') !== 'ipfs') await Promise.all(rpcs.map(async at => { out.rpc[at] = [await tryRpc(at, 100), await tryRpc(at, 400)]; }));
  if (url.searchParams.get('what') === 'ipfs') await Promise.all(['https://gateway.pinata.cloud/ipfs/', 'https://ipfs.io/ipfs/', 'https://dweb.link/ipfs/', 'https://ipfs.filebase.io/ipfs/', 'https://4everland.io/ipfs/', 'https://w3s.link/ipfs/', 'https://lime-given-booby-462.mypinata.cloud/ipfs/', 'https://trustless-gateway.link/ipfs/'].map(async g => {
    const t = Date.now();
    try { const res = await fetch(g + 'bafybeigd7557iwardhnwg5kbmg2s7tmuxqkstjeoixu7wunooiywbb3jqq/1675', { headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; mossquest/1.0)' }, signal: AbortSignal.timeout(9000) }); const text = await res.text(); out.ipfs[g] = `${res.status} ${text.includes('Pixelady') ? 'ok' : text.slice(0, 40).replace(/\s+/g, ' ')} ${Date.now() - t}ms`; }
    catch (e) { out.ipfs[g] = `threw ${String(e && e.message || e).slice(0, 50)}`; }
  }));
  if (url.searchParams.get('what') === 'rh') for (const at of [RH_KEYED, RH_RPC].filter(Boolean)) {
    const t = Date.now(), name = at === RH_RPC ? 'public' : 'keyed';
    try { const res = await fetch(at, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; mossquest/1.0)' }, body: JSON.stringify([1, 2, 3].map((id, i) => call(SETS.mossnet.addr, SEL.ownerOf + pad(id.toString(16)), i))), signal: AbortSignal.timeout(9000) }); const text = await res.text(); out.rh[name] = `${res.status} ${text.slice(0, 70)} ${Date.now() - t}ms`; }
    catch (e) { out.rh[name] = `threw ${String(e && e.message || e).slice(0, 60)}`; }
  }
  return json(out);
}

export async function onRequestGet(ctx) {
  const { request, env, params } = ctx;
  if (!env.SAVES) return json({ error: 'the gallery is not set up on this deployment (no KV binding)' }, 503);
  const route = Array.isArray(params.path) ? params.path.join('/') : (params.path || '');
  const url = new URL(request.url);
  RH_KEYED = env.ROBINHOOD_RPC_URL || '';
  try {
    if (route === 'health') return await health(url);
    if (route === 'list') return await list(env, url);
    if (route === 'perks') return await perks(url, ctx);
    if (route === 'img') return await picture(env, url, request, ctx);
    return json({ error: 'no such route' }, 404);
  } catch (e) { return json({ error: String(e && e.message || e) }, 502); }
}
