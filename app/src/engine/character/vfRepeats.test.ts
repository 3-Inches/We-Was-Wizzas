import { describe, expect, it } from 'vitest';
import { buildGameData } from '../../data';
import { MECHANICS } from '../../data/mechanics';
import { REPEATS } from '../../data/repeats';
import { DEFAULT_HOUSE_RULES, type Character } from '../types';
import { deriveCharacter } from './derive';
import { addVirtue, newCharacter } from './factory';
import { fixesFor } from './fixes';
import { validateCharacter } from './validate';

const data = buildGameData();
const d = (c: Character) => deriveCharacter(c, data, DEFAULT_HOUSE_RULES);
const dups = (c: Character) => validateCharacter(d(c), data, DEFAULT_HOUSE_RULES).filter((i) => i.code === 'dup');
const magus = () => newCharacter('magus', 'm');

describe('a Virtue taken more than once', () => {
  it('Puissant Ability twice for one Ability is refused, for two is not (DE, "only once for a given Ability")', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'puissant-ability', 'Minor', 'brawl');
    addVirtue(c, data, 'puissant-ability', 'Minor', 'athletics');
    expect(dups(c)).toEqual([]);
    addVirtue(c, data, 'puissant-ability', 'Minor', 'brawl');
    const [i, ...rest] = dups(c);
    expect(rest).toEqual([]);
    expect(i).toMatchObject({ other: 'puissant-ability|brawl', severity: 'error', vf: c.virtues[c.virtues.length - 1].uid });
    expect(i.message).toMatch(/taken twice: the book allows it again only for another Ability/);
  });
  it('Affinity with Ability, the same', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'affinity-with-ability', 'Minor', 'brawl');
    addVirtue(c, data, 'affinity-with-ability', 'Minor', 'brawl');
    expect(dups(c).map((i) => i.other)).toEqual(['affinity-with-ability|brawl']);
  });
  it('Puissant Art twice for two Arts, not three times (DE, "twice, for two different Arts")', () => {
    const c = magus();
    addVirtue(c, data, 'puissant-art', 'Minor', 'Cr');
    addVirtue(c, data, 'puissant-art', 'Minor', 'Ig');
    expect(dups(c)).toEqual([]);
    addVirtue(c, data, 'puissant-art', 'Minor', 'Co');
    expect(dups(c).map((i) => [i.other, i.message])).toEqual([['puissant-art', 'Puissant Art is taken 3 times; the book allows it at most twice.']]);
  });
  it('Great Characteristic twice for one Characteristic, not three times (DE, "twice for the same Characteristic")', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'great-characteristic', 'Minor', 'Int');
    addVirtue(c, data, 'great-characteristic', 'Minor', 'Int');
    addVirtue(c, data, 'great-characteristic', 'Minor', 'Per');
    expect(dups(c)).toEqual([]);
    addVirtue(c, data, 'great-characteristic', 'Minor', 'Int');
    expect(dups(c).map((i) => i.other)).toEqual(['great-characteristic|Int']);
  });
  it('a Virtue the book allows again freely is not refused for the same choice (Special Circumstances)', () => {
    const c = magus();
    addVirtue(c, data, 'special-circumstances', 'Minor', 'at night');
    addVirtue(c, data, 'special-circumstances', 'Minor', 'at night');
    expect(dups(c)).toEqual([]);
  });
  it('one the book does not allow again is refused, even for another choice (Cautious with Ability: DE line 2898)', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'cautious-with-ability', 'Minor', 'brawl');
    addVirtue(c, data, 'cautious-with-ability', 'Minor', 'athletics');
    expect(dups(c).map((i) => [i.id, i.message])).toEqual([['dup-cautious-with-ability', 'Cautious with (Ability) is taken twice; it can only be taken once (unless its description says otherwise).']]);
  });
  it('one the book allows again with another choice each time, which the data had not allowed (Greater Immunity)', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'greater-immunity', 'Major', 'fire');
    addVirtue(c, data, 'greater-immunity', 'Major', 'iron');
    expect(dups(c)).toEqual([]);
    addVirtue(c, data, 'greater-immunity', 'Major', 'fire');
    expect(dups(c).map((i) => i.other)).toEqual(['greater-immunity|fire']);
  });
  it('an old save with a repeat the book refuses still loads; its fix removes the copy the check names', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'puissant-ability', 'Minor', 'brawl');
    addVirtue(c, data, 'puissant-ability', 'Minor', 'brawl');
    const old: Character = JSON.parse(JSON.stringify(c));
    const [i] = dups(old);
    const fix = fixesFor(i, d(old), data, DEFAULT_HOUSE_RULES)[0];
    expect(fix).toMatchObject({ kind: 'apply', label: 'Remove the extra Puissant Ability' });
    if (fix.kind === 'apply') fix.apply(old);
    expect(old.virtues.filter((v) => v.defId === 'puissant-ability').map((v) => v.uid)).toEqual([c.virtues.find((v) => v.defId === 'puissant-ability')!.uid]);
    expect(dups(old)).toEqual([]);
  });
});

describe('the list of Virtues that may be taken more than once', () => {
  it('names only Virtues and Flaws there are', () => {
    expect(Object.keys(REPEATS).filter((id) => !data.vfById.has(id))).toEqual([]);
  });
  it('is the one list: a Virtue is repeatable when it is on it, and nowhere else says so', () => {
    expect(data.virtuesFlaws.filter((v) => v.repeatable && !(v.id in REPEATS)).map((v) => v.id)).toEqual([]);
    expect(Object.entries(MECHANICS).filter(([, m]) => m.repeatable !== undefined).map(([id]) => id)).toEqual([]);
  });
});
