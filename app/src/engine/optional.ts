// Optional rules: subsystems from the supplements that add detail a troupe may not want. Each can
// be turned on or off for a saga (House rules → Optional rules); a Tribunal's own rules are offered
// when the saga is set in that Tribunal and stay off until the troupe asks for them.

import type { Saga } from './types';

export type OptionGroup = 'Combat' | 'Health' | 'Laboratory' | 'Covenant' | 'Society & influence' | 'Houses & Mysteries' | 'Tribunal';

export interface OptionalRule {
  id: string;
  label: string;
  /** what it adds, in a line */
  summary: string;
  /** where in the app it shows */
  where: string;
  group: OptionGroup;
  book: string;
  line: number;
  endLine?: number;
  /** a Tribunal's own rule: offered when the saga is set there, off until chosen */
  tribunal?: string;
  /** on unless the troupe turns it off (otherwise off until turned on) */
  defaultOn: boolean;
  /** the Game mechanics topics whose rules it switches on, so the reference can say so */
  topics: string[];
}

export const OPTIONAL_RULES: OptionalRule[] = [
  // ---------------------------------------------------------------- combat
  { id: 'shockOfCharge', label: 'Shock of the charge', summary: 'A mounted charge that hits a target smaller than the horse may knock it down: the target rolls to stay up.', where: 'Game Table › Dice › Combat & perils: A blow in combat', group: 'Combat', book: 'LoM', line: 5452, endLine: 5466, defaultOn: false, topics: ['combat-options'] },
  { id: 'movingHorseDefense', label: 'Defensive bonus for moving horses', summary: 'A horse and its rider get +1 to +6 Defense against missiles, by the horse’s gait.', where: 'Game Table › Dice › Combat & perils: the combat rolls, mounted', group: 'Combat', book: 'LoM', line: 5518, endLine: 5520, defaultOn: false, topics: ['combat-options'] },
  { id: 'otherEnd', label: 'Try using the other end', summary: 'A weapon that deals two types of damage is used first for the type listed first; using it for the other costs −1 Attack.', where: 'Game Table › Dice › Combat & perils: the combat rolls', group: 'Combat', book: 'LoM', line: 5896, endLine: 5900, defaultOn: false, topics: ['arms-and-armor'] },
  { id: 'clashOfWeapons', label: 'The clash of weapons', summary: 'When an Attack Total exactly equals the Defense Total, the one who loses a roll of Strength + Weapon Ability checks whether their weapon or shield loses a damage level.', where: 'Game Table › Dice › Combat & perils: the combat rolls', group: 'Combat', book: 'LoM', line: 5965, endLine: 5979, defaultOn: false, topics: ['arms-and-armor'] },
  { id: 'moraleDiscipline', label: 'Morale and Discipline', summary: 'A group’s leader rolls Discipline and Morale when the group is tempted or shaken; a failure leaves it disordered or routed until rallied, and a group without a leader fails them.', where: 'Game Table › Dice › Combat & perils: Fighting as a group', group: 'Combat', book: 'LoM', line: 5767, endLine: 5856, defaultOn: false, topics: ['mass-combat-and-sieges'] },
  { id: 'noHelmet', label: 'Penalty for fighting without a helmet', summary: 'A character without head protection rolls an extra botch die on melee Defense (and Evasion).', where: 'Game Table › Dice › Combat & perils: the combat rolls', group: 'Combat', book: 'LoM', line: 6128, endLine: 6130, defaultOn: false, topics: ['arms-and-armor'] },
  // ---------------------------------------------------------------- health
  { id: 'illness', label: 'Disease and illness', summary: 'Catching diseases, the Disease Penalty, physicians and recovery rolls.', where: 'Combat & Health: the Illness card', group: 'Health', book: 'AA', line: 1700, endLine: 1800, defaultOn: true, topics: ['disease-and-poison', 'medicine-and-healing'] },
  // ---------------------------------------------------------------- laboratory
  { id: 'labRoutines', label: 'Non-standard lab routines', summary: 'Work odd hours or overtime for a bonus to a season’s Lab Total, at a price in health and Warping.', where: 'Lab, Items & Familiar: each lab project with a Lab Total', group: 'Laboratory', book: 'Cov', line: 5692, endLine: 5715, defaultOn: true, topics: ['laboratory-personalization'] },
  { id: 'originalResearch', label: 'Original research', summary: 'Stabilize Discoveries toward a Breakthrough.', where: 'Lab, Items & Familiar: the Original research card', group: 'Laboratory', book: 'HoH_TL', line: 850, endLine: 944, defaultOn: true, topics: ['original-research'] },
  // ---------------------------------------------------------------- covenant
  { id: 'auraVariation', label: 'Aura variation', summary: 'A Magic aura drifts from year to year: the covenant’s magic, vis spent and extracted, and neighbouring auras give a yearly modifier; at ±4 a roll on the Aura Strengthening or Weakening Table, and repeated instability can fracture it into a regio.', where: 'Covenant Overview: the Aura card, and the year’s end on the Seasons page', group: 'Covenant', book: 'RoP_M', line: 509, endLine: 620, defaultOn: false, topics: ['auras'] },
  { id: 'extendedBooks', label: 'Extended book Quality', summary: 'Books take Quality from skilled scribes, binders and illuminators and from resonant materials in place of the core +6; formats such as exemplars and editions de luxe change it too. Each book can still be written either way.', where: 'Seasons & Aging: the Writing and copying card', group: 'Covenant', book: 'Cov', line: 4768, endLine: 4934, defaultOn: false, topics: ['books-and-reading', 'libraries'] },
  { id: 'inflation', label: 'Inflation', summary: 'Every year the covenant’s costs rise by a pound for every hundred it spends (not in a year its spending fell). Its income does not rise with them, so in time a covenant that changes nothing runs at a loss: off unless the troupe wants that pressure.', where: 'Covenfolk & Finances: the Inflation line; the year’s end on the Seasons page', group: 'Covenant', book: 'Cov', line: 3771, endLine: 3776, defaultOn: false, topics: ['finances'] },
  { id: 'libraryResearch', label: 'Library research', summary: 'A roll to find a fact in the covenant’s books.', where: 'Covenant Library & Vis', group: 'Covenant', book: 'Cov', line: 5306, endLine: 5317, defaultOn: true, topics: ['libraries'] },
  // ---------------------------------------------------------------- society
  { id: 'agents', label: 'Agents and agencies', summary: 'Recruit agents, keep their Bond, and ask them for information or help.', where: 'Character Overview: the Agents card', group: 'Society & influence', book: 'HoH_S', line: 5647, endLine: 5836, defaultOn: true, topics: ['intrigue-and-agents'] },
  { id: 'guilds', label: 'Guilds', summary: 'Guild ranks and Guild Lore, the apprentice piece, journeymen’s contracts, becoming a master, dues and the dean’s stipend.', where: 'Seasons & Aging: the Guild card (craftsmen); the covenant’s craftsmen (enforced by the Guild Hook)', group: 'Society & influence', book: 'CG', line: 1141, endLine: 1497, defaultOn: true, topics: ['towns-and-guilds', 'careers-craftsmen-merchants-scholars-physicians-gated'] },
  { id: 'petitions', label: 'Petitioning the Church', summary: 'The Petition Total (Com or Pre + Church Lore + support) against the request’s Ease Factor, one petition a season.', where: 'Character Overview: the Society card', group: 'Society & influence', book: 'Church', line: 1991, endLine: 2110, defaultOn: true, topics: ['the-church'] },
  { id: 'courts', label: 'Quick court decisions', summary: 'Settle a trial in one roll: Com + Civil and Canon Law against 6, adjusted for guilt, reputation and witnesses.', where: 'Character Overview: the Society card', group: 'Society & influence', book: 'CG', line: 897, endLine: 914, defaultOn: false, topics: ['courts-law-and-crime'] },
  { id: 'etiquette', label: 'Etiquette performances', summary: 'Making an impression at an event, etiquette duels, and gifts and money spent to help.', where: 'Character Overview: the Society card', group: 'Society & influence', book: 'HoH_S', line: 2137, endLine: 2187, defaultOn: false, topics: ['courtly-life-and-leisure'] },
  { id: 'debate', label: 'Debate', summary: 'Argue like certamen: attack and defense Abilities, debate Fatigue, then the Argument Strength that sways the votes at Tribunal.', where: 'Character Overview: the Society card', group: 'Society & influence', book: 'HoH_S', line: 3711, endLine: 3850, defaultOn: true, topics: ['debate-and-influence', 'hermetic-politics'] },
  // ---------------------------------------------------------------- Houses and Mysteries
  { id: 'flambeauSchools', label: 'Flambeau schools of magical combat', summary: 'A Flambeau player-magus of the School of Ramius, Sebastian or Vilano may take the school’s recommended Minor Virtue (Warrior; a Minor Magical Focus; Puissant Finesse or Cautious with Finesse) as the free House Virtue in place of Puissant Ignem or Perdo.', where: 'Character creation: the House step', group: 'Houses & Mysteries', book: 'HoH_S', line: 1145, endLine: 1150, defaultOn: false, topics: ['house-flambeau'] },
  { id: 'mysteries', label: 'Mystery Initiation', summary: 'Initiate Mystery Virtues: the Mystagogue’s Initiation Total, the books’ Scripts, Ordeals and the Criamon Paths.', where: 'Seasons & Aging: Mysteries & Initiation (Mystery Houses and cult Lores)', group: 'Houses & Mysteries', book: 'DE', line: 16483, endLine: 16551, defaultOn: true, topics: ['mystery-cults-and-initiation', 'mystery-cults-of-the-order', 'bjornaer-mysteries', 'criamon-mysteries', 'merinita-mysteries', 'verditius-mysteries'] },
  // ---------------------------------------------------------------- Tribunals (offered when the saga is set there; off until chosen)
  { id: 'rhineGilds', tribunal: 'Rhine', label: 'Ranks, gilds and voting sigils', summary: 'Apprentice, journeyman, master and archmage; the six political gilds; the sigils each rank holds; peregrinatores and the laws of hospitality.', where: 'Character Overview: Tribunal customs', group: 'Tribunal', book: 'GotF', line: 542, endLine: 842, defaultOn: false, topics: ['the-rhine-tribunal'] },
  { id: 'rhineForest', tribunal: 'Rhine', label: 'Paths through the Forest', summary: 'Forest Lore, communion with a forest’s genius locus, and pacts: a Sacrifice (Flaw), a Quest, then its Fruit (Virtue).', where: 'Character Overview: Tribunal customs', group: 'Tribunal', book: 'GotF', line: 1032, endLine: 1224, defaultOn: false, topics: ['the-paths-through-the-forest'] },
  { id: 'thebanTokens', tribunal: 'Theban', label: 'Citizenship, tokens and shards', summary: 'Politai and metoikoi, the four phylai, tokens for civic service and shards for harm, neutralizing them, ostracism and the Tribunal’s Longevity Ritual.', where: 'Character Overview: Tribunal customs', group: 'Tribunal', book: 'SE', line: 1215, endLine: 1365, defaultOn: false, topics: ['the-theban-tribunal'] },
  { id: 'thebanPatrons', tribunal: 'Theban', label: 'Covenant patrons', summary: 'Each covenant’s patron spirit, and the vis offered at the Ceremony of Propitiation to raise it.', where: 'Covenant Overview', group: 'Tribunal', book: 'SE', line: 1397, endLine: 1436, defaultOn: false, topics: ['the-theban-tribunal'] },
  { id: 'normandyCompact', tribunal: 'Normandy', label: 'The Perthean Compact', summary: 'Every vis source is a seisin, legacy, tropaeum or luctatio, with seven-year leases and cursors who prove a day’s march.', where: 'Covenant Library & Vis (each vis source)', group: 'Tribunal', book: 'LaL', line: 678, endLine: 802, defaultOn: false, topics: ['the-normandy-tribunal'] },
  { id: 'normandyTourney', tribunal: 'Normandy', label: 'The Hermetic Tourney', summary: 'Score a covenant’s team over the six events, then its rank’s prize pawns and named Sieges.', where: 'Covenant Overview', group: 'Tribunal', book: 'LaL', line: 1103, endLine: 1215, defaultOn: false, topics: ['the-normandy-tribunal'] },
  { id: 'transylvaniaPrivileges', tribunal: 'Transylvan', label: 'Privileges of residence', summary: 'Each magus’s written privilege (cives, socius, colonus, hospes or foederatus) and what it allows and demands.', where: 'Character Overview: Tribunal customs', group: 'Tribunal', book: 'AtD', line: 938, endLine: 1143, defaultOn: false, topics: ['the-transylvanian-tribunal'] },
];

export const OPTION_GROUPS: OptionGroup[] = ['Combat', 'Health', 'Laboratory', 'Covenant', 'Society & influence', 'Houses & Mysteries', 'Tribunal'];

/** A Tribunal rule's Tribunal as it is named in a sentence ("the Transylvanian Tribunal"). */
export function tribunalName(rule: OptionalRule): string {
  return rule.tribunal === 'Transylvan' ? 'Transylvanian' : (rule.tribunal ?? '');
}

/** Is a book in the saga's library (an empty list means every book)? */
export function bookOn(saga: Pick<Saga, 'enabledBooks'> | undefined, book: string): boolean {
  return !saga || saga.enabledBooks.length === 0 || saga.enabledBooks.includes(book);
}

/** Does this Tribunal rule belong to the saga's Tribunal? */
export function tribunalMatches(saga: Pick<Saga, 'tribunal'> | undefined, rule: OptionalRule): boolean {
  return !!rule.tribunal && !!saga?.tribunal && saga.tribunal.toLowerCase().startsWith(rule.tribunal.toLowerCase());
}

/** Is an optional rule in use in this saga? The troupe's choice, else its default (off when its book is not used). */
export function optionOn(saga: Pick<Saga, 'options' | 'enabledBooks' | 'tribunal'> | undefined, id: string): boolean {
  const rule = OPTIONAL_RULES.find((r) => r.id === id);
  if (!rule) return true;
  // a Tribunal's own rules apply only while the saga is set there, whatever was chosen before
  if (rule.tribunal && !tribunalMatches(saga, rule)) return false;
  const chosen = saga?.options?.[id];
  if (chosen !== undefined) return chosen;
  if (rule.tribunal) return false;
  return rule.defaultOn && bookOn(saga, rule.book);
}

/** The Tribunal rules offered to a saga set in their Tribunal. */
export function tribunalOptions(saga: Pick<Saga, 'tribunal'> | undefined): OptionalRule[] {
  return OPTIONAL_RULES.filter((r) => tribunalMatches(saga, r));
}
