// Massed combat (Lords of Men, Chapter Eight), part two: the battle. Heroic Endeavors (line 4209): the
// Territorial Advantage, the Weight of Numbers, the battlefield events and their Ease Factors, and the
// book's example events; with Chapter Nine's Morale and Discipline (line 5767), which the battle's
// Morale roll and a group's rolls use. The rules are in engine/battlefield.ts and engine/morale.ts.
// The glosses are the toolkit's summaries of the book's paragraphs, not its words.

import type { UnitKind } from './battle';
import type { SourceRef } from './types';

/** The stages of a battle and their Battle Ease Factors (LoM line 4270). */
export const BATTLE_STAGES: { ease: number; label: string }[] = [
  { ease: 9, label: 'Engaged' },
  { ease: 12, label: 'Advantage or Setback' },
  { ease: 15, label: 'Imminent Victory or Defeat' },
];

/** The Weight of Numbers table (line 4252): the ratio of the larger army to the smaller, rounded down, and its bonus. */
export const WEIGHT_OF_NUMBERS: { ratio: number; label: string; bonus: number }[] = [
  { ratio: 4, label: '4:1', bonus: 4 },
  { ratio: 3, label: '3:1', bonus: 3 },
  { ratio: 2, label: '2:1', bonus: 2 },
  { ratio: 1.5, label: '3:2', bonus: 1 },
  { ratio: 1, label: '1:1', bonus: 0 },
];

export type ManeuverId = 'defend' | 'attack' | 'gauntlet' | 'take' | 'heroic';
export type EventSizeId = 'lesser' | 'even' | 'outnumbered' | 'overwhelmed' | 'alone';
export type EventEnemyId = 'inexpensive' | 'standard' | 'expensive' | 'special' | 'baggage';

export interface EventFactor<Id extends string> {
  id: Id;
  label: string;
  value: number;
  /** the toolkit's summary of the book's paragraph */
  gloss: string;
  line: number;
}

/** The Maneuver: what the characters must do (lines 4292 to 4302). */
export const MANEUVERS: EventFactor<ManeuverId>[] = [
  { id: 'defend', label: 'Defend', value: 0, gloss: 'Hold a place, an item or a person against an assault, until the attackers are beaten or for the rounds the storyguide sets.', line: 4294 },
  { id: 'attack', label: 'Attack', value: 1, gloss: 'Attack the enemy line or a place; won by defeating or routing the opponents.', line: 4296 },
  { id: 'gauntlet', label: 'Run the Gauntlet', value: 2, gloss: 'Something other than fighting, under attack: light a beacon, swim a river, reach a hill.', line: 4298 },
  { id: 'take', label: 'Take', value: 3, gloss: 'Attack to take a place, item or person, then hold it against the counter-attack. Expect more than five rounds.', line: 4300 },
  { id: 'heroic', label: 'Heroic Gesture', value: 4, gloss: 'A daring, foolhardy feat. If the leading character dies in it, the event is won; if any other player character dies, it is lost.', line: 4302 },
];

/** The Size: how many combat groups the characters must defeat (lines 4306 to 4318). */
export const EVENT_SIZES: EventFactor<EventSizeId>[] = [
  { id: 'lesser', label: 'Lesser', value: 0, gloss: 'A combat group about half the size of their own.', line: 4310 },
  { id: 'even', label: 'Even', value: 1, gloss: 'One combat group.', line: 4312 },
  { id: 'outnumbered', label: 'Outnumbered', value: 2, gloss: 'Two combat groups.', line: 4314 },
  { id: 'overwhelmed', label: 'Overwhelmed', value: 3, gloss: 'Three combat groups.', line: 4316 },
  { id: 'alone', label: 'I Stand Alone', value: 4, gloss: 'One character alone against overwhelming odds, typically a full-strength combat group.', line: 4318 },
];

/** The Enemy: the kind of opponents (lines 4322 to 4332), and the kinds of unit lost to attrition when it is the enemy (line 4336). */
export const EVENT_ENEMIES: (EventFactor<EventEnemyId> & { kinds: UnitKind[] })[] = [
  { id: 'inexpensive', label: 'Inexpensive', value: 0, gloss: 'Levies.', line: 4324, kinds: ['levies'] },
  { id: 'standard', label: 'Standard', value: 1, gloss: 'Infantry or archers.', line: 4326, kinds: ['infantry', 'archers'] },
  { id: 'expensive', label: 'Expensive', value: 2, gloss: 'Knights or serjeants.', line: 4328, kinds: ['knights', 'serjeants'] },
  { id: 'special', label: 'Special', value: 3, gloss: 'Enemy leaders (likely defended), supernatural troops, or a danger such as fire or a falling building.', line: 4330, kinds: [] },
  { id: 'baggage', label: 'Baggage', value: 4, gloss: 'The baggage, normally guarded by levies. Whoever chooses it gains 1 experience point toward a bad Reputation.', line: 4332, kinds: ['baggage'] },
];

export const MANEUVER_BY_ID = new Map(MANEUVERS.map((m) => [m.id, m]));
export const SIZE_BY_ID = new Map(EVENT_SIZES.map((m) => [m.id, m]));
export const ENEMY_BY_ID = new Map(EVENT_ENEMIES.map((m) => [m.id, m]));

/** The book's example battlefield events (line 4344), by their Maneuver, Size and Enemy. */
export const EXAMPLE_EVENTS: { id: string; label: string; maneuver: ManeuverId; size: EventSizeId; enemy: EventEnemyId; gloss: string; line: number }[] = [
  { id: 'skirmish', label: 'Skirmish', maneuver: 'defend', size: 'lesser', enemy: 'inexpensive', gloss: 'Beat off an ambush of scouts and get back to the troop within five rounds, before reinforcements arrive.', line: 4346 },
  { id: 'hold', label: 'Hold the Line', maneuver: 'defend', size: 'even', enemy: 'standard', gloss: 'Receive the enemy charge; lost if pushed back, forced to disengage, or killed.', line: 4354 },
  { id: 'rescue', label: 'Rescue', maneuver: 'gauntlet', size: 'lesser', enemy: 'special', gloss: 'Save a knight drowning in the river, then fight off the enemy at the bank. Every roll a stress roll with two botch dice.', line: 4364 },
  { id: 'loose', label: 'Loose', maneuver: 'attack', size: 'outnumbered', enemy: 'expensive', gloss: 'The archers hold a cavalry charge at bay: a Light Wound each round stops their advance.', line: 4374 },
  { id: 'sides', label: 'On All Sides', maneuver: 'defend', size: 'overwhelmed', enemy: 'expensive', gloss: 'Cut off from the unit: survive five rounds until help arrives.', line: 4384 },
  { id: 'ransom', label: 'Ransom', maneuver: 'take', size: 'lesser', enemy: 'special', gloss: 'Break through an Expensive group to the stray enemy captain and force his surrender.', line: 4394 },
  { id: 'feint', label: 'Feint', maneuver: 'gauntlet', size: 'overwhelmed', enemy: 'expensive', gloss: 'Engage the enemy flank, disengage and draw them away for five rounds.', line: 4404 },
  { id: 'colors', label: 'Seize the Colors', maneuver: 'take', size: 'outnumbered', enemy: 'special', gloss: 'Take the enemy standard from its bearer and defenders.', line: 4414 },
  { id: 'heroic', label: 'A “Heroic” Maneuver', maneuver: 'gauntlet', size: 'overwhelmed', enemy: 'baggage', gloss: 'Through the woods, past the sentries, then fall on the enemy baggage.', line: 4424 },
  { id: 'alone', label: 'Alone Against the Many', maneuver: 'heroic', size: 'alone', enemy: 'special', gloss: 'Hold the burning gatehouse alone for five rounds while the men retreat.', line: 4436 },
];

/** "the commander of the losing side must make a Morale roll … against Ease Factor 6", and rally "(Ease Factor 9)" (line 4338). */
export const ATTRITION_MORALE_EASE = 6;
export const ATTRITION_RALLY_EASE = 9;
/** "Assume Leadership in Combat: Presence + Leadership + stress die vs. Ease Factor 9" (line 5854); "Replace a Vanguard in Combat … vs. Ease Factor 9" (line 5850). */
export const ASSUME_LEADERSHIP_EASE = 9;
export const REPLACE_VANGUARD_EASE = 9;

// ------------------------------------------------------------------------------ Morale and Discipline (Chapter Nine)

/** Example Discipline Ease Factors (line 5781). */
export const DISCIPLINE_EASES: { label: string; ease: number }[] = [
  { label: 'Group moves across difficult terrain', ease: 3 },
  { label: 'Group runs (without charging)', ease: 6 },
  { label: 'Enemy disengages (without routing)', ease: 6 },
  { label: 'Group changes between melee and missile combat', ease: 6 },
  { label: 'Enemy routs', ease: 9 },
  { label: 'Group disengages', ease: 9 },
];

/** Example Morale Ease Factors (line 5800). */
export const MORALE_EASES: { label: string; ease: number }[] = [
  { label: 'Taking wounds from missile fire when having no missiles of its own', ease: 6 },
  { label: 'Charged by an approximately equal force', ease: 6 },
  { label: 'Charged by an obviously superior force', ease: 9 },
  { label: 'Ambushed or attacked from the rear', ease: 9 },
  { label: 'All members of the group reach Wound Penalty of −3 or worse', ease: 9 },
  { label: 'The vanguard or leader killed, Incapacitated, or disabled by magic', ease: 9 },
];

/** The Rally Ease Factor by situation (line 5835), and what casualties add. */
export const RALLY_EASES: { label: string; ease: number }[] = [
  { label: 'Not engaged in combat', ease: 3 },
  { label: 'Taking enemy missile fire', ease: 6 },
  { label: 'Engaged in melee', ease: 9 },
  { label: 'Routed and being hotly pursued', ease: 12 },
];
export const RALLY_CASUALTIES = { some: 1, half: 3 } as const;

// ------------------------------------------------------------------------------ Where the book says it

export const BATTLEFIELD_SOURCES = {
  heroic: { book: 'LoM', line: 4209 },
  flow: { book: 'LoM', line: 4225 },
  territorial: { book: 'LoM', line: 4215 },
  deployment: { book: 'LoM', line: 4219 },
  banneret: { book: 'LoM', line: 4234 },
  magic: { book: 'LoM', line: 4244 },
  numbers: { book: 'LoM', line: 4248 },
  events: { book: 'LoM', line: 4262 },
  eventTotal: { book: 'LoM', line: 4282 },
  maneuver: { book: 'LoM', line: 4290 },
  size: { book: 'LoM', line: 4304 },
  enemy: { book: 'LoM', line: 4320 },
  attrition: { book: 'LoM', line: 4334 },
  examples: { book: 'LoM', line: 4344 },
  aftermath: { book: 'LoM', line: 4446 },
  campaign: { book: 'LoM', line: 4082 },
  groupCombat: { book: 'LoM', line: 5731 },
  training: { book: 'LoM', line: 5735 },
  leaderActions: { book: 'LoM', line: 5757 },
  morale: { book: 'LoM', line: 5767 },
  disordered: { book: 'LoM', line: 5811 },
  routed: { book: 'LoM', line: 5821 },
  rally: { book: 'LoM', line: 5827 },
  noLeader: { book: 'LoM', line: 5844 },
  flux: { book: 'AA', line: 1828 },
  avoidance: { book: 'AA', line: 1734 },
} satisfies Record<string, SourceRef>;
