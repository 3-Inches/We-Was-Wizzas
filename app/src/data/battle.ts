// Massed combat (Lords of Men, Chapter Eight): raising an army. The kinds of unit and what they cost,
// the forces a lord's vassals bring, the allies an Affinity roll draws, and the mercenary budget.
// The rules are in engine/battle.ts; the battle itself (Heroic Endeavors, line 4209) comes later.

import type { SourceRef } from './types';

/** The kinds of combat group an army is counted in (LoM line 4078). Each group is five men (line 4454). */
export type UnitKind = 'knights' | 'serjeants' | 'infantry' | 'archers' | 'levies' | 'baggage';

/** The kinds a captain fields, in the book's order; baggage is the army's train, needed on top of them. */
export const FIGHTING_KINDS = ['knights', 'serjeants', 'infantry', 'archers', 'levies'] as const satisfies readonly UnitKind[];
export const UNIT_KINDS = [...FIGHTING_KINDS, 'baggage'] as const satisfies readonly UnitKind[];

/** The Enemy a battlefield event faces in these troops (line 4320), and the Value of the mercenary table (line 4183). */
export type UnitValue = 'expensive' | 'standard' | 'inexpensive';

/** One line of the Standard Combat Groups table (line 4458): a weapon the group fights with, and its figures. */
export interface UnitArms {
  weapon: string;
  init: number;
  atk: number;
  def: number;
  dam: number;
  soak: number;
}

export interface UnitKindDef {
  id: UnitKind;
  label: string;
  /** one group of them, for a sentence: "a group of knights" */
  one: string;
  /** what they are, in the toolkit's words (line 4078) */
  gloss: string;
  /** how the book prices and counts them; baggage has none */
  value?: UnitValue;
  /** Mythic Pounds to hire a group of them as mercenaries (line 4183); baggage is not for hire */
  price?: number;
  /** a trained group (line 4454): knights, serjeants and infantry; the others become trained after a season together */
  trained: boolean;
  /** mounted: the cavalry of the captain's mixture (line 4084) */
  cavalry?: boolean;
  /** the group's figures, each weapon it may fight with */
  arms: UnitArms[];
  /** its Group Bonus on the same table */
  groupBonus: number;
}

/**
 * The kinds of unit. "Knights are the best-armored and often the best-trained troops on the battlefield.
 * Serjeants are lighter cavalry." (LoM line 4078); the rest is the toolkit's summary of lines 4080 and 4454.
 */
export const UNIT_KIND_DEFS: UnitKindDef[] = [
  {
    id: 'knights', label: 'Knights', one: 'a group of knights', gloss: 'The best-armored and often the best-trained troops: heavy cavalry.', value: 'expensive', price: 15, trained: true, cavalry: true, groupBonus: 15,
    arms: [
      { weapon: 'Lance, Heater Shield (M)', init: 1, atk: 17, def: 16, dam: 6, soak: 10 },
      { weapon: 'Long sword, Heater Shield (M)', init: 2, atk: 16, def: 16, dam: 7, soak: 10 },
    ],
  },
  {
    id: 'serjeants', label: 'Serjeants', one: 'a group of serjeants', gloss: 'Lighter cavalry: professional soldiers kept by a noble or a wealthy master.', value: 'expensive', price: 5, trained: true, cavalry: true, groupBonus: 12,
    arms: [
      { weapon: 'Spear, Round Shield (M)', init: 2, atk: 12, def: 9, dam: 8, soak: 7 },
      { weapon: 'Long sword, Round Shield (M)', init: 1, atk: 10, def: 8, dam: 7, soak: 7 },
    ],
  },
  {
    id: 'infantry', label: 'Infantry', one: 'a group of infantry', gloss: 'Foot soldiers: the foundation every formation is built on.', value: 'standard', price: 2, trained: true, groupBonus: 9,
    arms: [
      { weapon: 'Poleaxe', init: 1, atk: 13, def: 7, dam: 13, soak: 5 },
      { weapon: 'Mace, Round Shield', init: 1, atk: 11, def: 9, dam: 10, soak: 5 },
    ],
  },
  {
    id: 'archers', label: 'Archers', one: 'a group of archers', gloss: 'Bowmen and crossbowmen, who give pause to the quickest and heaviest troops.', value: 'standard', price: 2, trained: false, groupBonus: 0,
    arms: [
      { weapon: 'Bow', init: 0, atk: 10, def: 6, dam: 8, soak: 1 },
      { weapon: 'Bow, Long', init: -1, atk: 11, def: 6, dam: 10, soak: 1 },
      { weapon: 'Crossbow', init: 6, atk: 12, def: 11, dam: 8, soak: 1 },
      { weapon: 'Hatchet, Buckler', init: 1, atk: 9, def: 6, dam: 6, soak: 1 },
    ],
  },
  {
    id: 'levies', label: 'Levies', one: 'a group of levies', gloss: 'Peasants drafted in haste and poorly equipped; the labor of a siege.', value: 'inexpensive', price: 1, trained: false, groupBonus: 0,
    arms: [
      { weapon: 'Spear, Round Shield', init: 3, atk: 6, def: 6, dam: 7, soak: 2 },
      { weapon: 'Knife', init: 1, atk: 5, def: 6, dam: 4, soak: 2 },
    ],
  },
  {
    id: 'baggage', label: 'Baggage', one: 'a unit of baggage', gloss: 'The train: cooks, clerks, wives, children, priests, surgeons and armorers. One unit for every ten in the army.', trained: false, groupBonus: 0,
    arms: [{ weapon: 'Bludgeon', init: -2, atk: 5, def: 1, dam: 5, soak: 3 }],
  },
];
export const UNIT_KIND_BY_ID = new Map(UNIT_KIND_DEFS.map((k) => [k.id, k]));

export const VALUE_LABEL: Record<UnitValue, string> = { expensive: 'expensive', standard: 'standard', inexpensive: 'inexpensive' };

/** "Among every ten units, a captain typically looks to field two units of cavalry, three of archers, three of infantry, and two of levies." (line 4084) */
export const CAPTAINS_MIXTURE = { cavalry: 2, archers: 3, infantry: 3, levies: 2 } as const;

// ------------------------------------------------------------------------------ Who raises it

/** A lord's rank, as the tables of Raising an Army set them out (lines 4098 and 4170). */
export type NobleTitle = 'landed-noble' | 'baron' | 'earl' | 'duke';
export type Wealth = 'poor' | 'average' | 'wealthy';

export interface NobleTitleDef {
  id: NobleTitle;
  label: string;
  /** what the rank is, in the toolkit's words */
  gloss: string;
  /** the Affinity bonus the rank usually has (LoM line 1038); a lord of the manor has none unless a banneret */
  affinity: number;
}

export const NOBLE_TITLES: NobleTitleDef[] = [
  { id: 'landed-noble', label: 'Landed Noble', gloss: 'A lord of the manor or a few manors: the Landed Noble Virtue.', affinity: 0 },
  { id: 'baron', label: 'Greater Baron', gloss: 'A great lord holding of the king: the Great Noble Virtue (LoM line 1462).', affinity: 4 },
  { id: 'earl', label: 'Earl or Count', gloss: 'The senior noble beneath the king in a region.', affinity: 5 },
  { id: 'duke', label: 'Duke', gloss: 'The greatest of the king’s vassals.', affinity: 5 },
];
export const NOBLE_TITLE_BY_ID = new Map(NOBLE_TITLES.map((t) => [t.id, t]));

export const WEALTH_LABEL: Record<Wealth, string> = { poor: 'Poor', average: 'Average', wealthy: 'Wealthy' };

/** One row of the Vassals table: standard combat groups of five fully equipped men (line 4096). */
export interface VassalRow {
  label: string;
  knights: number;
  serjeants: number;
  /** Infantry & Archers, one column in the book */
  foot: number;
  /** Levies (when on home ground) */
  levies: number;
}

/** The Vassals table (LoM line 4098): what a lord's household and vassals bring, in strongly feudal areas. */
export const VASSAL_ROWS: Record<'poor-landed' | 'wealthy-landed' | 'baron' | 'earl' | 'duke', VassalRow> = {
  'poor-landed': { label: 'Poor/Average Landed Noble', knights: 0, serjeants: 1, foot: 2, levies: 2 },
  'wealthy-landed': { label: 'Wealthy Landed Noble', knights: 1, serjeants: 1, foot: 10, levies: 10 },
  baron: { label: 'Greater Baron', knights: 4, serjeants: 4, foot: 40, levies: 40 },
  earl: { label: 'Earl or Count', knights: 10, serjeants: 10, foot: 100, levies: 100 },
  duke: { label: 'Duke', knights: 25, serjeants: 25, foot: 150, levies: 150 },
};

/** The Mercenary Budget table (line 4170), in Mythic Pounds; a Wealthy Duke's "500+" is 500 and more if the troupe says. */
export const MERCENARY_BUDGET: Record<NobleTitle, Record<Wealth, number>> = {
  'landed-noble': { poor: 0, average: 2, wealthy: 5 },
  baron: { poor: 0, average: 40, wealthy: 100 },
  earl: { poor: 0, average: 100, wealthy: 250 },
  duke: { poor: 0, average: 250, wealthy: 500 },
};

/** The budget table's own name for a rank (line 4170): "Baron", "Earl (Count)". */
export const BUDGET_ROW_LABEL: Record<NobleTitle, string> = { 'landed-noble': 'Landed Noble', baron: 'Baron', earl: 'Earl (Count)', duke: 'Duke' };

/** Scutage: "The scutage in England is usually two pounds per knight in 1220." (line 943) */
export const SCUTAGE_PER_KNIGHT = 2;

// ------------------------------------------------------------------------------ Affinity

/** The Affinity bonus (LoM line 1038): the lord's standing as a regional leader. */
export const AFFINITY_BONUS: { value: number; label: string }[] = [
  { value: 0, label: 'None: a lord of the manor below banneret' },
  { value: 1, label: '+1: a landholding noble of at least banneret stature' },
  { value: 2, label: '+2: the officer or baron of a minor lord' },
  { value: 3, label: '+3: an officer or minor baron of the king' },
  { value: 4, label: '+4: a greater baron' },
  { value: 5, label: '+5: the senior noble beneath the king in the region (count, earl, duke)' },
];

/** The Allied Troops Table (line 4138): the proportion of the lord's own vassal army that allies add. */
export interface AlliedProportion {
  /** the least total that gives it */
  total: number;
  label: string;
  mult: number;
}
export const ALLIED_TROOPS: AlliedProportion[] = [
  { total: 24, label: 'Treble', mult: 3 },
  { total: 18, label: 'Double', mult: 2 },
  { total: 12, label: 'Equal', mult: 1 },
  { total: 6, label: 'Half', mult: 0.5 },
];

/** Who the Affinity modifiers' sheet checks read (engine/battle.ts, affinityModifiers). */
export type AffinityModifierId =
  | 'winter' | 'harvest' | 'previous-season' | 'same-year' | 'crusade' | 'wealthy' | 'poor' | 'inspirational' | 'difficult-underlings'
  | 'under-threat' | 'revolt' | 'major-social-virtue' | 'minor-social-virtue' | 'minor-social-flaw' | 'major-social-flaw' | 'spoils';

/** The suggested modifiers to the Affinity roll (line 4149), in the book's words. */
export const AFFINITY_MODIFIERS: { id: AffinityModifierId; label: string; mod: number }[] = [
  { id: 'winter', label: 'Raising an army in winter', mod: -3 },
  { id: 'harvest', label: 'Raising an army around harvest', mod: -1 },
  { id: 'previous-season', label: 'The same lord raised an army the previous season', mod: -3 },
  { id: 'same-year', label: 'The same lord raised an army earlier in the same year (not cumulative with previous season, above)', mod: -1 },
  { id: 'crusade', label: 'Raising an army during an active crusade', mod: -3 },
  { id: 'wealthy', label: 'The lord has the Wealthy Virtue', mod: 1 },
  { id: 'poor', label: 'The lord has the Poor Flaw', mod: -1 },
  { id: 'inspirational', label: 'The lord has the Inspirational Virtue', mod: 3 },
  { id: 'difficult-underlings', label: 'The lord has the Difficult Underlings Flaw', mod: -2 },
  { id: 'under-threat', label: 'The lands of the affinity are under threat', mod: 1 },
  { id: 'revolt', label: 'The lord is in revolt against his own liege', mod: -2 },
  { id: 'major-social-virtue', label: 'The lord has a Major social Virtue', mod: 3 },
  { id: 'minor-social-virtue', label: 'The lord has a Minor social Virtue', mod: 1 },
  { id: 'minor-social-flaw', label: 'The lord has a Minor social Flaw', mod: -1 },
  { id: 'major-social-flaw', label: 'The lord has a Major social Flaw', mod: -3 },
  { id: 'spoils', label: 'The promise of wealth and/or title (the spoils from a city, for instance)', mod: 3 },
];

// ------------------------------------------------------------------------------ Where the book says it

export const BATTLE_SOURCES = {
  chapter: { book: 'LoM', line: 4072 },
  armies: { book: 'LoM', line: 4076 },
  mixture: { book: 'LoM', line: 4084 },
  baggage: { book: 'LoM', line: 4086 },
  raising: { book: 'LoM', line: 4090 },
  vassals: { book: 'LoM', line: 4094 },
  allies: { book: 'LoM', line: 4110 },
  affinity: { book: 'LoM', line: 4114 },
  alliedTable: { book: 'LoM', line: 4138 },
  budget: { book: 'LoM', line: 4132 },
  budgetTable: { book: 'LoM', line: 4170 },
  loans: { book: 'LoM', line: 4177 },
  prices: { book: 'LoM', line: 4179 },
  covenants: { book: 'LoM', line: 4191 },
  crusaders: { book: 'LoM', line: 4205 },
  stats: { book: 'LoM', line: 4454 },
  affinityBonus: { book: 'LoM', line: 1034 },
  socialVirtues: { book: 'LoM', line: 1114 },
  scutage: { book: 'LoM', line: 939 },
  battle: { book: 'LoM', line: 4209 },
} satisfies Record<string, SourceRef>;
