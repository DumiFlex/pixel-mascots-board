/* The board: list.json with all of them, and a picture and the file of each in mascots/. The website reads just that. */
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ID = /^[a-z][a-z0-9-]{0,30}$/;
export const read = dir => JSON.parse(readFileSync(join(dir, 'list.json'), 'utf8')).mascots;
const write = (dir, l) => writeFileSync(join(dir, 'list.json'), `${JSON.stringify({ mascots: l }, null, 1)}\n`);
const files = (dir, id) => ['png', 'mascot'].map(x => join(dir, 'mascots', `${id}.${x}`));

/* whose name it is: somebody can send a better one of their own, and nobody one with another's name */
export const taken = (l, id, login) => l.some(x => x.id === id && x.login !== login);

/* newest first. One with the same name goes, so a better one takes its place */
export function put(dir, x, still, file) {
  const l = read(dir);
  if (!ID.test(x.id)) throw new Error(`${x.id} is no id`);
  if (taken(l, x.id, x.login)) throw new Error(`${x.id} is somebody else's`);
  const [picture, mascot] = files(dir, x.id);
  writeFileSync(picture, still);
  writeFileSync(mascot, file);
  write(dir, [x, ...l.filter(o => o.id !== x.id)]);
}
/* the one that came with this issue. Gives it, or nothing when it isn't there (any more) */
export function take(dir, issue) {
  const l = read(dir),
    x = l.find(o => o.issue === issue);
  if (!x || !ID.test(x.id)) return;
  for (const f of files(dir, x.id)) rmSync(f, { force: true });
  write(
    dir,
    l.filter(o => o !== x),
  );
  return x;
}
