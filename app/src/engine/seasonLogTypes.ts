// A character's season log: each season's work, what it gained, and what Unlog needs to take it back
// (engine/unlog.ts). Part of the persisted model (types.ts), kept apart so that file need not grow.

import type { Art } from '../data/types';
import type { HolyWork } from './holy';
import type { GreatBuilding, LabProject, PriorityKind, Specialist, Workshop } from './types';

export type SeasonActivityKind =
  | 'study-book'
  | 'study-vis'
  | 'taught'
  | 'trained'
  | 'practice'
  | 'exposure'
  | 'adventure'
  | 'teach'
  | 'invent-spell'
  | 'learn-spell-text'
  | 'learn-spell-teacher'
  | 'enchant-item'
  | 'longevity-ritual'
  | 'bind-familiar'
  | 'vis-extraction'
  | 'write-book'
  | 'copy-book'
  | 'lab-improvement'
  | 'work'
  | 'worship'
  | 'campaign'
  | 'other';

/** A tradition's own record on a character, which a season's work may change (the season cards' undo). */
export type SeasonRecordField = 'learned' | 'folkWitch' | 'gruagach' | 'vitki' | 'pilgrimage' | 'spiritualPath' | 'devotions';

export interface SeasonLogEntry {
  uid: string;
  year: number;
  season: 'Spring' | 'Summer' | 'Autumn' | 'Winter';
  activity: SeasonActivityKind;
  summary: string;
  /**
   * How the Chronicle tells the season: a phrase that follows the character's name, made from what the
   * work did ("brewed four doses of a Healing potion in the kitchen"; engine/seasonTold.ts). The
   * Chronicle prefers it to its stock phrases for the activity. Older entries have none.
   */
  told?: string;
  /** experience gained: target key -> xp. keys: 'art:Cr', 'ability:<uid>', 'mastery:<spellUid>' */
  gains: Record<string, number>;
  sourceQuality?: number;
  bookId?: string;
  visUsed?: { art: Art; pawns: number }[];
  warpingPoints?: number;
  notes?: string;
  /** the kind of lab project worked in the season (vis extraction weakens a Magic aura) */
  labKind?: LabProject['kind'];
  /** Secondary Insight's points are in its gains already (added once, when the season was first applied) */
  insight?: boolean;
  /** one of the extra seasons a character who needs no sleep has each year */
  extra?: boolean;
  /** the season priority it was spent on */
  priority?: PriorityKind;
  /** applied to the character already (so it can be reverted) */
  applied: boolean;
  /** what else the season changed, so Unlog can take it back (engine/unlog.ts) */
  undo?: SeasonUndo;
  /**
   * The seasons logged with this one on other characters share it: a lesson's teacher and students, a
   * magus in the lab and their helpers. Unlog takes them all back (engine/unlog.ts, `unlogLinked`).
   */
  link?: string;
  /** a season on campaign (Lords of Men, line 4082): the army it was spent with (engine/campaign.ts) */
  campaign?: { armyId: string; army: string };
}

/**
 * What a logged season changed besides its experience and Warping: Unlog reverses it. A season whose
 * work finished something (a spell learned, an item made, a familiar bound) is `final`: what it made
 * stays on the sheet, and the season cannot be unlogged.
 */
export interface SeasonUndo {
  /** Labor Points the season earned (negative: spent) */
  laborPoints?: number;
  /** the workshop's counters as they were before */
  workshop?: Partial<Pick<Workshop, 'seasonsWorked' | 'reputationXp' | 'shoddyStreak' | 'innovation' | 'rawMaterials'>> & { wonder?: Workshop['wonder'] | null };
  /** the lab project as it was before the season's work */
  project?: LabProject;
  /** vis the season spent, and where from */
  vis?: { from: 'purse' | 'covenant'; covenantId?: string; taken: { art: Art; pawns: number; pair?: Art }[] };
  /** vis the season put in the purse or the covenant's stores (drawn from an aura, or moved), and where */
  visAdded?: { to: 'purse' | 'covenant'; covenantId?: string; added: { art: Art; pawns: number; pair?: Art }[] };
  /** pounds the season spent from the purse */
  pounds?: number;
  /** Warping Points the season's work added outside its gains */
  warping?: number;
  /** what its work left owed on the Resolve list (a Warping reaction), by uid: taken off again */
  owed?: string[];
  /** Virtues the season gave (an Initiation) */
  virtueUids?: string[];
  /** the Initiation it recorded */
  initiationUid?: string;
  /** a Discovery it stabilized (original research) */
  discoveryUid?: string;
  /** a season taught to the apprentice */
  apprentice?: boolean;
  /** writing projects' points as they were */
  writing?: { uid: string; points: number }[];
  /** a tractatus read: its reader is struck off again */
  tractatus?: { covenantId: string; bookUid: string };
  /** a great building as it was before the season's work (none: the season began it) */
  building?: { covenantId: string; uid: string; before?: GreatBuilding };
  /** Abilities the season began (Worship's Church Lore, a language first taught): taken off again while they have no experience */
  abilities?: string[];
  /** the season began the research record (its first Discovery): taken off again with it */
  research?: boolean;
  /** a covenant teacher's seasons taught this year, as they were before this lesson (two a year, DE p.180) */
  specialist?: { covenantId: string; uid: string; taught?: Specialist['taught'] };
  /**
   * The parts of a tradition's own record the season's work changed (a spell being invented, a curse
   * woven), as they were: `field` the record, `key` the part; no `was`, there was none (unlog.ts, recordsUndo)
   */
  records?: { field: SeasonRecordField; key: string; was?: unknown }[];
  /** a season of holy work: the work as it was before (Mythic Judaism) */
  holyWork?: HolyWork;
  /** a holy work the season began (the clock's, for one nobody plays): taken off again */
  holyBegun?: string;
  /** long-term Fatigue levels the season cost (a season of Merkavah), given back while the season lasts */
  fatigue?: number;
  /** why it cannot be unlogged: what its work made */
  final?: string;
  /**
   * The roll its work left for the season's end (a curse woven, a ring's first recitation, a search) has
   * been made: what it did stands, and Unlog says so (owner.md, point 2). Turn back undoes it.
   */
  rolled?: string;
}
