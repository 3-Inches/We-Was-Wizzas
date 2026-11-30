// Batch F, item 4: every string shown as the book's is the book's. A Virtue's or Flaw's text (the
// book-text place of `VFText`) is found in its own book; a `restrictionText`, a `need.quote` and a
// quotation in the toolkit's code are found in a Fifth Edition book; a comment that quotes a book at a
// line is found in that book. Spacing, quotation marks, dashes and markdown are normalized, and a cut
// inside a quotation shows "…". A quotation that ends a sentence where the book goes on is a cut too:
// the period is kept, so it is not found. The test cannot see a cut that changes the meaning; the
// review and the tests of behavior must.
// Batch G, item 7: a quotation is looked for in the book its pointer names (a Virtue's own book; the book a
// quotation in the code names after it, in parentheses or a `ref`), and the parts of a cut within a few
// hundred characters of each other, in one section. A quotation in the code that names no book is on a
// list, UNPOINTED, and is looked for in every book.

import { describe, expect, it } from 'vitest';
import { buildGameData } from '.';
import { BOOK_BY_ID } from './constants';

const bookFiles = import.meta.glob<string>(['../../../reviewed/*.md', '../../../wip/*.md'], { query: '?raw', import: 'default', eager: true });
const sourceFiles = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../data/generated/**', '!../**/zz_*'], { query: '?raw', import: 'default', eager: true });

/** Words, numbers and stops only: markdown, escapes, the kind of quotation mark and dash, and spacing do not count. */
export const norm = (s: string) =>
  s
    .replace(/([a-z])-\n+\s*([a-z])/g, '$1$2') // a word the book breaks across lines ("con-" / "stant", BS&S line 5104)
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/\\([*_[\]()#.!-])/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/[’‘“”"]/g, "'")
    .replace(/[—–−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Fifth Edition books only: the Third and Fourth Editions' are for their setting. */
const books = new Map(
  Object.entries(bookFiles)
    .filter(([p]) => !/Ars Magica [34]e /.test(p))
    .map(([p, t]) => [p.split('/').pop()!, norm(t)]),
);
const all = [...books.values()];

/** How far apart, in characters, two parts of a quotation cut with "…" may be: the same section. */
export const CUT_GAP = 400;

/** Is `quote` in one of the books, its parts in order, each within CUT_GAP of the last, where it is cut with "…"? */
export function found(quote: string, hay: string[]): boolean {
  const parts = norm(quote).split(/\s*(?:…|\.\.\.)\s*/).filter((x) => x.length > 0);
  if (!parts.length) return true;
  const from = (h: string, start: number): boolean => {
    let at = start + parts[0].length;
    for (const p of parts.slice(1)) {
      // only as far as CUT_GAP: a cut whose first part is short ("(") is tried at each place it is found
      const i = h.slice(at, at + CUT_GAP + p.length).indexOf(p);
      if (i < 0) return false;
      at += i + p.length;
    }
    return true;
  };
  return hay.some((h) => {
    for (let i = h.indexOf(parts[0]); i >= 0; i = h.indexOf(parts[0], i + 1)) if (from(h, i)) return true;
    return false;
  });
}

const data = buildGameData();

/** The toolkit's own words in curly quotes, which are no quotation of a book ("a label in curly quotes is not a quotation", CLAUDE.md). */
const NOT_QUOTED: [file: string, text: string, why: string][] = [
  ['roleplay.ts', 'the Tuesday after Michaelmas', 'an example of how a date is said'],
  ['roleplay.ts', 'do not trust this person', 'what the Gift says to those who meet a magus, in the toolkit’s words'],
  ['roleplay.ts', 'Primer for New Players', 'the title of a web page'],
  ['RecoveryCard.tsx', 'gives their season to it', 'the toolkit’s own checkbox'],
  ['divine.ts', 'work wonders through prayer', 'the guided build’s own question'],
  ['BookReader.tsx', 'node scripts/copy-books.mjs', 'a command to run'],
];

/** The string literals of a source, with the line each starts on; comments are skipped. In a template, what
 * is inside `${…}` is code, not the string's text, so it is left out. */
export function literals(src: string): { q: string; body: string; line: number }[] {
  const out: { q: string; body: string; line: number }[] = [];
  let i = 0;
  let line = 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\n') {
      line++;
      i++;
    } else if (ch === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
    } else if (ch === '/' && src[i + 1] === '*') {
      const e = src.indexOf('*/', i + 2);
      line += (src.slice(i, e).match(/\n/g) ?? []).length;
      i = e + 2;
    } else if (ch === "'" || ch === '"' || ch === '`') {
      const start = line;
      let j = i + 1;
      let body = '';
      while (j < src.length && src[j] !== ch) {
        if (src[j] === '\\') {
          body += src.slice(j, j + 2);
          j += 2;
          continue;
        }
        if (ch === '`' && src[j] === '$' && src[j + 1] === '{') {
          let depth = 0;
          for (; j < src.length; j++) {
            if (src[j] === '{') depth++;
            else if (src[j] === '}' && --depth === 0) break;
            else if (src[j] === '\n') line++;
          }
          body += '…';
          j++;
          continue;
        }
        if (src[j] === '\n') {
          if (ch !== '`') break;
          line++;
        }
        body += src[j];
        j++;
      }
      out.push({ q: ch, body, line: start });
      i = j + 1;
    } else i++;
  }
  return out;
}

/** Each quotation of 20 or more characters in the code, not in a comment: in curly quotes, or in straight
 * quotes inside a string ('…"…"…', `…"…"…`, "…\\"…\\"…"), as a message to the player quotes a book. */
function codeQuotations(): { where: string; text: string; book?: string }[] {
  const out: { where: string; text: string; book?: string }[] = [];
  for (const [path, src] of Object.entries(sourceFiles)) {
    if (/\.test\.tsx?$/.test(path)) continue;
    const lines = src.split('\n');
    const at = (line: number, text: string) => ({ where: `${path}:${line}`, text, book: pointer(lines.slice(line - 1, line + 2).join('\n'), text) });
    lines.forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      // a value put in curly quotes (“${def.restrictionText}”) is no quotation of its own
      for (const m of line.matchAll(/“([^”]{20,})”/g)) if (!/^\$\{[^}]*\}$/.test(m[1])) out.push(at(i + 1, m[1].replace(/\$\{[^}]*\}/g, '…')));
    });
    for (const l of literals(src)) {
      // each pair in turn, then the long ones: a short quotation ("the Black") is not the text between two
      for (const m of l.body.matchAll(l.q === '"' ? /\\"([^"\\]*)\\"/g : /"([^"\n]*)"/g)) if (m[1].length >= 20) out.push(at(l.line, m[1]));
    }
  }
  return out;
}

/** The book a quotation in the code names just after it: "(DE, Gorgiastic)", "(RoP: Faerie line 5838)", or
 * the `ref: 'Hedge Magic, Gruagachan'` of the message it is in. */
function pointer(text: string, quote: string): string | undefined {
  const i = text.indexOf(quote.slice(-15));
  if (i < 0) return undefined;
  const tail = text.slice(i + Math.min(15, quote.length), i + 220);
  const m = tail.match(/^[^(\n]{0,6}\(([^()]*?)\)/) ?? tail.match(/\bref: '([^']+)'/);
  return m ? bookFile(m[1].replace(/,? lines? \d+$/, '')) : undefined;
}

/** The quotations in the code that name no book, by file and first words: each is looked for in every book.
 * Give a new quotation its book, in parentheses or a `ref`, rather than adding it here. */
const UNPOINTED: [file: string, start: string][] = [
  ['gruagachSpells.ts', 'If you raise your hand again at me, you '],
  ['hedgeVitkir.ts', 'I, [name], [effect].'],
  ['hedgeVitkir.ts', '[Name] [effect] [target].'],
  ['rhineExtras.ts', 'amongst other effects'],
  ['rhineLore.ts', 'What do you have in your apron?'],
  ['rhineLore.ts', 'Kingdom of the Slavs,'],
  ['rhineLore.ts', 'Between the Devil and the Deep Blue Sea'],
  ['rhineLore.ts', 'Guardians of the Forest'],
  ['roleplay.ts', 'Interfering with mundanes'],
  ['vitkirRunes.ts', 'source of discord among kinsmen'],
  ['vitkirRunes.ts', 'the whitest of grain, whirled from the v'],
  ['vitkirRunes.ts', 'burns where princes sit within.'],
  ['statBlock.ts', '(…, with Mythic Blood)'],
  ['statBlock.ts', '(gained from Twilight)'],
  ['statBlock.ts', 'Compassionate (Major)'],
  ['validate.ts', 'Design this being as a magic character w'],
  ['validate.ts', 'all powers with effects of Level 50 or m'],
  ['validate.ts', 'in each subsequent instance as a Minor F'],
  ['covenantBoons.ts', 'dim-witted, unskilled, or accident-prone'],
  ['ApprenticeCard.tsx', 'Teach the apprentice'],
  ['BoonMechanics.tsx', 'bonuses for the calculations given in th'],
  ['TribunalLore.tsx', 'By Oak, Ash, and Thorn'],
  ['AscentCard.tsx', 'You may subtract your score in Meditatio'],
];
const unpointed = (q: { where: string; text: string }) => UNPOINTED.some(([f, t]) => q.where.includes(`/${f}:`) && q.text.startsWith(t));

/** A book named in a comment ("DE", "HoH: MC", "RoP: Faerie", "RoP: The Divine", "Hedge Magic"), as a file. */
function bookFile(name: string): string | undefined {
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9&]/g, '');
  const first = name.split(',')[0].trim();
  if (!key(first)) return undefined;
  // "RoP: Magic" is Realms of Power: Magic, and "HoH: True Lineages" Houses of Hermes: True Lineages
  const names = [first, first.replace(/^RoP:\s*/i, 'Realms of Power: ').replace(/^HoH:\s*/i, 'Houses of Hermes: ')].map(key);
  const b = Object.values(BOOK_BY_ID).find((x) => names.some((n) => key(x.abbr) === n || key(x.id) === n || key(x.title) === n || key(x.title).startsWith(n)));
  return b?.file;
}

describe('the book’s words, checked', () => {
  it('finds the Fifth Edition books, and no earlier one', () => {
    expect(books.size).toBeGreaterThan(40);
    expect([...books.keys()].some((f) => /Ars Magica [34]e /.test(f))).toBe(false);
  });

  it('each Virtue’s and Flaw’s text is in its own book', () => {
    const misses = data.virtuesFlaws.flatMap((v) => {
      if (v.textIsSummary) return [];
      const own = [v.source, ...(v.alsoIn ?? [])].map((s) => books.get(BOOK_BY_ID[s.book]?.file ?? '')).filter((x): x is string => !!x);
      if (!own.length) return [`${v.id}: no Fifth Edition book (${v.source.book})`];
      return found(v.text, own) ? [] : [`${v.id} [${v.source.book} line ${v.source.line}]: ${v.text.slice(0, 80)}`];
    });
    expect(misses).toEqual([]);
  });

  it('a summary in the toolkit’s words is marked as one, and is the only one (Ceremony)', () => {
    expect(data.virtuesFlaws.filter((v) => v.textIsSummary).map((v) => v.id)).toEqual(['ceremony']);
  });

  it('each laboratory Virtue’s, Flaw’s and Feature’s text is in its own book (Hermetic Projects’ among them: Batch J)', () => {
    const missing = [...data.labVirtuesFlaws, ...data.labFeatures].flatMap((v) => {
      const own = [v.source, ...(('alsoIn' in v && v.alsoIn) || [])].map((x) => books.get(BOOK_BY_ID[x.book]?.file ?? '')).filter((x): x is string => !!x);
      return own.length && found(v.text, own) ? [] : [`${v.id} [${v.source.book} line ${v.source.line}]: ${v.text.slice(0, 80)}`];
    });
    expect(missing).toEqual([]);
    expect(data.labVirtuesFlaws.filter((v) => v.source.book === 'HP').length + data.labFeatures.filter((v) => v.source.book === 'HP').length).toBeGreaterThanOrEqual(7);
  });
  it('each restrictionText and need.quote is in the Virtue’s own book', () => {
    const misses = data.virtuesFlaws.flatMap((v) => {
      const own = [v.source, ...(v.alsoIn ?? [])].map((s) => books.get(BOOK_BY_ID[s.book]?.file ?? '')).filter((x): x is string => !!x);
      return [
        ...(v.restrictionText && !found(v.restrictionText, own) ? [`${v.id} restrictionText [${v.source.book}]: ${v.restrictionText.slice(0, 80)}`] : []),
        ...(v.needs ?? []).filter((n) => n.quote && !found(n.quote, own)).map((n) => `${v.id} need.quote [${v.source.book}]: ${n.quote!.slice(0, 80)}`),
      ];
    });
    expect(misses).toEqual([]);
  });

  it('each quotation in the code is a book’s, but for the toolkit’s own words on a short list', () => {
    const qs = codeQuotations();
    expect(qs.length).toBeGreaterThan(5);
    const own = (q: { where: string; text: string }) => NOT_QUOTED.some(([f, t]) => q.where.includes(`/${f}:`) && q.text === t);
    // in the book it names; with none named, on UNPOINTED and in any book
    const misses = qs.filter((q) => !own(q) && !(q.book ? found(q.text, [books.get(q.book) ?? '']) : unpointed(q) && found(q.text, all)));
    expect(misses.map((q) => `${q.where}${q.book ? ` [${q.book}]` : ' [names no book: give it one, or put it on UNPOINTED]'}: ${q.text.slice(0, 80)}`)).toEqual([]);
    expect(qs.filter((q) => q.book).length, 'quotations that name their book').toBeGreaterThan(3);
    // the list holds only quotations still in the code, that name no book
    for (const [f, t] of UNPOINTED) expect(qs.some((q) => q.where.includes(`/${f}:`) && q.text.startsWith(t) && !q.book), `${f}: “${t}…” is in the code and names no book`).toBe(true);
    // the list holds only what is still in the code, and nothing a book says
    for (const [f, t] of NOT_QUOTED) {
      expect(qs.some((q) => q.where.includes(`/${f}:`) && q.text === t), `${f}: “${t}” is still there`).toBe(true);
      expect(found(t, all), `“${t}” is a book’s after all`).toBe(false);
    }
  });

  it('a comment that quotes a book at a line quotes it word for word', () => {
    let checked = 0;
    const misses: string[] = [];
    for (const [path, src] of Object.entries(sourceFiles)) {
      for (const m of src.matchAll(/["“]([^"”\n]{15,})["”],? \(([^()\n]*?),? lines? (\d+)/g)) {
        const file = bookFile(m[2]);
        const book = file ? books.get(file) : undefined;
        if (!book) continue;
        checked++;
        if (!found(m[1], [book])) misses.push(`${path} [${m[2]} line ${m[3]}]: ${m[1].slice(0, 80)}`);
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(misses).toEqual([]);
  });

  it('reads a straight quotation inside a string, and not a string inside a template’s ${…}', () => {
    const q = (src: string) => literals(src).flatMap((l) => [...l.body.matchAll(l.q === '"' ? /\\"([^"\\]*)\\"/g : /"([^"\n]*)"/g)].map((m) => m[1]));
    // validate.ts as it was: the Magical Friend quotation ended where the book goes on
    expect(q("message: `Flaw: \"Design this being as a magic character with the Magical Friend Social Status Flaw.\"`")).toEqual(['Design this being as a magic character with the Magical Friend Social Status Flaw.']);
    expect(found('Design this being as a magic character with the Magical Friend Social Status Flaw.', all)).toBe(false);
    expect(found('Design this being as a magic character with the Magical Friend Social Status Flaw…', all)).toBe(true);
    expect(q("x = `${a ? \"the familiar's mind is overcome along with yours.\" : 'b'}`")).toEqual([]);
    expect(q("'His cognomen (\"the Black\") might equally well refer to \"x\"'")).toEqual(['the Black', 'x']);
    expect(q('note: "A Redcap\'s fee alone is 30 pennies; their stay costs more"')).toEqual([]);
    expect(q('// "a comment that quotes the book at length"')).toEqual([]);
  });

  it('finds a cut with no “…”, a word changed, and a sentence ended where the book goes on', () => {
    const divine = [books.get(BOOK_BY_ID.RoP_D.file)!];
    const line = 'You may subtract your score in Meditation from your roll to avoid Divine Ascent, and this does not increase the number of additional Warping points you receive from the experience.';
    expect(found(line, divine)).toBe(true);
    // AscentCard as it was: the sentence stops before "from the experience"
    expect(found(line.replace(' from the experience.', '.'), divine)).toBe(false);
    expect(found(line.replace('Meditation from your roll', 'Meditation from the roll'), divine)).toBe(false);
    expect(found(line.replace('to avoid Divine Ascent, and', 'to avoid…and'), divine)).toBe(true);
    expect(found(line.replace('your roll to avoid Divine Ascent, ', ''), divine)).toBe(false);
    // a pronoun changed is a word changed: the folk witch's "she"
    const hm = [books.get(BOOK_BY_ID.HMRE.file)!];
    expect(found('The folk witch can heal characters and has a score of 1 in the Supernatural Ability Healing (see later).', hm)).toBe(true);
    expect(found('The folk witch can heal characters and they have a score of 1 in the Supernatural Ability Healing (see later).', hm)).toBe(false);
    // a word the book breaks across lines
    expect(found('Use of this Virtue counts as a constant mystical effect with respect to Warping.', [books.get(BOOK_BY_ID.BSS.file)!])).toBe(true);
  });

  it('keeps a cut’s parts in one section, and looks in the book the pointer names', () => {
    const divine = [books.get(BOOK_BY_ID.RoP_D.file)!];
    const de = [books.get(BOOK_BY_ID.DE.file)!];
    const start = 'You may subtract your score in Meditation from your roll to avoid Divine Ascent';
    // two parts, each in the book, chapters apart: found by the search before Batch G, not now
    const far = `${start} … You always roll a stress die when using magic, even if completely relaxed.`;
    expect(found(far, [divine[0] + de[0]])).toBe(false);
    expect(found(`${start} … this does not increase the number of additional Warping points`, divine)).toBe(true);
    // the Divine's words are not the core book's
    expect(found(start, de)).toBe(false);
    // the book named after a quotation, in parentheses or a ref
    expect(bookFile('RoP: Faerie')).toBe(BOOK_BY_ID.RoP_F.file);
    expect(bookFile('RoP: The Divine')).toBe(BOOK_BY_ID.RoP_D.file);
    expect(bookFile('HoH: True Lineages')).toBe(BOOK_BY_ID.HoH_TL.file);
    expect(pointer('x: "you must always roll at least one botch die" (DE, Unpredictable Magic)', 'you must always roll at least one botch die')).toBe(BOOK_BY_ID.DE.file);
    expect(pointer("message: `“Un-Gifted Gruagachan should never”`, { ref: 'Hedge Magic, Gruagachan' }", 'Un-Gifted Gruagachan should never')).toBe(BOOK_BY_ID.HMRE.file);
    expect(pointer('“the Tuesday after Michaelmas”, as people say', 'the Tuesday after Michaelmas')).toBeUndefined();
  });
});
