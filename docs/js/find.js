// Turns a song link (or a typed name) into audio a web page is allowed to read:
// the link's public title → the matching track's official 30 s preview from Apple.
const json = async u => { try { const r = await fetch(u); return r.ok ? await r.json() : null; } catch { return null; } };
const BUSY = 'ระบบค้นเพลงไม่ตอบ อาจค้นถี่เกินไป รอสักหนึ่งนาทีแล้วลองใหม่';
export const norm = s => (s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
const bare = s => s.replace(/[([【「『{].*?[)\]】」』}]/g, ' ');
const NOISE = /\b(official|music|lyrics?|video|audio|visuali[sz]er|remaster(ed)?|m\/?v|hd|4k|topic|vevo|ost\.?)\b|เนื้อเพลง/gi;
export const clean = s => bare(s).replace(/\b(feat|ft)\.?\s.*$/i, ' ').replace(NOISE, ' ').replace(/[-–—|:/_"“”]+/g, ' ').replace(/\s+/g, ' ').trim();
const VERSION = /karaoke|cover|remix|live|instrumental|sped up|slowed|tribute|คาราโอเกะ/i;

export function pick(tracks, title, author = '') {
  const hay = norm(title + ' ' + author.replace(/\s*-\s*topic$|vevo$|official/gi, ''));
  let best = null;
  tracks.forEach((t, i) => {
    const name = norm(bare(t.trackName)), artist = t.artistName.split(/,|&| x | feat/i).map(norm).some(a => a.length > 1 && hay.includes(a));
    if (!t.previewUrl || !name || !hay.includes(name) || name === norm(author) || (!artist && name.length < 4)) return;
    const s = (artist ? 10 : 0) + Math.min(6, name.length / 3) - (VERSION.test(t.trackName) && !VERSION.test(title) ? 5 : 0) - i * 0.05;
    if (!best || s > best.s) best = { s, t, sure: artist };
  });
  return best && { ...best.t, sure: best.sure };
}

// "media=music" is left out on purpose: with it Apple sends iPhones to the Music app instead of answering.
const search = async (term, country) => {
  const r = await json(`https://itunes.apple.com/search?${new URLSearchParams({ term, entity: 'song', limit: 25, country })}`);
  if (!r) throw new Error(BUSY); // Apple allows roughly 20 searches a minute
  return r.results || [];
};

export function pageOf(text) {
  let u; try { u = new URL(text); } catch { return null; }
  const h = u.hostname.replace(/^(www|m|music)\.(?=youtube)/, ''), q = encodeURIComponent(text);
  if (h === 'youtu.be' || h === 'youtube.com') {
    const id = h === 'youtu.be' ? u.pathname.slice(1, 12) : u.searchParams.get('v') || (/^\/(?:shorts|embed|live)\/([\w-]{11})/.exec(u.pathname) || [])[1];
    return { oembed: id && `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}` };
  }
  if (h === 'open.spotify.com') return { oembed: `https://open.spotify.com/oembed?url=${q}` };
  if (/(^|\.)soundcloud\.com$/.test(h)) return { oembed: `https://soundcloud.com/oembed?format=json&url=${q}` };
  if (h === 'music.apple.com') return { apple: u.searchParams.get('i') || (/\/song\/.*?(\d+)$/.exec(u.pathname) || [])[1], country: u.pathname.slice(1, 3) };
  if (/(tiktok|instagram|facebook|fb)\.\w+$/.test(h)) return {};
  return null;
}

export async function findTrack(text) {
  const page = pageOf(text);
  if (page?.apple) return (await json(`https://itunes.apple.com/lookup?id=${page.apple}&entity=song&country=${page.country}`))?.results?.find(t => t.previewUrl) || null;
  let title = text, author = '';
  if (page) {
    const o = page.oembed && await json(page.oembed);
    if (!o?.title) return null;
    title = o.title; author = o.author_name || '';
  }
  const quoted = (/[「『](.+?)[」』]/.exec(title) || [])[1], c = clean(title), who = clean(author), parts = title.split(/\s[-–—|:]\s/).map(clean).filter(p => p.length > 1);
  const terms = [...new Set([/official|mv/i.test(quoted) ? '' : quoted && `${clean(quoted)} ${who}`, c, who && `${c} ${who}`, ...parts.slice(0, 2).map(p => (who && !norm(p).includes(norm(who)) ? `${p} ${who}` : p)), ...parts.slice(0, 2)].filter(Boolean))].slice(0, 5);
  let maybe = null;
  for (const [country, list] of [['TH', terms.slice(0, 4)], ['US', terms.slice(0, 2)]]) for (const t of list) { // one at a time: the first search is nearly always enough
    const all = await search(t, country), hit = pick(all, title, author);
    if (hit?.sure) return hit;
    maybe ||= hit || (!page && all.find(t => t.previewUrl)) || null; // typed by hand: trust the search order
    if (maybe && !author) return maybe;
  }
  if (maybe) return maybe;
  return null;
}
