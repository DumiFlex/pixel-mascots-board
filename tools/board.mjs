/* The board: list.json with all of them, and the pictures and the file of each, in mascots/ and clothes/. The website reads
   just that. */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ID = /^[a-z][a-z0-9-]{0,30}$/;
/* the lists, and how the files of each end. They are folders as well */
export const LISTS = { mascots: ['.png', '.mascot'], clothes: ['.png', '-piece.png', '.mascot'] };
const all = dir => JSON.parse(readFileSync(join(dir, 'list.json'), 'utf8'));
export const read = (dir, list = 'mascots') => all(dir)[list] || [];
const write = (dir, list, l) => writeFileSync(join(dir, 'list.json'), `${JSON.stringify({ ...all(dir), [list]: l }, null, 1)}\n`);
const at = (dir, list, id, end) => join(dir, list, `${id}${end}`);

/* whose name it is: somebody can send a better one of their own, and nobody one with another's name */
export const taken = (l, id, login) => l.some(x => x.id === id && x.login !== login);

/* newest first. One with the same name goes, so a better one takes its place. files: { '.png': bytes, … } */
export function put(dir, x, files, list = 'mascots') {
  const l = read(dir, list);
  if (!ID.test(x.id)) throw new Error(`${x.id} is no id`);
  if (taken(l, x.id, x.login)) throw new Error(`${x.id} is somebody else's`);
  for (const end of LISTS[list]) if (!files[end]) throw new Error(`${x.id} has no ${end}`);
  for (const end of LISTS[list]) writeFileSync(at(dir, list, x.id, end), files[end]);
  write(dir, list, [x, ...l.filter(o => o.id !== x.id)]);
}
/* what came with this issue. Gives it, or nothing when it isn't there (any more) */
export function take(dir, issue) {
  for (const list of Object.keys(LISTS)) {
    const l = read(dir, list),
      x = l.find(o => o.issue === issue);
    if (!x || !ID.test(x.id)) continue;
    for (const end of LISTS[list]) if (existsSync(at(dir, list, x.id, end))) rmSync(at(dir, list, x.id, end));
    write(
      dir,
      list,
      l.filter(o => o !== x),
    );
    return x;
  }
}
