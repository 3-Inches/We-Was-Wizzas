// Raising an army (Lords of Men, Chapter Eight). Each test is built on the book's own tables and lines:
// the Vassals table (LoM line 4098), the Allied Troops Table and its modifiers (lines 4138 and 4149),
// the Mercenary Budget (line 4170), loans (lines 4177 and 4195), the Mercenary Units (line 4183) and the
// baggage an army needs (line 4086).

import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { UNIT_KIND_BY_ID } from '../data/battle';
import type { Army } from './armyTypes';
import {
  addGroups, affinityModifiers, affinityTotal, alliedForces, alliedProportion, armiesOf, armyThisSeason, armyTold, baggageNeeded, baggageShort, beginMuster, budgetFor, covenantSoldierGroups, fightingGroups,
  groupsText, hireCost, isLord, leadershipPenalty, loanOptions, lordKey, mercenaryBudget, mixture, musterOf, raiseArmy, raisedArmies, rollAffinity, scutagePounds, splitFoot, vassalForces, wealthAfterLoan, wealthOf,
  standingArmies, withoutMusters, yearPurse,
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

describe('the muster, the loan and the year’s budget', () => {
  const otto = { name: 'Count Otto' };
  const roll = { die: 7, total: 14, parts: [{ label: 'Simple die', value: 7 }], mult: 1 };
  const army = (name: string, year: number, season: Army['season'], hired?: Army['hired'], lord = otto) =>
    raiseArmy({ name, lord, side: 'troupe', title: 'baron', wealth: 'average', homeGround: true, parts: [{ source: 'mercenaries', groups: { infantry: 1 } }], ...(hired ? { hired } : {}) }, { year, season }, name);

  it('knows no unnamed lord with no sheet, so armies of different unnamed lords are not one lord’s', () => {
    expect(lordKey({ name: '  ' })).toBeUndefined();
    expect(lordKey({ name: 'Count Otto ' })).toBe(lordKey({ name: 'count otto' }));
    expect(lordKey({ characterId: 'x', name: 'Count Otto' })).not.toBe(lordKey(otto));
    const unnamed = [army('A', 1221, 'Spring', undefined, { name: '' })];
    expect(armiesOf(unnamed, { name: '' })).toEqual([]);
    expect(affinityModifiers({ saga: { currentYear: 1221, currentSeason: 'Summer', armies: unnamed }, lord: { name: '' }, wealth: 'average' }).find((m) => m.id === 'previous-season')!.on).toBe(false);
  });

  it('keeps the roll as a muster for its season, left out of the armies raised', () => {
    const m = beginMuster(otto, { title: 'earl', wealth: 'wealthy', homeGround: false }, roll, { year: 1221, season: 'Spring' }, 'm');
    const armies = [m, army('Old', 1220, 'Autumn')];
    expect(musterOf(armies, otto, { year: 1221, season: 'Spring' })).toBe(m);
    expect(musterOf(armies, otto, { year: 1221, season: 'Summer' })).toBeUndefined();
    expect(musterOf(armies, { name: 'Duke Hugo' }, { year: 1221, season: 'Spring' })).toBeUndefined();
    expect(raisedArmies(armies).map((a) => a.name)).toEqual(['Old']);
    // a muster is not an army raised before: no penalty for it
    const mods = affinityModifiers({ saga: { currentYear: 1221, currentSeason: 'Summer', armies }, lord: otto, wealth: 'average' });
    expect(mods.find((x) => x.id === 'previous-season')!.on).toBe(false);
  });

  it('drops the lord’s muster when the army is raised, and any muster of a season gone by', () => {
    const now = { year: 1221, season: 'Summer' as const };
    const mine = beginMuster(otto, { title: 'earl', wealth: 'average', homeGround: true }, roll, now, 'mine');
    const theirs = beginMuster({ name: 'Duke Hugo' }, { title: 'duke', wealth: 'average', homeGround: true }, roll, now, 'theirs');
    const stale = beginMuster({ name: 'Baron Ulf' }, { title: 'baron', wealth: 'average', homeGround: true }, roll, { year: 1221, season: 'Spring' }, 'stale');
    const raised = army('Old', 1220, 'Autumn');
    expect(withoutMusters([mine, theirs, stale, raised], otto, now).map((a) => a.id)).toEqual(['theirs', 'Old']);
  });

  it('keeps a lord at the wealth they borrowed down to (line 4177)', () => {
    expect(wealthAfterLoan([army('A', 1221, 'Spring')], otto)).toBeUndefined();
    const lent = army('With a loan', 1221, 'Spring', { pounds: 50, from: 'budget', loan: { becomes: 'poor', pounds: 50 } });
    const after = wealthAfterLoan([army('Later', 1221, 'Summer'), lent], otto)!;
    expect(after.wealth).toBe('poor');
    expect(after.army.name).toBe('With a loan');
    expect(wealthAfterLoan([lent], { name: 'Duke Hugo' })).toBeUndefined();
  });

  it('keeps the wealth until the loan is paid back, and a disbanded army’s record with it', () => {
    const lent = army('With a loan', 1221, 'Spring', { pounds: 50, from: 'budget', loan: { becomes: 'poor', pounds: 50 } });
    lent.disbanded = { year: 1221, season: 'Summer' };
    expect(standingArmies([lent])).toEqual([]);
    expect(wealthAfterLoan([lent], otto)!.wealth).toBe('poor');
    lent.hired!.loan!.repaid = true;
    expect(wealthAfterLoan([lent], otto)).toBeUndefined();
  });

  it('raises one army a lord a season, disbanded or not', () => {
    const a = army('A', 1221, 'Spring');
    expect(armyThisSeason([a], otto, { year: 1221, season: 'Spring' })).toBe(a);
    a.disbanded = { year: 1221, season: 'Spring' };
    expect(armyThisSeason([a], otto, { year: 1221, season: 'Spring' })).toBe(a);
    expect(armyThisSeason([a], otto, { year: 1221, season: 'Summer' })).toBeUndefined();
    expect(armyThisSeason([a], { name: 'Duke Hugo' }, { year: 1221, season: 'Spring' })).toBeUndefined();
    // a muster is no army raised
    const m = beginMuster(otto, { title: 'earl', wealth: 'average', homeGround: true }, roll, { year: 1221, season: 'Summer' }, 'm');
    expect(armyThisSeason([m], otto, { year: 1221, season: 'Summer' })).toBeUndefined();
  });

  it('keeps one purse for the year (line 1458): budget, loan and scutage, less what was spent, and a new year’s afresh', () => {
    const armies = [
      army('A', 1221, 'Spring', { pounds: 4, from: 'budget', scutage: 10 }),
      army('B', 1220, 'Winter', { pounds: 10, from: 'budget' }),
      army('C', 1221, 'Summer', { pounds: 3, from: 'treasury' }),
    ];
    expect(yearPurse(armies, otto, 1221)).toEqual({ spent: 4, borrowed: 0, scutage: 10 });
    expect(yearPurse(armies, otto, 1222)).toEqual({ spent: 0, borrowed: 0, scutage: 0 });
    expect(yearPurse(armies, { name: 'Duke Hugo' }, 1221).spent).toBe(0);
    // a baron of average wealth has 40 £ (line 4170), 10 £ of scutage taken in Spring, 4 £ spent: 46 £ left
    expect(mercenaryBudget('baron', 'average')).toBe(40);
    const b = budgetFor('baron', 'average', undefined, 0, yearPurse(armies, otto, 1221));
    expect(b.pounds).toBe(46);
    expect(b.parts.map((p) => p.value)).toEqual([40, 10, -4]);
    // scutage taken now comes on top
    expect(budgetFor('baron', 'average', undefined, 10, yearPurse(armies, otto, 1221)).pounds).toBe(56);
  });

  it('carries coin borrowed and not spent to the next army of the year, and spends no purse below nothing', () => {
    // a Wealthy earl becomes Poor and borrows five times 250 £ (line 4177), and hires 150 £ of it
    const lent = army('First', 1221, 'Spring', { pounds: 150, from: 'budget', loan: { becomes: 'poor', pounds: 1250 } });
    const next = budgetFor('earl', 'poor', undefined, 0, yearPurse([lent], otto, 1221));
    expect(next.pounds).toBe(1100);
    expect(budgetFor('baron', 'poor', undefined, 0, { spent: 50, borrowed: 0, scutage: 0 }).pounds).toBe(0);
  });
});

describe('the Chronicle', () => {
  it('tells an army the troupe raised in the season, and not the enemy’s, nor a muster not raised', async () => {
    const { newSaga } = await import('../store/store');
    const { advanceSeasons, DEFAULT_ADVANCE } = await import('./time');
    const s = newSaga('T');
    s.currentYear = 1221;
    s.currentSeason = 'Spring';
    const plan = (name: string, side: Army['side']) => raiseArmy({ name, lord: { name: 'Count Otto' }, side, title: 'earl', wealth: 'average', homeGround: true, parts: [{ source: 'vassals', groups: vassalForces('earl', 'average', true) }] }, { year: 1221, season: 'Spring' }, name);
    const muster = beginMuster({ name: 'Duke Hugo' }, { title: 'duke', wealth: 'average', homeGround: true }, { die: 3, total: 9, parts: [], mult: 0.5 }, { year: 1221, season: 'Spring' }, 'm');
    s.armies = [plan('The Count’s host', 'troupe'), plan('The rebels', 'enemy'), muster];
    const cov = newCovenant(s.id, 1220);
    cov.name = 'Testhold';
    const { reports } = advanceSeasons({ saga: s, characters: [], covenants: [cov] }, data, 1, DEFAULT_ADVANCE);
    const story = reports[0].story!;
    const arms = story.find((x) => x.title === 'Under arms')!;
    expect(arms.text).toBe('Count Otto raised an army of 220 combat groups, knights at its head and its baggage train behind.');
  });
});
