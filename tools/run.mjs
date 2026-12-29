/* What the workflows do.
     look OUT     reads the mascot of the issue and puts what it found into OUT. Has no rights, and needs none
     show OUT     keeps that on a branch of its own, waiting-<issue>, and answers with the pictures
     board        the label came or went, or the issue was closed: up, down, or tidied away */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LISTS, put, read, take, taken } from './board.mjs';
import { lookAtClothes } from './clothes.mjs';
import { look } from './mascot.mjs';
import { LABEL, NOT_AGREED, NO_FILE, asked, no, plain, shown } from './said.mjs';

const [job, out] = process.argv.slice(2),
  event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')),
  repo = process.env.GITHUB_REPOSITORY,
  issue = event.issue,
  n = issue.number,
  WAITING = `waiting-${n}`,
  /* somebody who sends another file just before the label mustn't get that one up unseen */
  FRESH = 90000;
const git = (dir, ...a) =>
  execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const api = async (method, path, body) => {
  const r = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
    method,
    headers: { authorization: `Bearer ${process.env.GH_TOKEN}`, accept: 'application/vnd.github+json' },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!r.ok && r.status !== 404) throw new Error(`${method} ${path}: ${r.status} ${await r.text()}`);
  return r.ok && r.status !== 204 ? r.json() : null;
};
const say = body => api('POST', `issues/${n}/comments`, { body });

async function download(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`the file could not be fetched (${r.status})`);
  const l = [];
  let size = 0;
  for await (const b of r.body) {
    if ((size += b.length) > 9e6) return null;
    l.push(b);
  }
  return new Uint8Array(Buffer.concat(l));
}

async function lookAt() {
  mkdirSync(out, { recursive: true });
  const done = x => writeFileSync(join(out, 'result.json'), JSON.stringify(x));
  const { what, file, kind, agreed } = asked(issue.body);
  if (!file) return done({ answer: NO_FILE[what] });
  if (!agreed) return done({ answer: NOT_AGREED });
  const bytes = await download(file);
  if (!bytes) return done({ answer: no(['The file is larger than 8 MB.']) });
  const {
    problems,
    entry,
    file: tidy,
    still,
    piece,
    words,
    tips,
    pictures,
  } = what === 'clothes' ? await lookAtClothes(bytes, issue.user.login) : await look(bytes);
  if (problems.length) return done({ answer: no(problems) });
  if (taken(read('.', what), entry.id, issue.user.login))
    return done({
      answer: no([`There is a ${entry.name} on the board already. Give yours another name, or another id in the text inside.`]),
    });
  const files = { '.mascot': tidy, '.png': still, '-piece.png': piece };
  for (const end of LISTS[what]) writeFileSync(join(out, `up${end}`), files[end]);
  writeFileSync(join(out, 'words.txt'), words.join('\n'));
  pictures.forEach((p, i) => writeFileSync(join(out, `${i + 1}.png`), p.png));
  done({
    what,
    entry: { ...entry, by: entry.by || issue.user.login, ...(what === 'mascots' && { kind }), issue: n, login: issue.user.login },
    words,
    tips,
    pictures: pictures.map(({ group, name }) => ({ group, name })),
  });
}

async function show() {
  const x = JSON.parse(readFileSync(join(out, 'result.json'), 'utf8'));
  if ((await api('GET', `issues/${n}`)).state !== 'open') return;
  if (x.answer) return say(x.answer);
  const again = !!(await api('GET', `branches/${WAITING}`));
  writeFileSync(join(out, 'at.txt'), String(Date.now()));
  /* one commit with nothing before it, so what was taken out isn't kept */
  git(out, 'init', '-q', '-b', WAITING);
  git(out, 'add', '-A');
  commit(out, `${x.entry.id}, waiting to be looked at`);
  push(out, '--force', WAITING);
  const sha = git(out, 'rev-parse', 'HEAD');
  await say(shown(x, `https://raw.githubusercontent.com/${repo}/${sha}`, again));
}
const commit = (dir, text) =>
  git(
    dir,
    '-c',
    'user.name=github-actions[bot]',
    '-c',
    'user.email=41898282+github-actions[bot]@users.noreply.github.com',
    'commit',
    '-q',
    '-m',
    text,
  );
/* the token goes in by the environment, so it is in no address and no log */
const push = (dir, ...a) => {
  const key = Buffer.from(`x-access-token:${process.env.GH_TOKEN}`).toString('base64');
  execFileSync('git', ['-C', dir, 'push', '-q', `https://github.com/${repo}.git`, ...a], {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: {
      ...process.env,
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
      GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${key}`,
    },
  });
};
/* nothing is waiting any more: neither the branch nor the label */
const tidy = async () => {
  await api('DELETE', `issues/${n}/labels/waiting`);
  if (await api('GET', `branches/${WAITING}`)) push('.', '--delete', WAITING);
};
const changed = text => {
  git('.', 'add', 'list.json', ...Object.keys(LISTS));
  commit('.', text);
  push('.', 'HEAD:main');
  appendFileSync(process.env.GITHUB_OUTPUT, 'changed=true\n');
};

async function board() {
  const owner = event.sender.login === event.repository.owner.login;
  if (event.action === 'closed') return tidy();
  if (event.label?.name !== LABEL) return;
  if (event.action === 'unlabeled') {
    const x = owner && take('.', n);
    if (!x) return;
    changed(`take ${x.id} down`);
    return say(`${plain(x.name)} is off the board.`);
  }
  const back = async text => {
    await api('DELETE', `issues/${n}/labels/${encodeURIComponent(LABEL)}`);
    if (text) await say(text);
  };
  if (!owner) return back();
  if (!(await api('GET', `branches/${WAITING}`)))
    return back('There is nothing to put up here. What is sent in is looked at first, and its pictures are in an answer.');
  const dir = mkdtempSync(join(tmpdir(), 'waiting-'));
  git('.', 'fetch', '-q', '--depth=1', `https://github.com/${repo}.git`, WAITING);
  git('.', 'worktree', 'add', '-q', '--detach', dir, 'FETCH_HEAD');
  const get = f => readFileSync(join(dir, f));
  if (Date.parse(issue.updated_at) - Number(get('at.txt')) < FRESH)
    return back('A new file came in just now. Look at the newest pictures, and then set the label again.');
  const { what = 'mascots', entry } = JSON.parse(get('result.json'));
  if (taken(read('.', what), entry.id, entry.login))
    return back(`Somebody else’s ${plain(entry.name)} went up in the meantime. This one needs another name.`);
  put('.', entry, Object.fromEntries(LISTS[what].map(end => [end, get(`up${end}`)])), what);
  changed(`put ${entry.id} up`);
  await say(
    `${plain(entry.name)} is on the board. Give it two or three minutes: https://mascots.dumiflex.dev/board.html#${what === 'clothes' ? 'clothes/' : ''}${entry.id}\n\nThank you for sending it in! To change it later, send it in again under the same name.`,
  );
  await api('PATCH', `issues/${n}`, { state: 'closed', state_reason: 'completed' });
  await tidy();
}

if (!existsSync('list.json')) throw new Error('run this where list.json is');
await { look: lookAt, show, board }[job]();
