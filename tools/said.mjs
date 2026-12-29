/* What the form says, and what is answered. Everything from outside goes through plain() or fenced() before it is in a comment. */
import { KINDS } from './mascot.mjs';

export const LABEL = 'on the board';
const FILE = /https:\/\/github\.com\/user-attachments\/files\/\d+\/[\w.%+-]+/;

/* GitHub writes a form as "### Question" with the answer below it */
export function asked(body) {
  const l = Object.fromEntries(
    String(body || '')
      .replace(/\r/g, '')
      .split(/^### /m)
      .slice(1)
      .map(s => {
        const [head, ...rest] = s.split('\n');
        return [head.trim(), rest.join('\n').trim()];
      }),
  );
  const boxes = (l['Before you send it'] || '').split('\n').filter(x => /^- \[/.test(x));
  const what = 'The clothes file' in l ? 'clothes' : 'mascots';
  return {
    what,
    file: (l['The mascot file'] || l['The clothes file'] || '').match(FILE)?.[0],
    kind: Object.hasOwn(KINDS, l['What is it?'] || '') ? KINDS[l['What is it?']] : 'else',
    agreed: boxes.length >= 2 && boxes.every(x => /^- \[x\]/i.test(x)),
  };
}

/* letters and signs that can't be seen, or turn a line round */
const seen = s =>
  String(s)
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\u2028\u2029]/gu, ' ');
export const plain = s =>
  seen(s)
    .replace(/[^\p{L}\p{M}\p{N} .,’'!?-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
export function fenced(lines) {
  const s = lines.map(seen).join('\n'),
    f = '`'.repeat(Math.max(3, ...(s.match(/`+/g) || []).map(x => x.length + 1)));
  return `${f}text\n${s}\n${f}`;
}

const AGAIN =
  'You can change the file: press the three dots at the top, then Edit, and put the new one in. It is looked at again by itself.';
export const no = problems => `This one can’t go on the board yet:\n\n${fenced(problems)}\n\n${AGAIN}`;
export const NO_FILE = {
  mascots: `There is no mascot in this. Drop the zip that the workshop saved into the form. ${AGAIN}`,
  clothes: `There are no clothes in this. Drop the zip that the page saved into the form. ${AGAIN}`,
};
export const NOT_AGREED = `Both boxes at the end of the form have to be ticked. ${AGAIN}`;

/* pictures: [{ group, name }], in the order of their files 1.png, 2.png and so on, all under `at` */
export function shown({ entry, tips, words, pictures }, at, again) {
  const groups = new Map();
  pictures.forEach((p, i) =>
    groups.set(p.group, [
      ...(groups.get(p.group) || []),
      `<img src="${at}/${i + 1}.png" alt=""><br>${plain(p.name) || 'no name'}`,
    ]),
  );
  const table = l => {
      const n = Math.min(4, l.length),
        rows = [];
      for (let i = 0; i < l.length; i += n) rows.push(`| ${Array.from({ length: n }, (_, k) => l[i + k] || ' ').join(' | ')} |`);
      return [rows[0], `|${' :-: |'.repeat(n)}`, ...rows.slice(1)].join('\n');
    },
    fold = (name, inner) => `<details><summary>${name}</summary>\n\n${inner}\n\n</details>`,
    l = [
      `**${plain(entry.name)}** ${again ? 'is here again, with what changed' : 'has arrived'}. It is on the board once it has been looked at.`,
      ...[...groups].map(([name, x], i) => (i < 2 ? `### ${name}\n\n${table(x)}` : fold(name, table(x)))),
    ];
  /* a comment has room for 65 thousand signs. What doesn't fit is said, so nobody thinks that was all */
  let room = 40000;
  const some = words.filter(w => (room -= w.length + 1) > 0);
  l.push(`### Everything it says\n\n${fenced(some)}`);
  if (some.length < words.length) l.push(`**${words.length - some.length} more lines are in [words.txt](${at}/words.txt).**`);
  if (tips.length) l.push(fold('Tips for the one who made it', fenced(tips)));
  l.push(
    `For the owner of the board: the label **${LABEL}** puts it up, exactly as it is shown here. Taking the label off takes it down.`,
  );
  return l.join('\n\n');
}
