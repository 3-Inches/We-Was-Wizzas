// Raising an army (Lords of Men, Chapter Eight). Each test is built on the book's own tables and lines:
// the Vassals table (LoM line 4098), the Allied Troops Table and its modifiers (lines 4138 and 4149),
// the Mercenary Budget (line 4170), loans (lines 4177 and 4195), the Mercenary Units (line 4183) and the
// baggage an army needs (line 4086).

import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { UNIT_KIND_BY_ID } from '../data/battle';
import type { Army } from './armyTypes';
import {
  addGroups, affinityModifiers, affinityTotal, alliedForces, alliedProportion, armyTold, baggageNeeded, baggageShort, budgetFor, covenantSoldierGroups, fightingGroups, groupsText, hireCost, isLord, leadershipPenalty,
  loanOptions, mercenaryBudget, mixture, raiseArmy, rollAffinity, scutagePounds, splitFoot, vassalForces, wealthOf,
} from './battle';
import { deriveCharacter } from './character/derive';
import { addVirtue, ensureAbility, newCharacter } from './character/factory';
import { newCovenant } from './covenant';
import { newSoldierGroup } from './covenfolk';
import { DEFAULT_HOUSE_RULES, type Saga } from './types';
import { abilityXpForScore } from './xp';

const data = buildGameData();

describe('the kinds of unit', () => {
  it('prices a mercenary group as the Mercenary Units table does (line 4183)', () => {
    expect(['knights', 'serjeants', 'infantry', 'archers', 'levies'].map((k) => UNIT_KIND_BY_ID.get(k as never)!.price)).toEqual([15, 5, 2, 2, 1]);
    expect(['knights', 'serjeants', 'infantry', 'archers', 'levies'].map((k) => UNIT_KIND_BY_ID.get(k as never)!.value)).toEqual(['expensive', 'expensive', 'standard', 'standard', 'inexpensive']);
    // baggage is not for hire
    expect(hireCost({ baggage: 3 })).toBe(0);
    expect(hireCost({ knights: 1, serjeants: 2, infantry: 3, archers: 4, levies: 5 })).toBe(15 + 10 + 6 + 8 + 5);
  });
  it('treats knights, serjeants and infantry as trained, archers, levies and baggage not (line 4456)', () => {
    expect(['knights', 'serjeants', 'infantry', 'archers', 'levies', 'baggage'].map((k) => UNIT_KIND_BY_ID.get(k as never)!.trained)).toEqual([true, true, true, false, false, false]);
  });
});

describe('baggage (line 4086)', () => {
  it('needs a unit for every ten units, rounded up', () => {
    expect(baggageNeeded({})).toBe(0);
    expect(baggageNeeded({ infantry: 10 })).toBe(1);
    expect(baggageNeeded({ infantry: 10, archers: 1 })).toBe(2);
    // the baggage itself is not counted among the ten
    expect(baggageNeeded({ infantry: 10, baggage: 5 })).toBe(1);
  });
  it('costs the army’s leaders −1 to Leadership for each unit short', () => {
    const g = { knights: 4, serjeants: 4, infantry: 20, archers: 20, levies: 40 };
    expect(baggageNeeded(g)).toBe(9);
    expect(leadershipPenalty({ ...g, baggage: 9 })).toBe(-0);
    expect(baggageShort({ ...g, baggage: 6 })).toBe(3);
    expect(leadershipPenalty({ ...g, baggage: 6 })).toBe(-3);
  });
});

describe('vassals (line 4098)', () => {
  it('reads the table by rank, a Landed Noble’s row by wealth, Infantry & Archers split evenly', () => {
    expect(vassalForces('landed-noble', 'poor', true)).toEqual({ serjeants: 1, infantry: 1, archers: 1, levies: 2 });
    expect(vassalForces('landed-noble', 'average', true)).toEqual({ serjeants: 1, infantry: 1, archers: 1, levies: 2 });
    expect(vassalForces('landed-noble', 'wealthy', true)).toEqual({ knights: 1, serjeants: 1, infantry: 5, archers: 5, levies: 10 });
    expect(vassalForces('baron', 'average', true)).toEqual({ knights: 4, serjeants: 4, infantry: 20, archers: 20, levies: 40 });
    expect(vassalForces('earl', 'poor', true)).toEqual({ knights: 10, serjeants: 10, infantry: 50, archers: 50, levies: 100 });
    expect(vassalForces('duke', 'wealthy', true)).toEqual({ knights: 25, serjeants: 25, infantry: 75, archers: 75, levies: 150 });
  });
  it('brings levies only on home ground', () => {
    expect(vassalForces('landed-noble', 'wealthy', false)).toEqual({ knights: 1, serjeants: 1, infantry: 5, archers: 5 });
  });
  it('gives an odd group of foot to the infantry', () => {
    expect(splitFoot(3)).toEqual({ infantry: 2, archers: 1 });
    expect(splitFoot(0)).toEqual({ infantry: 0, archers: 0 });
  });
  it('takes scutage at 2 £ a knight, five knights to a group (line 943)', () => {
    expect(scutagePounds(4)).toBe(40);
  });
});

describe('Affinity (lines 4114 to 4168)', () => {
  it('gives the Allied Troops Table’s proportion, none below 6', () => {
    expect(alliedProportion(5)).toBeUndefined();
    expect(alliedProportion(6)?.label).toBe('Half');
    expect(alliedProportion(11)?.label).toBe('Half');
    expect(alliedProportion(12)?.label).toBe('Equal');
    // "a character must roll better than 12 to raise additional allied forces past his own core force"
    expect(alliedProportion(12)!.mult).toBe(1);
    expect(alliedProportion(18)?.label).toBe('Double');
    expect(alliedProportion(24)?.label).toBe('Treble');
    expect(alliedProportion(40)?.mult).toBe(3);
  });
  it('multiplies the core vassal force, each column rounded down', () => {
    const core = vassalForces('baron', 'average', true);
    expect(alliedForces(core, 0.5)).toEqual({ knights: 2, serjeants: 2, infantry: 10, archers: 10, levies: 20 });
    expect(alliedForces(core, 2)).toEqual({ knights: 8, serjeants: 8, infantry: 40, archers: 40, levies: 80 });
    // a Poor or average Landed Noble's one serjeant is no group at half: the foot column is halved whole
    expect(alliedForces(vassalForces('landed-noble', 'average', true), 0.5)).toEqual({ infantry: 1, levies: 1 });
    expect(alliedForces(core, 0)).toEqual({});
  });
  it('adds Presence, Leadership, the Affinity bonus and the modifiers, the bonus halved in a divided area (line 1051)', () => {
    const mods = [{ label: 'Winter', value: -3 }, { label: 'Inspirational', value: 3 }];
    expect(affinityTotal({ presence: 2, leadership: 4, bonus: 4, mods }).total).toBe(10);
    expect(affinityTotal({ presence: 2, leadership: 4, bonus: 5, divided: true, mods }).total).toBe(8);
  });
  it('rolls a simple die: a 10 on a total of 8 is 18, double the core force', () => {
    const r = rollAffinity({ presence: 2, leadership: 4, bonus: 2, mods: [] }, () => 0); // face 0 is a 10 on a simple die
    expect(r.die).toBe(10);
    expect(r.total).toBe(18);
    expect(r.mult).toBe(2);
    expect(r.parts.at(-1)).toEqual({ label: 'Simple die', value: 10 });
    expect(rollAffinity({ presence: -3, leadership: 0, bonus: 0, mods: [] }, () => 0.1).mult).toBe(0);
  });

  const lordSaga = (armies: Army[] = [], season: Saga['currentSeason'] = 'Spring'): Pick<Saga, 'currentYear' | 'currentSeason' | 'armies'> => ({ currentYear: 1221, currentSeason: season, armies });
  const army = (year: number, season: Saga['currentSeason'], who = 'c1'): Army => ({ id: `${year}${season}`, name: `Army of ${season} ${year}`, lord: { characterId: who, name: 'Hugh' }, side: 'troupe', year, season, groups: {}, raised: [] });
  const on = (ms: ReturnType<typeof affinityModifiers>) => ms.filter((m) => m.on).map((m) => `${m.id} ${m.mod}`);

  it('ticks what the sheet holds: Wealthy, Inspirational, Difficult Underlings, and the Social Status Virtue by its size (LoM line 1114)', () => {
    const c = newCharacter('companion', 's1');
    addVirtue(c, data, 'landed-noble');
    addVirtue(c, data, 'wealthy');
    addVirtue(c, data, 'inspirational');
    addVirtue(c, data, 'difficult-underlings-flaw');
    const d = deriveCharacter(c, data, DEFAULT_HOUSE_RULES);
    expect(isLord(c)).toBe(true);
    expect(wealthOf(c)).toBe('wealthy');
    const ms = affinityModifiers({ saga: lordSaga(), lord: { characterId: c.id, name: 'Hugh' }, wealth: 'wealthy', d });
    expect(on(ms)).toEqual(['wealthy 1', 'inspirational 3', 'difficult-underlings -2', 'major-social-virtue 3']);
    // the troupe's own: a crusade, a threat, a revolt, the spoils
    expect(ms.find((m) => m.id === 'crusade')!.on).toBe(false);
  });
  it('ticks a Minor Social Status Virtue and a Poor Flaw', () => {
    const c = newCharacter('companion', 's1');
    addVirtue(c, data, 'knight');
    addVirtue(c, data, 'poor-flaw');
    const d = deriveCharacter(c, data, DEFAULT_HOUSE_RULES);
    expect(isLord(c)).toBe(false);
    expect(on(affinityModifiers({ saga: lordSaga(), lord: { characterId: c.id, name: 'K' }, wealth: wealthOf(c), d }))).toEqual(['poor -1', 'minor-social-virtue 1']);
  });
  it('takes a lord with no sheet to hold their rank as a Major social Virtue', () => {
    expect(on(affinityModifiers({ saga: lordSaga(), lord: { name: 'The Count' }, wealth: 'average', title: 'earl' }))).toEqual(['major-social-virtue 3']);
  });
  it('ticks winter and the harvest from the season', () => {
    expect(on(affinityModifiers({ saga: lordSaga([], 'Winter'), lord: { name: 'X' }, wealth: 'average' }))).toEqual(['winter -3']);
    expect(on(affinityModifiers({ saga: lordSaga([], 'Autumn'), lord: { name: 'X' }, wealth: 'average' }))).toEqual(['harvest -1']);
  });
  it('ticks an army the same lord raised the previous season (−3), else earlier the same year (−1), not both', () => {
    const me = { characterId: 'c1', name: 'Hugh' };
    // Winter 1220 is the season before Spring 1221, though another year
    expect(on(affinityModifiers({ saga: lordSaga([army(1220, 'Winter')]), lord: me, wealth: 'average' }))).toEqual(['previous-season -3']);
    const summer = { ...lordSaga([army(1221, 'Spring'), army(1221, 'Summer')], 'Autumn') };
    expect(on(affinityModifiers({ saga: summer, lord: me, wealth: 'average' }))).toEqual(['harvest -1', 'previous-season -3']);
    const spring = { ...lordSaga([army(1221, 'Spring')], 'Autumn') };
    expect(on(affinityModifiers({ saga: spring, lord: me, wealth: 'average' }))).toEqual(['harvest -1', 'same-year -1']);
    // another lord's army, or one raised in another year, counts for nothing
    expect(on(affinityModifiers({ saga: lordSaga([army(1221, 'Spring', 'c2'), army(1219, 'Spring')], 'Summer'), lord: me, wealth: 'average' }))).toEqual([]);
  });
});

describe('the mercenary budget (line 4170) and loans (lines 4177 and 4195)', () => {
  it('reads the table by rank and wealth', () => {
    expect(mercenaryBudget('landed-noble', 'poor')).toBe(0);
    expect(mercenaryBudget('landed-noble', 'average')).toBe(2);
    expect(mercenaryBudget('baron', 'wealthy')).toBe(100);
    expect(mercenaryBudget('earl', 'average')).toBe(100);
    expect(mercenaryBudget('duke', 'wealthy')).toBe(500);
  });
  it('lets no Poor lord borrow', () => {
    expect(loanOptions('baron', 'poor')).toEqual([]);
  });
  it('lets an average lord become Poor and borrow five times the average budget', () => {
    expect(loanOptions('baron', 'average').map((l) => [l.becomes, l.pounds])).toEqual([['poor', 200]]);
  });
  it('lets a Wealthy lord become average for five times the difference, or Poor for five times the Wealthy budget', () => {
    expect(loanOptions('baron', 'wealthy').map((l) => [l.becomes, l.pounds])).toEqual([['average', 300], ['poor', 500]]);
  });
  it('spends the budget of the wealth the lord becomes, with the loan and scutage besides', () => {
    expect(budgetFor('baron', 'wealthy').pounds).toBe(100);
    const [toAverage, toPoor] = loanOptions('baron', 'wealthy');
    expect(budgetFor('baron', 'wealthy', toAverage).pounds).toBe(40 + 300);
    expect(budgetFor('baron', 'wealthy', toPoor).pounds).toBe(0 + 500);
    expect(budgetFor('baron', 'average', undefined, scutagePounds(2)).pounds).toBe(40 + 20);
  });
});

describe('a covenant’s own soldiers', () => {
  it('counts them in groups of five by the kind they fight as, the rest spare', () => {
    const cov = newCovenant('s1', 1220);
    cov.finances.soldiers = [newSoldierGroup('veteran', 12), newSoldierGroup('crossbow', 5), newSoldierGroup('heavy-cavalry', 4), newSoldierGroup('peasants', 10), newSoldierGroup('other', 3)];
    // veterans and others fight as infantry: 15 is three groups
    expect(covenantSoldierGroups(cov)).toEqual({ groups: { infantry: 3, archers: 1, levies: 2 }, spare: 4 });
  });
});

describe('the army raised', () => {
  it('adds its parts and the baggage it needs, and keeps what each part brought', () => {
    const a = raiseArmy(
      {
        name: '', lord: { characterId: 'c1', name: 'Sir Hugh' }, side: 'troupe', title: 'baron', wealth: 'average', homeGround: true,
        parts: [
          { source: 'vassals', groups: vassalForces('baron', 'average', true) },
          { source: 'affinity', groups: alliedForces(vassalForces('baron', 'average', true), 0.5) },
          { source: 'mercenaries', groups: { knights: 2 } },
          { source: 'ally', groups: {} },
        ],
      },
      { year: 1221, season: 'Summer' },
      'a1',
    );
    expect(a.name).toBe('Sir Hugh’s army');
    expect(fightingGroups(a.groups)).toBe(88 + 44 + 2);
    expect(a.groups.baggage).toBe(14);
    expect(a.groups.knights).toBe(4 + 2 + 2);
    expect(a.raised.map((r) => r.source)).toEqual(['vassals', 'affinity', 'mercenaries', 'baggage']);
    expect(leadershipPenalty(a.groups)).toBe(-0);
    expect(armyTold(a)).toBe('Sir Hugh raised an army of 134 combat groups, knights at its head and its baggage train behind. Allies came to the banner, and mercenaries were hired.');
  });
  it('sets the mixture against a captain’s two cavalry, three archers, three infantry and two levies in ten (line 4084)', () => {
    expect(mixture({ knights: 1, serjeants: 1, infantry: 3, archers: 3, levies: 2 }).map((m) => [m.label, m.per10, m.wanted])).toEqual([['cavalry', 2, 2], ['archers', 3, 3], ['infantry', 3, 3], ['levies', 2, 2]]);
    expect(mixture({}).every((m) => m.per10 === 0)).toBe(true);
  });
  it('words its groups', () => {
    expect(groupsText({})).toBe('no combat groups');
    expect(groupsText({ knights: 1 })).toBe('1 group of knights');
    expect(groupsText(addGroups({ levies: 2 }, { baggage: 1 }))).toBe('2 groups of levies and 1 of baggage');
  });
});

it('reads a Leadership score from the sheet for the roll', () => {
  const c = newCharacter('companion', 's1');
  c.characteristics.Pre = 2;
  ensureAbility(c, 'leadership', { exp: abilityXpForScore(4) } as never);
  const d = deriveCharacter(c, data, DEFAULT_HOUSE_RULES);
  expect(d.abilities.find((a) => a.abilityId === 'leadership')?.total).toBe(4);
  expect(d.characteristics.Pre.value).toBe(2);
});

describe('the Chronicle', () => {
  it('tells an army the troupe raised in the season, and not the enemy’s', async () => {
    const { newSaga } = await import('../store/store');
    const { advanceSeasons, DEFAULT_ADVANCE } = await import('./time');
    const s = newSaga('T');
    s.currentYear = 1221;
    s.currentSeason = 'Spring';
    const plan = (name: string, side: Army['side']) => raiseArmy({ name, lord: { name: 'Count Otto' }, side, title: 'earl', wealth: 'average', homeGround: true, parts: [{ source: 'vassals', groups: vassalForces('earl', 'average', true) }] }, { year: 1221, season: 'Spring' }, name);
    s.armies = [plan('The Count’s host', 'troupe'), plan('The rebels', 'enemy')];
    const cov = newCovenant(s.id, 1220);
    cov.name = 'Testhold';
    const { reports } = advanceSeasons({ saga: s, characters: [], covenants: [cov] }, data, 1, DEFAULT_ADVANCE);
    const story = reports[0].story!;
    const arms = story.find((x) => x.title === 'Under arms')!;
    expect(arms.text).toBe('Count Otto raised an army of 220 combat groups, knights at its head and its baggage train behind.');
  });
});
