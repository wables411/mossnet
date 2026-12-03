// Perks: holding one NFT of any of the site's own moss collections gives its gift, one gift a collection: a thing
// already in the satchel when the walk starts. The gift is there for as long as the connected wallet holds one of
// that collection, and no longer: it is given and taken by what the chains say on each visit (main.js checkPerks),
// never kept as the player's own (a gift carries `perk: <collection>` in its slot).
//
// The wallet is the one connected on the site's front page (gallery.js galleryWallets). Whether it holds anything
// is asked of the site (functions/maze/nft: perks), which asks the chains for a balance, nothing more.
export const PERKS = [
  { set: 'mossnet', name: 'Moss:Net', gives: 'hand torch', items: [{ kind: 'torch' }] },
  { set: 'mossawrettes', name: 'Mossawrettes', gives: 'book and quill', items: [], book: true },
  { set: 'kudzuwrettes', name: 'Kudzuwrettes', gives: 'cigawrettes + lighter', items: [{ kind: 'cigs', n: 20 }, { kind: 'lighter' }] },
  { set: 'sancigawa', name: 'sancigawa', gives: "barber's razor", items: [{ kind: 'razor' }] },
];

// { held: { set: how many }, unread: [sets whose chain did not answer] }; throws when the site cannot be asked at all
export async function readPerks(owners) {
  const res = await fetch(new URL(`../nft/perks?owner=${owners.join(',')}`, import.meta.url), { cache: 'no-store' });
  let data = null; try { data = await res.json(); } catch { /* not the site: a plain file server answers with a page */ }
  if (!data || !data.held) throw new Error((data && data.error) || 'perks need the site');
  return { held: data.held, unread: data.unread || [] };
}
