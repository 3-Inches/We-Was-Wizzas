import { describe, expect, it } from 'vitest';
import { buildGameData } from '../../data';
import { MECHANICS } from '../../data/mechanics';
import { REPEATS } from '../../data/repeats';
import { DEFAULT_HOUSE_RULES, type Character } from '../types';
import { deriveCharacter } from './derive';
import { addVirtue, newCharacter } from './factory';
import { fixesFor } from './fixes';
import { vfSizesFor } from '../hermeticMysteries';
import { choiceKey, copyLimit } from './vfRepeats';
import { vfProblems } from './restrictions';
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
  it('a vitki\'s Puissant Art for runes is still Puissant Art, twice at most (#3 of the review)', () => {
    const c = magus();
    addVirtue(c, data, 'puissant-art', 'Minor', 'Fehu');
    addVirtue(c, data, 'puissant-art', 'Minor', 'Uruz');
    expect(dups(c)).toEqual([]);
    addVirtue(c, data, 'puissant-art', 'Minor', 'Ansuz');
    expect(dups(c).map((i) => [i.other, i.message])).toEqual([['puissant-art', 'Puissant Art is taken 3 times; the book allows it at most twice.']]);
  });
  it('the three the book allows again that the first list left out (#1 of the review)', () => {
    const c = newCharacter('companion', 'c');
    // DE, "A character may take this Flaw once for any particular Ability."
    addVirtue(c, data, 'necessary-realm-aura-for-ability-flaw', 'Minor', 'Magic: Brawl');
    addVirtue(c, data, 'necessary-realm-aura-for-ability-flaw', 'Minor', 'Magic: Athletics');
    // DE, "This Flaw may be taken multiple times, once for each appropriate Supernatural Virtue"
    addVirtue(c, data, 'premonitions', 'Minor');
    addVirtue(c, data, 'second-sight', 'Minor');
    addVirtue(c, data, 'false-power-flaw', 'Major');
    addVirtue(c, data, 'false-power-flaw', 'Minor');
    // AM, "You may choose this Virtue multiple times to have your character know other hymns."
    addVirtue(c, data, 'hyperborean-hymnist', 'Minor');
    addVirtue(c, data, 'hyperborean-hymnist', 'Minor');
    expect(dups(c)).toEqual([]);
    addVirtue(c, data, 'necessary-realm-aura-for-ability-flaw', 'Minor', 'Magic: Brawl');
    expect(dups(c).map((i) => i.other)).toEqual(['necessary-realm-aura-for-ability-flaw|Magic: Brawl']);
  });
  it('the picker, and Quick build through it, offer no copy the rules check would refuse (#5 of the review)', () => {
    const taken = (c: Character, id: string) => vfProblems(d(c), data, data.vfById.get(id)!, undefined, {}).filter((p) => p.code === 'taken').map((p) => p.message);
    const m = magus();
    addVirtue(m, data, 'puissant-art', 'Minor', 'Cr');
    expect(taken(m, 'puissant-art')).toEqual([]);
    addVirtue(m, data, 'puissant-art', 'Minor', 'Ig');
    expect(taken(m, 'puissant-art')).toEqual(['Puissant Art is already taken twice, as often as the book allows.']);
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'cautious-with-ability', 'Minor', 'brawl');
    expect(taken(c, 'cautious-with-ability')).toEqual(['Cautious with (Ability) is already taken.']);
    addVirtue(c, data, 'puissant-ability', 'Minor', 'brawl');
    expect(taken(c, 'puissant-ability')).toEqual([]);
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

describe('False Power: "once for each appropriate Supernatural Virtue … in each subsequent instance as a Minor Flaw" (DE line 6180)', () => {
  const sizeIssues = (c: Character) => validateCharacter(d(c), data, DEFAULT_HOUSE_RULES).filter((i) => i.code === 'size');
  const taken = (c: Character) => vfProblems(d(c), data, data.vfById.get('false-power-flaw')!, undefined, {}).filter((p) => p.code === 'taken');
  it('no more copies than the Supernatural Virtues it can be for', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'premonitions', 'Minor');
    addVirtue(c, data, 'false-power-flaw', 'Major');
    expect(dups(c)).toEqual([]);
    addVirtue(c, data, 'false-power-flaw', 'Minor');
    expect(dups(c).map((i) => i.message)).toEqual(['False Power is taken twice; the book allows it once for each Supernatural Virtue it can apply to, and the character has 1.']);
    addVirtue(c, data, 'second-sight', 'Minor');
    expect(dups(c)).toEqual([]);
  });
  it('with no Supernatural Virtue at all, the first copy is refused too, and the picker says why', () => {
    const c = newCharacter('companion', 'c');
    expect(taken(c).map((p) => p.message)).toEqual(['False Power cannot be taken: the book allows it once for each Supernatural Virtue it can apply to, and the character has none.']);
    addVirtue(c, data, 'false-power-flaw', 'Major');
    expect(dups(c).map((i) => i.message)).toEqual(['False Power is taken once; the book allows it once for each Supernatural Virtue it can apply to, and the character has none.']);
  });
  it('counts The Gift and Diedne Magic, which its text names ("like Faerie Blood, Diedne Magic, or even The Gift"), but not an Infernal Virtue', () => {
    const m = magus();
    expect(copyLimit(m.virtues, data, 'false-power-flaw')?.most).toBe(m.virtues.some((v) => v.defId === 'the-gift') ? 1 : 0);
    expect(m.virtues.some((v) => v.defId === 'the-gift')).toBe(true);
    const c = newCharacter('companion', 'c');
    // "this Flaw cannot apply to Supernatural Virtues that are affiliated to the Infernal realm in the first place";
    // "Tainted Virtues and Flaws are associated with the Infernal realm" (DE line 3084)
    addVirtue(c, data, 'command-animals', 'Major');
    addVirtue(c, data, 'demonic-blood', 'Major');
    addVirtue(c, data, 'demonic-might', 'Minor');
    expect(copyLimit(c.virtues, data, 'false-power-flaw')?.most).toBe(0);
    addVirtue(c, data, 'faerie-blood', 'Minor');
    expect(copyLimit(c.virtues, data, 'false-power-flaw')?.most).toBe(1);
  });
  it('nor a Virtue whose own book ties it to the Infernal: Corruption and Chthonic Magic, but Goetic Summoning counts (Batch J review)', () => {
    const c = newCharacter('companion', 'c');
    // Chthonic Magic: "his magic becomes tainted, just as if he had the False Power Flaw" (RoP_I line 6235)
    for (const id of ['corruption', 'chthonic-magic', 'chthonic-sorginak-magic']) addVirtue(c, data, id, data.vfById.get(id)!.sizes[0]);
    expect(copyLimit(c.virtues, data, 'false-power-flaw')?.most).toBe(0);
    // the Goetic Arts are "not inherently evil" (HoH_S line 3943)
    addVirtue(c, data, 'goetic-summoning', data.vfById.get('goetic-summoning')!.sizes[0]);
    expect(copyLimit(c.virtues, data, 'false-power-flaw')?.most).toBe(1);
  });
  it('the first copy is Major and each later one Minor: the picker offers Minor, and a later Major is an error', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'premonitions', 'Minor');
    addVirtue(c, data, 'second-sight', 'Minor');
    const def = data.vfById.get('false-power-flaw')!;
    expect(vfSizesFor(c, def)).toEqual(['Major']);
    addVirtue(c, data, 'false-power-flaw', 'Major');
    expect(vfSizesFor(c, def)).toEqual(['Minor']);
    expect(taken(c)).toEqual([]);
    addVirtue(c, data, 'false-power-flaw', 'Major');
    const [i, ...rest] = sizeIssues(c);
    expect(rest).toEqual([]);
    expect(i).toMatchObject({ severity: 'error', vf: c.virtues[c.virtues.length - 1].uid });
    expect(i.message).toMatch(/False Power after the first is a Minor Flaw \("in each subsequent instance as a Minor Flaw rather than a Major one"\), taken as Major/);
    // its fix takes it as Minor
    const fix = fixesFor(i, d(c), data, DEFAULT_HOUSE_RULES)[0];
    expect(fix).toMatchObject({ kind: 'apply', label: 'Take it as Minor' });
    if (fix.kind === 'apply') fix.apply(c);
    expect(sizeIssues(c)).toEqual([]);
    expect(dups(c)).toEqual([]);
  });
  it('one copy Major and the rest Minor, in any order: a save that holds the Minor copy first is right (#3 of the Batch J review)', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'premonitions', 'Minor');
    addVirtue(c, data, 'second-sight', 'Minor');
    for (const [uid, size] of [['fpMinor', 'Minor'], ['fpMajor', 'Major']] as const) c.virtues.push({ ...c.virtues[0], uid, defId: 'false-power-flaw', size, param: undefined });
    expect(validateCharacter(d(c), data, DEFAULT_HOUSE_RULES).filter((i) => i.code === 'size' || i.code === 'dup')).toEqual([]);
    // both Minor: the first is the one that should be Major, a warning as for any Flaw taken at another size
    c.virtues.find((v) => v.uid === 'fpMajor')!.size = 'Minor';
    expect(sizeIssues(c).map((i) => [i.vf, i.severity])).toEqual([['fpMinor', 'warning']]);
  });
  it('an old save with three Major copies loads; the sheet names each extra one, with its fix', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'premonitions', 'Minor');
    addVirtue(c, data, 'second-sight', 'Minor');
    for (let n = 0; n < 3; n++) c.virtues.push({ ...c.virtues[0], uid: `fp${n}`, defId: 'false-power-flaw', size: 'Major', param: undefined });
    const old: Character = JSON.parse(JSON.stringify(c));
    expect(sizeIssues(old).map((i) => i.vf)).toEqual(['fp1', 'fp2']);
    expect(dups(old).map((i) => [i.vf, i.message])).toEqual([['fp2', 'False Power is taken 3 times; the book allows it once for each Supernatural Virtue it can apply to, and the character has 2.']]);
    const fix = fixesFor(dups(old)[0], d(old), data, DEFAULT_HOUSE_RULES)[0];
    expect(fix).toMatchObject({ kind: 'apply', label: 'Remove the extra False Power' });
  });
});

describe(`Demonic Might and Demonic Powers: "no more than half of the character's total Virtues" (DE lines 3749, 3753)`, () => {
  it('counted in points, as DE reads "half a character\'s Virtues" (line 3084): Demonic Blood and three copies, not four', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'demonic-blood', 'Major');
    for (let n = 0; n < 3; n++) addVirtue(c, data, 'demonic-might', 'Minor');
    // 3 points of Demonic Might in 6 points of Virtues: half, and no more
    expect(dups(c)).toEqual([]);
    expect(vfProblems(d(c), data, data.vfById.get('demonic-might')!, undefined, {}).filter((p) => p.code === 'taken').map((p) => p.message))
      .toEqual(['Demonic Might is already taken 3 times: it can be no more than half of the character\'s Virtues (7 points of Virtues in all, 4 of them its own), with this copy.']);
    addVirtue(c, data, 'demonic-might', 'Minor');
    expect(dups(c).map((i) => i.message)).toEqual(['Demonic Might is taken 4 times; it can be no more than half of the character\'s Virtues (7 points of Virtues in all, 4 of them its own).']);
  });
  it('another Virtue makes room for one more; a Flaw does not', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'demonic-blood', 'Major');
    for (let n = 0; n < 4; n++) addVirtue(c, data, 'demonic-powers', 'Minor');
    expect(dups(c).length).toBe(1);
    addVirtue(c, data, 'deficient-form-flaw', 'Minor', 'Ig');
    expect(dups(c).length).toBe(1);
    addVirtue(c, data, 'premonitions', 'Minor');
    addVirtue(c, data, 'second-sight', 'Minor');
    expect(dups(c)).toEqual([]);
  });
});

describe('a choice typed as text', () => {
  it('is compared without case or spaces at its ends, and by the Ability, Art or Form it names', () => {
    expect(choiceKey(' Brawl ', data)).toBe(choiceKey('brawl', data));
    expect(choiceKey('Creo', data)).toBe(choiceKey('Cr', data));
    expect(choiceKey('ignem', data)).toBe('art:Ig');
    expect(choiceKey('At night ', data)).toBe('at night');
  });
  it('one Ability of a kind as abilityRef reads it, however it is spaced or named (#6 of the Batch J review)', () => {
    expect(choiceKey('craft-type: Runes', data)).toBe(choiceKey('craft-type:Runes', data));
    expect(choiceKey('Craft: runes', data)).toBe('ability:craft-type:runes');
    expect(choiceKey('craft-type:Smith', data)).not.toBe(choiceKey('craft-type:Runes', data));
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'puissant-ability', 'Minor', 'craft-type:Runes');
    addVirtue(c, data, 'puissant-ability', 'Minor', 'craft-type: Runes');
    expect(dups(c)).toHaveLength(1);
  });
  it('so the same Ability typed twice is one Ability (Puissant Ability), and the same Form (Deficient Form)', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'puissant-ability', 'Minor', 'brawl');
    addVirtue(c, data, 'puissant-ability', 'Minor', ' Brawl');
    expect(dups(c).map((i) => i.other)).toEqual(['puissant-ability|brawl']);
    const m = magus();
    addVirtue(m, data, 'deficient-form-flaw', 'Minor', 'Ig');
    addVirtue(m, data, 'deficient-form-flaw', 'Minor', 'Ignem');
    expect(dups(m).map((i) => i.other)).toEqual(['deficient-form-flaw|Ig']);
  });
  it('a text choice that differs only in case is the same choice (Greater Immunity)', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'greater-immunity', 'Major', 'fire');
    addVirtue(c, data, 'greater-immunity', 'Major', 'Fire ');
    expect(dups(c).map((i) => i.other)).toEqual(['greater-immunity|fire']);
  });
  it('Social Contacts and Variable Power stay unchecked: the character records no group or power', () => {
    const c = newCharacter('companion', 'c');
    addVirtue(c, data, 'social-contacts', 'Minor');
    addVirtue(c, data, 'social-contacts', 'Minor');
    expect(dups(c)).toEqual([]);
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
