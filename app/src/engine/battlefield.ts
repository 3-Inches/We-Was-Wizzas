// Massed combat (Lords of Men, Chapter Eight), part two: the battle, played as Heroic Endeavors (line
// 4209). The commanders' Deployment Totals give the Territorial Advantage (line 4215); the armies' sizes
// the Weight of Numbers (line 4248); each player character in turn is the focal character of a
// battlefield event, whose Event Total must reach the stage's Battle Ease Factor (line 4262); the
// defeated side of each event loses combat groups and its commander rolls Morale (line 4334); and the
// aftermath gives the victors Confidence and their leader Reputation (line 4446). The book's tables are
// in data/battlefield.ts, the record in engine/armyTypes.ts.
//
// Where the book leaves a choice open, the toolkit's reading, each said again where it is used:
// - Weight of Numbers counts each side's fighting groups, baggage left out. The baggage train is "cooks,
//   clerks, wives, children, priests, surgeons, and armorers" (line 4078), and line 4086 counts "every ten
//   units in an army" against one unit of baggage, so the baggage is what the army needs, not one of its
//   units. Batch N left it out of an army's size on the same line. Line 4250's "standard combat groups of
//   five individuals" and the Standard Combat Groups table's Baggage row (line 4472) give its figures in a
//   fight: an event whose Enemy is the baggage fights them.
// - A side of several armies is one army in the battle: their sizes are added, and so is their baggage,
//   against the baggage the whole needs (line 4086). Its leaders take −1 to every total from Leadership
//   for each unit short: the Event Total, and the commander's Morale and rally.
// - A Deployment Total that botches is 0, as every botched total in the toolkit is, and the storyguide
//   says what went wrong.
// - The units an event's defeated side loses are of its Enemy's kind (line 4336: "The type of the units
//   lost should match the event's Enemy characteristic"), whichever side lost. Where the side has none of
//   that kind left, or the Enemy is Special, the side's most numerous fighting groups are taken.
// - A commander who fails the Morale roll rallies at the start of the next event (line 4338); a failed rally
//   leaves the side disordered, and a side disordered already routs, as a group does (line 5794: "If the
//   group is already disordered and then fails a Morale check, it routs"). A rally that succeeds restores the
//   side a step, as a group's does (line 5829).
// - "Victory is decided" (line 4232) by the troupe: the toolkit counts the events won and lost and names
//   the likelier outcome, a side routed losing.

import { BATTLE_STAGES, ENEMY_BY_ID, MANEUVER_BY_ID, SIZE_BY_ID, WEIGHT_OF_NUMBERS, ATTRITION_MORALE_EASE, type EventEnemyId, type EventSizeId, type ManeuverId } from '../data/battlefield';
import { FIGHTING_KINDS, type UnitKind } from '../data/battle';
import type { Army, ArmyGroups, Battle, BattleEvent, BattleLeader, BattleRoll, BattleSide, SideOrder } from './armyTypes';
import { addGroups, baggageShort, fightingGroups } from './battle';
import type { DerivedCharacter } from './character/derive';
import { defaultRng, describeStress, stressDie, type Rng } from './dice';
import type { Character, Reputation } from './types';
import { abilityScoreFromXp, abilityXpForScore } from './xp';
import { uid } from '../util/id';

type Part = { label: string; value: number };
const sum = (parts: Part[]) => parts.reduce((t, p) => t + p.value, 0);

// ------------------------------------------------------------------------------ The armies on each side

/** A side's standing armies, of those it brought. */
export const sideArmies = (armies: Army[] | undefined, side: Pick<BattleSide, 'armyIds'>) => (armies ?? []).filter((a) => side.armyIds.includes(a.id) && !a.draft && !a.disbanded);

/** A side's combat groups, its armies added together. */
export const sideGroups = (armies: Army[] | undefined, side: Pick<BattleSide, 'armyIds'>): ArmyGroups => addGroups(...sideArmies(armies, side).map((a) => a.groups));

/** A side's size for the Weight of Numbers: its fighting groups, baggage left out (the reading at the head of this file). */
export const sideSize = (armies: Army[] | undefined, side: Pick<BattleSide, 'armyIds'>) => fightingGroups(sideGroups(armies, side));

/** The −1 a unit of baggage short to the side's leaders' totals from Leadership (line 4086), the side's armies counted together. */
export const sideLeadershipPenalty = (armies: Army[] | undefined, side: Pick<BattleSide, 'armyIds'>) => 0 - baggageShort(sideGroups(armies, side)) || 0;

/**
 * The Weight of Numbers, from the troupe's side (line 4252): the ratio of the larger army to the smaller,
 * rounded down, read on the table; + when the troupe outnumbers the enemy, − when outnumbered. An army
 * facing none has the table's greatest.
 */
export function weightOfNumbers(troupe: number, enemy: number): { bonus: number; ratio: string } {
  const big = Math.max(troupe, enemy);
  const small = Math.min(troupe, enemy);
  if (big === 0) return { bonus: 0, ratio: 'no armies' };
  const r = small === 0 ? Infinity : big / small;
  const row = WEIGHT_OF_NUMBERS.find((w) => r >= w.ratio) ?? WEIGHT_OF_NUMBERS.at(-1)!;
  const sign = troupe >= enemy ? 1 : -1;
  return { bonus: sign * row.bonus, ratio: row.bonus ? (troupe >= enemy ? row.label : row.label.split(':').reverse().join(':')) : '1:1' };
}

/** The battle's Weight of Numbers now, the armies as they stand after the losses so far ("should be recalculated", line 4260). */
export function battleWeight(armies: Army[] | undefined, b: Pick<Battle, 'troupe' | 'enemy'>) {
  const t = sideSize(armies, b.troupe);
  const e = sideSize(armies, b.enemy);
  return { troupe: t, enemy: e, ...weightOfNumbers(t, e) };
}

// ------------------------------------------------------------------------------ Leaders

/** A leader's scores: read from their sheet, or as entered for one the storyguide plays. */
export interface LeaderScores {
  int: number;
  areaLore: number;
  presence: number;
  leadership: number;
  stamina: number;
}

const ability = (d: DerivedCharacter, id: string) => d.abilities.filter((a) => a.abilityId === id).reduce((m, a) => Math.max(m, a.total), 0);

export function sheetScores(d: DerivedCharacter): LeaderScores {
  return { int: d.characteristics.Int.value, areaLore: ability(d, 'area-lore'), presence: d.characteristics.Pre.value, leadership: ability(d, 'leadership'), stamina: d.characteristics.Sta.value };
}

export const enteredScores = (l: BattleLeader): LeaderScores => ({ int: l.int ?? 0, areaLore: l.areaLore ?? 0, presence: l.presence ?? 0, leadership: l.leadership ?? 0, stamina: 0 });

/** A stress roll of a total, kept as a BattleRoll. A botch is a total of 0 (the reading at the head of this file). */
export function battleRoll(who: { name: string; characterId?: string }, parts: Part[], botchDice: number, ease?: number, rng: Rng = defaultRng): BattleRoll {
  const r = stressDie(botchDice, rng);
  const botch = r.botches > 0;
  const total = botch ? 0 : sum(parts) + r.value;
  return {
    who: who.name, ...(who.characterId ? { characterId: who.characterId } : {}), parts: parts.filter((p) => p.value || p.label !== 'Baggage short'), die: r.value, dieText: describeStress(r), botch, total,
    ...(ease !== undefined ? { ease, ok: !botch && total >= ease } : {}),
  };
}

/** "Deployment Total: Intelligence + Area Lore + Stress Die" (line 4219). */
export const deploymentParts = (s: LeaderScores): Part[] => [
  { label: 'Intelligence', value: s.int },
  { label: 'Area Lore', value: s.areaLore },
];

/** Presence + Leadership, less the baggage's penalty: the Morale roll (line 5796), the rally (line 5831), assuming leadership (line 5854). */
export const leaderParts = (s: LeaderScores, penalty: number): Part[] => [
  { label: 'Presence', value: s.presence },
  { label: 'Leadership', value: s.leadership },
  { label: 'Baggage short', value: penalty },
];

/** The Deployment Total a side uses: the commander's own, once rolled, else the lieutenant's (line 4221). */
export const deploymentOf = (side: BattleSide): BattleRoll | undefined => side.deployment?.commander ?? side.deployment?.lieutenant;

/** A side's Deployment Total with the magnitude of its magic on the ground (line 4246). */
export const sideDeployment = (side: BattleSide) => {
  const d = deploymentOf(side);
  return d ? d.total + (side.magic ?? 0) : undefined;
};

/** "Territorial Advantage: Deployment Total – Enemy Deployment Total" (line 4240), from the troupe's side; none until both have rolled. */
export function territorialAdvantage(b: Pick<Battle, 'troupe' | 'enemy'>): number | undefined {
  const t = sideDeployment(b.troupe);
  const e = sideDeployment(b.enemy);
  return t === undefined || e === undefined ? undefined : t - e;
}

// ------------------------------------------------------------------------------ Events

/** The Battle Ease Factor of the nth event (from 0): Engaged, then Advantage or Setback, then Imminent Victory or Defeat (line 4270). */
export const stageEase = (index: number) => BATTLE_STAGES[Math.min(index, BATTLE_STAGES.length - 1)].ease;

/** "Event Bonus: Maneuver + Enemy + Size" (line 4284). */
export const eventBonus = (m: ManeuverId, s: EventSizeId, e: EventEnemyId) => MANEUVER_BY_ID.get(m)!.value + SIZE_BY_ID.get(s)!.value + ENEMY_BY_ID.get(e)!.value;

export interface EventInput {
  stamina: number;
  leadership: number;
  /** the Territorial Advantage, 0 until both sides have deployed */
  advantage: number;
  weight: number;
  maneuver: ManeuverId;
  size: EventSizeId;
  enemy: EventEnemyId;
  /** the troupe gave up the initiative: +1 (line 4288) */
  surrendered?: boolean;
  /** −1 for each unit of baggage short, on totals from Leadership (line 4086) */
  baggage: number;
}

/** "Event Total: Stamina + Leadership + Territorial Advantage + Weight of Numbers Bonus + Event Bonus" (line 4282). */
export function eventTotal(i: EventInput): { total: number; parts: Part[] } {
  const parts: Part[] = [
    { label: 'Stamina', value: i.stamina },
    { label: 'Leadership', value: i.leadership },
    ...(i.baggage ? [{ label: 'Baggage short', value: i.baggage }] : []),
    { label: 'Territorial Advantage', value: i.advantage },
    { label: 'Weight of Numbers', value: i.weight },
    { label: `Maneuver: ${MANEUVER_BY_ID.get(i.maneuver)!.label}`, value: MANEUVER_BY_ID.get(i.maneuver)!.value },
    { label: `Enemy: ${ENEMY_BY_ID.get(i.enemy)!.label}`, value: ENEMY_BY_ID.get(i.enemy)!.value },
    { label: `Size: ${SIZE_BY_ID.get(i.size)!.label}`, value: SIZE_BY_ID.get(i.size)!.value },
    ...(i.surrendered ? [{ label: 'Initiative given up', value: 1 }] : []),
  ];
  return { total: sum(parts), parts };
}

/** The smallest Event Bonus that reaches the Ease Factor with the rest of the total (the book's example, line 4286). */
export const bonusNeeded = (i: Omit<EventInput, 'maneuver' | 'size' | 'enemy'>, ease: number) =>
  Math.max(0, ease - (i.stamina + i.leadership + i.baggage + i.advantage + i.weight + (i.surrendered ? 1 : 0)));

/** "A character may choose a combination … not sufficient to exceed the Battle Ease Factor … but the players have no hope of winning the event overall" (line 4280). */
export const canWin = (e: Pick<BattleEvent, 'total' | 'ease'>) => e.total >= e.ease;

/** A new event, its total as it stands as it begins. */
export function beginEvent(x: Omit<BattleEvent, 'uid' | 'total' | 'parts'> & { input: EventInput }): BattleEvent {
  const { input, ...rest } = x;
  const t = eventTotal(input);
  return { uid: uid(), ...rest, total: t.total, parts: t.parts };
}

// ------------------------------------------------------------------------------ Wounds and attrition

/**
 * "the defeated side loses a number of combat groups equal to the event's Size characteristic multiplied by
 * the winning side's Weight of Numbers bonus (if positive)" (line 4336). `weight` is the troupe's.
 */
export function attritionCount(e: Pick<BattleEvent, 'size' | 'weight'>, troupeWon: boolean): number {
  const winner = troupeWon ? e.weight : -e.weight;
  return winner > 0 ? SIZE_BY_ID.get(e.size)!.value * winner : 0;
}

/**
 * Which groups the defeated side loses: of the Enemy's kind (line 4336), then the side's most numerous
 * fighting groups, taken from its largest army first. Does not change the armies.
 */
export function chooseLosses(armies: Army[], enemy: EventEnemyId, n: number): { taken: { armyId: string; kind: UnitKind; n: number }[]; short: number } {
  const left = new Map(armies.map((a) => [a.id, { ...a.groups }]));
  const total = (k: UnitKind) => [...left.values()].reduce((t, g) => t + (g[k] ?? 0), 0);
  const preferred = ENEMY_BY_ID.get(enemy)!.kinds;
  const rest = FIGHTING_KINDS.filter((k) => !preferred.includes(k));
  const taken: { armyId: string; kind: UnitKind; n: number }[] = [];
  let need = n;
  const takeOne = (kinds: readonly UnitKind[]) => {
    const k = [...kinds].sort((a, b) => total(b) - total(a))[0];
    if (!k || total(k) === 0) return false;
    const [id, g] = [...left.entries()].sort((a, b) => (b[1][k] ?? 0) - (a[1][k] ?? 0))[0];
    g[k] = (g[k] ?? 0) - 1;
    const t = taken.find((x) => x.armyId === id && x.kind === k);
    if (t) t.n += 1;
    else taken.push({ armyId: id, kind: k, n: 1 });
    return true;
  };
  while (need > 0 && (takeOne(preferred) || takeOne(rest))) need -= 1;
  return { taken, short: need };
}

/** Take the losses from the armies. Changes them. */
export function applyLosses(armies: Army[], taken: { armyId: string; kind: UnitKind; n: number }[]): void {
  for (const t of taken) {
    const a = armies.find((x) => x.id === t.armyId);
    if (a) a.groups[t.kind] = Math.max(0, (a.groups[t.kind] ?? 0) - t.n);
  }
}

/**
 * The event's result: won or lost, and the defeated side's losses taken from its armies. Changes the
 * event and the armies (the saga's, to be saved). A result already given is not given again.
 */
export function eventResult(b: Battle, armies: Army[], e: BattleEvent, won: boolean): string[] {
  if (e.won !== undefined) return [];
  if (won && !canWin(e)) return [`${e.name}’s Event Total ${e.total} is short of ${e.ease}: the event cannot be won.`];
  e.won = won;
  const loser = won ? 'enemy' : 'troupe';
  const n = attritionCount(e, won);
  const out = [won ? `${e.name} wins the event.` : `${e.name} loses the event.`];
  if (n > 0) {
    const mine = sideArmies(armies, b[loser]);
    const l = chooseLosses(mine, e.enemy, n);
    applyLosses(armies, l.taken);
    e.losses = { side: loser, taken: l.taken, short: l.short };
    const name = (id: string) => mine.find((a) => a.id === id)?.name ?? 'an army';
    out.push(
      `Elsewhere on the field ${loser === 'enemy' ? 'the enemy' : 'the troupe’s side'} loses ${n} combat group${n === 1 ? '' : 's'} (Size ${SIZE_BY_ID.get(e.size)!.value} × Weight of Numbers ${Math.abs(e.weight)}): ${
        l.taken.map((t) => `${t.n} of ${t.kind} from ${name(t.armyId)}`).join(', ') || 'none left to lose'
      }${l.short ? `, and ${l.short} more it has not got` : ''}.`,
    );
  } else out.push('No groups are lost elsewhere on the field: the winner had no Weight of Numbers, or the Size is Lesser.');
  out.push(`${b[loser].commander.name || 'The losing commander'} rolls Morale against ${ATTRITION_MORALE_EASE}.`);
  return out;
}

/** The side that lost an event, which rolls Morale. */
export const eventLoser = (e: BattleEvent): 'troupe' | 'enemy' | undefined => (e.won === undefined ? undefined : e.won ? 'enemy' : 'troupe');

const ORDER: SideOrder[] = ['steady', 'disordered', 'routed'];

/** The losing commander's Morale roll after an event: a failure leaves a rally due at the next event (line 4338). Changes the event and the side. */
export function noteMorale(side: BattleSide, e: BattleEvent, roll: BattleRoll): string {
  e.morale = roll;
  if (roll.ok) return `${roll.who} holds the army together (${roll.total} against ${roll.ease}).`;
  side.rallyDue = true;
  return `${roll.who} fails the Morale roll (${roll.botch ? 'a botch' : roll.total} against ${roll.ease}): rally at the start of the next event, or the army falls into disorder.`;
}

/**
 * A rally (line 4338, Ease Factor 9): success restores the side a step (line 5829), failure leaves it
 * disordered, or routed if it was disordered already (line 5794). Changes the side, and the event it is
 * made at, if one.
 */
export function noteRally(side: BattleSide, roll: BattleRoll, e?: BattleEvent): string {
  if (e) e.rally = roll;
  // a rally owed after a failed Morale roll worsens the army when it fails; one made by choice, to bring a
  // disordered army back (line 5827), leaves it as it was
  const due = !!side.rallyDue;
  side.rallyDue = false;
  const at = ORDER.indexOf(side.order ?? 'steady');
  side.order = ORDER[Math.max(0, Math.min(ORDER.length - 1, at + (roll.ok ? -1 : due ? 1 : 0)))];
  if (!roll.ok && !due) return `${roll.who} fails to rally (${roll.botch ? 'a botch' : roll.total} against ${roll.ease}): the army is still ${side.order}.`;
  if (roll.ok) return `${roll.who} rallies the army: it is ${side.order}.`;
  return side.order === 'routed'
    ? `${roll.who} fails to rally (${roll.botch ? 'a botch' : roll.total} against ${roll.ease}): the army routs, each group fleeing the field.`
    : `${roll.who} fails to rally (${roll.botch ? 'a botch' : roll.total} against ${roll.ease}): the army is disordered. A trained group fights as an untrained one, an untrained one lands only half its blows.`;
}

/** What a side's order means for its groups in the events (lines 5813 and 5823). */
export const ORDER_TEXT: Record<SideOrder, string> = {
  steady: 'in order',
  disordered: 'disordered: a trained group fights as an untrained one, and an untrained one lands only half its blows',
  routed: 'routed: its groups try to disengage and flee',
};

// ------------------------------------------------------------------------------ Victory and aftermath

export function eventsTally(b: Pick<Battle, 'events'>) {
  return { won: b.events.filter((e) => e.won === true).length, lost: b.events.filter((e) => e.won === false).length, open: b.events.filter((e) => e.won === undefined).length };
}

/** The likelier outcome, for the troupe to decide on: a side routed loses; else the more events won. */
export function likelyOutcome(b: Pick<Battle, 'events' | 'troupe' | 'enemy'>): Battle['outcome'] {
  if (b.enemy.order === 'routed' && b.troupe.order !== 'routed') return 'won';
  if (b.troupe.order === 'routed' && b.enemy.order !== 'routed') return 'lost';
  const t = eventsTally(b);
  return t.won > t.lost ? 'won' : t.lost > t.won ? 'lost' : 'truce';
}

export const OUTCOME_TEXT: Record<NonNullable<Battle['outcome']>, string> = {
  won: 'Victory: the objective is achieved',
  lost: 'Defeat: the enemy holds the field',
  truce: 'Neither: a truce at nightfall, the dead and wounded collected',
};

/** "one Confidence Point for each successful battlefield event whether they took part in that event or not" (line 4448), for the victors. */
export const victoryConfidence = (b: Pick<Battle, 'events' | 'outcome'>) => (b.outcome === 'won' ? eventsTally(b).won : 0);

/** Who has Confidence: not a grog (DE, Confidence). */
export const hasConfidence = (c: Pick<Character, 'type'>) => c.type !== 'grog';

/**
 * Experience toward a Reputation, as an Ability (DE line 16477: "Treat the Reputation as an Ability"). One
 * not yet held starts at 1, "by doing something noteworthy in front of witnesses". Changes `c`.
 */
export function gainReputation(c: Character, text: string, scope: string, xp: number): Reputation {
  const key = text.trim().toLowerCase();
  let r = c.reputations.find((x) => x.text.trim().toLowerCase() === key);
  if (!r) {
    r = { uid: uid(), text: text.trim(), scope, score: 1, points: abilityXpForScore(1) };
    c.reputations.push(r);
    return r;
  }
  r.points = (r.points ?? abilityXpForScore(Math.max(0, r.score))) + xp;
  r.score = Math.max(r.score, abilityScoreFromXp(r.points));
  return r;
}

/**
 * After treatment: "those with total wound penalties of –6 or greater cannot travel while those with –3 or
 * greater can travel but cannot maintain pace with the army" (line 4450).
 */
export function afterTreatment(woundPenalty: number): 'stays' | 'slow' | 'marches' {
  if (woundPenalty <= -6) return 'stays';
  if (woundPenalty <= -3) return 'slow';
  return 'marches';
}

/** The Chronicle's telling of a battle fought in the season. */
export function battleTold(b: Battle, armies: Army[] | undefined): string {
  // a name inside the sentence: "At the ford", "met the raiders"
  const inner = (n: string) => n.replace(/^The /, 'the ');
  const t = sideArmies(armies, b.troupe).map((a) => inner(a.name));
  const e = sideArmies(armies, b.enemy).map((a) => inner(a.name));
  const head = `At ${inner(b.name) || 'the battle'}${b.objective ? (/^to /i.test(b.objective.trim()) ? `, fought ${b.objective.trim().replace(/^to /i, 'to ')}` : ` (${b.objective.trim()})`) : ''}, ${t.length ? t.join(' and ') : 'the troupe’s side'} met ${e.length ? e.join(' and ') : 'the enemy'}.`;
  const events = b.events
    .filter((x) => x.won !== undefined)
    .map((x) => `${x.name} ${x.won ? 'won' : 'lost'} ${eventPhrase(x)}.`);
  const end = b.outcome === 'won' ? 'The day was won.' : b.outcome === 'lost' ? 'The day was lost.' : b.outcome === 'truce' ? 'Night fell with neither side the victor.' : '';
  return [head, ...events, end].filter(Boolean).join(' ');
}

const MANEUVER_PHRASE: Record<ManeuverId, string> = { defend: 'the defense', attack: 'the attack', gauntlet: 'a run through the enemy', take: 'the taking', heroic: 'a heroic stand' };
const ENEMY_PHRASE: Record<EventEnemyId, string> = { inexpensive: 'levies', standard: 'the enemy foot', expensive: 'the enemy knights', special: 'the enemy’s best', baggage: 'the enemy baggage' };
function eventPhrase(e: BattleEvent): string {
  return `${MANEUVER_PHRASE[e.maneuver]} against ${ENEMY_PHRASE[e.enemy]}`;
}

/** A new battle, the troupe's standing armies against the enemy's. */
export function newBattle(armies: Army[] | undefined, when: { year: number; season: Battle['season'] }, id: string): Battle {
  const standing = (armies ?? []).filter((a) => !a.draft && !a.disbanded);
  return {
    id, name: '', year: when.year, season: when.season, heroes: [], events: [],
    troupe: { armyIds: standing.filter((a) => a.side === 'troupe').map((a) => a.id), commander: { name: '' } },
    enemy: { armyIds: standing.filter((a) => a.side === 'enemy').map((a) => a.id), commander: { name: '' } },
  };
}
