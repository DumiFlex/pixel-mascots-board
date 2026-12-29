/* What is in clothes somebody sent in, for the mascots that are there already: whether the board can take them, what goes on the
   board, and pictures of everybody wearing them. Nothing in the file is ever run. */
import { createHash } from 'node:crypto';
import { createMascots, open, packs, partsOf, unzip, wornAs, zip } from '../player/dist/pixel-mascots.mjs';
import { BUILT, boxOf, cut, isZip, played, png, words } from './mascot.mjs';

const INK = '#17131f',
  LONGEST = 60, // pictures of one animation in an answer
  hex = c => (c.length > 7 && c.slice(7) === '00' ? null : c);

/* ---- the piece by itself, for the little tag on the photo ---- */
const outlined = ({ w, h, px }) => {
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? px[y * w + x] : null);
  return {
    w: w + 2,
    h: h + 2,
    px: Array.from({ length: (w + 2) * (h + 2) }, (_, i) => {
      const x = (i % (w + 2)) - 1,
        y = Math.floor(i / (w + 2)) - 1;
      return at(x, y) || ((at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) && INK) || null;
    }),
  };
};
const drawn = ({ rows }, key) => {
  const w = Math.max(...rows.map(r => [...r].length));
  return { w, h: rows.length, px: rows.flatMap(r => Array.from({ length: w }, (_, i) => hex(key[[...r][i]] || '#00000000'))) };
};
/* colours for the body are a pot of paint */
const pot = ([dark, mid, light]) => {
  const p = { w: 20, h: 16, px: Array(320).fill(null) },
    rect = (x, y, w, h, c) => {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) p.px[j * p.w + i] = c;
    };
  rect(2, 3, 16, 13, '#aeb8c4');
  rect(2, 3, 3, 13, '#dfe6ee');
  rect(15, 3, 3, 13, '#7f8b99');
  rect(0, 1, 20, 3, mid);
  rect(1, 0, 18, 2, light);
  rect(4, 4, 3, 6, mid);
  rect(5, 10, 2, 2, mid);
  rect(11, 4, 2, 3, dark);
  return p;
};
const above = l => {
  const w = Math.max(...l.map(p => p.w)),
    px = [];
  l.forEach((p, n) => {
    if (n) px.push(...Array(w * 2).fill(null));
    const left = Math.floor((w - p.w) / 2);
    for (let y = 0; y < p.h; y++)
      for (let x = 0; x < w; x++) px.push((x >= left && x < left + p.w && p.px[y * p.w + x - left]) || null);
  });
  return { w, h: px.length / w, px };
};
const pieceOf = (c, who) =>
  above(
    [
      ...['head', 'neck'].filter(k => c[k]).map(k => drawn(c[k].fits[who] || Object.values(c[k].fits)[0], c[k].colours)),
      ...(c.tones ? [pot(c.tones)] : []),
    ].map(outlined),
  );

const sum = s => [...s].reduce((n, x) => (n * 31 + x.charCodeAt(0)) >>> 0, 7);
/* who is in the photo: always the same one for the same clothes, and somebody they are easy to see on. Salty's stone hardly
   changes its colour, Moby has his neck at the tail, Lump his behind the paws, and Nook's smoke makes the photo so high that a hat is tiny */
const HARD = { cobble: /^colour$/, moby: /neck/, lump: /neck/, nook: /head/ };
const model = (c, l) => {
  const parts = partsOf(c).join(),
    good = l.filter(p => !HARD[p.id]?.test(parts)),
    of = good.length ? good : l;
  return of[sum(c.id) % of.length];
};
/* what everybody has to look right in, besides standing there */
const BUSY = ['walk', 'writing', 'done', 'asleep'];

/* bytes: what was sent, login: by whom. Gives { problems: [text] } or { entry, file, still, piece, words, tips, pictures } */
export async function lookAtClothes(bytes, login = '') {
  if (!isZip(bytes)) return { problems: ['is no zip. Send in what the page saved'] };
  const inside = await unzip(bytes).catch(() => []);
  if (!inside.some(f => f.name === 'clothes.json'))
    return { problems: ['The zip has no clothes.json in it. If these are no clothes but a whole mascot, use the other form'] };
  const r = await open([{ name: 'sent.mascot', bytes }], { taken: BUILT, known: BUILT }),
    tell = p => `${p.at} ${p.text}`.trim(),
    errors = r.problems.filter(p => p.level === 'error').map(tell);
  if (!r.clothes) return { problems: errors.length ? errors : ['holds no clothes'] };
  /* the maker's name is on the ribbon, and on the photo. Without one it is the name at GitHub */
  const raw = JSON.parse(new TextDecoder().decode((await unzip(r.file))[0].bytes));
  if (!r.clothes.by && login) raw.by = login;
  const c = { ...r.clothes, by: r.clothes.by || login },
    file = zip([{ name: 'clothes.json', bytes: new TextEncoder().encode(`${JSON.stringify(raw)}\n`) }]),
    store = createMascots({ packs, places: [{ id: 'box' }], defaults: { places: ['box'] }, t: k => k }),
    { kind, id } = wornAs(c),
    off = store.dress(c);
  try {
    const l = store.packs.filter(p => p[kind].some(x => x.id === id));
    if (!l.length) return { problems: ['is for nobody who is here. `for` has their ids, such as "gus" or "brick"'] };
    const how = p => (kind === 'wear' ? [id, p.colours[0].id] : ['plain', id]),
      frames = (p, state, most) => played(p, p.states[state]?.[0] || p.states.idle[0], ...how(p), most),
      pictures = [],
      add = (group, name, p, x) => {
        const b = boxOf(p.W, x.map(y => y.px)); // prettier-ignore
        pictures.push({ group, name, png: png(x.map(y => ({ ...cut(p.W, [y.px], b, x.length > 40 ? 1 : 2), ms: y.ms }))) });
      };
    for (const p of l) add('On everybody it is for', p.name, p, frames(p, 'idle', 12));
    const who = model(c, l),
      piece = pieceOf(c, who.id);
    pictures.push({ group: 'The piece', name: c.name, png: png([cut(piece.w, [piece.px], { x0: 0, y0: 0, ...piece }, 3)]) });
    for (const p of l)
      for (const s of BUSY) if (p.states[s]) add('While they do something', `${p.name}, ${s}`, p, frames(p, s, LONGEST));
    const idle = frames(who, 'idle', LONGEST),
      b = boxOf(who.W, idle.map(x => x.px)); // prettier-ignore
    return {
      problems: [],
      tips: r.problems.map(tell),
      entry: {
        id: c.id,
        name: c.name,
        about: c.about || '',
        by: c.by,
        parts: partsOf(c),
        ...(c.for && { for: c.for }),
        on: who.id,
        stamp: createHash('sha256').update(file).digest('hex').slice(0, 12),
        picture: {
          w: b.w,
          h: b.h,
          frames: idle.length,
          ms: idle.map(x => Math.round(x.ms)),
          feet: [who.feet.x - b.x0, who.feet.y - b.y0].map(v => Math.max(0, Math.min(200, Math.round(v)))),
        },
        piece: { w: piece.w, h: piece.h },
      },
      file,
      still: png([cut(who.W, idle.map(x => x.px), b)]), // prettier-ignore
      piece: png([cut(piece.w, [piece.px], { x0: 0, y0: 0, ...piece })]),
      words: words(raw),
      pictures,
    };
  } finally {
    off.remove();
  }
}
