// Massed combat (Lords of Men, Chapter Eight), part one: raising an army. What a lord's vassals bring
// (the Vassals table, line 4098), the allies an Affinity roll draws (line 4114 and the Allied Troops
// Table, line 4138), the mercenaries a budget hires (lines 4132 and 4179), the baggage an army needs
// (line 4086), and the record kept for the battle (engine/armyTypes.ts). The book's tables are in
// data/battle.ts.
//
// Where the book leaves a choice open, the toolkit's reading, each said again where it is used:
// - Infantry & Archers are one column of the Vassals table. They are split evenly, an odd group to the
//   infantry, as the captain's mixture looks for as many archers as infantry (line 4084).
// - Baggage is not among the "ten units" it is counted against, nor priced: an army is raised with the
//   baggage it needs, and a shortfall comes later, "if, for example, baggage units are lost in battle"
//   (line 4086). The army's size in combat groups leaves the baggage out.
// - The Allied Troops Table's proportion multiplies each column of the lord's own vassal army, before
//   scutage (line 4116), rounded down: a part of a group is no group.
// - A lord who borrows against their wealth (line 4177) spends the budget of the wealth they become,
//   and the loan besides.
// - "Social Virtue" in the Affinity modifiers is a Social Status Virtue: Lords of Men's own table of
//   them (line 1114) names Landed Noble as a Major Social Virtue and Knight as a Minor one.

import {
  ALLIED_TROOPS, AFFINITY_MODIFIERS, CAPTAINS_MIXTURE, FIGHTING_KINDS, MERCENARY_BUDGET, SCUTAGE_PER_KNIGHT, UNIT_KIND_BY_ID, UNIT_KINDS, VASSAL_ROWS,
  type AffinityModifierId, type AlliedProportion, type NobleTitle, type UnitKind, type VassalRow, type Wealth,
} from '../data/battle';
import type { AffinityRoll, Army, ArmyGroups, ArmyLord, ArmySource } from './armyTypes';
import type { DerivedCharacter } from './character/derive';
import { defaultRng, simpleDie, type Rng } from './dice';
import type { Part } from './magic';
import type { Character, Covenant, Saga, Season } from './types';

// ------------------------------------------------------------------------------ Counting groups

const n = (x: number | undefined) => (x !== undefined && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0);

/** Groups of several sources added together. */
export function addGroups(...gs: ArmyGroups[]): ArmyGroups {
  const out: ArmyGroups = {};
  for (const g of gs) for (const k of UNIT_KINDS) if (n(g[k])) out[k] = (out[k] ?? 0) + n(g[k]);
  return out;
}

/** The army's size in combat groups: its fighting groups, baggage left out (line 4086 counts baggage against the rest). */
export const fightingGroups = (g: ArmyGroups) => FIGHTING_KINDS.reduce((t, k) => t + n(g[k]), 0);

/** "For every ten units in an army (rounded up) the army also needs one unit of baggage." (LoM line 4086) */
export const baggageNeeded = (g: ArmyGroups) => Math.ceil(fightingGroups(g) / 10);

/** Units of baggage fewer than the army needs. */
export const baggageShort = (g: ArmyGroups) => Math.max(0, baggageNeeded(g) - n(g.baggage));

/** "the characters leading the army suffer a –1 penalty to any totals based on their Leadership Ability" for each unit of baggage short (line 4086). */
export const leadershipPenalty = (g: ArmyGroups) => -baggageShort(g);

/** Infantry & Archers, one column of the Vassals table, split evenly: an odd group goes to the infantry. */
export function splitFoot(foot: number): { infantry: number; archers: number } {
  const archers = Math.floor(n(foot) / 2);
  return { infantry: n(foot) - archers, archers };
}

/** "Groups of knights, serjeants, and infantry are treated as trained groups, while archer, levy, and baggage units are untrained" (line 4456). */
export const trainedKind = (k: UnitKind) => !!UNIT_KIND_BY_ID.get(k)?.trained;

/** How the army's fighting groups stand against a captain's mixture, for every ten units (line 4084). */
export function mixture(g: ArmyGroups): { label: string; per10: number; wanted: number }[] {
  const total = fightingGroups(g);
  const per10 = (x: number) => (total ? Math.round((x * 100) / total) / 10 : 0);
  return [
    { label: 'cavalry', per10: per10(n(g.knights) + n(g.serjeants)), wanted: CAPTAINS_MIXTURE.cavalry },
    { label: 'archers', per10: per10(n(g.archers)), wanted: CAPTAINS_MIXTURE.archers },
    { label: 'infantry', per10: per10(n(g.infantry)), wanted: CAPTAINS_MIXTURE.infantry },
    { label: 'levies', per10: per10(n(g.levies)), wanted: CAPTAINS_MIXTURE.levies },
  ];
}

/** "4 groups of knights, 10 of infantry and 2 of baggage" */
export function groupsText(g: ArmyGroups): string {
  const parts = UNIT_KINDS.filter((k) => n(g[k])).map((k, i) => `${n(g[k])} ${i === 0 ? `group${n(g[k]) === 1 ? '' : 's'} of ` : 'of '}${UNIT_KIND_BY_ID.get(k)!.label.toLowerCase()}`);
  if (!parts.length) return 'no combat groups';
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

// ------------------------------------------------------------------------------ The lord

/** A character who can raise vassals: one with the Landed Noble Virtue (the Vassals table's least rank). */
export const isLord = (c: Pick<Character, 'virtues'>) => c.virtues.some((v) => v.defId === 'landed-noble');

/** The lord's wealth: Wealthy, Poor, or neither (DE: the Wealthy Virtue and the Poor Flaw). */
export function wealthOf(c: Pick<Character, 'virtues'>): Wealth {
  if (c.virtues.some((v) => v.defId === 'wealthy')) return 'wealthy';
  if (c.virtues.some((v) => v.defId === 'poor-flaw')) return 'poor';
  return 'average';
}

/** The Vassals table's row for a rank and wealth: a Landed Noble's row turns on their wealth, the others' do not. */
export function vassalRow(title: NobleTitle, wealth: Wealth): VassalRow {
  if (title === 'landed-noble') return wealth === 'wealthy' ? VASSAL_ROWS['wealthy-landed'] : VASSAL_ROWS['poor-landed'];
  return VASSAL_ROWS[title];
}

/** What the lord's household and vassals bring: the table's row, levies only on home ground (line 4098). */
export function vassalForces(title: NobleTitle, wealth: Wealth, homeGround: boolean): ArmyGroups {
  const r = vassalRow(title, wealth);
  return addGroups({ knights: r.knights, serjeants: r.serjeants, ...splitFoot(r.foot), levies: homeGround ? r.levies : 0 });
}

/** Knights' groups that pay scutage instead of mustering, and the pounds they bring: five knights a group at 2 £ each (LoM line 943). */
export const scutagePounds = (knightGroups: number) => n(knightGroups) * 5 * SCUTAGE_PER_KNIGHT;

// ------------------------------------------------------------------------------ Affinity

/** The proportion the Allied Troops Table gives a total (line 4138); none below 6. */
export const alliedProportion = (total: number): AlliedProportion | undefined => ALLIED_TROOPS.find((a) => total >= a.total);

/**
 * The allies drawn to the lord's banner: their own vassal army ("before scutage or mercenaries are
 * considered", line 4116) multiplied by the proportion, each column rounded down.
 */
export function alliedForces(core: ArmyGroups, mult: number): ArmyGroups {
  if (!(mult > 0)) return {};
  const f = (x: number | undefined) => Math.floor(n(x) * mult);
  return addGroups({ knights: f(core.knights), serjeants: f(core.serjeants), ...splitFoot(f(n(core.infantry) + n(core.archers))), levies: f(core.levies) });
}

export interface AffinityInput {
  presence: number;
  leadership: number;
  /** the Affinity bonus (LoM line 1038) */
  bonus: number;
  /** "halved (round down) if the area is divided between two warring affinities" (line 1051) */
  divided?: boolean;
  mods: Part[];
}

/** Presence + Leadership + Affinity + the modifiers: the Affinity roll's total before its simple die (line 4118). */
export function affinityTotal(i: AffinityInput): { total: number; parts: Part[] } {
  const bonus = i.divided ? Math.floor(i.bonus / 2) : i.bonus;
  const parts: Part[] = [
    { label: 'Presence', value: i.presence },
    { label: 'Leadership', value: i.leadership },
    { label: i.divided ? 'Affinity (halved: a divided area)' : 'Affinity', value: bonus },
    ...i.mods.filter((m) => m.value),
  ];
  return { total: parts.reduce((t, p) => t + p.value, 0), parts };
}

/** The Affinity roll: "a Presence + Leadership + Affinity score simple roll", its proportion from the Allied Troops Table. */
export function rollAffinity(i: AffinityInput, rng: Rng = defaultRng): AffinityRoll {
  const t = affinityTotal(i);
  const die = simpleDie(rng).value;
  const total = t.total + die;
  return { die, total, parts: [...t.parts, { label: 'Simple die', value: die }], mult: alliedProportion(total)?.mult ?? 0 };
}

const SEASONS: Season[] = ['Spring', 'Summer', 'Autumn', 'Winter'];
const seasonIndex = (year: number, season: Season) => year * 4 + SEASONS.indexOf(season);

/** The key an army's lord is known by, to find the armies the same lord raised before. */
export const lordKey = (l: ArmyLord) => (l.characterId ? `c:${l.characterId}` : l.covenantId ? `v:${l.covenantId}` : `n:${l.name.trim().toLowerCase()}`);

export interface AffinityContext {
  saga: Pick<Saga, 'currentYear' | 'currentSeason' | 'armies'>;
  lord: ArmyLord;
  wealth: Wealth;
  /** the lord's sheet, where there is one */
  d?: DerivedCharacter;
  /** a lord with no sheet: their rank is a Major Social Status Virtue (Landed Noble, or Great Noble's two) */
  title?: NobleTitle;
}

/** One of the book's suggested modifiers, and whether the toolkit finds it true from what it keeps. */
export interface AffinityModifier {
  id: AffinityModifierId;
  label: string;
  mod: number;
  /** the toolkit reads it from the season, the sheet or the saga's armies */
  on: boolean;
  /** what it was read from */
  why?: string;
}

/**
 * The Affinity roll's suggested modifiers (line 4149), those the toolkit can tell already ticked: the
 * season, the lord's Virtues and Flaws, and the armies the same lord raised before. The troupe ticks
 * the rest, and may untick any.
 */
export function affinityModifiers(x: AffinityContext): AffinityModifier[] {
  const { currentYear: year, currentSeason: season } = x.saga;
  const now = seasonIndex(year, season);
  const mine = (x.saga.armies ?? []).filter((a) => lordKey(a.lord) === lordKey(x.lord));
  const prev = mine.find((a) => seasonIndex(a.year, a.season) === now - 1);
  const earlier = mine.find((a) => a.year === year && seasonIndex(a.year, a.season) <= now && seasonIndex(a.year, a.season) !== now - 1);
  const has = (id: string) => !!x.d?.virtues.some((v) => v.cv.defId === id);
  const social = (kind: 'virtue' | 'flaw', size: 'Major' | 'Minor') =>
    x.d ? x.d.tally.socialStatuses.filter((v) => v.def?.kind === kind && v.cv.size === size).map((v) => v.name) : kind === 'virtue' && size === 'Major' && x.title ? [x.title === 'landed-noble' ? 'Landed Noble' : 'Great Noble'] : [];
  const read: Partial<Record<AffinityModifierId, string | false>> = {
    winter: season === 'Winter' && 'the season is Winter',
    // the harvest is August and September (LoM line 3942); the toolkit's Chronicle brings it in in Autumn
    harvest: season === 'Autumn' && 'the harvest is brought in in Autumn',
    'previous-season': !!prev && `${prev.name}, ${prev.season} ${prev.year}`,
    'same-year': !prev && !!earlier && `${earlier.name}, ${earlier.season} ${earlier.year}`,
    wealthy: x.wealth === 'wealthy' && 'Wealthy',
    poor: x.wealth === 'poor' && 'Poor',
    inspirational: has('inspirational') && 'Inspirational, on the sheet',
    'difficult-underlings': has('difficult-underlings-flaw') && 'Difficult Underlings, on the sheet',
    'major-social-virtue': social('virtue', 'Major').join(', ') || false,
    'minor-social-virtue': social('virtue', 'Minor').join(', ') || false,
    'minor-social-flaw': social('flaw', 'Minor').join(', ') || false,
    'major-social-flaw': social('flaw', 'Major').join(', ') || false,
  };
  return AFFINITY_MODIFIERS.map((m) => {
    const why = read[m.id];
    return { ...m, on: !!why, ...(why ? { why } : {}) };
  });
}

// ------------------------------------------------------------------------------ Mercenaries

/** What a group of each kind costs to hire (LoM line 4179), in Mythic Pounds; baggage is not for hire. */
export const hireCost = (g: ArmyGroups) => FIGHTING_KINDS.reduce((t, k) => t + n(g[k]) * (UNIT_KIND_BY_ID.get(k)!.price ?? 0), 0);

/** The Mercenary Budget table (line 4170): what a noble of the rank and wealth may spend on mercenaries. */
export const mercenaryBudget = (title: NobleTitle, wealth: Wealth) => MERCENARY_BUDGET[title][wealth];

export interface LoanOption {
  id: 'average-to-poor' | 'wealthy-to-average' | 'wealthy-to-poor';
  becomes: Wealth;
  /** the pounds borrowed */
  pounds: number;
  text: string;
}

/**
 * Borrowing against the lord's income (line 4177): a Poor lord may not; an average one may become Poor
 * and borrow five times the average budget; a Wealthy one may become average and gain five times the
 * difference between the Wealthy and average budgets, or become Poor and borrow five times the Wealthy one.
 */
export function loanOptions(title: NobleTitle, wealth: Wealth): LoanOption[] {
  const b = MERCENARY_BUDGET[title];
  if (wealth === 'average') return [{ id: 'average-to-poor', becomes: 'poor', pounds: 5 * b.average, text: `Become Poor and borrow ${5 * b.average} £ (five times the average budget)` }];
  if (wealth === 'wealthy')
    return [
      { id: 'wealthy-to-average', becomes: 'average', pounds: 5 * (b.wealthy - b.average), text: `Become average and gain ${5 * (b.wealthy - b.average)} £ (five times the Wealthy budget less the average)` },
      { id: 'wealthy-to-poor', becomes: 'poor', pounds: 5 * b.wealthy, text: `Become Poor and borrow ${5 * b.wealthy} £ (five times the Wealthy budget)` },
    ];
  return [];
}

/** The pounds a lord may spend on mercenaries: the budget of the wealth they have (or become, borrowing), a loan, and scutage taken. */
export function budgetFor(title: NobleTitle, wealth: Wealth, loan?: LoanOption, scutage = 0): { pounds: number; parts: Part[] } {
  const w = loan?.becomes ?? wealth;
  const parts: Part[] = [{ label: `Mercenary budget (${w})`, value: mercenaryBudget(title, w) }];
  if (loan) parts.push({ label: 'Borrowed', value: loan.pounds });
  if (scutage) parts.push({ label: 'Scutage', value: scutage });
  return { pounds: parts.reduce((t, p) => t + p.value, 0), parts };
}

// ------------------------------------------------------------------------------ A covenant's soldiers

/** The kind of unit a covenant's soldiers fight as (engine/covenfolk.ts SOLDIER_KINDS; Covenants ch.2's Residents Boons). */
export const SOLDIER_UNIT: Record<string, UnitKind> = {
  veteran: 'infantry', crossbow: 'archers', criminals: 'infantry', cavalry: 'serjeants', 'heavy-cavalry': 'knights', missile: 'archers', hunters: 'archers', peasants: 'levies', other: 'infantry',
};

/** A covenant's own soldiers as combat groups of five, and the soldiers left over who make no full group. */
export function covenantSoldierGroups(cov: Pick<Covenant, 'finances'>): { groups: ArmyGroups; spare: number } {
  const men: Partial<Record<UnitKind, number>> = {};
  for (const s of cov.finances.soldiers ?? []) {
    const k = SOLDIER_UNIT[s.kind] ?? 'infantry';
    men[k] = (men[k] ?? 0) + n(s.count);
  }
  const groups: ArmyGroups = {};
  let spare = 0;
  for (const [k, m] of Object.entries(men) as [UnitKind, number][]) {
    if (Math.floor(m / 5)) groups[k] = Math.floor(m / 5);
    spare += m % 5;
  }
  return { groups, spare };
}

// ------------------------------------------------------------------------------ The record

export interface ArmyPlan {
  name: string;
  lord: ArmyLord;
  side: Army['side'];
  title?: NobleTitle;
  wealth?: Wealth;
  homeGround?: boolean;
  /** what each source brings */
  parts: { source: ArmySource; groups: ArmyGroups }[];
  affinity?: AffinityRoll;
  hired?: Army['hired'];
}

/** The army as raised, with the baggage it needs (line 4086). */
export function raiseArmy(p: ArmyPlan, when: { year: number; season: Season }, id: string): Army {
  const raised = p.parts.map((x) => ({ source: x.source, groups: addGroups(x.groups) })).filter((x) => fightingGroups(x.groups));
  const fighting = addGroups(...raised.map((x) => x.groups));
  const baggage = baggageNeeded(fighting);
  if (baggage) raised.push({ source: 'baggage', groups: { baggage } });
  return {
    id, name: p.name.trim() || `${p.lord.name || 'The lord'}’s army`, lord: p.lord, side: p.side,
    ...(p.title ? { title: p.title } : {}), ...(p.wealth ? { wealth: p.wealth } : {}), ...(p.homeGround !== undefined ? { homeGround: p.homeGround } : {}),
    year: when.year, season: when.season,
    groups: addGroups(fighting, { baggage }), raised,
    ...(p.affinity ? { affinity: p.affinity } : {}), ...(p.hired ? { hired: p.hired } : {}),
  };
}

/** The Chronicle's sentence for an army raised in the season (the troupe's side only). */
export function armyTold(a: Army): string {
  const g = fightingGroups(a.groups);
  const allies = a.raised.some((r) => r.source === 'affinity' && fightingGroups(r.groups));
  const hired = a.raised.some((r) => r.source === 'mercenaries' && fightingGroups(r.groups));
  const from = [allies && 'Allies came to the banner', hired && `${allies ? 'm' : 'M'}ercenaries were hired`].filter(Boolean).join(', and ');
  const head = n(a.groups.knights) ? ', knights at its head' : '';
  const train = n(a.groups.baggage) ? `${head ? ' and' : ','} its baggage train behind` : '';
  return `${a.lord.name || 'A lord'} raised an army of ${g} combat group${g === 1 ? '' : 's'}${head}${train}.${from ? ` ${from}.` : ''}`;
}
