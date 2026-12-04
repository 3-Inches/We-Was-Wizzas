// The battle (Lords of Men, Chapter Eight, Heroic Endeavors, line 4209). Each test is built on the book's
// own lines: the Event Total's example (line 4286), the example events' bonuses (line 4344), the Weight
// of Numbers table (line 4252), attrition (line 4336), the Morale roll and the rally (line 4338), and the
// aftermath (line 4446).

import { describe, expect, it } from 'vitest';
import { EXAMPLE_EVENTS } from '../data/battlefield';
import type { Army, Battle } from './armyTypes';
import {
  afterTreatment, attritionCount, battleRoll, battleTold, battleWeight, beginEvent, bonusNeeded, canWin, chooseLosses, deploymentOf, eventBonus, eventResult, eventTotal, gainReputation, likelyOutcome,
  newBattle, noteMorale, noteRally, sideLeadershipPenalty, sideSize, stageEase, territorialAdvantage, victoryConfidence, weightOfNumbers,
} from './battlefield';
import { newCharacter } from './character/factory';
import { abilityXpForScore } from './xp';

const faces = (...f: number[]) => {
  let i = 0;
  return () => (f[i++ % f.length] + 0.5) / 10;
};

const army = (id: string, side: Army['side'], groups: Army['groups']): Army => ({ id, name: id, lord: { name: id }, side, year: 1220, season: 'Summer', groups, raised: [] });

describe('the Event Total', () => {
  it('follows the book’s example: Stamina +2, Leadership 4, Territorial Advantage 1 need an Event Bonus of 2 at Engaged (line 4286)', () => {
    const base = { stamina: 2, leadership: 4, advantage: 1, weight: 0, baggage: 0 };
    expect(stageEase(0)).toBe(9);
    expect(bonusNeeded(base, 9)).toBe(2);
    // Hold the Line is +2 (+0 Defend, +1 Even, +1 Standard): just enough
    const t = eventTotal({ ...base, maneuver: 'defend', size: 'even', enemy: 'standard' });
    expect(t.total).toBe(9);
    expect(canWin({ total: t.total, ease: 9 })).toBe(true);
    // a Skirmish (+0) is still played, but cannot be won
    expect(canWin({ total: eventTotal({ ...base, maneuver: 'defend', size: 'lesser', enemy: 'inexpensive' }).total, ease: 9 })).toBe(false);
  });

  it('gives each example event the bonus the book prints (line 4344)', () => {
    const printed: Record<string, number> = { skirmish: 0, hold: 2, rescue: 5, loose: 5, sides: 5, ransom: 6, feint: 7, colors: 8, heroic: 9, alone: 11 };
    for (const e of EXAMPLE_EVENTS) expect(eventBonus(e.maneuver, e.size, e.enemy), e.label).toBe(printed[e.id]);
  });

  it('adds +1 for the initiative given up (line 4288), and takes the baggage short off Leadership (line 4086)', () => {
    const base = { stamina: 0, leadership: 3, advantage: 0, weight: 0, maneuver: 'attack' as const, size: 'even' as const, enemy: 'standard' as const };
    expect(eventTotal({ ...base, baggage: 0, surrendered: true }).total).toBe(eventTotal({ ...base, baggage: 0 }).total + 1);
    expect(eventTotal({ ...base, baggage: -2 }).total).toBe(eventTotal({ ...base, baggage: 0 }).total - 2);
  });

  it('runs the stages Engaged, Advantage or Setback, then Imminent Victory or Defeat, for every event after (line 4270)', () => {
    expect([0, 1, 2, 3, 4].map(stageEase)).toEqual([9, 12, 15, 15, 15]);
  });
});

describe('the Weight of Numbers', () => {
  it('reads the table on the ratio rounded down (line 4252)', () => {
    expect(weightOfNumbers(10, 10).bonus).toBe(0);
    expect(weightOfNumbers(14, 10).bonus).toBe(0);
    expect(weightOfNumbers(15, 10).bonus).toBe(1);
    expect(weightOfNumbers(29, 10).bonus).toBe(2);
    expect(weightOfNumbers(30, 10).bonus).toBe(3);
    expect(weightOfNumbers(40, 10).bonus).toBe(4);
    expect(weightOfNumbers(90, 10).bonus).toBe(4);
    // the troupe outnumbered takes the penalty
    expect(weightOfNumbers(10, 20)).toEqual({ bonus: -2, ratio: '1:2' });
    expect(weightOfNumbers(5, 0).bonus).toBe(4);
    expect(weightOfNumbers(0, 0).bonus).toBe(0);
  });

  it('counts each side’s fighting groups, its armies together, the baggage left out', () => {
    const armies = [army('a', 'troupe', { knights: 2, infantry: 8, baggage: 1 }), army('b', 'troupe', { levies: 5 }), army('c', 'enemy', { infantry: 10, baggage: 1 })];
    const b = newBattle(armies, { year: 1220, season: 'Summer' }, 'x');
    expect(sideSize(armies, b.troupe)).toBe(15);
    expect(sideSize(armies, b.enemy)).toBe(10);
    expect(battleWeight(armies, b).bonus).toBe(1);
    // 15 groups need 2 of baggage; the side has 1: −1 to its leaders' totals from Leadership
    expect(sideLeadershipPenalty(armies, b.troupe)).toBe(-1);
    expect(sideLeadershipPenalty(armies, b.enemy)).toBe(0);
  });

  it('leaves a disbanded army out of the battle', () => {
    const armies = [army('a', 'troupe', { infantry: 10 }), { ...army('b', 'troupe', { infantry: 10 }), disbanded: { year: 1220, season: 'Summer' as const } }];
    expect(sideSize(armies, { armyIds: ['a', 'b'] })).toBe(10);
  });
});

describe('the Territorial Advantage', () => {
  it('is the troupe’s Deployment Total less the enemy’s, the magic’s magnitude added to its side (lines 4240, 4246)', () => {
    const b = newBattle([], { year: 1220, season: 'Summer' }, 'x');
    expect(territorialAdvantage(b)).toBeUndefined();
    // Intelligence 2 + Area Lore 3 + a die of 7 = 12; the enemy's 1 + 2 + 4 = 7
    b.troupe.deployment = { commander: battleRoll({ name: 'Ada' }, [{ label: 'Intelligence', value: 2 }, { label: 'Area Lore', value: 3 }], 1, undefined, faces(7)) };
    b.enemy.deployment = { commander: battleRoll({ name: 'Brun' }, [{ label: 'Intelligence', value: 1 }, { label: 'Area Lore', value: 2 }], 1, undefined, faces(4)) };
    expect(territorialAdvantage(b)).toBe(5);
    b.enemy.magic = 3;
    expect(territorialAdvantage(b)).toBe(2);
  });

  it('uses the commander’s own total once rolled, even below the lieutenant’s (line 4221)', () => {
    const side = { armyIds: [], commander: { name: 'Ada' }, deployment: { lieutenant: battleRoll({ name: 'Lt' }, [{ label: 'Int', value: 5 }], 1, undefined, faces(9)) } };
    expect(deploymentOf(side)!.total).toBe(14);
    side.deployment = { ...side.deployment, commander: battleRoll({ name: 'Ada' }, [{ label: 'Int', value: 1 }], 1, undefined, faces(2)) } as typeof side.deployment;
    expect(deploymentOf(side)!.total).toBe(3);
  });

  it('counts a botched total as 0', () => {
    // a 0 on the die, then a 0 on the botch die
    const r = battleRoll({ name: 'Ada' }, [{ label: 'Int', value: 3 }], 1, 6, faces(0, 0));
    expect(r).toMatchObject({ botch: true, total: 0, ok: false });
  });
});

describe('wounds and attrition (line 4336)', () => {
  it('takes the event’s Size times the winner’s Weight of Numbers, if positive', () => {
    expect(attritionCount({ size: 'outnumbered', weight: 2 }, true)).toBe(4);
    expect(attritionCount({ size: 'lesser', weight: 4 }, true)).toBe(0);
    // the troupe outnumbered (−3) and beaten: the enemy's bonus is +3
    expect(attritionCount({ size: 'even', weight: -3 }, false)).toBe(3);
    // "(if positive)": the troupe outnumbered wins, but takes nothing from the enemy elsewhere
    expect(attritionCount({ size: 'overwhelmed', weight: -2 }, true)).toBe(0);
    expect(attritionCount({ size: 'overwhelmed', weight: 2 }, false)).toBe(0);
  });

  it('takes the groups of the Enemy’s kind, then the most numerous', () => {
    const armies = [army('a', 'enemy', { knights: 1, serjeants: 2, infantry: 9 }), army('b', 'enemy', { serjeants: 1 })];
    const l = chooseLosses(armies, 'expensive', 6);
    const got = (k: string) => l.taken.filter((t) => t.kind === k).reduce((s, t) => s + t.n, 0);
    expect(got('knights') + got('serjeants')).toBe(4);
    expect(got('infantry')).toBe(2);
    expect(l.short).toBe(0);
    // nothing left to lose: short
    expect(chooseLosses([army('c', 'enemy', { levies: 1 })], 'inexpensive', 3)).toMatchObject({ short: 2 });
    // the baggage is taken from the baggage
    expect(chooseLosses([army('d', 'enemy', { infantry: 5, baggage: 1 })], 'baggage', 1).taken).toEqual([{ armyId: 'd', kind: 'baggage', n: 1 }]);
  });

  it('records a result once, takes the losses from the armies, and refuses a win the total cannot reach', () => {
    const armies = [army('t', 'troupe', { infantry: 10 }), army('e', 'enemy', { knights: 3, infantry: 2 })];
    const b = newBattle(armies, { year: 1220, season: 'Summer' }, 'x');
    const input = { stamina: 1, leadership: 3, advantage: 0, weight: battleWeight(armies, b).bonus, baggage: 0, maneuver: 'attack' as const, size: 'outnumbered' as const, enemy: 'expensive' as const };
    expect(input.weight).toBe(2);
    const e = beginEvent({ ease: 9, characterId: 'c', name: 'Ada', maneuver: 'attack', size: 'outnumbered', enemy: 'expensive', weight: input.weight, input });
    expect(e.total).toBe(1 + 3 + 2 + 1 + 2 + 2);
    b.events.push(e);
    eventResult(b, armies, e, true);
    expect(e.won).toBe(true);
    // 2 × 2 = 4: the three knights, then infantry
    expect(armies[1].groups).toMatchObject({ knights: 0, infantry: 1 });
    expect(eventResult(b, armies, e, false)).toEqual([]);
    expect(e.won).toBe(true);
    const low = beginEvent({ ease: 15, characterId: 'c', name: 'Ada', maneuver: 'defend', size: 'lesser', enemy: 'inexpensive', weight: 0, input: { ...input, maneuver: 'defend', size: 'lesser', enemy: 'inexpensive' } });
    expect(eventResult(b, armies, low, true)[0]).toMatch(/cannot be won/);
    expect(low.won).toBeUndefined();
  });
});

describe('Morale and the rally (line 4338)', () => {
  const roll = (ok: boolean) => ({ who: 'Ada', parts: [], die: 5, dieText: '5', botch: false, total: ok ? 9 : 3, ease: 9, ok });
  it('leaves a rally due after a failed Morale roll; a failed rally disorders, a second routs', () => {
    const side: Battle['troupe'] = { armyIds: [], commander: { name: 'Ada' } };
    const e = { uid: 'e' } as never;
    noteMorale(side, e, { ...roll(true), ease: 6 });
    expect(side.rallyDue).toBeFalsy();
    noteMorale(side, e, { ...roll(false), ease: 6 });
    expect(side.rallyDue).toBe(true);
    noteRally(side, roll(false));
    expect(side).toMatchObject({ order: 'disordered', rallyDue: false });
    // another event lost, Morale failed again, and the rally owed fails: it routs
    noteMorale(side, e, { ...roll(false), ease: 6 });
    noteRally(side, roll(false));
    expect(side.order).toBe('routed');
    // a rally that succeeds restores a step (line 5829)
    noteRally(side, roll(true));
    expect(side.order).toBe('disordered');
  });

  it('lets a disordered army rally by choice (line 5827): a failure then leaves it as it was', () => {
    const side: Battle['troupe'] = { armyIds: [], commander: { name: 'Ada' }, order: 'disordered' };
    noteRally(side, roll(false));
    expect(side.order).toBe('disordered');
    noteRally(side, roll(true));
    expect(side.order).toBe('steady');
  });
});

describe('the aftermath (line 4446)', () => {
  it('gives the victors a Confidence Point for each event won, and nothing in defeat', () => {
    const events = [{ won: true }, { won: false }, { won: true }] as Battle['events'];
    expect(victoryConfidence({ events, outcome: 'won' })).toBe(2);
    expect(victoryConfidence({ events, outcome: 'lost' })).toBe(0);
    expect(likelyOutcome({ events, troupe: { armyIds: [], commander: { name: '' } }, enemy: { armyIds: [], commander: { name: '' } } })).toBe('won');
    expect(likelyOutcome({ events, troupe: { armyIds: [], commander: { name: '' }, order: 'routed' }, enemy: { armyIds: [], commander: { name: '' } } })).toBe('lost');
  });

  it('raises a Reputation as an Ability: a new one at 1, and ten more points make it 2 (DE line 16477)', () => {
    const c = newCharacter('companion', 'saga');
    const r = gainReputation(c, 'Victor at the ford', 'Local', 1);
    expect(r.score).toBe(1);
    for (let i = 0; i < 9; i++) gainReputation(c, 'victor at the ford', 'Local', 1);
    expect(r.score).toBe(1);
    gainReputation(c, 'Victor at the ford', 'Local', 1);
    expect(r).toMatchObject({ score: 2, points: abilityXpForScore(2) });
    expect(c.reputations).toHaveLength(1);
  });

  it('keeps the badly wounded from the march: −6 cannot travel, −3 cannot keep pace (line 4450)', () => {
    expect([0, -1, -3, -5, -6, -9].map(afterTreatment)).toEqual(['marches', 'marches', 'slow', 'slow', 'stays', 'stays']);
  });

  it('is told in the Chronicle', () => {
    const armies = [army('Graf’s host', 'troupe', { infantry: 10 }), army('The raiders', 'enemy', { infantry: 5 })];
    const b = newBattle(armies, { year: 1220, season: 'Summer' }, 'x');
    b.name = 'the ford';
    b.events.push({ uid: 'e', ease: 9, characterId: 'c', name: 'Ada', maneuver: 'defend', size: 'even', enemy: 'standard', total: 10, parts: [], weight: 2, won: true });
    b.outcome = 'won';
    expect(battleTold(b, armies)).toBe('At the ford, Graf’s host met the raiders. Ada won the defense against the enemy foot. The day was won.');
    b.objective = 'to take the bridge';
    expect(battleTold(b, armies)).toMatch(/^At the ford, fought to take the bridge, Graf’s host/);
    b.objective = 'the bridge';
    expect(battleTold(b, armies)).toMatch(/^At the ford \(the bridge\), Graf’s host/);
  });
});

describe('the battle in the Chronicle', () => {
  it('is told in the season it ended, not the one it began, so a battle that runs over the season’s end is told', async () => {
    const { buildGameData } = await import('../data');
    const { newSaga } = await import('../store/store');
    const { newCovenant } = await import('./covenant');
    const { advanceSeasons, DEFAULT_ADVANCE } = await import('./time');
    const s = newSaga('T');
    s.currentYear = 1221;
    s.currentSeason = 'Summer';
    s.armies = [army('Graf’s host', 'troupe', { infantry: 10 }), army('The raiders', 'enemy', { infantry: 5 })];
    const b = newBattle(s.armies, { year: 1221, season: 'Summer' }, 'x');
    b.name = 'the ford';
    b.outcome = 'won';
    b.ended = { year: 1221, season: 'Autumn' };
    s.battles = [b];
    const cov = newCovenant(s.id, 1220);
    const { reports } = advanceSeasons({ saga: s, characters: [], covenants: [cov] }, buildGameData(), 2, DEFAULT_ADVANCE);
    const told = reports.map((r) => r.story?.find((x) => x.title === 'The battle')?.text);
    expect(told[0]).toBeUndefined();
    expect(told[1]).toMatch(/^At the ford, Graf’s host met the raiders\. .*The day was won\.$/);
  });
});
