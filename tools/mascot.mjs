/* What is in a mascot somebody sent in: whether the board can take it, what goes on the board, and pictures of all of it for
   whoever has to say yes. Nothing in the file is ever run. It is read by the player of DumiFlex/pixel-mascots, as every app
   does it; the workflows put that into player/. */
import { createHash } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { isZip, open, sizeOf, unzip } from '../player/player/open.js';
import { decode } from '../player/tools/starter.mjs';
import { packs } from '../player/dist/pixel-mascots.mjs';

export { isZip };
export const KINDS = { Animal: 'animal', Monster: 'monster', Robot: 'robot', 'Something else': 'else' };
/* those that belong to somebody already */
export const BUILT = [...packs.map(p => p.id), 'salty'];

/* ---- pictures ---- */
const chunk = (type, data) => {
  const b = Buffer.alloc(data.length + 12);
  b.writeUInt32BE(data.length, 0);
  b.write(type, 4, 'latin1');
  Buffer.from(data).copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, data.length + 8)), data.length + 8);
  return b;
};
const lines = ({ w, h, data }) => {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(data.buffer, data.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  return deflateSync(raw, { level: 9 });
};
const HEAD = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/* one picture, or several that move: [{ w, h, data, ms }] of one size */
export function png(l) {
  const [{ w, h }] = l,
    head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const out = [HEAD, chunk('IHDR', head)];
  let n = 0;
  if (l.length > 1) {
    const all = Buffer.alloc(8);
    all.writeUInt32BE(l.length, 0);
    out.push(chunk('acTL', all));
  }
  l.forEach((p, i) => {
    if (l.length > 1) {
      const c = Buffer.alloc(26);
      c.writeUInt32BE(n++, 0);
      c.writeUInt32BE(w, 4);
      c.writeUInt32BE(h, 8);
      c.writeUInt16BE(Math.min(65535, Math.round(p.ms)), 20);
      c.writeUInt16BE(1000, 22);
      out.push(chunk('fcTL', c));
    }
    if (!i) return void out.push(chunk('IDAT', lines(p)));
    const at = Buffer.alloc(4);
    at.writeUInt32BE(n++, 0);
    out.push(chunk('fdAT', Buffer.concat([at, lines(p)])));
  });
  return Buffer.concat([...out, chunk('IEND', Buffer.alloc(0))]);
}
export const boxOf = (W, l) => {
  let [x0, x1, y0, y1] = [Infinity, 0, Infinity, 0];
  for (const px of l)
    px.forEach((c, i) => {
      if (!c) return;
      const x = i % W,
        y = Math.floor(i / W);
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x + 1), Math.min(y0, y), Math.max(y1, y + 1)];
    });
  return x1 ? { x0, y0, w: x1 - x0, h: y1 - y0 } : null;
};
/* pictures as the player has them (a colour or null for each pixel), cut to a box, `by` times as large, side by side if asked */
export const cut = (W, l, b, by = 1) => {
  const w = b.w * l.length * by,
    h = b.h * by,
    data = new Uint8ClampedArray(w * h * 4);
  l.forEach((px, n) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < b.w * by; x++) {
        const c = px[(b.y0 + Math.floor(y / by)) * W + b.x0 + Math.floor(x / by)];
        if (!c) continue;
        const i = (y * w + n * b.w * by + x) * 4;
        for (let k = 0; k < 3; k++) data[i + k] = parseInt(c.slice(1 + k * 2, 3 + k * 2), 16);
        data[i + 3] = c.length > 7 ? parseInt(c.slice(7, 9), 16) : 255;
      }
  });
  return { w, h, data };
};
/* every picture of an animation, those that follow each other and are the same counted as one that stays longer */
export const played = (pack, id, wear = 'plain', colour = 'own', most = 60) => {
  const l = [],
    ms = 1000 / pack.fps(id);
  for (let f = 0; f < Math.min(pack.total(id), 400); f++) {
    const px = pack.draw(id, f, pack.dress(wear, colour)),
      last = l.at(-1);
    if (last && px.every((c, i) => c === last.px[i])) last.ms += ms;
    else if (l.length < most) l.push({ px, ms });
    else break;
  }
  return l;
};

/* everything written in it, in the order it is in the file, for reading before it is on the board */
const WORDS = /^(name|about|by|text|sayings|hint|how|says|list)$/;
export function words(raw) {
  const l = [],
    go = (v, key) => {
      if (typeof v === 'string') {
        if (WORDS.test(key) || /\s/.test(v.trim())) l.push(v);
      } else if (Array.isArray(v)) v.forEach(x => go(x, key));
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== '$schema') go(x, k);
    };
  go(raw, '');
  return [...new Set(l)];
}

/* bytes: what was sent. Gives { problems: [text] } or { entry, file, still, words, tips, pictures: [{ name, group, png }] } */
export async function look(bytes) {
  let webp = false;
  const read = async (b, type) => {
    webp ||= type !== 'image/png';
    return decode(b);
  };
  if (isZip(bytes) && !(await unzip(bytes).catch(() => [0])).length)
    return {
      problems: [
        'The zip has no mascot.json in it. If there is a .mascot in it, send that by itself, with .zip at the end of its name instead',
      ],
    };
  const r = await open([{ name: 'sent.mascot', bytes }], { taken: BUILT, known: BUILT, decode: read }),
    errors = r.problems.filter(p => p.level === 'error').map(p => `${p.at} ${p.text}`.trim());
  if (webp) return { problems: ['has a picture that is no PNG. Open it in the workshop and send in what that saves'] };
  if (r.from === 'clothes') return { problems: ['holds clothes and no mascot. There is another form for clothes, use that one'] };
  if (!r.pack) return { problems: errors.length ? errors : ['is no mascot'] };
  if (r.from !== 'mascot') return { problems: ['is no .mascot yet. Open it in the workshop and send in what that saves'] };
  const { pack, mascot } = r,
    inside = await unzip(r.file),
    raw = JSON.parse(new TextDecoder().decode(inside.find(f => f.name === 'mascot.json').bytes)),
    pictures = [],
    add = (group, name, l) => {
      const b = boxOf(
        pack.W,
        l.map(x => x.px),
      );
      if (!b) return;
      const by = b.h < 90 && l.length <= 40 ? 2 : 1;
      pictures.push({ group, name, png: png(l.map(x => ({ ...cut(pack.W, [x.px], b, by), ms: x.ms }))) });
    };
  for (const n of Object.keys(mascot.animations)) add('Animations', pack.anims[n].name, played(pack, n));
  for (const o of mascot.outfits || []) {
    const id = pack.states.idle[0];
    add('Outfits', o.name, played(pack, id, o.id));
  }
  /* the drawings themselves, so nothing in the file stays unseen */
  for (const f of inside) {
    const s = sizeOf(f.bytes);
    if (s) {
      const p = await decode(f.bytes);
      pictures.push({ group: 'The drawings in the file', name: f.name, png: png([{ w: p.width, h: p.height, data: p.data }]) });
    }
  }
  const idle = played(pack, pack.states.idle[0], 'plain', 'own', 12),
    b = boxOf(
      pack.W,
      idle.map(x => x.px),
    );
  return {
    problems: [],
    tips: r.problems.map(p => `${p.at} ${p.text}`.trim()),
    entry: {
      id: mascot.id,
      name: mascot.name,
      about: mascot.about || '',
      by: mascot.by || '',
      stamp: createHash('sha256').update(r.file).digest('hex').slice(0, 12),
      picture: {
        w: b.w,
        h: b.h,
        frames: idle.length,
        ms: idle.map(x => Math.round(x.ms)),
        feet: [
          Math.max(0, Math.min(200, Math.round(pack.feet.x - b.x0))),
          Math.max(0, Math.min(200, Math.round(pack.feet.y - b.y0))),
        ],
      },
    },
    file: r.file,
    still: png([
      cut(
        pack.W,
        idle.map(x => x.px),
        b,
      ),
    ]),
    words: words(raw),
    pictures,
  };
}
