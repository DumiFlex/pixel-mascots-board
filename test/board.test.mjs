import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { put, read, take, taken } from '../tools/board.mjs';
import { lookAtClothes } from '../tools/clothes.mjs';
import { BUILT, KINDS, look, png } from '../tools/mascot.mjs';
import { asked, fenced, no, plain, shown } from '../tools/said.mjs';
import { unzip, zip } from '../player/player/open.js';
import { decode } from '../player/tools/starter.mjs';

const starter = () => new Uint8Array(readFileSync(new URL('../player/site/morel.mascot', import.meta.url)));
const text = s => new TextEncoder().encode(s);
/* the example with something in it changed */
const changed = async fn => {
  const l = await unzip(starter()),
    f = l.find(x => x.name === 'mascot.json'),
    raw = JSON.parse(new TextDecoder().decode(f.bytes));
  fn(raw, l);
  f.bytes = text(JSON.stringify(raw));
  return zip(l);
};
const form = (o = {}) =>
  `### The mascot file\n\n${o.file ?? '[pip.zip](https://github.com/user-attachments/files/123/pip.zip)'}\n\n### What is it?\n\n${o.kind ?? 'Robot'}\n\n### Before you send it\n\n- [${o.a ?? 'X'}] mine\n- [${o.b ?? 'x'}] yours`;

test('the form is read', () => {
  assert.deepEqual(asked(form()), {
    what: 'mascots',
    file: 'https://github.com/user-attachments/files/123/pip.zip',
    kind: 'robot',
    agreed: true,
  });
  assert.equal(asked(form().replace('mascot', 'clothes')).what, 'clothes');
  assert.ok(asked(form().replace('mascot', 'clothes')).file);
  assert.equal(asked(form().replaceAll('\n', '\r\n')).kind, 'robot');
  assert.equal(asked(form({ b: ' ' })).agreed, false);
  assert.equal(asked(form({ kind: 'toString' })).kind, 'else');
  for (const file of [
    'http://github.com/user-attachments/files/1/a.zip',
    'https://evil.example/user-attachments/files/1/a.zip',
    'https://github.com/x/y/files/1/a.zip',
    '',
  ])
    assert.equal(asked(form({ file })).file, undefined, file);
  assert.deepEqual(asked(null), { what: 'mascots', file: undefined, kind: 'else', agreed: false });
});
test('the form asks what is read', () => {
  const s = readFileSync(new URL('../.github/ISSUE_TEMPLATE/mascot.yml', import.meta.url), 'utf8');
  for (const x of ['The mascot file', 'What is it?', 'Before you send it', `[${Object.keys(KINDS).join(', ')}]`])
    assert.ok(s.includes(x), x);
  const c = readFileSync(new URL('../.github/ISSUE_TEMPLATE/clothes.yml', import.meta.url), 'utf8');
  for (const x of ['The clothes file', 'Before you send it']) assert.ok(c.includes(x), x);
});

test('no form has a word GitHub takes for true or false', () => {
  /* it reads a bare yes as true, and then shows an empty issue instead of the form */
  for (const f of readdirSync(new URL('../.github/ISSUE_TEMPLATE/', import.meta.url))) {
    const s = readFileSync(new URL(`../.github/ISSUE_TEMPLATE/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(s, /^[ -]*(?!required|blank_issues_enabled)\w+: *(yes|no|on|off|true|false|y|n)\s*$/im, f);
  }
});

test('a mascot is drawn, all of it', async () => {
  const r = await look(starter());
  assert.deepEqual(r.problems, []);
  assert.equal(r.entry.id, 'morel');
  const { w, h, frames, ms } = r.entry.picture,
    p = await decode(r.still);
  assert.deepEqual([p.width, p.height, ms.length], [w * frames, h, frames]);
  assert.deepEqual([...new Set(r.pictures.map(x => x.group))], ['Animations', 'Outfits', 'The drawings in the file']);
  assert.ok(r.words.includes('Wrong side.') && r.words.includes('It smells of rain.'));
  /* what goes up is a mascot itself, and the same again */
  assert.equal((await look(r.file)).entry.stamp, r.entry.stamp);
});
test('what doesn’t belong is left out', async () => {
  const r = await look(await changed((_, l) => l.push({ name: 'evil.html', bytes: text('<script>') })));
  assert.ok(!(await unzip(r.file)).some(f => f.name === 'evil.html'));
});
test('what can’t go up says why', async () => {
  for (const [b, why] of [
    [text('hello'), /./],
    [zip([{ name: 'm.mascot', bytes: starter() }]), /send that by itself/],
    [starter().slice(0, 500), /./],
    [await changed(r => delete r.animations), /./],
    [await changed(r => (r.id = 'gus')), /./],
  ]) {
    const { problems, entry } = await look(b);
    assert.match(problems[0] || '', why);
    assert.equal(entry, undefined);
  }
});

test('nothing in an answer reaches further than its own words', async () => {
  assert.equal(plain('<img src=x> @DumiFlex [a](b)\u202e|`'), 'img src x DumiFlex a b');
  assert.equal(fenced(['a ```` b', 'c\u202ed']), '`````text\na ```` b\nc d\n`````');
  const r = await look(await changed(raw => ((raw.name = 'A|@you <b>'), (raw.sayings = { bored: ['```\n@you hello'] }))));
  if (!r.problems.length) {
    const s = shown(r, 'https://x', false);
    assert.ok(!/@you/.test(s.split('### Everything it says')[0]));
    assert.ok(s.length < 65000);
  }
  assert.ok(no(['@you']).includes('```text\n@you\n```'));
});
test('more words than fit are said to be more', () => {
  const words = Array.from({ length: 900 }, (_, i) => `${i} ${'x'.repeat(100)}`),
    s = shown({ entry: { name: 'A' }, tips: [], words, pictures: [{ group: 'Animations', name: 'a' }] }, 'https://x', true);
  assert.ok(s.length < 65000);
  assert.match(s, /more lines are in \[words\.txt\]/);
});
test('a moving picture has all its frames', () => {
  const f = n => ({ w: 1, h: 1, data: new Uint8ClampedArray([n, 0, 0, 255]), ms: 100 }),
    s = png([f(1), f(2), f(3)]).toString('latin1');
  assert.deepEqual([s.split('fcTL').length, s.split('fdAT').length, s.split('acTL').length], [4, 3, 2]);
});

test('up, better, down', () => {
  const dir = mkdtempSync(join(tmpdir(), 'board-'));
  mkdirSync(join(dir, 'mascots'));
  writeFileSync(join(dir, 'list.json'), '{ "mascots": [] }');
  mkdirSync(join(dir, 'clothes'));
  const one = (id, issue, login) => put(dir, { id, issue, login }, { '.png': text('p'), '.mascot': text('m') });
  one('pip', 1, 'a');
  one('bob', 2, 'b');
  assert.ok(taken(read(dir), 'pip', 'b') && !taken(read(dir), 'pip', 'a'));
  assert.throws(() => one('pip', 3, 'b'), /somebody else/);
  assert.throws(() => one('../x', 3, 'b'), /no id/);
  one('pip', 4, 'a');
  assert.deepEqual(
    read(dir).map(x => [x.id, x.issue]),
    [
      ['pip', 4],
      ['bob', 2],
    ],
  );
  /* the label of the old one is taken off: the better one stays */
  assert.equal(take(dir, 1), undefined);
  assert.equal(take(dir, 4).id, 'pip');
  assert.deepEqual(readdirSync(join(dir, 'mascots')).sort(), ['bob.mascot', 'bob.png']);
  /* clothes hang beside them, and may be called the same */
  const hat = { '.png': text('p'), '.mascot': text('m') };
  assert.throws(() => put(dir, { id: 'bob', issue: 5, login: 'c' }, hat, 'clothes'), /-piece/);
  put(dir, { id: 'bob', issue: 5, login: 'c' }, { ...hat, '-piece.png': text('q') }, 'clothes');
  assert.equal(read(dir).length, 1);
  assert.equal(readdirSync(join(dir, 'clothes')).length, 3);
  assert.equal(take(dir, 5).login, 'c');
  assert.deepEqual([read(dir).length, read(dir, 'clothes').length, readdirSync(join(dir, 'clothes')).length], [1, 0, 0]);
});

/* a red hat, drawn for two of them */
const hat = (more = {}) => {
  const fit = { rows: ['..rr..', '.ryyr.', 'rrrrrr'], pin: [2, 2] },
    c = {
      format: 1,
      id: 'red-hat',
      name: 'Red hat',
      head: { colours: { r: '#e2495b', y: '#ffd45e' }, fits: { gus: fit, brick: fit } },
    };
  return zip([{ name: 'clothes.json', bytes: text(JSON.stringify({ ...c, ...more })) }]);
};
test('clothes are drawn on everybody they are for', async () => {
  const r = await lookAtClothes(hat(), 'mira');
  assert.deepEqual(r.problems, []);
  assert.deepEqual([r.entry.id, r.entry.by, r.entry.parts, r.entry.for], ['red-hat', 'mira', ['head'], undefined]);
  assert.equal(r.pictures.filter(p => p.group === 'On everybody it is for').length, BUILT.length - 1);
  const { w, h, frames, ms } = r.entry.picture,
    p = await decode(r.still),
    q = await decode(r.piece);
  assert.deepEqual([p.width, p.height, ms.length], [w * frames, h, frames]);
  assert.deepEqual([q.width, q.height], [r.entry.piece.w, r.entry.piece.h]);
  /* the name of whoever sent it is in what goes up, and that is the same again */
  const again = await lookAtClothes(r.file, 'somebody');
  assert.deepEqual([again.entry.by, again.entry.stamp, again.entry.on], ['mira', r.entry.stamp, r.entry.on]);
  assert.ok(shown(r, 'https://x', false).length < 65000);
});
test('clothes for some, and a colour alone', async () => {
  const some = await lookAtClothes(hat({ for: ['gus', 'bruno'] }));
  assert.equal(some.pictures.filter(p => p.group === 'On everybody it is for').length, 2);
  assert.ok(['gus', 'bruno'].includes(some.entry.on));
  const paint = await lookAtClothes(hat({ id: 'mint', head: undefined, tones: ['#1c5a4a', '#2f9a7a', '#8fe0c0'] }));
  assert.deepEqual(paint.entry.parts, ['colour']);
  assert.notEqual(paint.entry.on, 'cobble');
});
test('clothes that can’t go up say why', async () => {
  for (const [b, why] of [
    [text('hello'), /no zip/],
    [starter(), /no clothes\.json/],
    [hat({ head: { colours: {}, fits: {} } }), /./],
    [hat({ for: ['somebody'] }), /for nobody/],
    [hat({ format: 2 }), /only knows 1/],
  ]) {
    const { problems, entry } = await lookAtClothes(b);
    assert.match(problems[0] || '', why);
    assert.equal(entry, undefined);
  }
  assert.match((await look(hat())).problems[0], /other form/);
});

test('what is on the board can be read by the website', async () => {
  const root = new URL('..', import.meta.url),
    l = JSON.parse(readFileSync(new URL('list.json', root), 'utf8')).mascots;
  assert.deepEqual(readdirSync(new URL('mascots/', root)).sort(), l.flatMap(x => [`${x.id}.mascot`, `${x.id}.png`]).sort());
  for (const x of l) {
    const r = await look(new Uint8Array(readFileSync(new URL(`mascots/${x.id}.mascot`, root))));
    assert.deepEqual(r.problems, []);
    assert.deepEqual([r.entry.id, r.entry.stamp], [x.id, x.stamp]);
    assert.ok(Object.values(KINDS).includes(x.kind));
  }
  const c = read(root.pathname, 'clothes');
  assert.deepEqual(
    readdirSync(new URL('clothes/', root))
      .filter(f => f !== '.gitkeep')
      .sort(),
    c.flatMap(x => [`${x.id}-piece.png`, `${x.id}.mascot`, `${x.id}.png`]).sort(),
  );
  for (const x of c) {
    const r = await lookAtClothes(new Uint8Array(readFileSync(new URL(`clothes/${x.id}.mascot`, root))));
    assert.deepEqual([r.problems, r.entry.id, r.entry.stamp], [[], x.id, x.stamp]);
  }
});
