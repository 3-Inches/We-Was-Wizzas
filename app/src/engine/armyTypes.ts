// An army: a record of the saga, raised on Game Table › Massed combat and kept for the battle
// (Lords of Men, Chapter Eight). The rules are in engine/battle.ts; the book's tables in data/battle.ts.

import type { NobleTitle, UnitKind, Wealth } from '../data/battle';
import type { Season } from './types';

/** Combat groups of five, by kind. */
export type ArmyGroups = Partial<Record<UnitKind, number>>;

/** Where a part of the army came from (LoM line 4092: household and vassals, mercenaries, allies). */
export type ArmySource = 'vassals' | 'soldiers' | 'affinity' | 'ally' | 'mercenaries' | 'baggage';

/** Who raised the army: a character, a covenant, or a lord the storyguide plays with no sheet. */
export interface ArmyLord {
  characterId?: string;
  covenantId?: string;
  /** the name it is told by (kept, so the record reads after the character is gone) */
  name: string;
}

/** The Affinity roll that called the lord's allies (LoM line 4118): a simple die, made once. */
export interface AffinityRoll {
  die: number;
  total: number;
  /** what the roll's total was made of */
  parts: { label: string; value: number }[];
  /** the proportion of the lord's own vassal army the allies add: 0 when the roll fell short of 6 */
  mult: number;
}

export interface Army {
  id: string;
  /**
   * A muster begun and not yet raised: the lord's Affinity roll is made, and stands (owner point 2). It
   * holds the rank, wealth and home ground the roll was made at; raising the army puts the whole record
   * in its place. It is not yet an army: the list, the Chronicle and the modifiers leave it out.
   */
  draft?: boolean;
  /**
   * When it was disbanded. The record is kept, as the lord's debt, the year's spending and the
   * Affinity penalties for armies raised before are read from it; the battle and the list leave it out.
   */
  disbanded?: { year: number; season: Season };
  name: string;
  lord: ArmyLord;
  /** whose side it fights on, for the battle: the troupe's, or the enemy's */
  side: 'troupe' | 'enemy';
  /** the rank and wealth the tables were read at (a covenant has neither) */
  title?: NobleTitle;
  wealth?: Wealth;
  /** levies come only on home ground (LoM line 4098) */
  homeGround?: boolean;
  /** when it was raised */
  year: number;
  season: Season;
  /** the combat groups it has now, baggage among them: losses and replacements change these */
  groups: ArmyGroups;
  /** what each source brought when it was raised, for the record */
  raised: { source: ArmySource; groups: ArmyGroups }[];
  affinity?: AffinityRoll;
  /** pounds spent on mercenaries, and where they came from */
  hired?: { pounds: number; from: 'budget' | 'treasury'; scutage?: number; loan?: { becomes: Wealth; pounds: number; repaid?: boolean } };
  notes?: string;
}

// ------------------------------------------------------------------------------ The battle

/** A roll made once in the battle, kept so it stands (owner point 2): who made it, its parts, its die, its total. */
export interface BattleRoll {
  who: string;
  characterId?: string;
  parts: { label: string; value: number }[];
  /** the stress die's value, and its text ("7", "BOTCH ×1 (0)") */
  die: number;
  dieText: string;
  botch: boolean;
  /** the total, 0 on a botch */
  total: number;
  ease?: number;
  ok?: boolean;
}

/** One side's commander: a character with a sheet, or one the storyguide plays, whose scores are entered. */
export interface BattleLeader {
  characterId?: string;
  name: string;
  /** entered for a leader with no sheet; a sheet's are read from it */
  int?: number;
  areaLore?: number;
  presence?: number;
  leadership?: number;
}

/** How a side stands: steady, or disordered or routed after a failed rally (LoM line 4338, and Chapter Nine's groups, lines 5811 and 5821). */
export type SideOrder = 'steady' | 'disordered' | 'routed';

export interface BattleSide {
  armyIds: string[];
  commander: BattleLeader;
  /** the Deployment Totals: a lieutenant's, and the commander's own, which must be used once rolled (LoM line 4221) */
  deployment?: { lieutenant?: BattleRoll; commander?: BattleRoll };
  /** the highest magnitude of a spell cast on the terrain or the troops' deployment (line 4246) */
  magic?: number;
  order?: SideOrder;
  /** a Morale roll failed: the commander may rally at the start of the next event (line 4338) */
  rallyDue?: boolean;
}

/** One battlefield event: the focal character, the Event Bonus chosen, the Event Total, and how it went. */
export interface BattleEvent {
  uid: string;
  ease: number;
  characterId: string;
  name: string;
  maneuver: import('../data/battlefield').ManeuverId;
  size: import('../data/battlefield').EventSizeId;
  enemy: import('../data/battlefield').EventEnemyId;
  /** the example event it follows, if one (line 4344) */
  example?: string;
  /** the troupe gave up the initiative for +1 (line 4288) */
  surrendered?: boolean;
  /** the Event Total as it stood when the event began */
  total: number;
  parts: { label: string; value: number }[];
  /** the Weight of Numbers then, from the troupe's side */
  weight: number;
  won?: boolean;
  /** the attrition taken from the defeated side's armies (line 4336) */
  losses?: { side: 'troupe' | 'enemy'; taken: { armyId: string; kind: import('../data/battle').UnitKind; n: number }[]; short: number };
  /** the losing commander's Morale roll, and a rally at the start of the next event */
  morale?: BattleRoll;
  rally?: BattleRoll;
  /** 1 experience point toward a bad Reputation, for choosing the baggage (line 4332) */
  badReputation?: string;
}

/** A battle fought (LoM line 4209), with its events and its aftermath. */
export interface Battle {
  id: string;
  name: string;
  /** what it is fought over: "to defend the town, take the bridge" (line 4448) */
  objective?: string;
  year: number;
  season: Season;
  troupe: BattleSide;
  enemy: BattleSide;
  /** the player characters who take part, each leading a combat group (line 4213) */
  heroes: string[];
  events: BattleEvent[];
  /** a player character who took command of a failing army (line 4340) */
  tookCommand?: BattleRoll;
  /** the season the battle was ended in, told in that season's Chronicle (it may be later than it began) */
  ended?: { year: number; season: Battle['season'] };
  outcome?: 'won' | 'lost' | 'truce';
  /** what the aftermath gave: Confidence Points to each hero, the leader's Reputation (line 4448) */
  rewards?: { confidence: number; to: string[]; reputation?: { characterId: string; text: string } };
}
